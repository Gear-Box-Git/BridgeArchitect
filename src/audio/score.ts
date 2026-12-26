import { between, pick, type Rng } from './dsp.ts';

/** The written and self-writing music. Nothing here makes sound: it only says which notes fall when. */
export type Instrument = 'celesta' | 'marimba' | 'pizzicato' | 'pad' | 'horn' | 'trumpet' | 'tuba' | 'pah' | 'snare' | 'drum' | 'cymbal';
export interface Note { at: number; ins: Instrument; midi: number; len: number; vel: number; pan?: number }
/** `at` and `len` are in beats. */
export interface Bar { beats: number; bpm: number; notes: Note[] }
export type Composer = () => Bar;
export type Mood = 'title' | 'build' | 'test' | 'festival';

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** scale step (any integer) above a key note */
const step = (key: number, n: number): number => key + 12 * Math.floor(n / 7) + MAJOR[((n % 7) + 7) % 7]!;
/** moves a note by octaves until it sits at or just above `floor` */
const above = (midi: number, floor: number): number => floor + ((((midi - floor) % 12) + 12) % 12);

function padChord(notes: Note[], key: number, degree: number, beats: number, vel: number, floor = 52): void {
  const tones = [0, 2, 4].map((d) => above(step(key, degree + d), floor));
  tones.forEach((m, i) => notes.push({ at: 0, ins: 'pad', midi: m, len: beats, vel, pan: (i - 1) * 0.4 }));
}

// ---------------------------------------------------------------- build: writes itself for as long as the player thinks
/** little shapes, as [scale steps above the chord note, beats] */
const SHAPES: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 1], [2, 0.5], [4, 2.5]],
  [[4, 1], [2, 0.5], [1, 0.5], [0, 2]],
  [[0, 0.5], [1, 0.5], [2, 1], [-1, 2]],
  [[4, 1.5], [5, 0.5], [4, 1], [2, 1]],
  [[2, 3]],
  [[0, 1], [4, 1], [2, 2]],
  [[7, 1.5], [4, 0.5], [2, 2]],
  [[2, 0.5], [4, 0.5], [2, 1], [0, 1]],
];
const ROADS: readonly (readonly number[])[] = [[0, 5, 3, 4], [0, 2, 3, 3], [5, 3, 0, 4], [1, 4, 0, 5], [3, 0, 1, 4], [0, 3, 0, 4], [3, 4, 2, 5], [0, 0, 3, 3]];
type Texture = 'air' | 'walk' | 'still' | 'sing' | 'hush';
const TEXTURES: readonly Texture[] = ['air', 'walk', 'still', 'sing', 'sing', 'walk', 'hush'];

function build(r: Rng): Composer {
  let bar = 0, length = 8, key = 62, sections = 0;
  let texture: Texture = 'air', road = ROADS[0]!, shape = SHAPES[0]!, figure = [0, 2, 4, 2];
  return () => {
    if (bar >= length) {
      bar = 0;
      sections++;
      const last = texture;
      while (texture === last) texture = pick(r, TEXTURES);
      length = texture === 'hush' ? 4 : 8;
      road = pick(r, ROADS);
      shape = pick(r, SHAPES);
      figure = pick(r, [[0, 2, 4, 2], [0, 4, 2, 4], [4, 2, 0, 2], [0, 4, 7, 4]]);
      if (sections % 3 === 0) {
        const next = key + pick(r, [5, -5, 7, -7, 2, -2]);
        key = next > 67 ? next - 12 : next < 57 ? next + 12 : next;
      }
    }
    const notes: Note[] = [];
    const degree = road[bar % 4]!, ending = bar % 4 === 3;
    const swell = 0.75 + 0.25 * Math.sin(Math.PI * bar / length);
    if (texture !== 'still') padChord(notes, key, degree, 4, (texture === 'air' ? 0.5 : 0.36) * swell);
    if (texture === 'walk' || texture === 'sing') {
      const root = above(step(key, degree), 38);
      notes.push({ at: 0, ins: 'pizzicato', midi: root, len: 2, vel: 0.5, pan: -0.15 });
      if (r() < 0.6) notes.push({ at: ending ? 3 : 2, ins: 'pizzicato', midi: r() < 0.5 ? root + 7 : root + 12, len: 1, vel: 0.32, pan: -0.15 });
    }
    if (texture === 'walk' || texture === 'still') {
      const beats = texture === 'walk' ? 8 : 4, base = above(step(key, degree), 55) - step(key, degree);
      for (let i = 0; i < beats; i++) {
        if (r() < (texture === 'walk' ? 0.22 : 0.12)) continue;
        notes.push({ at: i * 4 / beats + between(r, 0, 0.02), ins: 'marimba', midi: step(key, degree + figure[i % 4]!) + base, len: 1, vel: (i % 4 ? 0.2 : 0.3) * between(r, 0.8, 1.1) * swell, pan: 0.25 });
      }
    }
    const sings = texture === 'sing' ? (bar % 2 === 0 ? 0.9 : 0.35) : texture === 'walk' ? (bar % 4 < 2 ? 0.5 : 0.15) : texture === 'air' ? 0.3 : 0.12;
    if (r() < sings) {
      const lift = above(step(key, degree), 72) - step(key, degree);
      const tune = ending || r() < 0.25 ? shape.slice(-2) : shape;
      let at = r() < 0.3 ? 1 : 0;
      for (const [s, len] of tune) {
        if (at >= 4) break;
        notes.push({ at: at + between(r, 0, 0.03), ins: 'celesta', midi: step(key, degree + s) + lift, len, vel: between(r, 0.26, 0.38) * swell, pan: 0.1 });
        at += len;
      }
    }
    bar++;
    return { beats: 4, bpm: 64, notes };
  };
}

