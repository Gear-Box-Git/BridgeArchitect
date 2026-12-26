import '@fontsource/caprasimo';
import '@fontsource-variable/figtree';
import './ui.css';
import type { CreateUI, Mode, Screen, UIState } from '../contracts.ts';
import type { Part } from './hud.ts';
import { buildHud, testHud } from './hud.ts';
import { howtoScreen, mapScreen, orderScreen, settingsScreen, titleScreen } from './menus.ts';
import type { MenuCtx } from './menus.ts';
import { customerScreen, festivalScreen, handoverScreen, resultScreen } from './results.ts';
import { attr, flag, h, isOff, maybe, show } from './dom.ts';

const MAKE: Record<Screen, (c: MenuCtx) => Part> = {
  title: titleScreen, map: mapScreen, howto: howtoScreen, settings: settingsScreen, build: buildHud, test: testHud,
  result: resultScreen, festivalResult: festivalScreen, handover: handoverScreen, order: orderScreen, customerResult: customerScreen,
};
const SIDE: Screen[] = ['settings', 'howto'];

export const createUI: CreateUI = (host, act, sound) => {
  const root = h('div.ba'), toast = h('div.tag.toast', { role: 'status' });
  host.classList.add('ba-host');
  root.append(toast); show(toast, false);
  host.append(root);

  let last: UIState | null = null, screen: Screen | null = null, cameFrom: Screen = 'title', mode: Mode = 'solo', picked = false, focusTimer = 0;
  const keys = { used: false };
  const parts = new Map<Screen, Part>();
  const back = () => act.go(cameFrom);
  const ctx: MenuCtx = {
    act, host, sound, back, keys,
    openSide(s) { act.go(s); },
    pickMode(m) { mode = m; picked = true; if (last?.screen === 'map') parts.get('map')?.update(last); },
    mapMode: () => mode,
  };

  // ---- sounds and safe key handling for every button ----
  root.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    if (b && !isOff(b)) sound('click');
  }, true);
  let over: Element | null = null;
  root.addEventListener('pointerover', (e) => {
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    if (b && b !== over && e.pointerType === 'mouse' && !isOff(b)) sound('hover');
    over = b;
  });
  // A clicked HUD button must not keep the focus, or Space would press it again instead of pushing the pole.
  root.addEventListener('mousedown', (e) => { if (e.target instanceof Element && e.target.closest('button')) e.preventDefault(); });
  // Someone still holding Space when a result appears must not skip it.
  root.addEventListener('keydown', (e) => { if (e.repeat && (e.key === ' ' || e.key === 'Enter') && e.target instanceof HTMLButtonElement) e.preventDefault(); });
  addEventListener('keydown', () => { keys.used = true; }, true);
  addEventListener('pointerdown', () => { keys.used = false; }, true);
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !screen || !(SIDE.includes(screen) || screen === 'map')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (screen === 'map') act.go('title'); else back();
  }, true);

  function swap(s: UIState): Part {
    let part = parts.get(s.screen);
    if (!part) { part = MAKE[s.screen](ctx); parts.set(s.screen, part); root.insertBefore(part.el, toast); }
    if (screen === s.screen) return part;
    if (screen && !SIDE.includes(screen) && SIDE.includes(s.screen)) cameFrom = screen;
    if (s.screen === 'map') { if (!picked) mode = s.mode === 'daily' ? 'solo' : s.mode; picked = false; }
    if (s.screen === 'title') picked = false;
    screen = s.screen;
    for (const [k, p] of parts) show(p.el, k === screen);
    attr(root, 'data-screen', screen);
    part.update(s); part.enter?.(s);
    // Give keyboard players a starting point, but not where keys drive the game.
    clearTimeout(focusTimer);
    if (screen !== 'build' && screen !== 'test') {
      const el = part.el;
      focusTimer = window.setTimeout(() => {
        if (!keys.used || el.hidden || (document.activeElement && document.activeElement !== document.body)) return;
        const main = el.querySelector<HTMLElement>('footer .btn:last-child, .acts .btn:not([hidden]), .sheet > .btn, .split .btn, .gorge, .round');
        main?.focus({ preventScroll: true });
      }, 500);
    }
    return part;
  }

  return {
    render(s) {
      last = s;
      flag(root, 'big', s.settings.bigText);
      swap(s).update(s);
      maybe(toast, s.toast);
    },
  };
};
