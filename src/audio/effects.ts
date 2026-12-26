import type { SoundName } from '../contracts.ts';
import { SR, Svf, between, blank, blend, clamp, finish, hiss, hz, ring, rngFrom, slide, type Rng, type Take } from './dsp.ts';
import { bassDrum, celesta, cymbal, marimba, porcelain, snare, trumpet, tuba } from './instruments.ts';

/** One little piece of broken porcelain landing. */
function shard(out: Float32Array, r: Rng, at: number, f: number, amp: number): void {
  const long = between(r, 0.05, 0.2) * (2500 / f) ** 0.3;
  ring(out, at, f, amp, long);
  ring(out, at, f * between(r, 1.45, 1.8), amp * 0.6, long * 0.7);
  ring(out, at, f * between(r, 2.3, 2.9), amp * 0.4, long * 0.5);
  hiss(out, r, { at, t60: 0.012, amp: amp * 0.8, f: 5000, kind: 'high' });
}
const spread = (r: Rng, lo: number, hi: number): number => lo * (hi / lo) ** r();

function debris(ch: Take, r: Rng, count: number, from: number, until: number, amp: number): void {
  for (let i = 0; i < count; i++) {
    const u = r() ** 1.9;
    const at = from + (until - from) * u;
    const a = amp * (1 - u * 0.75) * between(r, 0.35, 1), f = spread(r, 1300, 7200), side = r();
    // each shard lands somewhere between the speakers
    const one = blank(0.32);
    shard(one, r, 0, f, a);
    if (r() < 0.45) shard(one, r, between(r, 0.05, 0.11), f * 1.02, a * 0.45);
    ch.forEach((out, c) => blend(out, one, at + c * 0.0002, Math.sqrt(c ? side : 1 - side)));
  }
}

const wood = (out: Float32Array, r: Rng, at: number, f: number, amp: number, long = 0.13): void => {
  ring(out, at, f, amp, long);
  ring(out, at, f * 2.42, amp * 0.5, long * 0.6);
  ring(out, at, f * 4.1, amp * 0.25, long * 0.35);
  hiss(out, r, { at, t60: 0.02, amp: amp * 0.5, f: 1800, q: 0.6 });
};

/** Glottal pulse: opens slowly, shuts quickly, which is what makes a buzz sound like a throat. */
const throat = (p: number): number => (p < 0.42 ? 0.5 - 0.5 * Math.cos(Math.PI * p / 0.42) : p < 0.58 ? Math.cos(Math.PI / 2 * (p - 0.42) / 0.16) : 0);

interface Voice {
  sec: number;
  pitch: (t: number) => number;
  loud: (t: number) => number;
  /** breath 0..1 against buzz */
  breath: (t: number) => number;
  /** four formant frequencies at time t */
  mouth: (t: number) => readonly [number, number, number, number];
  width?: readonly [number, number, number, number];
  gains?: readonly [number, number, number, number];
}
function speak(r: Rng, v: Voice): Float32Array<ArrayBuffer> {
  const out = blank(v.sec);
  const width = v.width ?? [80, 110, 160, 240], gains = v.gains ?? [1, 0.7, 0.45, 0.25];
  const f0 = v.mouth(0);
  const bands = f0.map((f, i) => new Svf(f, f / width[i]!));
  let p = 0, last = 0, pitch = v.pitch(0), loud = 0, breath = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    if (i % 32 === 0) {
      pitch = v.pitch(t) * (1 + (r() - 0.5) * 0.012);
      loud = v.loud(t); breath = v.breath(t);
      v.mouth(t).forEach((f, k) => bands[k]!.set(f, f / width[k]!));
    }
    p = (p + pitch / SR) % 1;
    const g = throat(p), buzz = (g - last) * 9;
    last = g;
    const x = buzz * (1 - breath) + (r() * 2 - 1) * breath * 0.55;
    let sum = 0;
    for (let k = 0; k < 4; k++) { bands[k]!.run(x); sum += bands[k]!.band * gains[k]!; }
    out[i] = sum * loud;
  }
  return out;
}
/** Straight lines between [time, value] points. */
const path = (points: readonly (readonly [number, number])[]) => (t: number): number => {
  for (let i = 1; i < points.length; i++) {
    const [t0, v0] = points[i - 1]!, [t1, v1] = points[i]!;
    if (t <= t1) return v0 + (v1 - v0) * clamp((t - t0) / (t1 - t0), 0, 1);
  }
  return points[points.length - 1]![1];
};

