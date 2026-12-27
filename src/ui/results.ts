import type { UIState } from '../contracts.ts';
import type { MenuCtx } from './menus.ts';
import type { Part } from './hud.ts';
import { strainRows } from './hud.ts';
import { STAMP_NAME } from './menus.ts';
import { button, flag, h, label, maybe, num, plural, show, svg, text } from './dom.ts';
import { ICON, MARK } from './icons.ts';

/** a labelled fact that disappears when there is nothing to say */
function fact(name: string) {
  const dd = h('dd'), el = h('div.fact', null, h('dt', null, name), dd);
  return { el, set(v: string | null) { show(el, !!v); if (v) text(dd, v); } };
}

export function resultScreen({ act }: MenuCtx): Part {
  const small = h('p.small'), title = h('h1'), line = h('p.small'), top = h('header.day', null, small, title, line);
  const first = fact('First to go'), how = fact('How'), when = fact('When'), pole = fact('Pole'), left = fact('Still to pass');
  const rows = strainRows(5), again = button('btn', 'Run it again', null, () => act.again()), open = button('btn red', 'Open the bridge', null, () => act.openBridge()), go = button('btn blue', 'Back to the drawing', null, () => act.next());
  const el = h('div.scrim.clear', null, h('section.card.sheet.duo', null, top, h('dl', null, first.el, how.el, when.el), h('div.measured', null, h('p.small', null, 'Peak strain'), rows.el), h('dl', null, pole.el, left.el), h('footer', null, again, go, open)));
  return {
    el,
    update(s) {
      const v = s.result; if (!v) return;
      flag(top, 'bad', !v.passed);
      text(small, v.gorge); text(title, v.passed ? 'It held' : 'It broke'); text(line, v.name);
      // a piece can go without taking the bridge with it
      first.set(v.first?.name ?? null); how.set(v.first?.how ?? null); when.set(v.first?.at ?? null);
      rows.set(v.table);
      pole.set(v.usedPole ? 'You helped hold it up' : null);
      left.set(v.left.length ? v.left.join(', ') : null);
      show(open, v.canOpen); show(again, v.runsLeft !== 0); flag(go, 'blue', !v.canOpen);
      text(label(again), v.runsLeft === null ? 'Run it again' : `Run it again, ${v.runsLeft} left`);
    },
  };
}

export function festivalScreen({ act, sound }: MenuCtx): Part {
  const KEYS = ['stood', 'light', 'handsOff'] as const;
  const small = h('p.small'), title = h('h1'), line = h('p.small'), top = h('header.day', null, small, title, line);
  const stamps = KEYS.map((k) => { const hint = h('span.line'), el = h('li.mark', null, svg(MARK[k]), h('b', null, STAMP_NAME[k]), hint); return { k, el, hint }; });
  const row = h('ul.stamps', null, ...stamps.map((x) => x.el));
  const clay = fact('Clay used'), best = fact('Lightest so far'), first = fact('First to go'), how = fact('How'), runs = fact('Tests run');
  const shareText = h('pre'), copy = button('btn small', 'Copy', null, () => {
    void act.copy(shareText.textContent ?? '').then((ok) => {
      if (!ok) return;
      label(copy).textContent = 'Copied'; clearTimeout(timer); timer = window.setTimeout(() => { label(copy).textContent = 'Copy'; }, 1600);
    });
  });
  let timer = 0, ringing: number[] = [];
  const share = h('div.share', null, shareText, copy);
  const again = button('btn', '', null, () => act.again()), go = button('btn blue', '', null, () => act.next());
  const el = h('div.scrim.clear', null, h('section.card.sheet.duo.fest', null, top, row, h('dl', null, first.el, how.el, clay.el, best.el, runs.el), share, h('footer', null, again, go)));
  return {
    el,
    enter(s) {
      ringing.forEach(clearTimeout); ringing = [];
      const v = s.festival; if (!v) return;
      stamps.forEach((x, i) => {
        x.el.classList.remove('hit');
        if (!v.stamps[x.k]) return;
        void x.el.offsetWidth; // restarts the animation when the screen is shown again
        x.el.classList.add('hit');
        ringing.push(window.setTimeout(() => sound('stamp'), 600 + i * 450));
      });
    },
    update(s: UIState) {
      const v = s.festival; if (!v) return;
      text(label(again), v.stood ? 'Improve it' : 'Back to the drawing'); show(again, v.mode !== 'customer');
      flag(top, 'bad', !v.stood);
      text(small, v.gorge); text(title, v.stood ? 'It stood' : 'It fell');
      text(line, v.stood ? (v.allDone && v.mode === 'solo' ? 'Every gap in the valley has its bridge.' : 'Everyone crossed at once, and the lanterns are lit.') : `It held for ${plural(Math.floor(v.seconds), 'second')}.`);
      const hints = { stood: v.stood ? 'All night long' : 'Hold to the end', light: `Under ${num(v.light)} t`, handsOff: v.stamps.handsOff ? 'Nobody held it up' : 'No pole in any test' };
      for (const x of stamps) { flag(x.el, 'got', v.stamps[x.k]); text(x.hint, hints[x.k]); }
      first.set(v.first); how.set(v.how); runs.set(v.runs > 0 ? String(v.runs) : null);
      clay.set(`${num(v.clay)} t`); best.set(v.best === null ? null : `${num(v.best)} t`);
      show(share, !!v.share); if (v.share) text(shareText, v.share);
      text(label(go), v.mode === 'daily' ? 'Done' : v.mode === 'customer' ? 'Carry on' : 'Back to the map');
    },
  };
}

export function handoverScreen({ act }: MenuCtx): Part {
  const small = h('p.small'), title = h('h1'), body = h('p.lead'), go = button('btn', '', null, () => act.next());
  const card = h('section.card.sheet.small.hand', null, small, title, body, go);
  return {
    el: h('div.scrim', null, card),
    update(s) {
      const v = s.handover; if (!v) return;
      flag(card, 'two', v.player === 1);
      text(small, v.player ? 'Player two' : 'Player one'); text(title, v.title); text(body, v.text); text(label(go), v.button);
    },
  };
}

export function customerScreen({ act }: MenuCtx): Part {
  const title = h('h1'), body = h('tbody');
  let key = '';
  const el = h('div.scrim.clear', null, h('section.card.sheet.duo.cust', null, h('header.day', null, title),
    h('table', null, h('thead', null, h('tr', null, h('th', null, 'Builder'), h('th', null, 'Tests passed'), h('th', null, 'Festival'), h('th', null, 'Clay'))), body),
    h('footer', null, button('btn', 'Play again', null, () => act.again()), button('btn blue', 'Back to the map', null, () => act.next()))));
  return {
    el,
    update(s) {
      const v = s.customer; if (!v) return;
      text(title, v.title);
      const k = JSON.stringify(v.lines);
      if (k === key) return;
      key = k;
      body.replaceChildren(...v.lines.map((l) => h('tr', null, h('th', { scope: 'row' }, l.name), h('td', null, `${l.passed} of ${l.of}`), h('td', null, l.festival ? svg(ICON.check, 'ico yes') : null, l.festival ? 'Stood' : 'Fell'), h('td', null, `${num(l.clay)} t`))));
    },
  };
}
