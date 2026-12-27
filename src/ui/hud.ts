import type { Lens, TestView, UIActions, UIState } from '../contracts.ts';
import { PIECES, TESTS } from '../sim/types.ts';
import { attr, button, css, fill, flag, h, isOff, label, maybe, num, off, plural, show, svg, text } from './dom.ts';
import { ICON, PIECE_ICON, TEST_ICON } from './icons.ts';
import { PIECE_NAME, TEST_NAME } from './words.ts';

export interface Part { el: HTMLElement; update(s: UIState): void; enter?(s: UIState): void }
export interface Ctx {
  /** whether the last input was the keyboard: only then is focus moved for the player */
  keys: { readonly used: boolean };
  act: UIActions; host: HTMLElement; sound(n: 'deny' | 'stamp' | 'click'): void; openSide(screen: 'settings' | 'howto'): void }

export const heat = (use: number): string => (use >= 0.8 ? 'hot' : use >= 0.45 ? 'warm' : 'cool');
export const percent = (use: number): string => `${Math.round(use * 100)}%`;

function clayCard() {
  const title = h('h2'), bar = h('i'), notch = h('b.notch'), note = h('p.note');
  const el = h('section.card.clay', null, h('p.small', null, 'Clay'), title, h('div.track', null, bar, notch), note);
  return {
    el,
    set(clay: number, max: number, light: number) {
      text(title, `${num(clay)} of ${num(max)} t`); fill(bar, max ? clay / max : 0);
      css(notch, '--at', (max ? Math.min(1, light / max) : 0).toFixed(3)); text(note, `Light mark ${num(light)} t`);
    },
  };
}

