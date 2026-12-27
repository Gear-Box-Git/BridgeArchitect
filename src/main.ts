import type { BuildView, FestivalView, Lens, Mode, ResultView, Screen, TestView, Tool, UIActions, UIState } from './contracts.ts';
import { createAudio } from './audio/audio.ts';
import * as C from './game/campaign.ts';
import { fresh, load, store } from './game/save.ts';
import { Theatre } from './render/theatre.ts';
import { draw, erase, mirrored, moveJoint, notReady, printOf, setThick, type Edit } from './sim/board.ts';
import { clay, countKind, pieceMass, restingStress, swayOf, type Stress, type Sway } from './sim/bridge.ts';
import { dailyLevel, LEVELS, levelById } from './sim/levels.ts';
import { parse } from './sim/notation.ts';
import * as P from './sim/params.ts';
import { anchorAt } from './sim/site.ts';
import { Trial, type PoleInput } from './sim/trial.ts';
import { idOf, lengthOf, make, PIECES, ptKey, same, TESTS, type Design, type Level, type Piece, type PieceId, type PieceKind, type Pt, type TestKind, type TrialKind } from './sim/types.ts';
import { num } from './ui/dom.ts';
import { createUI } from './ui/ui.ts';
import { brokeWord, howWord, LOAD, pieceName, spec, TEST_NAME } from './ui/words.ts';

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
let job: C.Job | null = null;
let who: 0 | 1 = 0;                  // bad customer: whose turn it is
let bank: 0 | 1 = 0;                 // two banks: whose side is being drawn
let selected: PieceKind = 'slab', tool: Tool = 'draw', mirror = false;
let undo: Design[] = [], redo: Design[] = [];
/** where the line being drawn, or the joint being moved, started */
let from: Pt | null = null;
let point: Pt | null = null, piece: PieceId | null = null;
let lens: Lens = 'rest', rest: Map<PieceId, Stress> | null = null, sway: Sway | null = null, blocked: string | null = null, wearing: Map<PieceId, Stress> | null = null;
/** the worst moment of every test this session, by bridge and test */
const measured = new Map<string, Map<PieceId, Stress>>();
let trial: Trial | null = null, fast = false, paused = false, failAt = 0, banked = false;
let result: ResultView | null = null, festival: FestivalView | null = null;
let handover: UIState['handover'] = null, afterHandover: () => void = () => {};
let order: UIState['order'] = null;
let customer: UIState['customer'] = null; const scores: { passed: number; of: number; festival: boolean; clay: number }[] = [];
let toast: string | null = null, toastUntil = 0;
const pointer = { x: innerWidth / 2, y: innerHeight / 2, down: false, dragging: null as 'turn' | 'pan' | null, moved: 0, inside: true, used: false };
const keys = new Set<string>();

const say = (t: string, s = 2.6) => { toast = t; toastUntil = performance.now() + s * 1000; };
const deny = (t: string) => { audio.play('deny'); say(t); };
const persist = () => { if (job && mode === 'solo') { save.last = level.id; save.jobs[level.id] = job; } store(save); };
const design = (): Design => (job ? C.designOf(job) : { pieces: [] });
const pieceOf = (id: PieceId | null) => (id ? design().pieces.find((p) => idOf(p) === id) : undefined);
const nameOf = (id: PieceId | 'ledge') => pieceName(level, id, id === 'ledge' ? undefined : pieceOf(id));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const pan = (x: number) => Math.max(-0.8, Math.min(0.8, x / (level.span / 2) * 0.8));

// ---------------------------------------------------------------- screens
function go(s: Screen): void {
  if ((s === 'settings' || s === 'howto') && screen !== 'settings' && screen !== 'howto') before = screen;
  screen = s;
  if (s === 'title' || s === 'map') { if (job) persist(); if (!attract) startAttract(); }
  if (s === 'build') stage.shot = 'build';
  if (s === 'test') stage.shot = 'test';
  stage.drafting = s === 'build';
  scoreMood();
}
function scoreMood(): void {
  const s = screen === 'settings' || screen === 'howto' ? before : screen;
  audio.music(s === 'build' || s === 'handover' || s === 'order' || s === 'result' ? 'build' : s === 'test' ? (trial?.kind === 'festival' ? 'festival' : 'test') : s === 'festivalResult' ? 'festival' : 'title');
}

