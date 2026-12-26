/** Tiny DOM helpers. Every setter remembers the last value, so calling them 60 times a second costs nothing. */
type Child = Node | string | null;
type Attrs = Record<string, string | boolean>;

/** h('button.card.big', { 'aria-label': 'x' }, 'text') */
export function h<K extends keyof HTMLElementTagNameMap>(spec: K | `${K}.${string}`, attrs: Attrs | null = null, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag as K);
  if (classes.length) el.className = classes.join(' ');
  if (el instanceof HTMLButtonElement) el.type = 'button';
  for (const [k, v] of Object.entries(attrs ?? {})) if (v !== false) el.setAttribute(k, v === true ? '' : v);
  for (const c of kids) if (c !== null) el.append(c);
  return el;
}

const memo = new WeakMap<Element, Map<string, unknown>>();
function changed(el: Element, key: string, v: unknown): boolean {
  let m = memo.get(el);
  if (!m) memo.set(el, m = new Map());
  if (m.has(key) && m.get(key) === v) return false;
  m.set(key, v);
  return true;
}

export const text = (el: Element, v: string): void => { if (changed(el, 'text', v)) el.textContent = v; };
export const show = (el: HTMLElement, v: boolean): void => { if (changed(el, 'show', v)) el.hidden = !v; };
export const flag = (el: Element, name: string, v: boolean): void => { if (changed(el, `.${name}`, v)) el.classList.toggle(name, v); };
export const attr = (el: Element, name: string, v: string | null): void => {
  if (!changed(el, `@${name}`, v)) return;
  if (v === null) el.removeAttribute(name); else el.setAttribute(name, v);
};
export const css = (el: HTMLElement, name: string, v: string): void => { if (changed(el, `$${name}`, v)) el.style.setProperty(name, v); };
/** a bar's fill, rounded so that tiny changes do not touch the page */
export const fill = (el: HTMLElement, v: number): void => css(el, '--v', Math.min(1, Math.max(0, v || 0)).toFixed(3));
/** text that hides its element when there is none */
export const maybe = (el: HTMLElement, v: string | null | undefined): void => { show(el, !!v); if (v) text(el, v); };

export function svg(markup: string, cls = 'ico'): HTMLSpanElement {
  const s = h('span', { 'aria-hidden': 'true' });
  s.className = cls;
  s.innerHTML = markup;
  return s;
}

/** Buttons that cannot be used now stay focusable and explain themselves, so use aria-disabled instead of disabled. */
export const off = (b: HTMLButtonElement, v: boolean): void => attr(b, 'aria-disabled', v ? 'true' : null);
export const isOff = (b: Element): boolean => b.getAttribute('aria-disabled') === 'true';

export function button(cls: string, label: string | null, icon: string | null, run: () => void, aria?: string): HTMLButtonElement {
  const b = h('button', aria ? { 'aria-label': aria, title: aria } : null, icon ? svg(icon) : null, label !== null ? h('span.lbl', null, label) : null);
  b.className = cls;
  // on short windows the tools show only their icons, so the name must not live in the label alone
  if (cls === 'tool' && label) { b.title = label; b.setAttribute('aria-label', label); }
  b.addEventListener('click', () => { if (!isOff(b)) run(); });
  return b;
}
export const label = (b: Element): Element => b.querySelector('.lbl') ?? b;

/** One number, no needless decimals: 31, 31.4 */
export const num = (n: number): string => { const r = Math.round(n * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
