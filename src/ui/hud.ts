import type { BuildView, TestView, UIActions, UIState } from '../contracts.ts';
import type { FrameShape, PieceKind } from '../sim/types.ts';
import { PIECES, TESTS } from '../sim/types.ts';
import { attr, button, css, fill, flag, h, isOff, label, maybe, num, off, plural, show, svg, text } from './dom.ts';
import { ICON, PIECE_ICON, SHAPE_ICON, TEST_ICON } from './icons.ts';
import { PIECE_NAME, TEST_NAME, strainWord } from './words.ts';

export interface Part { el: HTMLElement; update(s: UIState): void; enter?(s: UIState): void }
export interface Ctx {
  /** whether the last input was the keyboard: only then is focus moved for the player */
  keys: { readonly used: boolean };
  act: UIActions; host: HTMLElement; sound(n: 'deny' | 'stamp' | 'click'): void; openSide(screen: 'settings' | 'howto'): void }

function dayCard() {
  const small = h('p.small'), title = h('h1'), line = h('p.small'), bar = h('i'), track = h('div.track.slim', null, bar);
  const el = h('section.card.day', null, small, title, line, track);
  return { el, small, title, line, bar, track };
}
function clayCard() {
  const title = h('h2'), bar = h('i'), notch = h('b.notch'), note = h('p.note');
  const el = h('section.card.clay', null, h('p.small', null, 'Clay used'), title, h('div.track', null, bar, notch), note);
  return {
    el,
    set(clay: number, max: number, light: number | null) {
      text(title, `${num(clay)} of ${num(max)} t`);
      fill(bar, max ? clay / max : 0);
      flag(el, 'over', clay > max + 1e-6);
      show(notch, light !== null); show(note, light !== null);
      if (light !== null) {
        css(notch, '--at', (max ? Math.min(1, light / max) : 0).toFixed(3));
        text(note, clay > light + 1e-6 ? `Past the light mark, ${num(light)} t` : `Light mark at ${num(light)} t`);
      }
    },
  };
}
function bandCard(cls: string) {
  const a = h('i'), b = h('i'), verdict = h('p.verdict');
  const el = h(`section`, null, h('p.small', null, 'Band'), h('div.track.red', null, a), h('p.small', null, 'Bridge sway'), h('div.track', null, b), verdict);
  el.className = `card band ${cls}`;
  return { el, set(x: number, y: number, v: string) { fill(a, x); fill(b, y); text(verdict, v); } };
}
/** Both values may be steps per second or already 0..1; the band then sits at two thirds, as in the concept. */
export function tempo(band: number, sway: number): [number, number] {
  return Math.max(band, sway) <= 1 ? [band, sway] : [0.66, band > 0 ? (sway / band) * 0.66 : 1];
}

/** A blue tag pinned to a point in the scene, kept inside the window. */
function tag(host: HTMLElement, cls: string, above: boolean) {
  const el = h('div', null); el.className = `tag pin ${cls}`;
  let w = 0, ht = 0, last = '', width = 0;
  return {
    el,
    get w() { return w; },
    set(t: string | null, x: number, y: number, left = false) {
      show(el, t !== null);
      if (t === null) return;
      text(el, t);
      if (t !== last || width !== host.clientWidth) { last = t; width = host.clientWidth; w = el.offsetWidth; ht = el.offsetHeight; }
      const W = host.clientWidth, H = host.clientHeight, gap = 16;
      const up = above ? y - ht - gap > 6 : y + ht + gap > H - 6;
      const want = x - w * (left ? 0.88 : above ? 0.5 : 0.12);
      const px = Math.max(8, Math.min(W - w - 8, want)), py = up ? y - ht - gap : y + gap;
      flag(el, 'down', up);
      css(el, 'transform', `translate(${Math.round(px)}px,${Math.round(Math.max(6, py))}px)`);
      css(el, '--px', `${Math.round(Math.max(14, Math.min(w - 14, x - px)))}px`);
    },
  };
}