// ---------------------------------------------------------------- test: holds its breath
/** Stays below the strain chime's register, so a bell up high always means the bridge. */
function test(r: Rng): Composer {
  let bar = 0;
  const roots = [47, 47, 43, 45, 47, 47, 40, 42];
  return () => {
    const notes: Note[] = [];
    const root = roots[Math.floor(bar / 2) % roots.length]!;
    if (bar % 2 === 0) {
      notes.push({ at: 0, ins: 'pad', midi: root, len: 8, vel: 0.5 });
      notes.push({ at: 0, ins: 'pad', midi: root + 7, len: 8, vel: 0.36, pan: -0.3 });
      if (r() < 0.5) notes.push({ at: 2, ins: 'pad', midi: above(root + pick(r, [2, 12, 14]), 57), len: 5, vel: 0.24, pan: 0.4 });
    }
    // a slow heartbeat
    notes.push({ at: 0, ins: 'marimba', midi: above(root, 45), len: 1, vel: 0.4 }, { at: 0.5, ins: 'marimba', midi: above(root, 45), len: 1, vel: 0.22 });
    for (let i = 2; i < 8; i++) if (r() < 0.24) notes.push({ at: i / 2, ins: 'pizzicato', midi: above(root + pick(r, [0, 3, 7, 7, 10]), 52), len: 0.5, vel: between(r, 0.2, 0.4), pan: between(r, -0.5, 0.5) });
    if (r() < 0.25) notes.push({ at: pick(r, [1.5, 2.5, 3]), ins: 'celesta', midi: pick(r, [59, 62, 64, 66]), len: 2, vel: 0.3, pan: 0.3 });
    bar++;
    return { beats: 4, bpm: 72, notes };
  };
}

// ---------------------------------------------------------------- the town's own tune, for the title and the festival
type Line = readonly (readonly (readonly [number, number])[])[];
/** one row per bar of three: [note, beats], 0 is a rest */
const TOWN: Line = [
  [[78, 2], [81, 1]], [[83, 1.5], [81, 0.5], [78, 1]], [[79, 1], [78, 0.5], [76, 0.5], [74, 1]], [[76, 3]],
  [[78, 2], [81, 1]], [[86, 2], [83, 1]], [[81, 1], [79, 1], [76, 1]], [[81, 3]],
  [[83, 2], [79, 1]], [[81, 2], [78, 1]], [[79, 1], [78, 0.5], [76, 0.5], [71, 1]], [[73, 1], [76, 1], [79, 1]],
  [[78, 2], [74, 1]], [[71, 1], [74, 1], [79, 1]], [[78, 1.5], [76, 0.5], [73, 1]], [[74, 3]],
];
const TOWN_ROAD = [0, 5, 3, 4, 0, 5, 1, 4, 3, 0, 1, 4, 5, 3, 4, 0];
const HILL: Line = [
  [[83, 1], [81, 1], [79, 1]], [[81, 2], [76, 1]], [[81, 1], [78, 1], [73, 1]], [[74, 2], [78, 1]],
  [[79, 1], [78, 1], [76, 1]], [[76, 2], [73, 1]], [[74, 3]], [[0, 2], [76, 1]],
];
const HILL_ROAD = [3, 4, 2, 5, 1, 4, 0, 4];

