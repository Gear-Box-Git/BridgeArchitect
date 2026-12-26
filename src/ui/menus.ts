import type { Mode, Settings, UIState } from '../contracts.ts';
import type { Ctx, Part } from './hud.ts';
import type { TestKind } from '../sim/types.ts';
import { PIECES, TESTS } from '../sim/types.ts';
import { attr, button, flag, h, maybe, num, off, show, svg, text } from './dom.ts';
import { CRACKLE, ICON, MARK, MOUSE, PIECE_ICON, TEST_ICON } from './icons.ts';
import { MODE_LINE, MODE_NAME, PIECE_BAD, PIECE_GOOD, PIECE_NAME, TEST_LINE, TEST_NAME } from './words.ts';

declare global { interface Window { desktop?: unknown } }

export type MenuCtx = Ctx & { back(): void; pickMode(m: Exclude<Mode, 'daily'>): void; mapMode(): Mode };

const head = (title: HTMLElement | string, back: () => void, ...more: Node[]) =>
  h('header.top', null, button('round', null, ICON.back, back, 'Back'), typeof title === 'string' ? h('h1', null, title) : title, ...more);

export function titleScreen({ act, openSide, pickMode }: MenuCtx): Part {
  const save = h('span.sub'), go = button('btn blue big', 'Continue', null, () => act.resume());
  go.append(save);
  const play = button('btn red big', 'Play', null, () => { pickMode('solo'); act.go('map'); });
  const best = h('span.best');
  const daily = h('span.line');
  const modes = (['solo', 'banks', 'customer', 'daily'] as Mode[]).map((m) => {
    const b = h('button.card.mode', null, svg(ICON[m]), h('span.name', null, MODE_NAME[m]), m === 'daily' ? daily : h('span.line', null, MODE_LINE[m]), m === 'daily' ? best : null);
    b.addEventListener('click', () => { if (m === 'daily') act.startDaily(); else { pickMode(m); act.go('map'); } });
    return b;
  });
  const quit = button('btn small', 'Quit', null, () => act.quitApp());
  const el = h('div.title', null,
    h('div.brand', null, h('section.card.day', null, h('h1', null, 'Bridge Architect'), h('p.small', null, 'Build one porcelain bridge. Then stand underneath it.')), h('div.acts', null, go, play)),
    h('nav.side', null, button('btn small', 'How to play', null, () => openSide('howto')), button('btn small', 'Settings', null, () => openSide('settings')), quit),
    h('div.modes', null, ...modes));
  return {
    el,
    update(s) {
      show(go, s.hasSave); maybe(save, s.saveLabel);
      flag(play, 'red', !s.hasSave);
      text(daily, s.dailyLabel || MODE_LINE.daily);
      maybe(best, s.dailyBest === null ? null : `Your best: ${num(s.dailyBest)} t`);
      show(quit, window.desktop !== undefined);
    },
  };
}

const STAMPS = ['stood', 'light', 'handsOff'] as const;
export const STAMP_NAME = { stood: 'Stood', light: 'Light', handsOff: 'Hands off' };

export function mapScreen({ act, pickMode, mapMode }: MenuCtx): Part {
  const list = h('ol.gorges');
  const modes = (['solo', 'banks', 'customer'] as const).map((m) => ({ m, b: button('tool', MODE_NAME[m], null, () => pickMode(m)) }));
  const line = h('p.lead');
  type Row = { b: HTMLButtonElement; name: HTMLElement; rule: HTMLElement; marks: HTMLElement[]; best: HTMLElement; id: string };
  const rows: Row[] = [];
  const row = (i: number): Row => {
    const name = h('span.name'), rule = h('span.line'), best = h('span.best');
    const marks = STAMPS.map((k) => h('span.mark', null, svg(MARK[k]), h('span', null, STAMP_NAME[k])));
    const b = h('button.card.gorge', null, h('span.no', { 'aria-hidden': 'true' }, String(i + 1)), name, rule, h('span.marks', null, ...marks), h('span.locked', null, svg(ICON.lock), h('span', null, 'Locked')), best);
    const r: Row = { b, name, rule, marks, best, id: '' };
    b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') act.startGorge(r.id, mapMode()); });
    list.append(h('li', null, b));
    return r;
  };
  const el = h('div.page', null, head('Choose a gorge', () => act.go('title'), h('div.seg', { role: 'group', 'aria-label': 'Way to play' }, ...modes.map((x) => x.b))), line, list);
  return {
    el,
    update(s) {
      const m = mapMode();
      for (const x of modes) attr(x.b, 'aria-pressed', String(x.m === m));
      text(line, MODE_LINE[m]);
      while (rows.length < s.gorges.length) rows.push(row(rows.length));
      s.gorges.forEach((g, i) => {
        const r = rows[i];
        r.id = g.id;
        text(r.name, g.name); text(r.rule, g.rule);
        flag(r.b, 'shut', !g.unlocked); off(r.b, !g.unlocked);
        STAMPS.forEach((k, j) => {
          flag(r.marks[j], 'got', g.stamps[k]);
          attr(r.marks[j], 'aria-label', `${STAMP_NAME[k]}: ${g.stamps[k] ? 'earned' : 'not yet'}`);
        });
        text(r.best, !g.unlocked ? `Finish ${s.gorges[i - 1]?.name ?? 'the one before'} first` : g.lightest === null ? 'No bridge yet' : `Lightest bridge: ${num(g.lightest)} t`);
      });
    },
  };
}