export function bleat(r: Rng): Take {
  const sec = between(r, 0.85, 1.1), base = between(r, 285, 345);
  // the shake is a throat opening and shutting, so it moves loudness, pitch and mouth together
  let ph = 0;
  const shakeAt: number[] = [];
  for (let i = 0; i < sec * SR / 32 + 2; i++) {
    const t = i * 32 / SR;
    shakeAt.push(0.5 + 0.5 * Math.sin(ph));
    ph += 2 * Math.PI * (t < 0.12 ? 2 : 12.5 - 4.5 * t / sec) * 32 / SR;
  }
  const shake = (t: number): number => (t < 0.12 ? 1 : shakeAt[Math.min(shakeAt.length - 1, Math.round(t * SR / 32))]!);
  const open = path([[0, 0], [0.07, 0], [0.13, 1], [sec * 0.8, 0.9], [sec, 0.6]]);
  const line = path([[0, 0.82], [0.12, 1.06], [0.3, 1.1], [sec, 0.84]]);
  const env = path([[0, 0], [0.02, 0.3], [0.08, 0.35], [0.14, 1], [sec * 0.75, 0.8], [sec, 0]]);
  return finish([speak(r, {
    sec,
    pitch: (t) => base * line(t) * (0.93 + 0.1 * shake(t)),
    loud: (t) => env(t) * (0.18 + 0.82 * shake(t) ** 1.4),
    breath: (t) => 0.1 + 0.12 * (1 - shake(t)),
    mouth: (t) => { const o = open(t); return [260 + 480 * o, 1050 + 850 * o, 2500 + 250 * o, 3700]; },
    width: [90, 130, 190, 300], gains: [0.9, 1, 0.75, 0.4],
  })]);
}

export function shout(r: Rng): Take {
  const base = between(r, 225, 250), sec = 0.52;
  const mouth = (s: number) => (t: number): readonly [number, number, number, number] => {
    const g = clamp((t - 0.2) / 0.2, 0, 1);
    return [(640 - 270 * g) * s, (1850 + 420 * g) * s, (2650 + 250 * g) * s, 3850 * s];
  };
  return finish([speak(r, {
    sec,
    pitch: path([[0, base], [0.07, base * 1.1], [0.17, base * 1.55], [0.3, base * 1.4], [sec, base * 0.92]]),
    loud: path([[0, 0], [0.03, 0.45], [0.06, 0.55], [0.1, 1], [0.3, 0.9], [sec - 0.02, 0]]),
    breath: path([[0, 1], [0.05, 1], [0.085, 0.08], [0.35, 0.08], [sec, 0.4]]),
    mouth: mouth(1.04), gains: [1, 0.85, 0.55, 0.3],
  })]);
}

function crack(r: Rng): Take {
  const out = blank(0.42);
  const f = between(r, 1700, 2300);
  slide(out, 0, 420, 170, 0.008, 0.45, 0.09, 0.0005);
  for (const [at, a] of [[0, 1], [between(r, 0.009, 0.014), 0.55], [between(r, 0.026, 0.036), 0.7], [between(r, 0.055, 0.075), 0.3]] as const) {
    hiss(out, r, { at, t60: 0.02, amp: a, f: 3800, q: 0.6, attack: 0.0002 });
    shard(out, r, at, f * between(r, 0.8, 1.5), a * 0.4);
  }
  porcelain(out, 0, f, 0.16, 0.3);
  return finish([out], 0.9, 0.02, 3);
}

