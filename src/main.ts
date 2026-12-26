import type { BuildView, FestivalView, Mode, ResultView, Screen, TestView, UIActions, UIState } from './contracts.ts';
import { createAudio } from './audio/audio.ts';
import * as C from './game/campaign.ts';
import { fresh, load, store } from './game/save.ts';
import { Theatre } from './render/theatre.ts';
import { allSlots, canThicken, clay, countKind, has, restingUse, slotProblem, swayOf, type Sway } from './sim/bridge.ts';
import { dailyLevel, LEVELS, levelById } from './sim/levels.ts';
import * as P from './sim/params.ts';
import { build, dailySolutions, solutionsFor } from './sim/solutions.ts';
import { Trial, type PoleInput } from './sim/trial.ts';
import { PIECES, slotKind, TESTS, type Design, type Level, type PieceKind, type SlotId, type TestKind, type TrialKind } from './sim/types.ts';
import { createUI } from './ui/ui.ts';
import { TEST_NAME } from './ui/words.ts';

const save = load();
const audio = createAudio();
// captions: the sounds that tell the player something, in words
const CAPTION: Partial<Record<Parameters<typeof audio.play>[0], string>> = { snap: '(Porcelain snaps)', crack: '(Another piece cracks)', collapse: '(The bridge comes down)', log: '(A log thuds into the bridge)', pass: '(The crowd cheers)', fanfare: '(A fanfare, and cheering)', splash: '(Splash)' };
let caption: string | null = null, captionUntil = 0;
const playSound = audio.play.bind(audio);
audio.play = (name, at) => { playSound(name, at); const c = CAPTION[name]; if (c && (name !== 'splash' || performance.now() > captionUntil)) { caption = c; captionUntil = performance.now() + 1800; } };
const stage = new Theatre(document.getElementById('stage')!, save.settings.quality);
stage.shake = save.settings.shake;

// ---------------------------------------------------------------- state
let screen: Screen = 'title', before: Screen = 'title', mode: Mode = 'solo';
let level: Level = LEVELS[0];
let run: C.Run | null = null;
let runs: C.Run[] = [];              // bad customer keeps one per player
let who: 0 | 1 = 0;
let bank: 0 | 1 = 0;                 // two banks: whose side is being built tonight
let selected: PieceKind | null = 'slab', tool: BuildView['tool'] = 'place';
let undo: Design[] = [], redo: Design[] = [];
let hover: SlotId | null = null;
let trial: Trial | null = null, sway: Sway | null = null, lost: C.Run['lost'] = [];
let fast = false, paused = false, usedPoleEver = false, failAt = 0, banked = false;
let result: ResultView | null = null, festival: FestivalView | null = null;
let handover: UIState['handover'] = null, afterHandover: () => void = () => {};
let order: UIState['order'] = null, orders: TestKind[][] = [];
let customer: UIState['customer'] = null; const scores: { passed: number; festival: boolean; clay: number }[] = [];
let toast: string | null = null, toastUntil = 0;
let resting: Map<SlotId, number> | null = null;
let ghostKey = '';
const pointer = { x: innerWidth / 2, y: innerHeight / 2, down: false, dragging: false, painted: false, moved: 0, inside: true, used: false };
const keys = new Set<string>();

const TEST_PHRASE: Record<TrialKind, string> = { weight: 'the cheese cart', band: 'the marching band', wind: 'a gale', flood: 'a flood', frost: 'a hard frost', quake: 'a small quake', festival: 'the Lantern Festival' };
const HINT: Record<TrialKind, string> = {
  weight: 'A heavy cart stops halfway across. It bends whatever it stands on.',
  band: 'Their steps land together. Keep the bridge’s sway away from the beat.',
  wind: 'It pushes from the side and twists the deck.',
  flood: 'High water brings logs. They hit whatever stands in the river.',
  frost: 'Everything shrinks. A bridge with no slack pulls itself apart.',
  quake: 'The far cliff shifts. Stiff bridges snap, loose ones follow it.',
  festival: 'Everyone crosses at once, with the wind up and the river high. One minute.',
};
const WHY: Record<PieceKind, string> = {
  slab: 'The deck. Fine over short gaps, cracks from below when it bends.',
  arch: 'Loves being squeezed. Useless until the arch is closed.',
  post: 'Holds weight straight down. Stands on the arch or in the river.',
  cable: 'Only pulls. Hangs the deck from a mast.',
  brace: 'Stops sway and twist. Too many make the bridge stiff.',
  spring: 'Lets an end move in frost and rumbles, but bounces with the band.',
};

const say = (t: string, s = 2.6) => { toast = t; toastUntil = performance.now() + s * 1000; };
const persist = () => { if (run && mode === 'solo') { save.run = run; save.runs[level.id] = run; } store(save); };
const nameOf = (s: SlotId | null) => C.pieceName(level, s);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---------------------------------------------------------------- screens
function go(s: Screen): void {
  if ((s === 'settings' || s === 'howto') && screen !== 'settings' && screen !== 'howto') before = screen;
  screen = s;
  if (s === 'title' || s === 'map') { if (run) persist(); if (!attract) startAttract(); }
  if (s === 'build') stage.shot = 'build';
  if (s === 'test') stage.shot = 'test';
  scoreMood();
}
function scoreMood(): void {
  const s = screen === 'settings' || screen === 'howto' ? before : screen;
  audio.music(s === 'build' || s === 'handover' || s === 'order' || s === 'result' ? 'build' : s === 'test' ? (trial?.kind === 'festival' ? 'festival' : 'test') : s === 'festivalResult' ? 'festival' : 'title');
}

