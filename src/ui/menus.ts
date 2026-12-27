import type { Mode, Settings, UIState } from '../contracts.ts';
import type { Ctx, Part } from './hud.ts';
import type { PieceKind } from '../sim/types.ts';
import { PIECES, TESTS } from '../sim/types.ts';
import { attr, button, flag, h, label, maybe, num, off, show, svg, text } from './dom.ts';
import { ICON, MARK, MOUSE, PIECE_ICON, TEST_ICON } from './icons.ts';
import * as P from '../sim/params.ts';
import { MODE_LINE, MODE_NAME, PIECE_NAME, TEST_NAME } from './words.ts';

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
    h('div.brand', null, h('section.card.day', null, h('h1', null, 'Bridge Architect'), h('p.small', null, 'Design it in porcelain. Then stand underneath it.')), h('div.acts', null, go, play)),
    h('nav.side', null, button('btn small', 'Handbook', null, () => openSide('howto')), button('btn small', 'Settings', null, () => openSide('settings')), quit),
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
  const row = (i: number) => {
    const name = h('span.name'), span = h('span.span'), rule = h('span.line'), best = h('span.best');
    const marks = STAMPS.map((k) => h('span.mark', null, svg(MARK[k])));
    const tests = TESTS.map((k) => h('span', { title: TEST_NAME[k] }, svg(TEST_ICON[k]), h('span.sr', null, TEST_NAME[k])));
    const b = h('button.card.gorge', null, h('span.no', { 'aria-hidden': 'true' }, String(i + 1)), name, span, rule, h('span.faces', null, h('span.tests', null, ...tests), h('span.marks', null, ...marks)), best);
    const r = { b, name, span, rule, marks, tests, best, id: '' };
    b.addEventListener('click', () => act.startGorge(r.id, mapMode()));
    list.append(h('li', null, b));
    return r;
  };
  const rows: ReturnType<typeof row>[] = [];
  const el = h('div.page', null, head('Choose a gap', () => act.go('title'), h('div.seg', { role: 'group', 'aria-label': 'Way to play' }, ...modes.map((x) => x.b))), line, list);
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
        text(r.name, g.name); text(r.span, `${g.span} m`); text(r.rule, g.rule);
        TESTS.forEach((k, j) => show(r.tests[j], m !== 'customer' && g.tests.includes(k)));
        STAMPS.forEach((k, j) => { flag(r.marks[j], 'got', g.stamps[k]); attr(r.marks[j], 'title', `${STAMP_NAME[k]}: ${g.stamps[k] ? 'earned' : 'not yet'}`); });
        text(r.best, g.lightest === null ? 'No bridge yet' : `Lightest ${num(g.lightest)} t`);
      });
    },
  };
}