function town(r: Rng, festival: boolean): Composer {
  const quiet: Line = [[], [], [], []];
  const parts = festival
    ? [{ line: TOWN, road: TOWN_ROAD, by: 0 }, { line: HILL, road: HILL_ROAD, by: 1 }, { line: TOWN, road: TOWN_ROAD, by: 2 }, { line: quiet, road: [0, 3, 0, 4], by: 0 }]
    : [{ line: quiet, road: [0, 5, 3, 4], by: 0 }, { line: TOWN, road: TOWN_ROAD, by: 0 }, { line: HILL, road: HILL_ROAD, by: 0 }, { line: TOWN, road: TOWN_ROAD, by: 1 }];
  let part = 0, bar = 0, total = 0;
  return () => {
    let now = parts[part]!;
    if (bar >= now.road.length) { bar = 0; part = (part + 1) % parts.length; now = parts[part]!; }
    const notes: Note[] = [], degree = now.road[bar]!, key = 62;
    // eight-bar waves of loudness
    const swell = festival ? 0.72 + 0.28 * Math.sin(Math.PI * (total % 8 + 0.5) / 8) : 0.85;
    padChord(notes, key, degree, 3, (festival ? 0.62 : 0.36) * swell, festival ? 50 : 54);
    if (festival) notes.push({ at: 0, ins: 'pad', midi: above(step(key, degree), 38), len: 3, vel: 0.5 * swell });
    const root = above(step(key, degree), 38), base = above(step(key, degree), 57) - step(key, degree);
    notes.push({ at: 0, ins: 'pizzicato', midi: root, len: 1, vel: 0.6 * swell, pan: -0.2 });
    if (festival) {
      [0, 2, 4, 7, 4, 2].forEach((d, i) => notes.push({ at: i / 2, ins: 'marimba', midi: step(key, degree + d) + base, len: 1, vel: (i ? 0.24 : 0.32) * swell, pan: 0.3 }));
    } else {
      for (const at of [1, 2]) for (const d of [2, 4]) notes.push({ at, ins: 'marimba', midi: step(key, degree + d) + base, len: 1, vel: 0.24, pan: 0.25 });
    }
    let at = 0;
    for (const [m, len] of now.line[bar] ?? []) {
      if (m) {
        const vel = (at ? 0.4 : 0.48) * swell;
        if (now.by !== 1 || !festival) notes.push({ at, ins: 'celesta', midi: m, len, vel, pan: 0.05 });
        if (now.by > 0) notes.push({ at, ins: 'horn', midi: m - 12, len, vel: vel * (festival ? 0.75 : 0.4), pan: -0.25 });
        if (now.by > 0 && len >= 1) notes.push({ at, ins: 'celesta', midi: m - (m % 12 === 2 || m % 12 === 9 ? 5 : 3) - (MAJOR.includes((m - 3 - key + 120) % 12) || m % 12 === 2 || m % 12 === 9 ? 0 : 1), len, vel: vel * 0.45, pan: 0.3 });
      }
      at += len;
    }
    if (!now.line[bar]?.length) [4, 2, 7].forEach((d, i) => { if (r() < 0.8) notes.push({ at: i, ins: 'celesta', midi: step(key, degree + d) + base + 12, len: 1, vel: 0.24 * swell, pan: 0.2 }); });
    bar++; total++;
    return { beats: 3, bpm: festival ? 96 : 108, notes };
  };
}

export const compose = (mood: Mood, r: Rng): Composer =>
  mood === 'build' ? build(r) : mood === 'test' ? test(r) : town(r, mood === 'festival');