function snap(r: Rng): Take {
  const ch = [blank(1.2), blank(1.2)];
  const mid = blank(1.1);
  slide(mid, 0, 260, 72, 0.018, 1, 0.3, 0.0006);
  hiss(mid, r, { t60: 0.05, amp: 1.5, f: 2600, q: 0.5, attack: 0.0002 });
  hiss(mid, r, { at: 0.016, t60: 0.14, amp: 0.7, f: 1500, to: 600, q: 0.6 });
  porcelain(mid, 0.001, between(r, 900, 1120), 0.42, 0.55);
  porcelain(mid, 0.02, between(r, 1500, 1800), 0.25, 0.4);
  for (const out of ch) blend(out, mid, 0, 1);
  debris(ch, r, 16, 0.07, 0.95, 0.4);
  return finish(ch, 0.9, 0.02, 3.2);
}

function collapse(r: Rng): Take {
  const ch = [blank(3.4), blank(3.4)];
  for (const [c, out] of ch.entries()) {
    hiss(out, r, { t60: 1.9, amp: 1.3, f: 260, to: 90, kind: 'low', q: 0.8, attack: 0.01 });
    hiss(out, r, { at: 0.05, t60: 1.6, amp: 0.32, f: 2400, to: 700, q: 0.5, attack: 0.05 });
    // big plates arriving one after another, nearer one side than the other
    for (let i = 0; i < 7; i++) {
      const rr = rngFrom(900 + i), at = i === 0 ? 0 : between(rr, 0.08, 1.15), near = (i + c) % 2 ? 1 : 0.6;
      const a = (i ? between(rr, 0.35, 0.75) : 1) * near;
      slide(out, at, 190, between(rr, 52, 78), 0.02, a, 0.35);
      hiss(out, r, { at, t60: 0.07, amp: a, f: 2300, q: 0.5, attack: 0.0004 });
      porcelain(out, at, between(rr, 620, 1300), a * 0.32, 0.5);
    }
  }
  debris(ch, r, 95, 0.03, 2.9, 0.42);
  return finish(ch, 0.9, 0.02, 4);
}

function bubbles(out: Float32Array, r: Rng, count: number, from: number, until: number, amp: number): void {
  for (let i = 0; i < count; i++) {
    const f = spread(r, 420, 1900), u = r();
    slide(out, from + (until - from) * u, f, f * between(r, 1.3, 2.1), 0.05, amp * between(r, 0.3, 1) * (1 - u * 0.6), between(r, 0.05, 0.13), 0.004);
  }
}
function splash(r: Rng): Take {
  const ch = [blank(1.7), blank(1.7)];
  const mid = blank(0.7);
  slide(mid, 0, 210, 82, 0.05, 0.9, 0.32, 0.004);
  slide(mid, 0.09, 260, 620, 0.07, 0.35, 0.2, 0.01);
  for (const out of ch) {
    blend(out, mid, 0, 1);
    hiss(out, r, { t60: 0.35, amp: 1, f: 3400, to: 900, q: 0.5, attack: 0.004 });
    hiss(out, r, { at: 0.07, t60: 1.35, amp: 0.6, f: 4200, to: 1300, q: 0.5, attack: 0.09 });
    bubbles(out, r, 26, 0.12, 1.3, 0.22);
  }
  return finish(ch, 0.9, 0.02, 2.4);
}

function log(r: Rng): Take {
  const out = blank(0.9);
  slide(out, 0, 150, 78, 0.03, 1, 0.38, 0.0015);
  wood(out, r, 0, between(r, 205, 235), 0.7, 0.28);
  wood(out, r, 0.07, 340, 0.25, 0.14);
  porcelain(out, 0.002, 1150, 0.12, 0.35);
  hiss(out, r, { at: 0.02, t60: 0.7, amp: 0.3, f: 1500, to: 500, q: 0.5, attack: 0.05 });
  bubbles(out, r, 8, 0.12, 0.7, 0.12);
  return finish([out], 0.9, 0.02, 1.8);
}

