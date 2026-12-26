import type { UIState } from '../contracts.ts';
import type { MenuCtx } from './menus.ts';
import type { Part } from './hud.ts';
import { STAMP_NAME } from './menus.ts';
import { attr, button, fill, flag, h, label, maybe, num, plural, show, svg, text } from './dom.ts';
import { ICON, MARK } from './icons.ts';
import { strainWord } from './words.ts';

/** a labelled fact that disappears when there is nothing to say */
function fact(name: string) {
  const dd = h('dd'), el = h('div.fact', null, h('dt', null, name), dd);
  return { el, set(v: string | null) { show(el, !!v); if (v) text(dd, v); } };
}

export function resultScreen({ act }: MenuCtx): Part {
  const small = h('p.small'), title = h('h1'), line = h('p.small'), top = h('header.day', null, small, title, line);
  const first = fact('First to break'), fix = fact('Try this'), peak = fact('Worked hardest'), broken = fact('Broken'), pole = fact('Pole'), next = fact('Tomorrow');
  const bar = h('i'), track = h('div.track.slim', null, bar);
  peak.el.append(track);
  const left = h('p.note'), go = button('btn blue', 'On to the next day', null, () => act.next());
  const el = h('div.scrim.clear', null, h('section.card.sheet.duo', null, top, h('dl', null, first.el, fix.el, peak.el, broken.el, pole.el, next.el), h('footer', null, left, go)));
  return {
    el,
    update(s) {
      const v = s.result; if (!v) return;
      flag(top, 'bad', !v.passed);
      text(small, `Day ${v.day} of ${v.days}`); text(title, v.passed ? 'It held' : 'It broke'); text(line, v.name);
      first.set(v.first && (v.why ? `${v.first}. ${v.why}` : v.first)); fix.set(v.fix);
      peak.set(v.passed && v.peak ? `${v.peak.name}, ${strainWord(v.peak.use)}` : null);
      if (v.peak) { fill(bar, v.peak.use); attr(peak.el, 'data-heat', v.peak.use >= 0.8 ? 'hot' : v.peak.use >= 0.45 ? 'warm' : 'cool'); }
      broken.set(v.brokenCount ? `${plural(v.brokenCount, 'piece')} to put back` : null);
      pole.set(v.passed ? (v.usedPole ? 'You helped hold it up' : 'You never touched it') : null);
      next.set(v.next);
      text(left, v.daysLeft > 0 ? `${plural(v.daysLeft, 'day')} left` : 'No days left');
      text(label(go), v.passed ? 'On to the next day' : 'Rebuild tonight');
    },
  };
}

export function festivalScreen({ act, sound }: MenuCtx): Part {
  const KEYS = ['stood', 'light', 'handsOff'] as const;
  const small = h('p.small'), title = h('h1'), line = h('p.small'), top = h('header.day', null, small, title, line);
  const stamps = KEYS.map((k) => { const hint = h('span.line'), el = h('li.mark', null, svg(MARK[k]), h('b', null, STAMP_NAME[k]), hint); return { k, el, hint }; });
  const row = h('ul.stamps', null, ...stamps.map((x) => x.el));
  const clay = fact('Clay used'), best = fact('Lightest so far'), first = fact('First to break'), missed = fact('Tests not passed');
  const shareText = h('pre'), copy = button('btn small', 'Copy', null, () => {
    void act.copy(shareText.textContent ?? '').then((ok) => {
      if (!ok) return;
      label(copy).textContent = 'Copied'; clearTimeout(timer); timer = window.setTimeout(() => { label(copy).textContent = 'Copy'; }, 1600);
    });
  });
  let timer = 0, ringing: number[] = [];
  const share = h('div.share', null, shareText, copy);
  let stood = true;
  const again = button('btn', 'Build it again', null, () => (stood ? act.retryGorge() : act.retryNight())), go = button('btn blue', '', null, () => act.next());
  const el = h('div.scrim.clear', null, h('section.card.sheet.duo.fest', null, top, row, h('dl', null, first.el, missed.el, clay.el, best.el), share, h('footer', null, again, go)));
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
      stood = v.stood; text(label(again), stood ? 'Build it again' : 'Rebuild and try again'); show(again, v.mode !== 'customer');
      flag(top, 'bad', !v.stood);
      text(small, v.gorge); text(title, v.stood ? 'It stood' : 'It fell');
      text(line, v.stood ? (v.lastGorge && v.mode === 'solo' ? 'Every gorge on the river has its bridge.' : 'Everyone crossed at once, and the lanterns are lit.') : `It held for ${plural(Math.floor(v.seconds), 'second')}.`);
      const hints = { stood: v.stood ? 'All night long' : 'Hold to the end', light: `${num(v.light)} t or less`, handsOff: v.stamps.handsOff ? 'No pole tonight' : 'Leave the pole down' };
      for (const x of stamps) { flag(x.el, 'got', v.stamps[x.k]); text(x.hint, hints[x.k]); }
      first.set(v.first && (v.why ? `${v.first}. ${v.why}` : v.first));
      missed.set(v.unpassed.length ? v.unpassed.join(', ') : null);
      clay.set(`${num(v.clay)} t`); best.set(v.best === null ? null : `${num(v.best)} t`);
      show(share, !!v.share); if (v.share) text(shareText, v.share);
      text(label(go), v.mode === 'daily' ? 'Done' : v.mode === 'customer' ? 'Carry on' : v.stood && !v.lastGorge ? 'On down the river' : 'Back to the map');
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
    h('footer', null, button('btn', 'Play again', null, () => act.retryGorge()), button('btn blue', 'Back to the map', null, () => act.next()))));
  return {
    el,
    update(s) {
      const v = s.customer; if (!v) return;
      text(title, v.title);
      const k = JSON.stringify(v.lines);
      if (k === key) return;
      key = k;
      body.replaceChildren(...v.lines.map((l) => h('tr', null, h('th', { scope: 'row' }, l.name), h('td', null, `${l.passed} of 6`), h('td', null, l.festival ? svg(ICON.check, 'ico yes') : null, l.festival ? 'Stood' : 'Fell'), h('td', null, `${num(l.clay)} t`))));
    },
  };
}