export function howtoScreen({ back }: MenuCtx): Part {
  const key = (...k: string[]) => h('span.keys', null, ...k.map((x) => h('kbd', null, x)));
  const ctl = (pic: Node, t: string) => h('li', null, pic, h('span', null, t));
  const pieces = h('ul.cells', null, ...PIECES.map((k) => h('li.cell', null, svg(PIECE_ICON[k]), h('h3', null, PIECE_NAME[k]),
    h('p', null, h('b.good', null, 'Good at '), PIECE_GOOD[k]), h('p', null, h('b.poor', null, 'Bad at '), PIECE_BAD[k]))));
  const tests = h('ul.cells', null, ...TESTS.map((k) => h('li.cell', null, svg(TEST_ICON[k]), h('h3', null, TEST_NAME[k]), h('p', null, TEST_LINE[k]))));
  const cracks = h('div', null, h('p.lead', null, 'The glaze shows how hard each piece is working. Push the pole up under the worst one.'),
    h('ul.cells.four', null, ...[['Clean', 'Hardly working'], ['Fine lines', 'Working hard'], ['Dense blue', 'Close to breaking'], ['Broken', 'It falls, and its load moves next door']]
      .map(([a, b], i) => h('li.cell', null, svg(CRACKLE[i], 'ico block'), h('h3', null, a), h('p', null, b)))));
  const controls = h('div.controls', null,
    h('section', null, h('h3', null, 'Building'), h('ul', null, ctl(svg(MOUSE('left')), 'Place a piece'), ctl(svg(MOUSE('right')), 'Remove a piece'), ctl(svg(MOUSE('drag')), 'Drag to look around'), ctl(svg(MOUSE('wheel')), 'Zoom'), ctl(key('1–6'), 'Pick a piece'), ctl(key('X'), 'Remove pieces'), ctl(key('T'), 'Make pieces thicker'), ctl(key('R'), 'Straighten the view'))),
    h('section', null, h('h3', null, 'Under the bridge'), h('ul', null, ctl(key('A', 'D'), 'Move the boat, or use the mouse'), ctl(key('Space'), 'Hold to push the pole up, or hold left click'), ctl(key('B'), 'Shout “Break step”'), ctl(key('F'), 'Go faster'), ctl(key('Esc'), 'Pause'))),
    h('section', null, h('h3', null, 'Player two'), h('ul', null, ctl(key('←', '→'), 'Move the boat'), ctl(key('Enter'), 'Hold to push the pole up'))));

  const bodies = [pieces, tests, cracks, controls];
  const tabs = ['Pieces', 'Tests', 'Cracks', 'Controls'].map((t, i) => button('tool', t, null, () => pick(i)));
  const pick = (n: number) => bodies.forEach((b, i) => { show(b, i === n); attr(tabs[i], 'aria-pressed', String(i === n)); });
  pick(0);
  const el = h('div.page', null, head('How to play', back, h('div.seg', { role: 'group', 'aria-label': 'Topics' }, ...tabs)), h('div.card.sheet.wide', null, ...bodies));
  return { el, update() { /* nothing here depends on the game */ } };
}