// ---------------------------------------------------------------- the march: one beat is one step
type Tune = readonly (readonly [number, number, number])[];
/** [beat, note, beats] over sixteen steps */
const MARCH_A: Tune = [
  [0, 69, 0.7], [0.75, 69, 0.2], [1, 74, 0.9], [2, 78, 0.45], [2.5, 76, 0.45], [3, 74, 0.45], [3.5, 78, 0.45],
  [4, 81, 0.9], [5, 78, 0.45], [5.5, 74, 0.45], [6, 76, 1.3], [7.5, 69, 0.4],
  [8, 71, 0.7], [8.75, 71, 0.2], [9, 76, 0.9], [10, 79, 0.45], [10.5, 78, 0.45], [11, 76, 0.45], [11.5, 79, 0.45],
];
const TAIL_1: Tune = [[12, 78, 0.45], [12.5, 81, 0.45], [13, 73, 0.45], [13.5, 76, 0.45], [14, 74, 0.9], [15.5, 69, 0.4]];
const TAIL_2: Tune = [[12, 78, 0.22], [12.25, 79, 0.22], [12.5, 81, 0.45], [13, 83, 0.22], [13.25, 81, 0.22], [13.5, 73, 0.45], [14, 74, 0.45], [14.5, 74, 0.2], [14.75, 74, 0.2], [15, 74, 0.6]];
const MARCH_B: Tune = [
  [0, 71, 1.4], [1.5, 72, 0.4], [2, 74, 0.9], [3, 71, 0.9], [4, 76, 1.4], [5.5, 74, 0.4], [6, 74, 1.7],
  [8, 73, 0.9], [9, 76, 0.9], [10, 79, 1.4], [11.5, 78, 0.4], [12, 76, 0.45], [12.5, 78, 0.45], [13, 79, 0.45], [13.5, 76, 0.45], [14, 74, 0.9], [15, 69, 0.45], [15.5, 69, 0.4],
];
/** root and quality for each two steps */
type Chord = readonly [number, readonly number[]];
const D: Chord = [38, [66, 69]], A7: Chord = [33, [67, 73]], Em: Chord = [40, [67, 71]], G: Chord = [43, [67, 71]], C: Chord = [36, [67, 72]];
const ROAD_A = [D, D, D, A7, Em, A7, D, D], ROAD_B = [G, G, C, G, A7, A7, A7, D];
const FORM = [
  { tune: [...MARCH_A, ...TAIL_1], road: ROAD_A, soft: false }, { tune: [...MARCH_A, ...TAIL_2], road: ROAD_A, soft: false },
  { tune: MARCH_B, road: ROAD_B, soft: true }, { tune: [...MARCH_A, ...TAIL_2], road: ROAD_A, soft: false },
];
export const MARCH_STEPS = FORM.length * 16;

/** Everything the band plays on one step. */
export function marchStep(n: number): Note[] {
  const i = ((n % MARCH_STEPS) + MARCH_STEPS) % MARCH_STEPS, part = FORM[Math.floor(i / 16)]!, b = i % 16;
  const [root, tones] = part.road[Math.floor(b / 2)]!, notes: Note[] = [], loud = part.soft ? 0.75 : 1;
  const low = b % 2 ? (root > 38 ? root - 5 : root + 7) : root;
  if (b === 15 && !part.soft) [0, 0.5].forEach((at, k) => notes.push({ at, ins: 'tuba', midi: [45, 37][k]!, len: 0.4, vel: 0.7 }));
  else notes.push({ at: 0, ins: 'tuba', midi: low, len: 0.55, vel: b % 2 ? 0.66 : 0.8 });
  for (const m of tones) notes.push({ at: 0.5, ins: 'pah', midi: m, len: 0.25, vel: 0.26 * loud, pan: 0.35 });
  for (const [at, m, len] of part.tune) {
    if (Math.floor(at) !== b) continue;
    notes.push({ at: at - b, ins: 'trumpet', midi: m, len, vel: 0.5 * loud, pan: -0.2 });
    // the second trumpet takes the nearest chord note underneath
    const under = [root, ...tones].flatMap((t) => [t % 12 + 60, t % 12 + 72]).filter((t) => t <= m - 3).sort((x, y) => y - x)[0];
    if (under && len > 0.3) notes.push({ at: at - b, ins: 'trumpet', midi: under, len, vel: 0.26 * loud, pan: 0.2 });
  }
  const taps = b % 8 === 7 ? [0.5, 0.3, 0.4, 0.5] : b % 2 ? [0.55, 0, 0.32, 0.28] : [0.3, 0, 0.34, 0];
  taps.forEach((v, k) => { if (v) notes.push({ at: k / 4, ins: 'snare', midi: 60, len: 0.2, vel: v * 0.7 * loud, pan: 0.1 }); });
  if (b % 2 === 0) notes.push({ at: 0, ins: 'drum', midi: 60, len: 0.4, vel: 0.5 });
  if (b === 0 && i !== 0) notes.push({ at: 0, ins: 'cymbal', midi: 60, len: 1, vel: 0.22 });
  return notes;
}