// The title shows a real bridge under a real band, so the first thing a player sees is the game itself.
let attract = false;
const SHOWPIECE = parse(LEVELS[0], 'arch -8,-4 -5,-2 -2,-1 2,-1 5,-2 8,-4; slab -8,0 -5,0 -2,0 2,0 5,0 8,0; post -5,0 -5,-2/-2,0 -2,-1 ~');
function startAttract(): void {
  attract = true; trial = null; job = null;
  stage.festivalNight = false; stage.setLevel(LEVELS[0]); stage.setBoats(1); stage.shot = 'title';
  stage.setDesign(SHOWPIECE); trial = new Trial(LEVELS[0], SHOWPIECE, 'band', { unbreakable: true }); stage.begin(trial);
}

function startJob(l: Level, j: C.Job): void {
  attract = false; level = l; job = j; mode = j.mode; bank = 0; mirror = false; lens = 'rest'; selected = 'slab';
  stage.endTrial(); stage.setLevel(l); stage.setBoats(mode === 'banks' ? 2 : 1);
  openDesk();
}
const resetView = () => { stage.orbit = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 }; };
function openDesk(): void {
  if (!job) return;
  trial = null; undo = []; redo = []; from = point = null; piece = null; tool = 'draw';
  stage.endTrial(); stage.festivalNight = false; resetView();
  refresh(false); persist(); go('build');
  audio.play('day'); audio.bandTune(null);
}

// ---------------------------------------------------------------- the drawing board
function refresh(pop: boolean): void {
  if (!job) return; const d = design();
  stage.setDesign(d, pop);
  blocked = notReady(level, d);
  // only a finished bridge carries itself, so there is nothing to measure before that
  rest = blocked ? null : restingStress(level, d);
  sway = blocked ? null : swayOf(level, d);
  wear();
}
const lenses = (): Lens[] => { const p = printOf(design()); return ['rest', ...[...level.tests, 'festival' as const].filter((k) => measured.has(`${p}|${k}`))]; };
/** Paint the chosen strains on the bridge. */
function wear(): void {
  if (!lenses().includes(lens)) lens = 'rest';
  wearing = lens === 'rest' ? rest : measured.get(`${printOf(design())}|${lens}`) ?? null;
  stage.view.setStrain(wearing && new Map([...wearing].map(([id, s]) => [id, s.use])));
}
function edit(next: Design): void {
  if (!job) return;
  undo.push(design()); if (undo.length > 200) undo.shift(); redo = [];
  C.setDesign(job, next); refresh(true); persist();
}
/** Take over a change if the board allows it, or say why not. */
function apply(e: Edit, sound: 'place' | 'remove', x: number): boolean {
  if (!e.design) { deny(e.why); return false; }
  edit(e.design); audio.play(sound, pan(x)); return true;
}
const canMirror = () => mode !== 'banks' && level.banks[0] === level.banks[1] && !level.stack;
const mirroring = () => mirror && canMirror();
const twin = (id: PieceId): PieceId | null => { const p = pieceOf(id); if (!p) return null; const q = idOf(make(p.kind, mirrored(p.a), mirrored(p.b))); return q !== id && pieceOf(q) ? q : null; };
const both = (id: PieceId): PieceId[] => { const t = mirroring() ? twin(id) : null; return t ? [id, t] : [id]; };

/** What drawing from a to b would do. */
function drawn(a: Pt, b: Pt): Edit {
  if (mode === 'banks' && !(C.ownPoint(bank, a) && C.ownPoint(bank, b))) return { design: null, why: 'That is the other designer’s side' };
  const one = draw(level, design(), selected, a, b);
  if (!one.design || !mirroring()) return one;
  const p = mirrored(a), q = mirrored(b);
  if ((same(p, a) && same(q, b)) || (same(p, b) && same(q, a))) return one;
  const two = draw(level, one.design, selected, p, q);
  return two.why === 'Already built' ? one : two;
}
function moved(a: Pt, b: Pt): Edit {
  const at = design().pieces.filter((p) => same(p.a, a) || same(p.b, a));
  if (mode === 'banks' && (!C.ownPoint(bank, b) || at.some((p) => !C.ownPiece(bank, p)))) return { design: null, why: 'That is the other designer’s side' };
  const one = moveJoint(level, design(), a, b), p = mirrored(a);
  if (!one.design || !mirroring() || same(a, p) || !one.design.pieces.some((q) => same(q.a, p) || same(q.b, p))) return one;
  return moveJoint(level, one.design, p, mirrored(b));
}
const mayTouch = (id: PieceId) => mode !== 'banks' || C.ownPiece(bank, pieceOf(id)!);
function takeAway(id: PieceId): void {
  if (!mayTouch(id)) { deny('That is the other designer’s side'); return; }
  const p = pieceOf(id)!; edit(erase(design(), both(id))); audio.play('remove', pan(p.a[0])); piece = null;
}
let thickTo = true;
function thicken(id: PieceId, loud: boolean): void {
  const p = pieceOf(id); if (!p || !!p.thick === thickTo) return;
  if (!mayTouch(id)) { if (loud) deny('That is the other designer’s side'); return; }
  let d = design(), why: string | null = null;
  for (const q of both(id)) { const e = setThick(level, d, q, thickTo); if (e.design) d = e.design; else why = e.why; }
  if (why) { if (loud) deny(why); return; }
  edit(d); audio.play('place', pan(p.a[0]));
}
const jointHere = (p: Pt | null) => !!p && design().pieces.some((q) => same(q.a, p) || same(q.b, p));
function finishLine(): void {
  const a = from, b = point; from = null;
  if (!a || !b) return;
  if (tool === 'move') { if (!same(a, b)) apply(moved(a, b), 'place', b[0]); return; }
  apply(drawn(a, b), 'place', (a[0] + b[0]) / 2);
}