// The title shows a real bridge under a real band, so the first thing a player sees is the game itself.
let attract = false;
function startAttract(): void {
  attract = true; trial = null; run = null;
  stage.festivalNight = false; stage.setLevel(LEVELS[0]); stage.setBoats(1); stage.shot = 'title';
  stage.view.setGhosts([], stage.design); stage.view.showFrame(false, stage.design); ghostKey = '';
  const d = build(LEVELS[0], { braces: [0] });
  stage.setDesign(d); trial = new Trial(LEVELS[0], d, 'band', { unbreakable: true }); stage.begin(trial);
}

function startRun(l: Level, r: C.Run): void {
  attract = false; level = l; run = r; mode = r.mode; trial = null;
  stage.endTrial(); stage.setLevel(l); stage.setBoats(mode === 'banks' ? 2 : 1); usedPoleEver = false;
  openNight();
}
function openNight(): void {
  if (!run) return;
  trial = null; undo = []; redo = []; hover = null; bank = 0; ghostKey = ''; tool = 'place';
  stage.endTrial(); stage.festivalNight = false; stage.duskHold = run.day > 1 && C.tomorrow(level, run) === 'festival' ? 0.3 : 0; stage.orbit = { yaw: 0, pitch: 0, zoom: 1 };
  stage.setDesign(run.design); selected = suggest(); refresh(false); persist(); go('build');
  audio.play('day'); audio.bandTune(null);
}
/** The piece a builder most likely wants next. */
function suggest(): PieceKind | null {
  if (!run) return null; const d = run.design;
  const arch = countKind(d, 'arch');
  if (level.hasFrame && arch < level.bays && (arch > 0 || !run.passed.length)) return 'arch';
  if (level.hasFrame && arch && countKind(d, 'post') < level.bays - 1) return 'post';
  if (countKind(d, 'slab') < level.bays) return 'slab';
  // the first bridge is finished here: more pieces would only confuse
  if (run.day === 1 && level.id === 'potters') return null;
  return level.hasFrame ? 'brace' : 'cable';
}
/** The wooden frame stays up while the arch is open, and all through the first day. */
const frameUp = () => !!run && level.hasFrame && (run.day === 1 || countKind(run.design, 'arch') < level.bays);
function refresh(pop: boolean): void {
  if (!run) return; const d = run.design;
  stage.setDesign(d, pop);
  stage.view.showFrame(frameUp(), d);
  // with the arch open the wooden frame carries it, so there is no strain to show yet
  const standing = C.notReady(level, d) === null && !C.warning(level, d);
  resting = standing ? restingUse(level, d) : null;
  stage.view.setRestingStrain(resting);
  sway = standing ? swayOf(level, d) : null;
  ghostKey = '';
}
function edit(next: Design): void {
  if (!run) return;
  undo.push(run.design); if (undo.length > 100) undo.shift(); redo = [];
  run.design = next; run.lost = run.lost.filter((p) => !has(next, p.slot)); refresh(true); persist();
}
const mine = (s: SlotId) => mode !== 'banks' || C.bankOf(level, s) === null || C.bankOf(level, s) === bank;

function freeSlots(kind: PieceKind): SlotId[] {
  if (!run) return []; const d = run.design;
  return allSlots(level).filter((s) => slotKind(s) === kind && !has(d, s) && mine(s) && slotProblem(level, d, s) === null);
}
function putAt(slot: SlotId): boolean {
  if (!run) return false;
  const why = C.placeProblem(level, run.design, slot);
  if (why) { audio.play('deny'); say(why); return false; }
  edit(C.place(run.design, slot)); audio.play('place', pan(slot));
  // while the button is down the piece stays the same, so a long sweep cannot spill into the next kind
  if (!pointer.down) moveOn();
  return true;
}
function moveOn(): void { if (tool === 'place' && selected && !freeSlots(selected).some((s) => C.placeProblem(level, run!.design, s) === null)) { selected = suggest(); ghostKey = ''; } }
function takeAt(slot: SlotId): void {
  if (!run || !mine(slot)) return;
  edit(C.remove(level, run.design, slot)); audio.play('remove', pan(slot));
}
function leftBankOpen(): string | null {
  if (!run) return null; let n = 0;
  for (let i = 0; i < level.bays; i++) if (C.bankOf(level, `slab:${i}`) === 0 && !has(run.design, `slab:${i}`)) n++;
  return n ? `${n === 1 ? 'One gap' : `${n} gaps`} in the left deck` : null;
}
/** Each player can undo only their own work. */
function takeBank(b: 0 | 1): void { bank = b; undo = []; redo = []; hover = null; tool = 'place'; selected = 'slab'; ghostKey = ''; moveOn(); go('build'); }
function pan(slot: SlotId): number { const i = Number(slot.split(':')[1]); return Number.isFinite(i) ? Math.max(-0.8, Math.min(0.8, (i / level.bays) * 1.6 - 0.8)) : 0; }