function place(r: Rng): Take {
  const out = blank(0.6);
  const f = 1480 * 2 ** (between(r, -0.8, 0.8) / 12);
  porcelain(out, 0, f, 0.55, 0.42, 0.9);
  porcelain(out, between(r, 0.042, 0.055), f * 1.19, 0.2, 0.26, 0.9);
  ring(out, 0, 410, 0.4, 0.07, 0.001);
  hiss(out, r, { t60: 0.02, amp: 0.3, f: 3000 });
  return finish([out], 0.9, 0.02, 1.6);
}
function remove(r: Rng): Take {
  const out = blank(0.4);
  hiss(out, r, { t60: 0.16, amp: 0.3, f: 1300, to: 3600, q: 1.2, attack: 0.05 });
  porcelain(out, 0.07, 1180 * 2 ** (between(r, -0.6, 0.6) / 12), 0.4, 0.24, 0.7);
  return finish([out]);
}

function clatter(r: Rng): Take {
  const out = blank(1.1);
  let at = 0, gap = 0.15;
  for (let i = 0; i < 10; i++) {
    const a = 0.9 * 0.8 ** i;
    wood(out, r, at, spread(r, 330, 760), a, between(r, 0.1, 0.18));
    slide(out, at, 170, 105, 0.02, a * 0.5, 0.12);
    at += gap * between(r, 0.65, 1.2);
    gap *= 0.84;
  }
  return finish([out], 0.9, 0.02, 2);
}

const simple = (sec: number, make: (out: Float32Array<ArrayBuffer>, r: Rng) => void) => (r: Rng): Take => {
  const out = blank(sec);
  make(out, r);
  return finish([out]);
};

function fanfare(r: Rng): Take {
  const ch = [blank(3.9), blank(3.9)];
  const put = (src: Take, at: number, gain: number, pan: number): void => ch.forEach((out, c) => blend(out, src[0]!, at, gain * Math.sqrt(c ? 0.5 + pan / 2 : 0.5 - pan / 2)));
  const b = 0.4;
  // [beat, first trumpet, second trumpet, beats]
  const tune = [[0, 69, 66, 0.3], [0.33, 69, 66, 0.3], [0.67, 69, 66, 0.3], [1, 74, 69, 0.9], [2, 78, 74, 0.6], [2.67, 76, 73, 0.3], [3, 78, 74, 0.6], [3.67, 79, 76, 0.3], [4, 81, 78, 3.2]] as const;
  for (const [at, hi, lo, len] of tune) {
    put(trumpet(hi, len * b), at * b, 0.5, -0.35);
    put(trumpet(lo, len * b), at * b + 0.008, 0.38, 0.35);
  }
  put(trumpet(74, 3.2 * b), 4 * b, 0.32, 0);
  for (const [at, m, len] of [[1, 50, 0.9], [2, 45, 0.9], [3, 45, 0.9], [4, 38, 1.6], [6, 38, 0.6]] as const) put(tuba(m, len * b), at * b, 0.6, 0);
  for (let i = 0; i < 24; i++) put(snare(r, 0.7), (2 + i / 12) * b, 0.06 + 0.2 * (i / 24) ** 1.5, 0.1);
  put(snare(r), 4 * b, 0.4, 0.1);
  put(bassDrum(), 4 * b, 0.6, 0);
  put(cymbal(), 4 * b, 0.3, 0.2);
  [86, 90, 93, 98].forEach((m, i) => put(celesta(m), (5 + i * 0.25) * b, 0.2, i / 4 - 0.4));
  return finish(ch);
}