// ---------------------------------------------------------------- build
export function buildHud({ act, host, sound, openSide }: Ctx): Part {
  const day = dayCard(), clay = clayCard(), sway = bandCard('compact'), tip = tag(host, 'tip', true);
  show(day.track, false);

  const badges = TESTS.map((k) => {
    const state = h('span.sr'), el = h('li', { title: TEST_NAME[k] }, svg(TEST_ICON[k]), svg(ICON.check, 'tick'), h('span.sr', null, TEST_NAME[k]), state);
    return { k, el, state };
  });
  const adviceHead = h('b'), adviceText = h('span');
  const notes = h('section.card.notes', null, h('ul.badges', { 'aria-label': 'The six tests' }, ...badges.map((b) => b.el)), h('p.advice', null, adviceHead, adviceText));

  // tray
  let cur: BuildView | null = null;
  const why = h('div.tag.why', { role: 'tooltip', id: 'ba-why' });
  show(why, false);
  let whyFor: PieceKind | null = null;
  const tray = PIECES.map((kind, i) => {
    const left = h('span.count'), b = h('button.card.piece', { 'aria-describedby': 'ba-why' },
      h('kbd', { 'aria-hidden': 'true' }, ''), svg(PIECE_ICON[kind]), h('span.name', null, PIECE_NAME[kind]), left);
    b.addEventListener('click', () => { if (isOff(b)) sound('deny'); else act.select(cur?.selected === kind ? null : kind); });
    const on = () => { whyFor = kind; paintWhy(); }, offWhy = () => { if (whyFor === kind) { whyFor = null; paintWhy(); } };
    b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', offWhy);
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) on(); }); b.addEventListener('blur', offWhy);
    return { kind, b, left, key: b.querySelector('kbd')! };
  });
  const paintWhy = () => {
    const item = whyFor && cur?.tray.find((t) => t.kind === whyFor);
    maybe(why, item ? item.why : null);
    if (whyFor && cur) { css(why, '--col', String(cur.tray.findIndex((t) => t.kind === whyFor))); css(why, '--cols', String(cur.tray.length)); }
  };

  // tools
  const tools = (['place', 'remove', 'thick'] as const).map((t) =>
    ({ t, b: button('tool', { place: 'Place', remove: 'Remove', thick: 'Thicker' }[t], ICON[t], () => act.tool(t)) }));
  const undo = button('tool', null, ICON.undo, () => act.undo(), 'Undo'), redo = button('tool', null, ICON.redo, () => act.redo(), 'Redo');
  const shapes = (['low', 'tall'] as FrameShape[]).map((k) => ({ k, b: button('tool', k === 'low' ? 'Low arch' : 'Tall arch', SHAPE_ICON[k], () => act.setShape(k)) }));
  const shapeRow = h('div.seg', { role: 'group', 'aria-label': 'Shape of the frame' }, ...shapes.map((x) => x.b));
  const putBack = button('btn amber small', '', ICON.place, () => act.putBack());

  // menu
  const item = (t: string, run: () => void, ask?: string | (() => string | null)) => {
    let armed = false;
    const b = button('row', t, null, () => {
      const sure = typeof ask === 'function' ? ask() : ask;
      if (sure && !armed) { armed = true; label(b).textContent = sure; b.classList.add('sure'); return; }
      toggle(false); run();
    });
    return { b, reset() { armed = false; label(b).textContent = t; b.classList.remove('sure'); } };
  };
  let mode: UIState['mode'] = 'solo';
  const back = item('Back to the left bank', () => act.handBack());
  const items = [
    back,
    item('How to play', () => openSide('howto')), item('Settings', () => openSide('settings')),
    item('Clear every piece', () => act.clearAll(), 'Clear every piece? Press again'),
    item('Start this gorge again', () => act.retryGorge(), () => (mode === 'customer' ? 'Restart the whole match? Press again' : 'Lose this bridge? Press again')),
    item('Leave for the map', () => act.quitToMap(), () => (mode === 'solo' ? null : 'Only solo bridges are kept. Press again')),
  ];
  const pop = h('div.card.pop', { id: 'ba-pop' }, ...items.map((i) => i.b));
  const menu = button('round', null, ICON.menu, () => toggle(pop.hidden === true), 'Menu');
  menu.setAttribute('aria-controls', 'ba-pop');
  const toggle = (open: boolean) => {
    items.forEach((i) => i.reset());
    show(pop, open); attr(menu, 'aria-expanded', String(open));
    if (open && menu.matches(':focus-visible')) items[0].b.focus();
  };
  toggle(false);
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || root.hidden) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (pop.hidden) { toggle(true); return; }
    const had = pop.contains(document.activeElement); toggle(false); if (had) menu.focus();
  }, true);
  addEventListener('pointerdown', (e) => {
    if (!pop.hidden && e.target instanceof Node && !pop.contains(e.target) && !menu.contains(e.target)) toggle(false);
  }, true);

  const tutorial = h('div.tag.tutor', { role: 'status' });
  const need = h('p.tag.need', { id: 'ba-need' });
  const go = button('btn red big', '', null, () => act.startTest());
  go.setAttribute('aria-describedby', 'ba-need');
  go.addEventListener('click', () => { if (isOff(go)) sound('deny'); });

  const root = h('div.hud.build', null,
    h('div.tl.row', null, day.el, notes),
    h('div.tr', null, h('div.pair', null, menu, clay.el), pop),
    h('div.bl', null, shapeRow, h('div.seg', { role: 'group', 'aria-label': 'Tools' }, ...tools.map((x) => x.b)), h('div.seg.icons', null, undo, redo)),
    h('div.bc', null, tutorial, h('div.tray', { role: 'group', 'aria-label': 'Pieces' }, ...tray.map((x) => x.b), why)),
    h('div.br', null, sway.el, putBack, need, go),
    tip.el);

  return {
    el: root,
    enter() { toggle(false); whyFor = null; },
    update(s) {
      const v = s.build; if (!v) return;
      cur = v; mode = s.mode; show(back.b, v.canHandBack);
      const again = v.title === 'Rebuild';
      const who = v.player === null ? '' : ` · player ${v.player ? 'two' : 'one'}`;
      text(day.small, `${again ? 'Night' : 'Day'} ${v.day} of ${v.days}${who}`);
      text(day.title, v.title); text(day.line, `Tomorrow: ${v.tomorrowName}`);
      flag(day.el, 'two', v.player === 1);
      clay.set(v.clay, v.clayMax, v.light);

      for (const b of badges) {
        const st = v.tomorrow === b.k ? 'tomorrow' : v.passed.includes(b.k) ? 'passed' : 'waiting';
        show(b.el, st !== 'waiting' || v.waiting.includes(b.k)); // the daily gap has only two tests
        attr(b.el, 'data-state', st); text(b.state, `, ${st}`);
        attr(b.el, 'title', `${TEST_NAME[b.k]}, ${st}`);
      }
      text(adviceHead, v.advice ? 'Yesterday: ' : ''); text(adviceText, v.advice ?? v.tomorrowHint);

      for (const t of tray) {
        const at = v.tray.findIndex((x) => x.kind === t.kind), it = v.tray[at];
        show(t.b, !!it);
        if (!it) continue;
        text(t.key, String(at + 1));
        text(t.left, it.left > 0 ? `${it.left} left` : 'None left');
        attr(t.b, 'title', null);
        const sel = v.selected === t.kind;
        attr(t.b, 'aria-pressed', String(sel)); off(t.b, it.left <= 0 && !sel);
      }
      paintWhy();
      for (const t of tools) attr(t.b, 'aria-pressed', String(v.tool === t.t));
      off(undo, !v.canUndo); off(redo, !v.canRedo);
      show(shapeRow, v.hasFrame);
      for (const x of shapes) attr(x.b, 'aria-pressed', String(v.shape === x.k));
      show(putBack, v.missing > 0);
      if (v.missing > 0) text(label(putBack), `Put back ${plural(v.missing, 'broken piece')}`);
      show(sway.el, !!v.sway);
      if (v.sway) { sway.set(...tempo(v.sway.beat, v.sway.hz), v.sway.verdict); flag(sway.el, 'bad', v.sway.closeness > 0.6); }

      maybe(tutorial, v.tutorial);
      maybe(need, v.notReady);
      text(label(go), v.goLabel ?? (v.hasFrame ? 'Take the frame away' : 'Open the bridge'));
      off(go, v.notReady !== null);
      tip.set(v.tip?.text ?? null, v.tip?.x ?? 0, v.tip?.y ?? 0);
      flag(tip.el, 'bad', !!v.tip?.bad);
    },
  };
}