/** The pieces that work hardest, worst first. */
export function strainRows(n: number) {
  const rows = Array.from({ length: n }, () => {
    const name = h('b'), use = h('span.use'), how = h('span.how'), bar = h('i');
    return { name, use, how, bar, el: h('li', null, name, use, how, h('div.track.slim', null, bar)) };
  });
  const el = h('ul.strain', null, ...rows.map((r) => r.el));
  return {
    el,
    set(list: { name: string; how: string; use: number }[]) {
      rows.forEach((r, i) => {
        const v = list[i]; show(r.el, !!v); if (!v) return;
        text(r.name, v.name); text(r.use, percent(v.use)); text(r.how, v.how); fill(r.bar, v.use); attr(r.el, 'data-heat', heat(v.use));
      });
    },
  };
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
  const clay = clayCard(), tip = tag(host, 'tip', true);
  const who = h('p.small'), title = h('h1'), brief = h('p.small'), client = h('section.card.day.client', null, who, title, brief);

  // strains
  const LENSES: Lens[] = ['rest', ...TESTS, 'festival'];
  const lens = LENSES.map((k) => {
    const name = k === 'rest' ? 'At rest' : TEST_NAME[k], b = button('tool', k === 'rest' ? name : null, k === 'rest' ? null : TEST_ICON[k], () => act.lens(k), name);
    return { k, name, b };
  });
  const rows = strainRows(2), sway = h('p.sway'), none = h('p.none', null, 'Strains show once the road is whole and everything is fixed to the ground.'), lensName = h('span');
  const strain = h('section.card.strains', null, h('header', null, h('p.small', null, 'Strain, ', lensName), h('div.lenses', { role: 'group', 'aria-label': 'Which strains to show' }, ...lens.map((x) => x.b))), rows.el, none, sway);

  // tray
  const tray = PIECES.map((kind) => {
    const note = h('span.count'), b = h('button.card.piece', null, h('kbd', { 'aria-hidden': 'true' }, ''), svg(PIECE_ICON[kind]), h('span.name', null, PIECE_NAME[kind]), note);
    b.addEventListener('click', () => act.select(kind));
    return { kind, b, note, key: b.querySelector('kbd')! };
  });

  // tools
  const tools = ([['draw', 'Draw', 'D'], ['move', 'Move', 'V'], ['erase', 'Erase', 'X'], ['thick', 'Thick', 'T']] as const).map(([t, name, key]) => {
    const b = button('tool', name, ICON[t], () => act.tool(t)); b.title = `${name} (${key})`; return { t, b };
  });
  const mirror = button('tool', 'Mirror', ICON.mirror, () => act.toggleMirror()); mirror.title = 'Draw both sides at once (M)';
  const undo = button('tool', null, ICON.undo, () => act.undo(), 'Undo'), redo = button('tool', null, ICON.redo, () => act.redo(), 'Redo');
  const sheets = ['A', 'B', 'C'].map((n, i) => ({ i, b: button('tool sheetno', n, null, () => act.sheet(i)) }));
  sheets.forEach((x, i) => { x.b.title = `Drawing ${'ABC'[i]}`; x.b.setAttribute('aria-label', `Drawing ${'ABC'[i]}`); });

  // menu
  const item = (t: string, run: () => void, ask?: () => string | null) => {
    let armed = false;
    const b = button('row', t, null, () => {
      const sure = ask?.();
      if (sure && !armed) { armed = true; label(b).textContent = sure; b.classList.add('sure'); return; }
      toggle(false); run();
    });
    return { b, reset() { armed = false; label(b).textContent = t; b.classList.remove('sure'); } };
  };
  let mode: UIState['mode'] = 'solo';
  const back = item('Back to the left bank', () => act.handBack());
  const items = [
    back, item('Handbook', () => openSide('howto')), item('Settings', () => openSide('settings')),
    item('Clear this drawing', () => act.clearAll()),
    item('Leave for the map', () => act.quitToMap(), () => (mode === 'solo' ? null : 'Only solo drawings are kept. Press again')),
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

  // tests
  const tests = TESTS.map((k) => {
    const load = h('span.load'), state = h('span.sr'), b = h('button.card.run', null, svg(TEST_ICON[k]), h('span.name', null, TEST_NAME[k]), load, svg(ICON.check, 'tick yes'), svg(ICON.cross, 'tick no'), state);
    b.addEventListener('click', () => { if (isOff(b)) sound('deny'); else act.test(k); });
    return { k, b, load, state };
  });
  const need = h('p.tag.need', { id: 'ba-need' }), runs = h('p.runs');
  const open = button('btn red big', 'Open the bridge', null, () => act.openBridge()), over = button('btn blue', '', null, () => act.handOver()), submit = button('btn small', 'Hand it over as it is', null, () => act.submit());
  for (const b of [open, over]) b.addEventListener('click', () => { if (isOff(b)) sound('deny'); });
  const hint = h('div.tag.tutor', { role: 'status' });

  const root = h('div.hud.build', null,
    h('div.tl', null, client),
    h('div.tr', null, h('div.pair', null, menu, clay.el), pop),
    h('div.bl', null, strain,
      h('div.seg', { role: 'group', 'aria-label': 'Tools' }, ...tools.map((x) => x.b), mirror),
      h('div.pair', null, h('div.seg.icons', null, undo, redo), h('div.seg', { role: 'group', 'aria-label': 'Drawings' }, ...sheets.map((x) => x.b)))),
    h('div.bc', null, hint, h('div.tray', { role: 'group', 'aria-label': 'Pieces' }, ...tray.map((x) => x.b))),
    h('div.br', null, need, runs, h('div.runs-list', { role: 'group', 'aria-label': 'Tests' }, ...tests.map((x) => x.b)), over, submit, open),
    tip.el);

  // the drawing goes on behind the cards, so a card fades when someone wants to work there
  addEventListener('pointermove', (e) => {
    if (root.hidden) return;
    for (const c of [client, clay.el]) { const r = c.getBoundingClientRect(); flag(c, 'faint', e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom); }
  });
  return {
    el: root,
    enter() { toggle(false); },
    update(s) {
      const v = s.build; if (!v) return;
      mode = s.mode; show(back.b, v.canHandBack);
      maybe(who, v.player === null ? null : `Player ${v.player ? 'two' : 'one'}${s.mode === 'banks' ? `, the ${v.player ? 'right' : 'left'} bank` : ''}`);
      text(title, v.gorge); text(brief, v.brief); flag(client, 'two', v.player === 1);
      clay.set(v.clay, v.clayMax, v.light);

      show(rows.el, v.worst.length > 0); rows.set(v.worst); show(none, !v.worst.length);
      for (const x of lens) { show(x.b, v.lenses.includes(x.k) && v.lenses.length > 1); attr(x.b, 'aria-pressed', String(v.lens === x.k)); }
      text(lensName, v.lens === 'rest' ? 'at rest' : `worst of the ${TEST_NAME[v.lens].toLowerCase()}`);
      maybe(sway, v.sway === null ? null : v.sway >= 9 ? 'Sways faster than 9 Hz' : `Sways at ${v.sway.toFixed(1)} Hz`);

      for (const t of tray) {
        const at = v.tray.findIndex((x) => x.kind === t.kind), it = v.tray[at];
        show(t.b, !!it); if (!it) continue;
        text(t.key, String(at + 1)); text(t.note, it.left === null ? it.spec : `${it.left} left`);
        attr(t.b, 'aria-pressed', String(v.selected === t.kind && v.tool === 'draw'));
      }
      for (const t of tools) attr(t.b, 'aria-pressed', String(v.tool === t.t));
      attr(mirror, 'aria-pressed', String(v.mirror)); off(mirror, !v.canMirror);
      off(undo, !v.canUndo); off(redo, !v.canRedo);
      for (const x of sheets) { attr(x.b, 'aria-pressed', String(v.sheet === x.i)); flag(x.b, 'full', v.sheets[x.i]); }

      const half = v.handOver !== null, stop = v.notReady !== null;
      for (const t of tests) {
        const it = v.tests.find((x) => x.kind === t.k); show(t.b, !!it && !half); if (!it) continue;
        text(t.load, it.load); attr(t.b, 'data-state', it.state); text(t.state, it.state === 'new' ? '' : `, ${it.state}`);
        off(t.b, stop || v.runsLeft === 0);
      }
      maybe(runs, half || v.runsLeft === null ? null : `${plural(v.runsLeft, 'test run')} left`);
      maybe(need, v.notReady);
      show(open, !half); off(open, !v.canOpen);
      show(over, half); if (v.handOver) text(label(over), v.handOver); off(over, stop);
      show(submit, v.canSubmit && !v.canOpen);
      flag(root, 'drawing', v.drawing); maybe(hint, v.hint);
      tip.set(v.tip?.text ?? null, v.tip?.x ?? 0, v.tip?.y ?? 0); flag(tip.el, 'bad', !!v.tip?.bad);
    },
  };
}

// ---------------------------------------------------------------- test
export function testHud({ act, host, openSide, keys }: Ctx): Part {
  const small = h('p.small'), title = h('h1'), line = h('p.small'), bar = h('i'), track = h('div.track.slim', null, bar), day = h('section.card.day', null, small, title, line, track);
  const beat = h('b'), own = h('b'), band = h('section.card.gauge', null, h('p', null, 'Band ', beat), h('p', null, 'Bridge ', own));
  const push = h('b'), pushBar = h('i'), ledge = h('section.card.gauge', null, h('p', null, 'Right cliff ', push), h('div.track.slim', null, pushBar));
  const first = h('h2'), why = h('p.small');
  const broke = h('section.card.broke', { role: 'status' }, h('p.small', null, 'First to go'), first, why);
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
    button('btn', 'Settings', null, () => openSide('settings')), button('btn', 'Handbook', null, () => openSide('howto')),
    button('btn', 'Leave for the map', null, () => act.quitToMap())));
  let wasPaused = false;

  const hud = h('div.layer', null,
    h('div.tl', null, day),
    h('div.tr', null, h('div.pair', null, fast, pause, broke)),
    h('div.bl', null, worst, ledge, band),
    h('div.bc', null, tutorial),
    h('div.br', null, shout, hold), ...tags.map((t) => t.el));
  const root = h('div.hud.test', null, hud, menu);
  return {
    el: root,
    enter() { wasPaused = false; },
    update(s) {
      const v: TestView | null = s.test; if (!v) return;
      const f = v.failed;
      text(small, v.gorge); text(title, f ? 'It broke' : v.name); text(line, v.status);
      flag(day, 'bad', !!f); show(track, !f); fill(bar, v.progress);
      show(broke, !!f); if (f) { text(first, f.first); text(why, f.how); }

      show(worst, !!v.worst && !f);
      if (v.worst) {
        const u = v.worst.use;
        text(worstName, v.worst.name); text(worstWord, ` ${percent(u)}`); fill(worstBar, u);
        attr(worst, 'data-heat', heat(u));
      }
      show(band, !!v.band && !f);
      if (v.band) { text(beat, `${v.band.band.toFixed(1)} Hz`); text(own, v.band.sway >= 9 ? 'over 9 Hz' : `${v.band.sway.toFixed(1)} Hz`); }
      show(ledge, !!v.ledge && !f);
      if (v.ledge) { const n = v.ledge.now / v.ledge.max; text(push, `${Math.round(v.ledge.now)} of ${v.ledge.max} kN`); fill(pushBar, n); attr(ledge, 'data-heat', heat(n)); }
      show(shout, v.canShout && !f);
      show(hold, v.holdFor !== null && !f);
      if (v.holdFor !== null) text(holdText, plural(Math.max(0, Math.ceil(v.holdFor)), 'second'));
      maybe(tutorial, f ? null : v.hint ?? (v.poles === 2 && v.progress < 0.12 ? 'Player two: arrow keys, and Enter to push' : null));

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