/** Every named sound: how to make it, how many versions, how loud, and how much room it gets. */
export interface Effect { make: (r: Rng) => Take; takes: number; gain: number; room: number }
export const EFFECTS: Record<SoundName, Effect> = {
  click: { takes: 3, gain: 0.2, room: 0.05, make: simple(0.12, (o, r) => { porcelain(o, 0, 2350, 0.5, 0.09, 0.6); ring(o, 0, 620, 0.5, 0.04); hiss(o, r, { t60: 0.01, amp: 0.3, f: 3000 }); }) },
  hover: { takes: 2, gain: 0.06, room: 0.05, make: simple(0.08, (o) => { ring(o, 0, 1760, 0.6, 0.06, 0.003); ring(o, 0, 4750, 0.12, 0.03); }) },
  place: { takes: 5, gain: 0.36, room: 0.16, make: place },
  remove: { takes: 3, gain: 0.34, room: 0.12, make: remove },
  deny: { takes: 1, gain: 0.22, room: 0.06, make: simple(0.42, (o) => { blend(o, marimba(55)[0]!.subarray(0, 5000), 0, 0.8); blend(o, marimba(54)[0]!.subarray(0, 11000), 0.12, 0.9); }) },
  frameDrop: { takes: 2, gain: 0.55, room: 0.22, make: clatter },
  crack: { takes: 6, gain: 0.55, room: 0.2, make: crack },
  snap: { takes: 4, gain: 0.85, room: 0.32, make: snap },
  collapse: { takes: 2, gain: 1, room: 0.35, make: collapse },
  splash: { takes: 3, gain: 0.6, room: 0.22, make: splash },
  poleOn: { takes: 3, gain: 0.55, room: 0.16, make: simple(0.3, (o, r) => { wood(o, r, 0, between(r, 470, 520), 0.8, 0.13); slide(o, 0, 190, 120, 0.02, 0.6, 0.12); porcelain(o, 0.003, 1900, 0.06, 0.18); }) },
  poleOff: { takes: 2, gain: 0.3, room: 0.12, make: simple(0.24, (o, r) => { wood(o, r, 0, 640, 0.6, 0.08); hiss(o, r, { at: 0.01, t60: 0.12, amp: 0.2, f: 900, to: 2200 }); }) },
  shout: { takes: 3, gain: 0.5, room: 0.5, make: shout },
  bleat: { takes: 4, gain: 0.42, room: 0.18, make: bleat },
  log: { takes: 3, gain: 0.75, room: 0.24, make: log },
  pass: {
    takes: 1, gain: 0.44, room: 0.3, make: simple(3, (o) => {
      [62, 66, 69, 74].forEach((m, i) => { blend(o, marimba(m)[0]!, i * 0.13, 0.55); blend(o, celesta(m + 12)[0]!, i * 0.13, 0.5); });
      [90, 93, 98].forEach((m, i) => blend(o, celesta(m)[0]!, 0.56 + i * 0.09, 0.22));
      blend(o, marimba(50)[0]!, 0.39, 0.6);
    }),
  },
  fail: {
    takes: 1, gain: 0.34, room: 0.26, make: simple(2.4, (o) => {
      // a tuba shrug: kind, a little rueful, never a scolding
      [[57, 0], [56, 0.27], [55, 0.54]].forEach(([m, at]) => { blend(o, tuba(m! - 12, 0.2)[0]!, at!, 0.6); blend(o, marimba(m!)[0]!, at!, 0.5); });
      blend(o, tuba(42, 0.75)[0]!, 0.85, 0.75);
      blend(o, marimba(54)[0]!, 0.85, 0.5);
      blend(o, celesta(69)[0]!, 0.85, 0.2);
    }),
  },
  stamp: { takes: 2, gain: 0.6, room: 0.1, make: simple(0.5, (o, r) => { slide(o, 0, 170, 74, 0.02, 1, 0.2); hiss(o, r, { t60: 0.05, amp: 0.7, f: 1100, q: 0.5 }); wood(o, r, 0.004, 300, 0.4, 0.08); porcelain(o, 0.004, 1560, 0.09, 0.3); hiss(o, r, { at: 0.13, t60: 0.05, amp: 0.1, f: 2600 }); }) },
  fanfare: { takes: 1, gain: 0.7, room: 0.3, make: fanfare },
  day: { takes: 1, gain: 0.26, room: 0.4, make: simple(3, (o) => { [[74, 0], [69, 0.42], [78, 0.84]].forEach(([m, at]) => { const f = hz(m!); porcelain(o, at!, f / 2, 0.4, 1.7, 0.45); blend(o, celesta(m!)[0]!, at!, 0.35); }); }) },
};