// ---------------------------------------------------------------- testing
const runsLeft = () => (job && mode === 'customer' ? C.CUSTOMER_RUNS - job.runs : null);
function beginTest(kind: TrialKind): void {
  if (!job) return;
  if (blocked) { deny(blocked); return; }
  trial = new Trial(level, design(), kind, { seed: 31 }, mode === 'banks' ? 2 : 1);
  paused = false; fast = false; failAt = 0; banked = false; pointer.used = false; pointer.down = false; from = null;
  stage.crane(null, null); stage.festivalNight = kind === 'festival'; resetView();
  stage.begin(trial); go('test'); audio.play('frameDrop');
}
const STATUS: Record<TrialKind, (t: Trial) => string> = {
  weight: (t) => `${num(level.cart)} tonnes, ${t.progress < 0.1 ? 'setting off' : t.progress < 0.42 ? 'on its way' : t.progress < 0.58 ? 'halfway across' : t.progress < 0.9 ? 'nearly there' : 'across'}`,
  band: (t) => (t.shouted ? 'Out of step' : t.progress < 0.15 ? 'Tuning up' : 'In step, and getting louder'),
  wind: (t) => (t.progress < 0.3 ? 'Picking up' : t.progress < 0.8 ? 'Blowing hard from the side' : 'Easing off'),
  flood: (t) => (t.progress < 0.15 ? 'The water is rising' : t.progress < 0.85 ? (level.hasRiver ? 'Logs coming down' : 'Rocks coming down') : 'Going down'),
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
      case 'break': { const p = stage.breakPiece(e.id, true); audio.play(e.first ? 'snap' : 'crack', pan(p.x)); break; }
      case 'fall': stage.breakPiece(e.id, false); break;
      case 'log': if (e.hit) { audio.play('log', pan(e.x)); stage.kick(0.12); } break;
      case 'beat': { const on = t.band.filter((b) => Math.abs(b.x) < level.span / 2).length; if (on) { audio.footfall(e.strong, 0.25 + 0.6 * on / t.band.length); if (Math.random() < 0.6) stage.note(); } break; }
      case 'shout': audio.play('shout'); stage.shoutUntil = stage.time + 1.6; break;
      case 'ledge': audio.play('collapse', 0.7); stage.kick(0.7); break;
      case 'fail': audio.play('collapse'); if (t.kind === 'weight' || t.kind === 'festival') audio.play('bleat', 0.2); audio.bandTune(null); stage.scatter(); failAt = t.t; break;
      case 'pass': audio.play(t.kind === 'festival' ? 'fanfare' : 'pass'); audio.bandTune(null); stage.celebrate(); break;
    }
  }
}
const topOf = (m: Map<PieceId, Stress> | null, n: number) => [...(m ?? [])].sort((a, b) => b[1].use - a[1].use).slice(0, n).filter(([, s]) => s.use > 0.02).map(([id, s]) => ({ name: nameOf(id), how: howWord(s), use: s.use }));