export function settingsScreen({ act, back }: MenuCtx): Part {
  const slider = (k: 'master' | 'music' | 'effects', t: string) => {
    const i = h('input', { type: 'range', min: '0', max: '1', step: '0.05', 'aria-label': t }), out = h('output');
    i.addEventListener('input', () => act.setSettings({ [k]: Number(i.value) } as Partial<Settings>));
    return { k, i, out, el: h('label.line', null, h('span', null, t), i, out) };
  };
  const sliders = [slider('master', 'Everything'), slider('music', 'Music'), slider('effects', 'Sounds')];
  const toggle = (k: 'shake' | 'captions' | 'bigText', t: string) => {
    let on = false;
    const b = h('button.switch', { role: 'switch' }, h('span', null, t), h('i', { 'aria-hidden': 'true' }));
    b.addEventListener('click', () => act.setSettings({ [k]: !on } as Partial<Settings>));
    return { b, set(v: boolean) { on = v; attr(b, 'aria-checked', String(v)); } };
  };
  const shake = toggle('shake', 'Camera shake'), captions = toggle('captions', 'Captions for sounds'), big = toggle('bigText', 'Bigger text');
  const quality = (['low', 'high'] as const).map((q) => ({ q, b: button('tool', q === 'low' ? 'Simple' : 'Full', null, () => act.setSettings({ quality: q })) }));
  const ask = button('btn small', 'Reset progress', null, () => { arm(true); no.focus(); });
  const no = button('btn small', 'Keep it', null, () => { arm(false); ask.focus(); });
  const yes = button('btn small red', 'Erase it all', null, () => { arm(false); act.resetProgress(); ask.focus(); });
  const sure = h('div.sure', null, h('p', null, 'This erases every stamp and bridge. It cannot be undone.'), no, yes);
  const arm = (v: boolean) => { show(sure, v); show(ask, !v); };
  arm(false);
  const el = h('div.page', null, head('Settings', back), h('div.card.sheet.wide.set', null,
    h('section', null, h('h3', null, 'Volume'), ...sliders.map((x) => x.el)),
    h('section', null, h('h3', null, 'Picture and text'), h('div.line', null, h('span', null, 'Detail'), h('div.seg', { role: 'group', 'aria-label': 'Detail' }, ...quality.map((x) => x.b))), shake.b, captions.b, big.b),
    h('section.reset', null, ask, sure)));
  return {
    el,
    enter() { arm(false); },
    update({ settings: v }) {
      for (const x of sliders) {
        if (Math.abs(Number(x.i.value) - v[x.k]) > 0.001) x.i.value = String(v[x.k]);
        x.i.style.setProperty('--v', String(v[x.k])); text(x.out, `${Math.round(v[x.k] * 100)}`);
      }
      for (const x of quality) attr(x.b, 'aria-pressed', String(v.quality === x.q));
      shake.set(v.shake); captions.set(v.captions); big.set(v.bigText);
    },
  };
}

export function orderScreen({ act }: MenuCtx): Part {
  let order: TestKind[] = [];
  const list = h('ol.order'), who = h('p.small'), place = h('p.lead'), said = h('p.sr', { role: 'status' });
  const move = (k: TestKind, to: number) => {
    const from = order.indexOf(k);
    if (to < 0 || to >= order.length || to === from) return false;
    const o = order.filter((x) => x !== k); o.splice(to, 0, k);
    act.setOrder(o); paint(o);
    said.textContent = `${TEST_NAME[k]} is now number ${to + 1}`;
    return true;
  };
  const rows = new Map(TESTS.map((k) => {
    const no = h('span.no');
    const up = button('round mini', null, ICON.up, () => { move(k, order.indexOf(k) - 1); (up.getAttribute('aria-disabled') ? down : up).focus({ focusVisible: false } as FocusOptions); }, `Move ${TEST_NAME[k]} earlier`);
    const down = button('round mini', null, ICON.down, () => { move(k, order.indexOf(k) + 1); (down.getAttribute('aria-disabled') ? up : down).focus({ focusVisible: false } as FocusOptions); }, `Move ${TEST_NAME[k]} later`);
    const li = h('li', null, svg(ICON.grip, 'ico grip'), no, svg(TEST_ICON[k]), h('span.name', null, TEST_NAME[k]), up, down);
    li.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target instanceof Element && e.target.closest('button'))) return;
      e.preventDefault(); li.setPointerCapture(e.pointerId); li.classList.add('held');
      const grab = e.clientY - li.getBoundingClientRect().top;
      const drag = (m: PointerEvent) => {
        const box = list.getBoundingClientRect(), y = m.clientY - grab - box.top + list.scrollTop, step = li.offsetHeight + parseFloat(getComputedStyle(list).rowGap || '0');
        move(k, Math.max(0, Math.min(order.length - 1, Math.round(y / step))));
        li.style.transform = `translateY(${y - li.offsetTop}px)`;
      };
      const drop = () => { li.classList.remove('held'); li.style.transform = ''; li.removeEventListener('pointermove', drag); };
      li.addEventListener('pointermove', drag);
      li.addEventListener('lostpointercapture', drop, { once: true });
    });
    return [k, { li, no, up, down }] as const;
  }));
  const paint = (o: TestKind[]) => {
    if (o.length === order.length && o.every((k, i) => k === order[i])) return;
    order = [...o];
    o.forEach((k, i) => {
      const r = rows.get(k)!;
      // the moved row itself must not leave the page while it is being dragged, so shift its neighbours
      if (list.children[i] !== r.li) {
        if (r.li.classList.contains('held') || r.li.contains(document.activeElement)) while (list.children[i] !== r.li) list.append(list.children[i]);
        else list.insertBefore(r.li, list.children[i] ?? null);
      }
      text(r.no, String(i + 1)); off(r.up, i === 0); off(r.down, i === o.length - 1);
    });
  };
  const el = h('div.scrim.clear', null, h('section.card.sheet.split', null,
    h('div', null, who, h('h1', null, 'Pick the order'), place, button('btn red', 'That is the order', null, () => act.confirmOrder())), list, said));
  return {
    el,
    update(s: UIState) {
      const v = s.order; if (!v) return;
      text(who, `Player ${v.picker ? 'two' : 'one'} is the customer`);
      text(place, `Six tests are coming to ${v.gorge}. Drag them into the order you want, first at the top.`);
      paint(v.order);
    },
  };
}
