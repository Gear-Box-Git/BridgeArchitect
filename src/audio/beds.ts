import { SR, Svf, between, blank, clamp, finish, hiss, loopable, pick, ring, rngFrom, slide, type Take } from './dsp.ts';

export type BedName = 'river' | 'wind' | 'rain' | 'frost' | 'rumble' | 'crowd';
/** Loop lengths differ so that no two beds repeat together. `dark`/`light` is the low-pass at level 0 and 1. */
export interface Bed { make: () => Take; gain: number; dark: number; light: number }

/** Sines that fit a whole number of times into the loop, so slow movement has no seam. */
const drift = (sec: number, cycles: readonly number[], phase: number) => (t: number): number =>
  cycles.reduce((s, c, i) => s + Math.sin(2 * Math.PI * c * t / sec + phase + i * 2.1), 0) / cycles.length;

function river(): Take {
  const sec = 7.3, over = 0.7, r = rngFrom(41), out = blank(sec + over);
  const body = new Svf(420, 0.6), top = new Svf(1500, 0.7), sway = drift(sec, [2, 5, 9], 0);
  for (let i = 0; i < out.length; i++) {
    if (i % 64 === 0) top.set(1500 + 500 * sway(i / SR), 0.7);
    const x = r() * 2 - 1;
    body.run(x); top.run(x);
    out[i] = body.low * 1.1 + top.band * 0.2;
  }
  for (let i = 0; i < 120; i++) {
    const f = 300 * 5 ** r();
    slide(out, r() * (sec + over - 0.2), f, f * between(r, 1.2, 1.8), 0.05, between(r, 0.03, 0.13), between(r, 0.06, 0.16), 0.008);
  }
  return finish([loopable(out, over)], 0.9, 0);
}

function wind(): Take {
  const sec = 11.7, over = 0.8, r = rngFrom(42), out = blank(sec + over);
  const a = new Svf(400, 2.2), b = new Svf(900, 5), gust = drift(sec, [1, 3, 4], 1), whistle = drift(sec, [2, 3, 7], 4);
  let g = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % 64 === 0) {
      const t = i / SR;
      g = 0.6 + 0.4 * gust(t);
      a.set(260 + 420 * g, 1.4);
      b.set(760 + 330 * whistle(t), 9);
    }
    const x = r() * 2 - 1;
    a.run(x); b.run(x);
    out[i] = (a.band + a.low * 0.4) * g + b.band * 0.35 * g * g;
  }
  return finish([loopable(out, over)], 0.9, 0);
}

function rain(): Take {
  const sec = 5.9, over = 0.5, r = rngFrom(43), out = blank(sec + over);
  const top = new Svf(3800, 0.5);
  for (let i = 0; i < out.length; i++) { top.run(r() * 2 - 1); out[i] = top.band * 0.12; }
  for (let i = 0; i < 1500; i++) hiss(out, r, { at: r() * (sec + over), t60: between(r, 0.006, 0.025), amp: 0.5 * r() ** 3 + 0.04, f: 1500 * 4 ** r(), q: 2 });
  for (let i = 0; i < 90; i++) { const f = between(r, 900, 2400); slide(out, r() * (sec + over - 0.1), f, f * 1.3, 0.02, 0.1 * r(), 0.05); }
  return finish([loopable(out, over)], 0.9, 0);
}

/** Cold air, and ice ticking and creaking as it tightens. */
function frost(): Take {
  const sec = 9.1, over = 0.9, r = rngFrom(44), out = blank(sec + over);
  const air = new Svf(5200, 1.2), breath = drift(sec, [1, 2, 5], 2);
  for (let i = 0; i < out.length; i++) { air.run(r() * 2 - 1); out[i] = air.band * 0.05 * (0.6 + 0.4 * breath(i / SR)); }
  for (let i = 0; i < 34; i++) {
    const at = r() * (sec + over - 0.7), f = pick(r, [2349, 2794, 3520, 4186, 4699, 5274]);
    ring(out, at, f, between(r, 0.03, 0.1), between(r, 0.2, 0.7));
    ring(out, at, f * 2.71, 0.03, 0.12);
  }
  for (let i = 0; i < 9; i++) {
    // a creak is a run of clicks that speeds up
    let at = r() * (sec + over - 0.5), gap = between(r, 0.012, 0.022);
    const f = between(r, 900, 2200);
    for (let k = 0; k < 16; k++) { ring(out, at, f * (1 + k * 0.015), 0.07, 0.02); at += gap; gap *= 0.95; }
  }
  return finish([loopable(out, over)], 0.9, 0);
}