// ---------------------------------------------------------------- test
export function testHud({ act, host, openSide, keys }: Ctx): Part {
  const day = dayCard(), clay = clayCard(), band = bandCard('');
  const first = h('h2'), why = h('p.small');
  const broke = h('section.card.broke', { role: 'status' }, h('p.small', null, 'First to break'), first, why);
  const worstName = h('b'), worstWord = h('span'), worstBar = h('i');
  const worst = h('section.card.worst', null, h('p.note', null, worstName, worstWord), h('div.track.slim', null, worstBar));
  const fast = button('round', null, ICON.fast, () => act.toggleFast(), 'Go faster (F)');
  const pause = button('round', null, ICON.pause, () => act.togglePause(), 'Pause (Esc)');
  const shout = button('btn red', 'Break step!', ICON.shout, () => act.shout());
  shout.append(h('kbd', { 'aria-hidden': 'true' }, 'B'));
  const holdText = h('h2'), hold = h('section.card.hold', null, h('p.small', null, 'Hold for'), holdText);
  const tutorial = h('div.tag.tutor', { role: 'status' });
  const tags = [tag(host, 'held', false), tag(host, 'held', false)];

  const resume = button('btn blue', 'Carry on', null, () => act.togglePause());
  const menu = h('div.scrim', null, h('section.card.sheet.small', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' },
    h('h1', null, 'Paused'), resume,
    button('btn', 'Settings', null, () => openSide('settings')), button('btn', 'How to play', null, () => openSide('howto')),
    button('btn', 'Leave for the map', null, () => act.quitToMap())));
  let wasPaused = false;

  const hud = h('div.layer', null,
    h('div.tl', null, day.el),
    h('div.tr', null, h('div.pair', null, fast, pause, clay.el, broke)),
    h('div.bl', null, worst, band.el),
    h('div.bc', null, tutorial),
    h('div.br', null, shout, hold), ...tags.map((t) => t.el));
  const root = h('div.hud.test', null, hud, menu);
  return {
    el: root,
    enter() { wasPaused = false; },
    update(s) {
      const v: TestView | null = s.test; if (!v) return;
      const f = v.failed;
      text(day.small, `Day ${v.day} of ${v.days}`);
      text(day.title, f ? 'It broke' : v.name); text(day.line, v.status);
      flag(day.el, 'bad', !!f);
      show(day.track, !f); fill(day.bar, v.progress);
      show(clay.el, !f); show(broke, !!f);
      if (f) { text(first, f.first); text(why, f.why); } else clay.set(v.clay, v.clayMax, null);

      show(worst, !!v.worst && !f);
      if (v.worst) {
        const u = v.worst.use;
        text(worstName, v.worst.name); text(worstWord, ` ${strainWord(u)}`); fill(worstBar, u);
        attr(worst, 'data-heat', u >= 0.8 ? 'hot' : u >= 0.45 ? 'warm' : 'cool');
      }
      show(band.el, !!v.band && !f);
      if (v.band) band.set(...tempo(v.band.band, v.band.sway), v.band.verdict);
      show(shout, v.canShout && !f);
      show(hold, v.holdFor !== null && !f);
      if (v.holdFor !== null) text(holdText, plural(Math.max(0, Math.ceil(v.holdFor)), 'second'));
      maybe(tutorial, f ? null : v.tutorial ?? (v.poles === 2 && v.progress < 0.12 ? 'Player two: arrow keys, and Enter to push' : null));

      const [a, b] = v.holding;
      const clash = !!a && !!b && Math.abs(a.x - b.x) < tags[0].w * 1.1 && Math.abs(a.y - b.y) < 60;
      tags[0].set(a?.text ?? null, a?.x ?? 0, a?.y ?? 0, clash && a.x <= b.x);
      tags[1].set(b?.text ?? null, b?.x ?? 0, b?.y ?? 0, clash && b.x < a.x);

      attr(fast, 'aria-pressed', String(v.fast)); show(fast, !f); show(pause, !f);
      show(menu, v.paused); attr(hud, 'inert', v.paused ? '' : null);
      if (v.paused && !wasPaused && keys.used) resume.focus();
      wasPaused = v.paused;
    },
  };
}