// ---------------------------------------------------------------- testing
function beginTest(kind: TrialKind): void {
  if (!run) return;
  const why = C.notReady(level, run.design); if (why) { audio.play('deny'); say(why); return; }
  const seed = run.day * 31 + run.tried;
  trial = new Trial(level, run.design, kind, { day: run.day, seed }, mode === 'banks' ? 2 : 1);
  lost = []; paused = false; fast = false; failAt = 0; banked = false; usedPoleEver = false; pointer.used = false; pointer.down = false;
  sway = swayOf(level, run.design);
  stage.view.setGhosts([], run.design); stage.crane(null, null); stage.festivalNight = kind === 'festival'; stage.orbit = { yaw: 0, pitch: 0, zoom: 1 };
  stage.begin(trial); go('test'); audio.play('frameDrop');
}
const STATUS: Record<TrialKind, (t: Trial) => string> = {
  weight: (t) => `${level.cart} tonnes, ${t.progress < 0.1 ? 'setting off' : t.progress < 0.42 ? 'on its way' : t.progress < 0.58 ? 'halfway across' : t.progress < 0.9 ? 'nearly there' : 'across'}`,
  band: (t) => (t.shouted ? 'Out of step' : t.progress < 0.15 ? 'Tuning up' : 'In step, and getting louder'),
  wind: (t) => (t.progress < 0.3 ? 'Picking up' : t.progress < 0.8 ? 'Blowing hard from the side' : 'Easing off'),
  flood: (t) => (t.progress < 0.15 ? 'The water is rising' : t.progress < 0.85 ? 'Logs coming down' : 'Going down'),
  frost: (t) => (t.progress < 0.6 ? 'Getting colder' : t.progress < 0.88 ? 'As cold as it gets' : 'Thawing'),
  quake: (t) => (t.progress < 0.1 ? 'Something is stirring' : t.progress < 0.8 ? 'The far cliff is shifting' : 'Settling'),
  festival: () => 'Everyone crosses at once',
};
function poles(): PoleInput[] {
  if (!trial) return [];
  const two = mode === 'banks', out: PoleInput[] = [], reach = 40;
  const k = (a: string) => keys.has(a);
  const p0 = trial.poles[0]; let x0 = p0.x;
  const lr = (k('KeyD') || (!two && k('ArrowRight')) ? 1 : 0) - (k('KeyA') || (!two && k('ArrowLeft')) ? 1 : 0);
  if (lr) { x0 = p0.x + lr * reach; pointer.used = false; } else if (pointer.used) x0 = stage.worldX(pointer.x, pointer.y);
  out.push({ x: x0, up: k('Space') || pointer.down });
  if (two) { const p1 = trial.poles[1], d = (k('ArrowRight') ? 1 : 0) - (k('ArrowLeft') ? 1 : 0); out.push({ x: p1.x + d * reach, up: k('Enter') }); }
  return out;
}
function events(t: Trial): void {
  for (const e of t.drain()) {
    if (attract) { if (e.type === 'beat' && Math.random() < 0.5) stage.note(); continue; }
    switch (e.type) {
      case 'break': { const p = stage.breakPiece(e.slot, true); audio.play(e.first ? 'snap' : 'crack', Math.max(-0.8, Math.min(0.8, p.x / 14))); remember(e.slot); break; }
      case 'fall': stage.breakPiece(e.slot, false); remember(e.slot); break;
      case 'log': if (e.hit) { audio.play('log', e.x / 14); stage.kick(0.12); } break;
      case 'beat': { const on = t.band.filter((b) => Math.abs(b.x) < level.bays * level.bay / 2).length; if (on) { audio.footfall(e.strong, 0.25 + 0.6 * on / t.band.length); if (Math.random() < 0.6) stage.note(); } break; }
      case 'shout': audio.play('shout'); stage.shoutUntil = stage.time + 1.6; break;
      case 'ledge': audio.play('collapse', 0.7); stage.kick(0.7); break;
      case 'fail': audio.play('collapse'); if (t.kind === 'weight' || t.kind === 'festival') audio.play('bleat', 0.2); audio.bandTune(null); stage.scatter(); failAt = t.t; break;
      case 'pass': audio.play(t.kind === 'festival' ? 'fanfare' : 'pass'); audio.bandTune(null); stage.celebrate(); break;
    }
  }
}
const remember = (slot: SlotId) => { const p = run?.design.pieces.find((q) => q.slot === slot); if (p) lost.push({ ...p }); };

