/** Plain-number synthesis: everything here works without WebAudio, so it can be tested in Node. */
export const SR = 44100;
/** One rendered sound, one array per channel. */
export type Take = Float32Array<ArrayBuffer>[];
export type Rng = () => number;

export function rngFrom(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (r: Rng, lo: number, hi: number): number => lo + (hi - lo) * r();
export const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(r() * list.length))]!;
export const clamp = (v: number, lo: number, hi: number): number => (v > lo ? (v < hi ? v : hi) : lo);
export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
export const blank = (sec: number): Float32Array<ArrayBuffer> => new Float32Array(Math.ceil(sec * SR));

/** Trapezoidal state-variable filter; stays stable while its frequency moves. */
export class Svf {
  low = 0; band = 0; high = 0;
  private s1 = 0; private s2 = 0;
  private k = 1; private a1 = 0; private a2 = 0; private a3 = 0;
  constructor(f: number, q: number) { this.set(f, q); }
  set(f: number, q: number): void {
    const g = Math.tan(Math.PI * clamp(f, 10, SR * 0.45) / SR);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  run(x: number): void {
    const v3 = x - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.low = v2;
    this.band = v1 * this.k;
    this.high = x - this.k * v1 - v2;
  }
}

/** Adds a dying sine. `t60` is the time to fall by 60 dB. */
export function ring(out: Float32Array, at: number, f: number, amp: number, t60: number, attack = 0.0006): void {
  if (f > SR * 0.45) return;
  const i0 = Math.max(0, Math.round(at * SR));
  const n = Math.min(out.length - i0, Math.ceil(t60 * SR * 1.15));
  const r = Math.exp(-6.91 / (t60 * SR));
  const w = 2 * Math.PI * f / SR;
  const c = 2 * r * Math.cos(w), r2 = r * r;
  const up = Math.max(1, attack * SR);
  let y1 = amp * r * Math.sin(w), y2 = 0;
  for (let i = 0; i < n; i++) {
    out[i0 + i]! += i < up ? y2 * (i / up) : y2;
    const y = c * y1 - r2 * y2;
    y2 = y1; y1 = y;
  }
}

export interface Hiss {
  at?: number; t60: number; amp: number; f: number; to?: number; q?: number; kind?: 'low' | 'band' | 'high'; attack?: number;
}
/** Adds a dying burst of filtered noise, its filter gliding from `f` to `to`. */
export function hiss(out: Float32Array, r: Rng, o: Hiss): void {
  const i0 = Math.round((o.at ?? 0) * SR);
  const n = Math.min(out.length - i0, Math.ceil(o.t60 * SR * 1.1));
  const filter = new Svf(o.f, o.q ?? 0.8);
  const to = o.to ?? o.f, kind = o.kind ?? 'band';
  const fall = Math.exp(-6.91 / (o.t60 * SR));
  const up = Math.max(1, (o.attack ?? 0.0008) * SR);
  let env = o.amp;
  for (let i = 0; i < n; i++) {
    if (to !== o.f && i % 32 === 0) filter.set(o.f * (to / o.f) ** (i / n), o.q ?? 0.8);
    filter.run(r() * 2 - 1);
    const v = kind === 'low' ? filter.low : kind === 'band' ? filter.band : filter.high;
    out[i0 + i]! += v * env * (i < up ? i / up : 1);
    env *= fall;
  }
}

/** A sine that slides in pitch: thumps, bubbles, drops. */
export function slide(out: Float32Array, at: number, f0: number, f1: number, bend: number, amp: number, t60: number, attack = 0.002): void {
  const i0 = Math.round(at * SR);
  const n = Math.min(out.length - i0, Math.ceil(t60 * SR * 1.1));
  const fall = Math.exp(-6.91 / (t60 * SR)), pull = Math.exp(-1 / (bend * SR));
  const up = Math.max(1, attack * SR);
  let phase = 0, env = amp, d = f0 - f1;
  for (let i = 0; i < n; i++) {
    out[i0 + i]! += Math.sin(phase) * env * (i < up ? i / up : 1);
    phase += 2 * Math.PI * (f1 + d) / SR;
    d *= pull; env *= fall;
  }
}

/** Mixes one sound into another. */
export function blend(out: Float32Array, src: Float32Array, at: number, gain: number): void {
  const i0 = Math.round(at * SR);
  const n = Math.min(src.length, out.length - i0);
  for (let i = 0; i < n; i++) out[i0 + i]! += src[i]! * gain;
}

/**
 * Removes any offset, fades the last few milliseconds and brings the loudest sample to `peak`.
 * `drive` rounds off the first spike, so that short hits sound as loud as they measure.
 */
export function finish(take: Take, peak = 0.9, tail = 0.02, drive = 0): Take {
  let top = 0;
  for (const ch of take) {
    let x1 = 0, y1 = 0;
    const k = 1 - 2 * Math.PI * 22 / SR;
    for (let i = 0; i < ch.length; i++) {
      const x = ch[i]!;
      y1 = x - x1 + k * y1;
      x1 = x;
      ch[i] = y1;
    }
    const n = Math.min(ch.length, Math.round(tail * SR));
    for (let i = 0; i < n; i++) ch[ch.length - 1 - i]! *= i / n;
    for (let i = 0; i < ch.length; i++) top = Math.max(top, Math.abs(ch[i]!));
  }
  if (top === 0) return take;
  const full = drive ? Math.tanh(drive) : 1;
  for (const ch of take) for (let i = 0; i < ch.length; i++) {
    const x = ch[i]! / top;
    ch[i] = peak * (drive ? Math.tanh(x * drive) / full : x);
  }
  return take;
}

/** Folds the end of a bed back over its start so it can loop without a seam. */
export function loopable(ch: Float32Array<ArrayBuffer>, overlap: number): Float32Array<ArrayBuffer> {
  const n = Math.round(overlap * SR), len = ch.length - n;
  const out = ch.slice(0, len);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI / 2;
    out[i] = ch[i]! * Math.sin(a) + ch[len + i]! * Math.cos(a);
  }
  return out;
}