/** The numbers a designer works with, straight from the physics, so the page can never be out of date. */
function dataSheet(): HTMLElement {
  const kN = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)} MN` : `${Math.round(n)} kN`), M = { slab: P.SLAB, arch: P.ARCH, post: P.POST };
  const row = (k: PieceKind, note: string) => {
    const m = k in M ? M[k as 'slab'] : null, pull = m ? P.PULL[k as 'slab'] : k === 'cable' ? 2 * P.CABLE.strength : k === 'brace' ? 4 * P.BRACE.tension : 0;
    const cells = k === 'spring' ? ['on an anchor', `${P.MASS.spring} t each`, '', '', ''] : [`${P.REACH[k]} m`, `${P.MASS[k]} t/m`, kN(pull), m ? kN(m.sec.A * m.fc) : k === 'brace' ? kN(4 * P.BRACE.squeeze) : 'none', m ? `${(m.ft * m.Sz).toFixed(1)} kNm` : 'none'];
    return h('tr', null, h('th', { scope: 'row' }, svg(PIECE_ICON[k]), PIECE_NAME[k]), ...cells.map((c) => h('td', null, c)), h('td.why', null, note));
  };
  return h('div', null, h('table.data', null,
    h('thead', null, h('tr', null, ...['Piece', 'Reach', 'Weight', 'Pull', 'Squeeze', 'Bending', ''].map((t) => h('th', null, t)))),
    h('tbody', null, row('slab', 'The road. No steeper than one in three.'), row('arch', 'Blocks stacked end to end.'), row('post', 'Slim, so long ones buckle first.'), row('cable', 'Goes slack when pushed. Tightened to carry the road at rest.'), row('brace', 'A crossed pair, stiff up and down and sideways.'), row('spring', 'Replaces a rigid anchor with one that gives.'))),
  h('p.lead', null, `Thickening a piece makes it ${Math.round((P.THICK.S - 1) * 100)}% stronger, ${Math.round((P.THICK.I - 1) * 100)}% stiffer in bending and ${Math.round((P.THICK.mass - 1) * 100)}% heavier. Joints are bedded, not welded.`));
}

export function howtoScreen({ back }: MenuCtx): Part {
  const key = (...k: string[]) => h('span.keys', null, ...k.map((x) => h('kbd', null, x)));
  const ctl = (pic: Node, t: string) => h('li', null, pic, h('span', null, t));
  const job = h('div.job', null,
    h('p', null, 'Every gap has a client, a problem and a clay budget. Draw any bridge you like between the anchors, the ringed dots in the rock. White rings take a foot or a cable, yellow ones are the ends of the road.'),
    h('p', null, 'Run the client’s tests in any order, as often as you like. A result belongs to the exact bridge that earned it, so changing one piece means testing again. Undo brings the bridge and its results back.'),
    h('p', null, 'Porcelain crackles blue as it strains, and hovering over a piece gives the numbers. After a test you can look at its worst moment on the drawing. When one bridge has passed everything, open it for the Lantern Festival.'),
    h('p', null, 'During a test you are in the boat with a pole. Propping the bridge up is allowed, but the Hands off stamp needs every pass without it. The Light stamp is for bridges under the light mark.'));
  const controls = h('div.controls', null,
    h('section', null, h('h3', null, 'Drawing'), h('ul', null, ctl(svg(MOUSE('left')), 'Drag, or click twice, to draw'), ctl(svg(MOUSE('right')), 'Take a piece away, or turn the view'), ctl(svg(MOUSE('wheel')), 'Zoom. Press and drag to slide'), ctl(key('1–6'), 'Pick a piece'), ctl(key('D', 'V'), 'Draw, move a joint'), ctl(key('X', 'T'), 'Erase, thicken'), ctl(key('M'), 'Mirror'), ctl(key('L'), 'Next strain reading'), ctl(key('R'), 'Straighten the view'))),
    h('section', null, h('h3', null, 'Under the bridge'), h('ul', null, ctl(key('A', 'D'), 'Move the boat, or use the mouse'), ctl(key('Space'), 'Hold to push the pole up, or hold left click'), ctl(key('B'), 'Shout “Break step” at the band'), ctl(key('F'), 'Go faster'), ctl(key('Esc'), 'Pause'))),
    h('section', null, h('h3', null, 'Player two'), h('ul', null, ctl(key('←', '→'), 'Move the boat'), ctl(key('Enter'), 'Hold to push the pole up'))));
  const bodies = [job, dataSheet(), controls];
  const tabs = ['The job', 'Materials', 'Controls'].map((t, i) => button('tool', t, null, () => pick(i)));
  const pick = (n: number) => bodies.forEach((b, i) => { show(b, i === n); attr(tabs[i], 'aria-pressed', String(i === n)); });
  pick(0);
  const el = h('div.page', null, head('Handbook', back, h('div.seg', { role: 'group', 'aria-label': 'Topics' }, ...tabs)), h('div.card.sheet.wide', null, ...bodies));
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
  const who = h('p.small'), lead = h('p.lead'), go = button('btn red', '', null, () => act.confirmOrder());
  const picks = TESTS.map((k) => { const b = h('button.pick', null, svg(TEST_ICON[k]), h('span.name', null, TEST_NAME[k])); b.addEventListener('click', () => act.toggleOrder(k)); return { k, b }; });
  const el = h('div.scrim.clear', null, h('section.card.sheet.split', null,
    h('div', null, who, h('h1', null, 'Pick the tests'), lead, go), h('div.picks', { role: 'group', 'aria-label': 'Tests' }, ...picks.map((x) => x.b))));
  return {
    el,
    update(s: UIState) {
      const v = s.order; if (!v) return;
      text(who, `Player ${v.picker ? 'two' : 'one'} is the customer`);
      text(lead, `Which ${v.need} tests must the bridge at ${v.gorge} pass?`);
      for (const x of picks) attr(x.b, 'aria-pressed', String(v.chosen.includes(x.k)));
      const n = v.need - v.chosen.length; off(go, n > 0); text(label(go), n > 0 ? `Pick ${n} more` : 'That is what I want');
    },
  };
}