function finish(t: Trial): void {
  if (!run || banked) return; banked = true; const r = run;
  const first = t.firstBreak, x = C.explain(level, t.kind, r.design, first), day = r.day;
  if (t.kind === 'festival') { finishFestival(t, x.why); return; }
  const kind = t.kind as TestKind, same = r.advice !== null && t.failed, sols = mode === 'daily' ? dailySolutions(level) : solutionsFor(level.id);
  // a second failure in a row earns the full answer
  const answer = same ? sols.find((s) => s.test === kind)?.why : undefined, open = level.hasFrame && countKind(r.design, 'arch') < level.bays;
  C.finishTest(level, r, !t.failed, lost, t.failed ? (open ? x.fix : answer ?? x.fix) : lost.length ? 'It stood, but some pieces broke. Put them back before tomorrow.' : null);
  result = {
    day, days: level.days, kind, name: TEST_NAME[kind], passed: !t.failed, first: first ? nameOf(first) : null, why: first ? x.why : null, fix: t.failed ? r.advice : null,
    peak: t.peakSlot ? { name: nameOf(t.peakSlot), use: Math.min(1, t.peak) } : null, brokenCount: lost.length, usedPole: t.usedPole,
    next: cap(TEST_PHRASE[C.tomorrow(level, r)]), daysLeft: level.days - day,
  };
  persist(); go('result');
}
/** Once the bridge has failed the day is lost, even if the player leaves before the last piece has fallen. */
function settle(): boolean {
  const t = trial; if (screen !== 'test' || !t || !run || !t.failed || banked) return false;
  for (let i = 0; i < 6000 && t.phase !== 'done'; i++) t.step([]);
  for (const e of t.drain()) if (e.type === 'break' || e.type === 'fall') { stage.breakPiece(e.slot, false); remember(e.slot); }
  paused = false; audio.strain(0, 0); audio.bandTune(null); finish(t); return true;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
function finishFestival(t: Trial, why: string): void {
  const r = run!, stood = !t.failed, stamps = C.stampsFor(level, r.design, stood, t.usedPole), c = clay(r.design), i = LEVELS.findIndex((l) => l.id === level.id);
  let best: number | null = null, share: string | null = null;
  if (mode === 'daily') {
    const key = r.daily ?? today();
    if (stood) save.daily[key] = Math.min(save.daily[key] ?? Infinity, c);
    best = save.daily[key] ?? null;
    share = `Bridge Architect, ${key}\n${stood ? `${c.toFixed(1)} t bridge stood` : `Bridge fell after ${Math.floor(t.clock)} s`}${stamps.light ? ', light' : ''}${stamps.handsOff ? ', hands off' : ''}`;
  } else if (mode !== 'customer') {
    const old = save.stamps[level.id] ?? { stood: false, light: false, handsOff: false };
    save.stamps[level.id] = { stood: old.stood || stamps.stood, light: old.light || stamps.light, handsOff: old.handsOff || stamps.handsOff };
    if (stood) { save.lightest[level.id] = Math.min(save.lightest[level.id] ?? Infinity, c); save.open = Math.max(save.open, Math.min(LEVELS.length, i + 2)); }
    best = save.lightest[level.id] ?? null;
  } else scores[who] = { passed: r.passed.length, festival: stood, clay: c };
  festival = {
    gorge: level.name, stood, stamps, clay: c, light: level.light, seconds: t.clock, first: t.firstBreak ? nameOf(t.firstBreak) : null, why: t.firstBreak ? why : null,
    unpassed: r.queue.map((k) => TEST_NAME[k]), lastGorge: i === LEVELS.length - 1, mode, best, share,
  };
  if (!stood && mode !== 'customer') {
    // the festival waits: the same last night again, without the broken pieces
    r.advice = C.explain(level, 'festival', r.design, t.firstBreak).fix; r.day = level.days; r.lost = lost; r.tried++;
    r.design = { ...r.design, pieces: r.design.pieces.filter((p) => !lost.some((q) => q.slot === p.slot)) };
  }
  if (mode === 'solo') { if (stood) { delete save.runs[level.id]; save.run = null; run = null; } else persist(); }
  store(save); go('festivalResult');
}

// ---------------------------------------------------------------- two players
function pass(to: 0 | 1, title: string, text: string, button: string, then: () => void): void { handover = { title, text, button, player: to }; afterHandover = then; go('handover'); }
function startCustomer(l: Level): void {
  attract = false; mode = 'customer'; level = { ...l, days: 8 }; orders = [[], []]; runs = []; scores.length = 0; customer = null; who = 0;
  trial = null; stage.endTrial(); stage.setLevel(l); stage.setDesign({ shape: 'low', pieces: [] }); stage.setBoats(1); stage.shot = 'build';
  const pick = (picker: 0 | 1) => pass(picker, 'You are the bad customer', `Choose the order of the tests that player ${picker ? 'one' : 'two'} has to face.`, 'Choose the order', () => { order = { gorge: l.name, picker, order: [...l.order] }; go('order'); });
  confirmOrder = () => {
    if (!order) return; orders[order.picker ? 0 : 1] = order.order;
    if (order.picker === 1) pick(0); else { runs = [0, 1].map((p) => C.newRun(level, 'customer', orders[p])); customerTurn(0); }
  };
  pick(1);
}
let confirmOrder: () => void = () => {};
function customerTurn(p: 0 | 1): void {
  who = p; const r = runs[p];
  pass(p, `Player ${p ? 'two' : 'one'}, your bridge`, `${r.day === 1 ? 'Day 1' : `Night ${r.day}`} of ${level.days}. Tomorrow: ${TEST_PHRASE[C.tomorrow(level, r)]}.`, 'Start building', () => startRun(level, r));
}
function customerNext(): void {
  const other = (who ? 0 : 1) as 0 | 1;
  if (scores[0] && scores[1]) {
    const pts = scores.map((s) => (s.festival ? 100 : 0) + s.passed * 10 - s.clay / 100), w = pts[0] === pts[1] ? null : pts[0] > pts[1] ? 'Player one' : 'Player two';
    customer = { title: w ? `${w} built the better bridge` : 'A dead heat', lines: scores.map((s, i) => ({ name: i ? 'Player two' : 'Player one', ...s })) };
    run = null; go('customerResult'); return;
  }
  customerTurn(scores[other] ? who : other);
}

// ---------------------------------------------------------------- what the interface asks for
const act: UIActions = {
  go(s) { go(s); },
  startGorge(id, m) {
    const l = levelById(id);
    if (m === 'customer') { startCustomer(l); return; }
    // carry on with the saved bridge when it belongs to this gorge
    const old = m === 'solo' ? save.runs[id] : undefined;
    if (old && (old.design.pieces.length || old.day > 1 || old.passed.length)) { startRun(l, old); say('Your bridge is where you left it'); return; }
    startRun(l, C.newRun(l, m));
  },
  startDaily() { const key = today(), l = dailyLevel(key), r = C.newRun(l, 'daily'); r.daily = key; startRun(l, r); },
  resume() { if (save.run) startRun(levelById(save.run.levelId), save.run); },
  setSettings(s) {
    const redraw = s.quality !== undefined && s.quality !== save.settings.quality;
    Object.assign(save.settings, s); store(save); audio.setVolumes(save.settings); stage.shake = save.settings.shake;
    if (redraw && s.quality) { stage.setQuality(s.quality); if (attract) startAttract(); else if (run) { stage.setBoats(mode === 'banks' ? 2 : 1); if (trial) stage.begin(trial); else { stage.setDesign(run.design); refresh(false); } } }
  },
  select(k) { selected = k; tool = 'place'; ghostKey = ''; },
  tool(t) { tool = t; ghostKey = ''; },
  setShape(s) {
    if (!run || run.design.shape === s) return; edit({ ...run.design, shape: s }); stage.view.showFrame(false, run.design); refresh(true);
    say(s === 'tall' ? 'A tall arch pushes less on the cliffs, but its feet sit low.' : 'A low arch keeps its feet dry, but pushes harder on the cliffs.', 3.5);
  },
  undo() { if (run && undo.length) { redo.push(run.design); run.design = undo.pop()!; refresh(true); persist(); audio.play('remove'); } },
  redo() { if (run && redo.length) { undo.push(run.design); run.design = redo.pop()!; refresh(true); persist(); audio.play('place'); } },
  putBack() {
    if (!run) return; let d = run.design, n = 0;
    for (const p of [...run.lost].sort((a, b) => PIECES.indexOf(slotKind(a.slot)) - PIECES.indexOf(slotKind(b.slot)))) if (C.placeProblem(level, d, p.slot, clay({ ...d, pieces: [p] }) - clay({ ...d, pieces: [{ slot: p.slot }] })) === null) { d = C.place(d, p.slot, p.thick); n++; }
    if (n) { edit(d); audio.play('place'); } else audio.play('deny');
    if (run.lost.length) say(n ? 'Some of them do not fit any more' : 'There is no room or clay for them now');
  },
  clearAll() { if (run) { edit({ ...run.design, pieces: mode === 'banks' ? run.design.pieces.filter((p) => !mine(p.slot)) : [] }); audio.play('remove'); selected = suggest(); } },
  startTest() {
    if (!run) return;
    if (mode === 'banks' && bank === 0) {
      const why = leftBankOpen(); if (why) { audio.play('deny'); say(why); return; }
      pass(1, 'Player two, the right bank', 'Build your side and meet in the middle. The middle piece belongs to you both.', 'Start building', () => takeBank(1)); return;
    }
    beginTest(C.tomorrow(level, run));
  },
  handBack() { if (run && mode === 'banks' && bank === 1) pass(0, 'Player one, the left bank', 'Player two needs a change on your side.', 'Carry on building', () => takeBank(0)); },
  startFestival() { if (run) { run.day = level.days; beginTest('festival'); } },
  shout() { trial?.shout(); },
  toggleFast() { fast = !fast; },
  togglePause() { paused = !paused; if (paused) audio.strain(0, 0); },
  next() {
    if (screen === 'handover') { const f = afterHandover; handover = null; f(); return; }
    if (screen === 'result') { if (mode === 'customer') customerNext(); else openNight(); return; }
    if (screen === 'festivalResult') {
      if (mode === 'customer') { customerNext(); return; }
      go(mode === 'daily' ? 'title' : 'map'); return;
    }
    go('map');
  },
  retryGorge() {
    if (mode === 'customer') { startCustomer(levelById(level.id)); return; }
    const r = C.newRun(level, mode); if (run?.daily) r.daily = run.daily; startRun(level, r);
  },
  retryNight() {
    openNight();
  },
  quitToMap() {
    if (settle()) return;
    paused = false; audio.strain(0, 0); audio.bandTune(null); persist(); go('map');
  },
  setOrder(o) { if (order) order.order = o; },
  confirmOrder() { confirmOrder(); },
  resetProgress() { const s = save.settings; Object.assign(save, fresh(), { settings: s }); run = null; paused = false; trial = null; store(save); say('Progress cleared'); go('title'); },
  quitApp() { window.close(); },
  async copy(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch { say('Could not copy'); return false; }
  },
};
const ui = createUI(document.getElementById('ui')!, act, (n) => audio.play(n));

// ---------------------------------------------------------------- views
function tutorial(): string | null {
  if (!run || level.id !== 'potters' || run.day > 1 || mode !== 'solo') return null; const d = run.design;
  if (countKind(d, 'arch') < level.bays) return selected === 'arch' ? 'Hold and drag across the glowing spaces to lay the arch' : 'Pick Arch block, then lay it over the frame';
  if (countKind(d, 'post') < level.bays - 1) return selected === 'post' ? 'Stand a post on every joint to carry the deck' : 'Now pick Post';
  if (countKind(d, 'slab') < level.bays) return selected === 'slab' ? 'Lay slabs from cliff to cliff' : 'Now pick Slab for the deck';
  return 'Ready. Take the frame away and stand underneath';
}
function swayVerdict(s: Sway): string { return s.closeness > 0.6 ? 'Too close to the beat' : s.closeness > 0.25 ? 'Near the beat' : 'Clear of the beat'; }
function buildView(): BuildView {
  const r = run!, d = r.design, k = C.tomorrow(level, r), half = mode === 'banks' && bank === 0;
  let ready = C.notReady(level, d);
  if (half) ready = leftBankOpen();
  const tip = hover && pointer.inside ? tipFor(hover) : null, showSway = sway && (k === 'band' || k === 'festival' || run!.passed.includes('band') || selected === 'brace' || selected === 'spring');
  return {
    gorge: level.name, day: r.day, days: level.days, title: r.day === 1 ? 'Build' : 'Rebuild', tomorrow: k, tomorrowName: TEST_PHRASE[k], tomorrowHint: r.day === 1 && k !== 'festival' && mode !== 'daily' ? `${HINT[k]} ${level.brief}` : HINT[k],
    passed: r.passed, waiting: r.queue, clay: clay(d), clayMax: level.clay, light: level.light,
    tray: PIECES.filter((p) => level.stock[p] > 0).map((kind) => ({ kind, left: C.left(level, d, kind), total: level.stock[kind], why: WHY[kind] })),
    selected: tool === 'place' ? selected : null, tool, hasFrame: level.hasFrame, shape: d.shape,
    sway: showSway && sway ? { ...sway, verdict: swayVerdict(sway) } : null,
    notReady: ready, advice: r.advice, missing: r.lost.length, canUndo: undo.length > 0, canRedo: redo.length > 0,
    tutorial: tutorial() ?? (ready === null ? C.warning(level, d) : null), tip, player: mode === 'banks' ? bank : mode === 'customer' ? who : null, 
    goLabel: half ? 'Pass to the right bank' : k === 'festival' ? (r.day < level.days ? 'Bring the festival forward' : 'Open the festival') : frameUp() ? 'Take the frame away' : 'Open the bridge',
    canHandBack: mode === 'banks' && bank === 1,
  };
}
function tipFor(slot: SlotId): BuildView['tip'] {
  if (!run) return null; const p = stage.project(stage.view.anchor(slot, run.design, tipAt));
  if (tool === 'place') { const why = C.placeProblem(level, run.design, slot); return why ? { text: why, x: p.x, y: p.y, bad: true } : null; }
  const u = resting?.get(slot), piece = run.design.pieces.find((q) => q.slot === slot);
  const t = tool === 'remove' ? 'Take away' : piece?.thick ? 'Make it thin again' : 'Make it thicker, half as heavy again';
  if (tool === 'thick' && !/^(slab|arch|post|pier)/.test(slot)) return { text: 'This one only comes in one size', x: p.x, y: p.y, bad: true };
  return { text: `${nameOf(slot)}. ${t}${u !== undefined && u > 0.02 ? `. At rest ${Math.round(u * 100)}% used` : ''}`, x: p.x, y: p.y, bad: false };
}
const tipAt = stage.camera.position.clone();
let smoothWorst = 0;
function testView(): TestView {
  const t = trial!, r = run!; let w: { name: string; use: number } | null = null, best = 0;
  for (const p of t.model.pieces) if (!p.gone && p.crackle > best) { best = p.crackle; w = { name: nameOf(p.slot), use: p.crackle }; }
  if (t.ledgeUse > best) w = { name: nameOf('ledge'), use: Math.min(1, t.ledgeUse) };
  const x = t.failed ? C.explain(level, t.kind, r.design, t.firstBreak) : null, hz = sway?.hz ?? 0;
  const holding = t.poles.flatMap((p, k) => { const at = p.slot ? stage.heldPoint(k) : null; return at ? [{ text: 'You are holding this ' + (p.slot!.startsWith('arch') ? 'block' : 'slab'), ...at }] : []; });
  const first = level.id === 'potters' && r.day <= 2 && mode === 'solo' && !t.usedPole && t.phase !== 'done';
  return {
    day: r.day, days: level.days, kind: t.kind, name: t.kind === 'festival' ? 'Lantern Festival' : cap(TEST_PHRASE[t.kind]), status: t.failed ? (t.kind === 'weight' ? 'You lose today and the cheese' : t.kind === 'festival' ? 'The festival has to wait' : 'You lose today') : STATUS[t.kind](t),
    clay: clay(r.design), clayMax: level.clay, progress: t.progress, holdFor: t.kind === 'festival' ? t.duration - t.clock : null,
    band: t.kind === 'band' ? { band: 0.62, sway: Math.max(0.06, Math.min(1, 0.62 * hz / level.bandHz)), verdict: t.shouted ? 'Step broken' : sway ? swayVerdict(sway) : '' } : null,
    canShout: t.band.length > 0 && !t.shouted && t.phase === 'load', holding, worst: w, fast, paused, poles: mode === 'banks' ? 2 : 1,
    tutorial: first ? (t.phase === 'settle' ? 'You are in the boat. It follows your mouse' : 'Hold the mouse button to push your pole up under the brightest crackle. Keep holding and move to follow it') : null,
    failed: x ? { first: nameOf(t.firstBreak), why: x.why } : null,
  };
}
function view(): UIState {
  const s = save, solo = s.run;
  return {
    screen, mode, settings: s.settings,
    gorges: LEVELS.map((l, i) => ({ id: l.id, name: l.name, rule: l.rule, unlocked: i < s.open, stamps: s.stamps[l.id] ?? { stood: false, light: false, handsOff: false }, lightest: s.lightest[l.id] ?? null })),
    hasSave: !!solo, saveLabel: solo ? `${levelById(solo.levelId)?.name ?? ''}, day ${solo.day}` : null,
    dailyLabel: dailyText(), dailyBest: s.daily[today()] ?? null,
    build: screen === 'build' && run ? buildView() : null, test: screen === 'test' && trial && run ? testView() : null,
    result, festival, handover, order, customer, toast: toast ?? (s.settings.captions && performance.now() < captionUntil ? caption : null),
  };
}
let dailyCache = ['', ''];
function dailyText(): string { const k = today(); if (dailyCache[0] !== k) { const l = dailyLevel(k); dailyCache = [k, `Today: ${l.bays} bays, ${l.order.map((o) => TEST_NAME[o].toLowerCase()).join(' and ')}`]; } return dailyCache[1]; }

// ---------------------------------------------------------------- input
const canvas = stage.renderer.domElement;
addEventListener('pointerdown', () => audio.unlock(), { capture: true });
addEventListener('keydown', () => audio.unlock(), { capture: true });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  pointer.x = e.clientX; pointer.y = e.clientY; pointer.moved = 0; canvas.setPointerCapture(e.pointerId);
  if (screen === 'test' && !paused) { if (e.button === 0) { pointer.down = true; pointer.used = true; } else pointer.dragging = true; return; }
  if (screen !== 'build' || !run) return;
  track();
  if (e.button === 2) { const s = stage.pickPiece(e.clientX, e.clientY); if (s) takeAt(s); else pointer.dragging = true; return; }
  if (e.button === 0 && hover) {
    if (tool === 'place') { pointer.down = true; putAt(hover); }
    else if (tool === 'remove') { pointer.down = true; takeAt(hover); }
    else { pointer.down = true; thickTo = !isThick(hover); if (!thicken(hover)) { audio.play('deny'); say(canThicken(hover) ? 'Not enough clay for that' : 'This one only comes in one size'); } }
    return;
  }
  pointer.dragging = true;
});
canvas.addEventListener('pointermove', (e) => {
  const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y; pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true;
  if (pointer.dragging && (screen === 'build' || (screen === 'test' && !(e.buttons & 1)))) { const o = stage.orbit; o.yaw = Math.max(-0.7, Math.min(0.7, o.yaw - dx * 0.004)); o.pitch = Math.max(-0.2, Math.min(0.6, o.pitch + dy * 0.003)); return; }
  // a second mouse button sends no pointerdown of its own
  if (screen === 'test') { pointer.used = true; if (!paused) pointer.down = (e.buttons & 1) === 1; }
  if (screen === 'build' && run) { track(); if (pointer.down && hover) { if (tool === 'place' && C.placeProblem(level, run.design, hover) === null) putAt(hover); else if (tool === 'remove') takeAt(hover); else if (tool === 'thick') thicken(hover); } }
});
let thickTo = true;
const isThick = (s: SlotId) => !!run?.design.pieces.find((p) => p.slot === s)?.thick;
/** One sweep makes everything it touches thick, or everything thin. */
function thicken(s: SlotId): boolean {
  if (!run || isThick(s) === thickTo) return false;
  const d = C.toggleThick(level, run.design, s); if (!d) return false;
  edit(d); audio.play('place', pan(s)); return true;
}
const lift = () => { const was = pointer.down; pointer.down = false; pointer.dragging = false; if (was && screen === 'build' && run) moveOn(); };
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('pointerleave', () => { pointer.inside = false; if (screen === 'build' && !pointer.down) hover = null; });
canvas.addEventListener('wheel', (e) => { if (screen === 'build' || screen === 'test') stage.orbit.zoom = Math.max(0.55, Math.min(1.3, stage.orbit.zoom * Math.exp(e.deltaY * 0.0008))); }, { passive: true });
addEventListener('blur', () => { keys.clear(); lift(); if (screen === 'test' && trial?.phase === 'load' && !trial.failed) { paused = true; audio.strain(0, 0); } });
function track(): void {
  if (!run) return; const old = hover;
  hover = tool === 'place' ? (selected ? stage.pickGhost(pointer.x, pointer.y, freeSlots(selected)) : null) : stage.pickPiece(pointer.x, pointer.y);
  if (hover && !mine(hover)) hover = null;
  if (hover !== old) ghostKey = '';
}
addEventListener('keydown', (e) => {
  if (e.repeat) { keys.add(e.code); return; }
  const typing = e.target instanceof HTMLInputElement, onButton = e.target instanceof HTMLButtonElement;
  if (typing || (onButton && (e.code === 'Space' || e.code === 'Enter'))) return;
  keys.add(e.code);
  if (screen === 'test') {
    if (e.code === 'Escape' || e.code === 'KeyP') act.togglePause();
    else if (e.code === 'KeyB') act.shout();
    else if (e.code === 'KeyF') act.toggleFast();
    if (['Space', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.code)) e.preventDefault();
  } else if (screen === 'build') {
    const n = Number(e.key), tray = PIECES.filter((p) => level.stock[p] > 0);
    if (n >= 1 && n <= tray.length && !e.ctrlKey) { act.select(tray[n - 1]); audio.play('click'); }
    else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { if (e.shiftKey) act.redo(); else act.undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') act.redo();
    else if (e.code === 'KeyX') act.tool(tool === 'remove' ? 'place' : 'remove');
    else if (e.code === 'KeyR') stage.orbit = { yaw: 0, pitch: 0, zoom: 1 };
    else if (e.code === 'KeyT') act.tool(tool === 'thick' ? 'place' : 'thick');
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
// closing the window on a falling bridge does not save it
addEventListener('pagehide', () => { settle(); });

// ---------------------------------------------------------------- loop
let last = performance.now(), debt = 0;
function tick(dt: number): void {
  if (toast && performance.now() > toastUntil) toast = null;
  if (screen === 'build' && run) {
    const key = `${tool}|${selected}|${hover}|${bank}`;
    if (key !== ghostKey) {
      ghostKey = key; const free = tool === 'place' && selected ? freeSlots(selected) : [];
      stage.view.setGhosts(free, run.design); stage.view.hover(hover, !!hover && tool === 'place' && C.placeProblem(level, run.design, hover) !== null);
      stage.crane(tool === 'place' ? hover ?? free[0] ?? null : null, selected);
    }
  }
  const t = trial, live = t && (attract || screen === 'test') && !paused;
  if (t && live) {
    debt += dt * (fast && !t.failed && t.phase !== 'settle' ? 3 : t.failed && t.t - failAt < 0.5 ? 0.35 : 1);
    let n = 0; const input = attract ? [] : poles();
    while (debt >= P.DT && n++ < 40) { debt -= P.DT; t.step(input); }
    if (n >= 40) debt = 0;
    events(t);
    if (!attract) {
      let worst = 0, x = 0;
      for (const p of t.model.pieces) if (!p.gone && p.crackle > worst) { worst = p.crackle; const q = p.nodes[0]; x = t.model.frame.pos[q][0]; }
      smoothWorst += (worst - smoothWorst) * 0.3;
      if (smoothWorst > 0.75 && !t.failed && performance.now() > captionUntil) { caption = '(The porcelain rings, high and fast)'; captionUntil = performance.now() + 900; } audio.strain(t.failed ? 0 : smoothWorst, Math.max(-0.8, Math.min(0.8, x / 15)));
      const banding = t.band.length > 0 && t.phase === 'load' && !t.failed && t.band.some((b) => Math.abs(b.x) < 25); audio.bandTune(banding ? level.bandHz * (fast ? 1.5 : 1) : null);
      audio.ambience({ river: level.hasRiver ? 0.35 + 0.5 * t.water : 0.05, wind: Math.min(1, 0.08 + t.wind), rain: 0.4 * t.water, frost: t.cold, rumble: t.kind === 'quake' && t.clock > 0.5 && t.clock < 17 ? 0.8 : 0, crowd: t.kind === 'festival' ? 0.6 : 0.15 });
      if (t.phase === 'done') finish(t);
    } else if (t.phase === 'done') startAttract();
  } else if (!t) audio.ambience({ river: level.hasRiver ? 0.35 : 0.05, wind: 0.08 + 0.5 * level.windBase, rain: 0, frost: 0, rumble: 0, crowd: 0.08 });
  stage.update(paused && screen === 'test' ? 0 : dt);
  ui.render(view());
}
function loop(now: number): void { const dt = Math.min(0.1, (now - last) / 1000); last = now; tick(dt); }

audio.setVolumes(save.settings);
startAttract(); stage.onSplash = (x, s) => { if (s > 0.3) audio.play('splash', Math.max(-0.8, Math.min(0.8, x / 14))); };
scoreMood();

// A handle for automated playtests: drive the real game without waiting for real time.
interface Probe { act: UIActions; tick(dt: number): void; stop(): void; state(): UIState; place(slots: SlotId[], shape?: Design['shape']): void; thicken(slot: SlotId): void; poles(p: PoleInput[]): void; stage: Theatre; trial(): Trial | null; levels: typeof LEVELS; solutions: typeof solutionsFor; tests: typeof TESTS }
declare global { interface Window { game?: Probe } }
if (new URLSearchParams(location.search).has('probe')) {
  window.game = {
    act, tick, state: view, stage, trial: () => trial, levels: LEVELS, solutions: solutionsFor, tests: TESTS,
    stop: () => stage.renderer.setAnimationLoop(null),
    place: (slots, shape) => { if (run) { let d: Design = { shape: shape ?? run.design.shape, pieces: run.design.pieces }; for (const s of slots) if (C.placeProblem(level, d, s) === null) d = C.place(d, s); edit(d); } },
    thicken: (slot) => { thickTo = true; thicken(slot); },
    poles: (p) => { trial?.step(p); },
  };
}
stage.renderer.setAnimationLoop(loop);