function rumble(): Take {
  const sec = 6.7, over = 0.7, r = rngFrom(45), out = blank(sec + over);
  const low = new Svf(75, 0.9), mid = new Svf(170, 1.2), heave = drift(sec, [3, 7, 11], 0);
  for (let i = 0; i < out.length; i++) {
    const x = r() * 2 - 1, g = 0.7 + 0.3 * heave(i / SR);
    low.run(x); mid.run(x);
    // squashing adds overtones, so small speakers still carry it
    out[i] = Math.tanh((low.low * 4.5 + mid.band * 1.3) * g) * 0.7;
  }
  for (let i = 0; i < 60; i++) { const at = r() * (sec + over - 0.1); ring(out, at, between(r, 700, 2600), 0.05 * r(), 0.05); }
  return finish([loopable(out, over)], 0.9, 0);
}

/** A happy murmur: many small voices, each a buzz through two moving mouths. */
function crowd(): Take {
  const sec = 8.3, over = 0.8, r = rngFrom(46), out = blank(sec + over);
  const VOWELS = [[700, 1200], [530, 1850], [400, 2100], [450, 900], [600, 1500]] as const;
  for (let v = 0; v < 11; v++) {
    const base = v % 3 === 0 ? between(r, 110, 150) : between(r, 190, 330), size = base > 180 ? 1.15 : 1;
    const f1 = new Svf(500, 6), f2 = new Svf(1500, 9);
    const amp = between(r, 0.4, 1);
    let p = r(), t = r() * 0.6;
    while (t < sec + over) {
      const words = 2 + Math.floor(r() * 7), lift = between(r, 0.95, 1.35);
      for (let w = 0; w < words; w++) {
        const len = between(r, 0.09, 0.2), [a, b] = pick(r, VOWELS), pitch = base * lift * between(r, 0.92, 1.12);
        f1.set(a * size, 6); f2.set(b * size, 9);
        const i0 = Math.round(t * SR), n = Math.min(Math.round(len * SR), out.length - i0);
        for (let i = 0; i < n; i++) {
          p = (p + pitch * (1 - 0.12 * i / n) / SR) % 1;
          const x = (p < 0.5 ? p * 2 : 0) - 0.25;
          f1.run(x); f2.run(x);
          out[i0 + i]! += (f1.band + f2.band * 0.6) * Math.sin(Math.PI * i / n) * amp;
        }
        t += len + between(r, 0.01, 0.06);
      }
      t += between(r, 0.2, 1.3);
    }
  }
  const air = new Svf(900, 0.5);
  for (let i = 0; i < out.length; i++) { air.run(r() * 2 - 1); out[i]! += air.band * 0.09; }
  return finish([loopable(out, over)], 0.9, 0);
}

export const BEDS: Record<BedName, Bed> = {
  river: { make: river, gain: 0.2, dark: 1400, light: 6500 },
  wind: { make: wind, gain: 0.34, dark: 700, light: 6000 },
  rain: { make: rain, gain: 0.3, dark: 3000, light: 14000 },
  frost: { make: frost, gain: 0.34, dark: 5000, light: 16000 },
  rumble: { make: rumble, gain: 0.5, dark: 160, light: 2500 },
  crowd: { make: crowd, gain: 0.26, dark: 1200, light: 7000 },
};
export const BED_NAMES = Object.keys(BEDS) as BedName[];
export const bedLevel = (v: number): number => clamp(v, 0, 1);
