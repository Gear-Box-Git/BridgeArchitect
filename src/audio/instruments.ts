import { SR, Svf, blank, finish, hiss, hz, ring, rngFrom, slide, type Rng, type Take } from './dsp.ts';

/** Partials of a struck porcelain cup: nothing lines up with a harmonic, and close pairs beat. */
const CUP: readonly [number, number, number][] = [
  [1, 1, 1], [1.006, 0.45, 0.9], [2.71, 0.55, 0.6], [2.735, 0.25, 0.5], [4.95, 0.36, 0.36], [7.83, 0.22, 0.22], [10.9, 0.12, 0.13],
];
export function porcelain(out: Float32Array, at: number, f: number, amp: number, t60: number, bright = 1): void {
  for (const [ratio, a, d] of CUP) ring(out, at, f * ratio, amp * a * (ratio > 2 ? bright : 1), t60 * d);
}

/** The strain chime: bright tick, then a short cup ring. */
export function chime(midi: number): Take {
  const f = hz(midi), out = blank(1.1), r = rngFrom(midi * 31);
  hiss(out, r, { t60: 0.012, amp: 0.5, f: 6500, kind: 'high' });
  porcelain(out, 0, f, 0.5, 0.95);
  return finish([out]);
}

export function celesta(midi: number): Take {
  const f = hz(midi), out = blank(2.6);
  const long = Math.min(2.4, 2.1 * (523 / f) ** 0.35);
  ring(out, 0, f, 0.6, long, 0.002);
  ring(out, 0, f * 1.0015, 0.25, long * 0.8, 0.002);
  ring(out, 0, f * 2, 0.1, long * 0.5, 0.002);
  ring(out, 0, f * 4.02, 0.2, long * 0.28);
  ring(out, 0, f * 9.6, 0.05, 0.12);
  hiss(out, rngFrom(midi), { t60: 0.03, amp: 0.05, f: 900 });
  return finish([out]);
}

export function marimba(midi: number): Take {
  const f = hz(midi), out = blank(1.5);
  const long = Math.min(1.35, 1.0 * (262 / f) ** 0.5);
  ring(out, 0, f, 0.8, long, 0.0025);
  ring(out, 0, f * 3.93, 0.16, long * 0.25, 0.001);
  ring(out, 0, f * 9.3, 0.05, 0.06);
  hiss(out, rngFrom(midi + 7), { t60: 0.035, amp: 0.14, f: 500, q: 0.7 });
  return finish([out]);
}

/** Plucked string: a noise burst going round a damped delay line. */
export function pizzicato(midi: number): Take {
  const f = hz(midi), out = blank(1.1), r = rngFrom(midi + 99);
  const period = SR / f - 0.5, len = Math.floor(period), frac = period - len;
  const line = new Float32Array(len + 1);
  const soft = new Svf(Math.min(3200, f * 7), 0.6);
  for (let i = 0; i <= len; i++) { soft.run(r() * 2 - 1); line[i] = soft.low; }
  let at = 0, prev = 0;
  const damp = 10 ** (-3 / (f * 0.85));
  for (let i = 0; i < out.length; i++) {
    const a = line[at]!, b = line[(at + 1) % (len + 1)]!;
    // reading between two samples keeps high notes in tune
    const v = b * (1 - frac) + a * frac;
    line[at] = 0.5 * (v + prev) * damp;
    prev = v;
    out[i] = v * Math.min(1, i / 60);
    at = (at + 1) % (len + 1);
  }
  ring(out, 0, f, 0.12, 0.5, 0.003);
  return finish([out], 0.9, 0.05);
}

export interface Brass { sec: number; bright: number; harmonics?: number; scoop?: number; vibrato?: number }
/** Brass by adding harmonics that open up as the note gets louder, the way a real horn does. */
export function brass(midi: number, o: Brass): Take {
  const f = hz(midi), out = blank(o.sec + 0.12), r = rngFrom(midi * 7 + Math.round(o.sec * 100));
  const count = Math.min(o.harmonics ?? 16, Math.floor(15000 / f));
  const shape: number[] = [];
  for (let k = 1; k <= count; k++) {
    const fk = f * k;
    // a gentle bump around 1.4 kHz gives the bell of a trumpet
    shape.push(k ** -0.55 * (1 + 0.9 * Math.exp(-(((fk - 1400) / 900) ** 2))));
  }
  const amp = new Float64Array(count);
  let phase = 0;
  const attack = 0.028, release = 0.11;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const up = Math.min(1, t / attack), down = Math.min(1, Math.max(0, (o.sec + 0.1 - t) / release));
    const env = up * down * (0.78 + 0.22 * Math.exp(-t * 14));
    if (i % 64 === 0) {
      const open = Math.max(0.02, env) * o.bright;
      for (let k = 0; k < count; k++) amp[k] = shape[k]! * Math.exp(-k * 0.3 / open);
    }
    const wob = 1 + (o.vibrato ?? 0.004) * Math.min(1, t * 3) * Math.sin(2 * Math.PI * 5.4 * t) - (o.scoop ?? 0.02) * Math.exp(-t * 55);
    phase += 2 * Math.PI * f * wob / SR;
    // sin(kx) from the two before it: one sine per sample however many harmonics
    const c = 2 * Math.cos(phase);
    let a = 0, b = Math.sin(phase), sum = 0;
    for (let k = 0; k < count; k++) {
      sum += b * amp[k]!;
      const next = c * b - a;
      a = b; b = next;
    }
    out[i] = (sum + (r() - 0.5) * 0.05 * Math.exp(-t * 30)) * env;
  }
  return finish([out]);
}
export const trumpet = (midi: number, sec = 0.7): Take => brass(midi, { sec, bright: 1.05 });
export const tuba = (midi: number, sec = 0.42): Take => brass(midi, { sec, bright: 0.62, harmonics: 14, scoop: 0.05, vibrato: 0 });
/** a soft horn for warm chords and the off-beat "pah" */
export const horn = (midi: number, sec = 0.9): Take => brass(midi, { sec, bright: 0.42, harmonics: 10, scoop: 0.012 });

export function snare(r: Rng, tight = 1): Take {
  const out = blank(0.26);
  ring(out, 0, 196, 0.5, 0.09);
  ring(out, 0, 331, 0.3, 0.06);
  hiss(out, r, { t60: 0.17 * tight, amp: 0.55, f: 1900, kind: 'high' });
  hiss(out, r, { t60: 0.05, amp: 0.5, f: 3600, q: 1 });
  return finish([out]);
}
export function bassDrum(): Take {
  const out = blank(0.5);
  slide(out, 0, 120, 62, 0.03, 0.8, 0.4);
  hiss(out, rngFrom(3), { t60: 0.05, amp: 0.35, f: 700, kind: 'low' });
  return finish([out]);
}
export function cymbal(): Take {
  const out = blank(1.4), r = rngFrom(12);
  hiss(out, r, { t60: 1.25, amp: 0.4, f: 5200, kind: 'high', attack: 0.003 });
  for (let i = 0; i < 14; i++) ring(out, 0, 2100 + r() * 6500, 0.05, 0.4 + r() * 0.6);
  return finish([out]);
}