function finish(t: Trial): void {
  if (!job || banked) return; banked = true;
  const peaks = new Map(t.model.pieces.map((p) => [p.id, { ...p.peak }])), f = t.first;
  measured.set(`${printOf(design())}|${t.kind}`, peaks); lens = t.kind;
  C.record(job, t.kind, !t.failed, t.usedPole);
  if (t.kind === 'festival') { finishFestival(t); return; }
  const kind = t.kind as TestKind, table = topOf(peaks, 5);
  if (level.ledge && t.peakId === 'ledge') table.unshift({ name: nameOf('ledge'), how: `${Math.round(t.peak * level.ledge)} of ${level.ledge} kN`, use: t.peak });
  result = {
    kind, name: TEST_NAME[kind], gorge: level.name, passed: !t.failed,
    first: f ? { name: nameOf(f.id), how: brokeWord(f.id, f.how, f.force), at: f.at === 0 ? 'Under its own weight, before the test began' : `${num(f.at)} s in${Number.isFinite(t.cartX) && t.kind === 'weight' ? `, cart ${pieceAt(t.cartX)}` : ''}` } : null,
    table: table.slice(0, 5), usedPole: t.usedPole, left: level.tests.filter((k) => C.stateOf(job!, k) !== 'passed').map((k) => TEST_NAME[k]), canOpen: C.passedAll(level, job), runsLeft: runsLeft(),
  };
  persist(); go('result');
}
const pieceAt = (x: number) => { const m = x + level.span / 2; return m < 0 ? 'not yet on the bridge' : m > level.span ? 'already over' : `at ${num(m)} m`; };
/** Once the bridge has failed the test is lost, even if the player leaves before the last piece has fallen. */
function settle(): boolean {
  const t = trial; if (screen !== 'test' || !t || !job || !t.failed || banked) return false;
  for (let i = 0; i < 6000 && t.phase !== 'done'; i++) t.step([]);
  for (const e of t.drain()) if (e.type === 'break' || e.type === 'fall') stage.breakPiece(e.id, false);
  paused = false; audio.strain(0, 0); audio.bandTune(null); finish(t); return true;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const NONE = { stood: false, light: false, handsOff: false };
function finishFestival(t: Trial): void {
  const j = job!, stood = !t.failed, stamps = C.stampsFor(level, j, stood, t.usedPole), c = clay(design());
  let best: number | null = null, share: string | null = null;
  if (mode === 'daily') {
    const key = j.daily ?? today();
    if (stood) save.daily[key] = Math.min(save.daily[key] ?? Infinity, c);
    best = save.daily[key] ?? null;
    share = `Bridge Architect, ${key}\n${stood ? `${c.toFixed(1)} t bridge stood after ${j.runs} tests` : `Bridge fell after ${Math.floor(t.clock)} s`}${stamps.light ? ', light' : ''}${stamps.handsOff ? ', hands off' : ''}`;
  } else if (mode !== 'customer') {
    const old = save.stamps[level.id] ?? NONE;
    save.stamps[level.id] = { stood: old.stood || stamps.stood, light: old.light || stamps.light, handsOff: old.handsOff || stamps.handsOff };
    if (stood) save.lightest[level.id] = Math.min(save.lightest[level.id] ?? Infinity, c);
    best = save.lightest[level.id] ?? null;
  } else scores[who] = { passed: C.passes(level, j).length, of: level.tests.length, festival: stood, clay: c };
  const f = t.first;
  festival = {
    gorge: level.name, stood, stamps, clay: c, light: level.light, seconds: t.clock, first: f ? nameOf(f.id) : null, how: f ? brokeWord(f.id, f.how, f.force) : null, runs: j.runs,
    allDone: LEVELS.every((l) => save.stamps[l.id]?.stood), mode, best, share,
  };
  persist(); go('festivalResult');
}

// ---------------------------------------------------------------- two players
function pass(to: 0 | 1, title: string, text: string, button: string, then: () => void): void { handover = { title, text, button, player: to }; afterHandover = then; go('handover'); }
const NEED = 3;
let orders: TestKind[][] = [], confirmOrder: () => void = () => {}, matchOn = 'potters';
function startCustomer(l: Level): void {
  attract = false; mode = 'customer'; matchOn = l.id; level = l; orders = [[], []]; scores.length = 0; customer = null; who = 0; job = null;
  trial = null; stage.endTrial(); stage.festivalNight = false; stage.setLevel(l); stage.setDesign({ pieces: [] }); stage.setBoats(1); stage.shot = 'build';
  const pick = (picker: 0 | 1) => pass(picker, 'You are the customer', `Pick the ${NEED} tests that player ${picker ? 'one' : 'two'} has to pass. Be as awkward as you like.`, 'Pick the tests', () => { order = { gorge: l.name, picker, chosen: [], need: NEED }; go('order'); });
  confirmOrder = () => {
    if (!order || order.chosen.length !== NEED) return;
    orders[order.picker ? 0 : 1] = order.chosen;
    if (order.picker === 1) pick(0); else customerTurn(0);
  };
  pick(1);
}
function customerTurn(p: 0 | 1): void {
  who = p; const l = { ...levelById(matchOn)!, tests: orders[p] };
  pass(p, `Player ${p ? 'two' : 'one'}, your drawing board`, `Your customer wants ${orders[p].map((k) => TEST_NAME[k].toLowerCase()).join(', ')}. You get ${C.CUSTOMER_RUNS} test runs, then you hand over what you have.`, 'Start designing', () => startJob(l, C.newJob(l, 'customer')));
}
function customerNext(): void {
  if (who === 0) { customerTurn(1); return; }
  const pts = scores.map((s) => (s.festival ? 100 : 0) + s.passed * 10 - s.clay / 100), w = pts[0] === pts[1] ? null : pts[0] > pts[1] ? 'Player one' : 'Player two';
  customer = { title: w ? `${w} built the better bridge` : 'A dead heat', lines: scores.map((s, i) => ({ name: i ? 'Player two' : 'Player one', ...s })) };
  job = null; go('customerResult');
}
/** The left bank is done when its half of the road reaches the middle. */
function leftBankOpen(): string | null {
  let at: Pt = [-level.span / 2, level.banks[0]]; const slabs = design().pieces.filter((p) => p.kind === 'slab');
  while (at[0] < 0) { const n = slabs.find((p) => same(p.a, at)); if (!n) return 'Your road does not reach the middle'; at = n.b; }
  return null;
}
function takeBank(b: 0 | 1): void { bank = b; undo = []; redo = []; from = null; tool = 'draw'; go('build'); }

// ---------------------------------------------------------------- what the interface asks for
const act: UIActions = {
  go(s) { go(s); },
  startGorge(id, m) {
    const l = levelById(id); if (!l) return;
    if (m === 'customer') { startCustomer(l); return; }
    // carry on with the drawings already on the desk
    startJob(l, (m === 'solo' && save.jobs[id]) || C.newJob(l, m));
  },
  startDaily() { const key = today(), l = dailyLevel(key), j = C.newJob(l, 'daily'); j.daily = key; startJob(l, j); },
  resume() { const l = save.last && levelById(save.last), j = l && save.jobs[l.id]; if (l && j) startJob(l, j); },
  setSettings(s) {
    const redraw = s.quality !== undefined && s.quality !== save.settings.quality;
    Object.assign(save.settings, s); store(save); audio.setVolumes(save.settings); stage.shake = save.settings.shake;
    if (redraw && s.quality) { stage.setQuality(s.quality); if (attract) startAttract(); else if (job) { stage.setBoats(mode === 'banks' ? 2 : 1); if (trial) stage.begin(trial); else refresh(false); } }
  },
  select(k) { selected = k; tool = 'draw'; from = null; },
  tool(t) { tool = t; from = null; },
  toggleMirror() { if (canMirror()) mirror = !mirror; else deny('The two sides are not the same here'); },
  sheet(n) { if (!job || job.sheet === n) return; job.sheet = n; undo = []; redo = []; from = null; refresh(false); persist(); audio.play('day'); },
  lens(l) { lens = l; wear(); },
  undo() { if (job && undo.length) { redo.push(design()); C.setDesign(job, undo.pop()!); refresh(true); persist(); audio.play('remove'); } },
  redo() { if (job && redo.length) { undo.push(design()); C.setDesign(job, redo.pop()!); refresh(true); persist(); audio.play('place'); } },
  clearAll() { if (job) { edit({ pieces: mode === 'banks' ? design().pieces.filter((p) => !C.ownPiece(bank, p)) : [] }); audio.play('remove'); } },
  test(kind) { if (runsLeft() === 0) { deny('No test runs left'); return; } beginTest(kind); },
  openBridge() { if (job && C.passedAll(level, job)) beginTest('festival'); else deny('It has not passed every test yet'); },
  submit() {
    if (!job || mode !== 'customer') return;
    if (!blocked) { beginTest('festival'); return; }
    scores[who] = { passed: 0, of: level.tests.length, festival: false, clay: clay(design()) }; customerNext();
  },
  handOver() {
    const why = leftBankOpen(); if (why) { deny(why); return; }
    pass(1, 'Player two, the right bank', 'Half a bridge is waiting for you. Draw your side and meet it in the middle.', 'Start drawing', () => takeBank(1));
  },
  handBack() { if (job && mode === 'banks' && bank === 1) pass(0, 'Player one, the left bank', 'Player two needs a change on your side.', 'Carry on drawing', () => takeBank(0)); },
  shout() { trial?.shout(); },
  toggleFast() { fast = !fast; },
  togglePause() { paused = !paused; if (paused) audio.strain(0, 0); },
  next() {
    if (screen === 'handover') { const f = afterHandover; handover = null; f(); return; }
    if (screen === 'result') { openDeskAgain(); return; }
    if (screen === 'festivalResult') { if (mode === 'customer') customerNext(); else go(mode === 'daily' ? 'title' : 'map'); return; }
    go('map');
  },
  again() {
    if (screen === 'customerResult') { startCustomer(levelById(matchOn)!); return; }
    if (screen === 'festivalResult') { openDeskAgain(); return; }
    if (result) act.test(result.kind);
  },
  quitToMap() {
    if (settle()) return;
    paused = false; audio.strain(0, 0); audio.bandTune(null); persist(); go('map');
  },
  toggleOrder(k) { if (order) order = { ...order, chosen: order.chosen.includes(k) ? order.chosen.filter((x) => x !== k) : order.chosen.length < order.need ? [...order.chosen, k] : order.chosen }; },
  confirmOrder() { confirmOrder(); },
  resetProgress() { const s = save.settings; Object.assign(save, fresh(), { settings: s }); job = null; paused = false; trial = null; store(save); say('Progress cleared'); go('title'); },
  quitApp() { window.close(); },
  async copy(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch { say('Could not copy'); return false; }
  },
};
/** Back to the board with the same drawing, its history and the strains just measured. */
function openDeskAgain(): void { const u = undo, r = redo, b = bank, l = lens; openDesk(); undo = u; redo = r; bank = b; lens = l; wear(); }
const ui = createUI(document.getElementById('ui')!, act, (n) => audio.play(n));

// ---------------------------------------------------------------- views
function buildView(): BuildView {
  const j = job!, d = design(), half = mode === 'banks' && bank === 0;
  return {
    gorge: level.name, brief: level.brief,
    tests: level.tests.map((kind) => ({ kind, load: LOAD[kind](level), state: C.stateOf(j, kind) })),
    clay: clay(d), clayMax: level.clay, light: level.light,
    tray: PIECES.filter((k) => level.stock[k] !== 0).map((kind) => ({ kind, left: level.stock[kind] === undefined ? null : level.stock[kind]! - countKind(d, kind), spec: spec(kind) })),
    selected, tool, mirror: mirroring(), canMirror: canMirror(), sheet: j.sheet, sheets: j.sheets.map((s) => s.pieces.length > 0),
    lens, lenses: lenses(), worst: topOf(wearing, 2), sway: sway ? sway.hz : null,
    notReady: half ? leftBankOpen() : blocked, canOpen: !blocked && C.passedAll(level, j), runs: j.runs, runsLeft: runsLeft(),
    canUndo: undo.length > 0, canRedo: redo.length > 0,
    drawing: from !== null,
    hint: !d.pieces.length && !from ? 'Drag from joint to joint to draw. Right click takes a piece away.' : null,
    tip: tip(), player: mode === 'banks' ? bank : mode === 'customer' ? who : null, handOver: half ? 'Pass to the right bank' : null, canHandBack: mode === 'banks' && bank === 1, canSubmit: mode === 'customer',
  };
}
let tipKey = '', tipEdit: Edit | null = null;
/** What the line being pulled would do, worked out once for each place it points to. */
function preview(): Edit | null {
  if (!from || !point || same(from, point)) return null;
  const k = `${tool}|${selected}|${ptKey(from)}|${ptKey(point)}|${mirroring()}|${undo.length}|${job!.sheet}`;
  if (k !== tipKey) { tipKey = k; tipEdit = tool === 'move' ? moved(from, point) : drawn(from, point); }
  return tipEdit;
}
function tip(): BuildView['tip'] {
  if (!pointer.inside) return null;
  if (from && point) {
    const e = preview(); if (!e) return null; const at = stage.atPoint(point);
    if (!e.design) return { text: e.why, ...at, bad: true };
    const more = clay(e.design) - clay(design()), run = Math.hypot(point[0] - from[0], point[1] - from[1]);
    return { text: `${tool === 'move' ? '' : `${num(run)} m, `}${more >= 0 ? '+' : '−'}${Math.abs(more).toFixed(1)} t`, ...at, bad: false };
  }
  const p = pieceOf(piece); if (!p) return null;
  const s = wearing?.get(piece!), at = { x: pointer.x, y: pointer.y };
  return { text: `${nameOf(piece!)}${p.kind === 'spring' ? '' : `. ${num(lengthOf(p))} m`}, ${pieceMass(p).toFixed(1)} t${s ? `. ${Math.round(s.use * 100)}% used, ${howWord(s)}` : ''}`, ...at, bad: false };
}
let smoothWorst = 0;
function testView(): TestView {
  const t = trial!; let w: { name: string; use: number } | null = null, best = 0;
  for (const p of t.model.pieces) if (!p.gone && p.crackle > best) { best = p.crackle; w = { name: nameOf(p.id), use: p.crackle }; }
  const f = t.first;
  const holding = t.poles.flatMap((p, k) => { const at = p.id ? stage.heldPoint(k) : null; return at ? [{ text: `Holding ${Math.round(p.force)} kN`, ...at }] : []; });
  const fresh = !save.stamps.potters && mode === 'solo' && job!.runs === 0 && !t.usedPole && t.phase !== 'done';
  return {
    kind: t.kind, name: TEST_NAME[t.kind], gorge: level.name, status: t.failed ? 'The bridge is down' : STATUS[t.kind](t),
    progress: t.progress, holdFor: t.kind === 'festival' ? t.duration - t.clock : null,
    band: t.band.length && sway ? { band: level.bandHz, sway: sway.hz } : null,
    ledge: level.ledge ? { now: t.ledgeUse * level.ledge, max: level.ledge } : null,
    canShout: t.band.length > 0 && !t.shouted && t.phase === 'load', holding, worst: w, fast, paused, poles: mode === 'banks' ? 2 : 1,
    hint: fresh ? 'You are in the boat. Hold the mouse button to prop the bridge with your pole.' : null,
    failed: t.failed && f ? { first: nameOf(f.id), how: brokeWord(f.id, f.how, f.force) } : null,
  };
}
function view(): UIState {
  const s = save, last = s.last && s.jobs[s.last] ? levelById(s.last) : undefined;
  return {
    screen, mode, settings: s.settings,
    gorges: LEVELS.map((l) => ({ id: l.id, name: l.name, rule: l.rule, span: l.span, tests: l.tests, stamps: s.stamps[l.id] ?? NONE, lightest: s.lightest[l.id] ?? null })),
    hasSave: !!last, saveLabel: last?.name ?? null,
    dailyLabel: dailyText(), dailyBest: s.daily[today()] ?? null,
    build: screen === 'build' && job ? buildView() : null, test: screen === 'test' && trial && job ? testView() : null,
    result, festival, handover, order, customer, toast: toast ?? (s.settings.captions && performance.now() < captionUntil ? caption : null),
  };
}
let dailyCache = ['', ''];
function dailyText(): string { const k = today(); if (dailyCache[0] !== k) { const l = dailyLevel(k); dailyCache = [k, `${l.span} m. ${l.rule} ${cap(l.tests.map((o) => TEST_NAME[o].toLowerCase()).join(' and '))}.`]; } return dailyCache[1]; }

// ---------------------------------------------------------------- input
const canvas = stage.renderer.domElement;
addEventListener('pointerdown', () => audio.unlock(), { capture: true });
addEventListener('keydown', () => audio.unlock(), { capture: true });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  pointer.x = e.clientX; pointer.y = e.clientY; pointer.moved = 0; canvas.setPointerCapture(e.pointerId);
  if (screen === 'test' && !paused) { if (e.button === 0) { pointer.down = true; pointer.used = true; } else pointer.dragging = 'turn'; return; }
  if (screen !== 'build' || !job) return;
  track();
  if (e.button === 2) { if (from) from = null; else if (piece) takeAway(piece); else pointer.dragging = 'turn'; return; }
  if (e.button === 1) { pointer.dragging = 'pan'; e.preventDefault(); return; }
  if (tool === 'erase') { if (piece) { pointer.down = true; takeAway(piece); } else pointer.dragging = 'pan'; return; }
  if (tool === 'thick') { if (piece) { pointer.down = true; thickTo = !pieceOf(piece)!.thick; thicken(piece, true); } else pointer.dragging = 'pan'; return; }
  if (tool === 'move') { if (jointHere(point)) { from = point; pointer.down = true; } else pointer.dragging = 'pan'; return; }
  if (!point) { pointer.dragging = 'pan'; return; }
  if (selected === 'spring') { apply(drawn(point, point), 'place', point[0]); return; }
  // a second click ends a line that was started with a click
  if (from) { finishLine(); return; }
  from = point; pointer.down = true;
});
canvas.addEventListener('pointermove', (e) => {
  const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y; pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true; pointer.moved += Math.abs(dx) + Math.abs(dy);
  const o = stage.orbit;
  if (pointer.dragging === 'turn' && (screen === 'build' || (screen === 'test' && !(e.buttons & 1)))) { o.yaw = Math.max(-0.7, Math.min(0.7, o.yaw - dx * 0.004)); o.pitch = Math.max(-0.2, Math.min(0.6, o.pitch + dy * 0.003)); return; }
  if (pointer.dragging === 'pan') { const k = 0.034 * o.zoom * 720 / innerHeight; slide(-dx * k, dy * k); return; }
  // a second mouse button sends no pointerdown of its own
  if (screen === 'test') { pointer.used = true; if (!paused) pointer.down = (e.buttons & 1) === 1; }
  if (screen === 'build' && job) { track(); if (pointer.down && piece) { if (tool === 'erase') takeAway(piece); else if (tool === 'thick') thicken(piece, false); } }
});
function slide(x: number, y: number): void { const o = stage.orbit; o.x = Math.max(-level.span / 2, Math.min(level.span / 2, o.x + x)); o.y = Math.max(-6, Math.min(10, o.y + y)); }
const lift = () => {
  const was = pointer.down; pointer.down = false; pointer.dragging = null;
  if (!was || screen !== 'build' || !from) return;
  // letting go where you pressed leaves the line hanging, to be ended with a second click
  if (point && !same(from, point)) finishLine(); else if (tool === 'move') from = null;
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', () => { from = null; lift(); });
canvas.addEventListener('pointerleave', () => { pointer.inside = false; if (screen === 'build' && !pointer.down) piece = null; });
canvas.addEventListener('wheel', (e) => { if (screen === 'build' || screen === 'test') stage.orbit.zoom = Math.max(0.4, Math.min(1.4, stage.orbit.zoom * Math.exp(e.deltaY * 0.0008))); }, { passive: true });
addEventListener('blur', () => { keys.clear(); from = null; lift(); if (screen === 'test' && trial?.phase === 'load' && !trial.failed) { paused = true; audio.strain(0, 0); } });
function track(): void {
  if (!job) return;
  point = tool === 'draw' || tool === 'move' ? stage.pickPoint(pointer.x, pointer.y) : null;
  if (tool === 'draw' && selected === 'spring' && point && !anchorAt(level, point)) point = null;
  piece = from ? null : stage.pickPiece(pointer.x, pointer.y);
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
    const n = Number(e.key), tray = PIECES.filter((p) => level.stock[p] !== 0), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.code === 'KeyZ') { if (e.shiftKey) act.redo(); else act.undo(); }
    else if (ctrl && e.code === 'KeyY') act.redo();
    else if (ctrl) return;
    else if (n >= 1 && n <= tray.length) { act.select(tray[n - 1]); audio.play('click'); }
    else if (e.code === 'KeyD') act.tool('draw');
    else if (e.code === 'KeyX') act.tool(tool === 'erase' ? 'draw' : 'erase');
    else if (e.code === 'KeyV') act.tool(tool === 'move' ? 'draw' : 'move');
    else if (e.code === 'KeyT') act.tool(tool === 'thick' ? 'draw' : 'thick');
    else if (e.code === 'KeyM') act.toggleMirror();
    else if (e.code === 'KeyL') { const all = lenses(); act.lens(all[(all.indexOf(lens) + 1) % all.length]); }
    else if (e.code === 'KeyR') resetView();
    else if (e.code.startsWith('Arrow')) { const s = 1.5; slide(e.code === 'ArrowLeft' ? -s : e.code === 'ArrowRight' ? s : 0, e.code === 'ArrowUp' ? s : e.code === 'ArrowDown' ? -s : 0); }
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
  if (screen === 'build' && job) {
    const e = preview(), start = from ?? (tool === 'move' && !jointHere(point) ? null : point);
    stage.board.show(from, start && point, tool === 'move' ? null : selected, !e || !!e.design);
    stage.crane(tool === 'draw' ? point : null, selected);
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
interface Probe { act: UIActions; tick(dt: number): void; stop(): void; state(): UIState; load(text: string): void; at(p: Pt): { x: number; y: number }; poles(p: PoleInput[]): void; stage: Theatre; trial(): Trial | null; levels: typeof LEVELS; tests: typeof TESTS }
declare global { interface Window { game?: Probe } }
if (new URLSearchParams(location.search).has('probe')) {
  window.game = {
    act, tick, state: view, stage, trial: () => trial, levels: LEVELS, tests: TESTS,
    stop: () => stage.renderer.setAnimationLoop(null),
    load: (text) => edit(parse(level, text)),
    at: (p) => stage.atPoint(p),
    poles: (p) => { trial?.step(p); },
  };
}
stage.renderer.setAnimationLoop(loop);
