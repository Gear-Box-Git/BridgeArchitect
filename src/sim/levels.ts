import type { Level, TestKind } from './types.ts';

const base: Level = {
  id: '', name: '', rule: '', brief: '',
  bays: 10, bay: 3, hasFrame: true, hasRiver: true, piers: [3, 7], days: 12, clay: 40, light: 34,
  stock: { slab: 10, arch: 10, post: 11, cable: 4, brace: 6, spring: 4 },
  order: ['weight', 'band', 'flood', 'wind', 'frost', 'quake'],
  cart: 2.6, bandHz: 2, band: 0.9, gale: 0.8, logs: 20, frost: 5e-4, quakeX: 0.009, quakeY: 0.004, quakeZ: 0.01, quakeRoll: 0.006, quakeShake: 0.0006,
  windBase: 0, ledge: 0, thaw: 0, creep: 0,
};

export const LEVELS: Level[] = [
  {
    ...base, id: 'potters', name: 'Potters’ Gap',
    rule: 'A short, calm gap by the kilns.',
    brief: 'Close the arch from cliff to cliff and stand a post on every joint. Watch the crackle: the brightest piece breaks first.',
    bays: 8, piers: [3, 5], stock: { slab: 8, arch: 8, post: 9, cable: 4, brace: 6, spring: 4 },
    order: ['weight', 'flood', 'band', 'wind', 'frost', 'quake'],
    cart: 4, bandHz: 2.8, band: 1.2, gale: 1.2, frost: 7e-4, quakeX: 0.0095, quakeRoll: 0.0085, quakeShake: 0.0007,
  },
  {
    ...base, id: 'narrows', name: 'Whistling Narrows',
    rule: 'The wind never stops here.',
    brief: 'Every test comes with a side wind, so spring feet are always being pushed. Brace the end bays first.',
    bays: 9, piers: [3, 6], stock: { slab: 9, arch: 9, post: 10, cable: 4, brace: 6, spring: 4 },
    order: ['wind', 'weight', 'frost', 'band', 'flood', 'quake'],
    cart: 6.4, bandHz: 2.4, band: 1.2, gale: 0.95, windBase: 0.25, frost: 5.5e-4, quakeX: 0.008, quakeZ: 0.005, quakeRoll: 0.003,
  },
  {
    ...base, id: 'ledge', name: 'Weak Ledge',
    rule: 'The right cliff holds half as much.',
    brief: 'Hang weight from the left mast with cables. A tall arch also pushes less on the ledge than a low one.',
    bays: 10, piers: [3, 6], ledge: 235,
    order: ['band', 'weight', 'quake', 'flood', 'wind', 'frost'],
    cart: 2.6, bandHz: 2.1, gale: 0.65, frost: 5.6e-4, quakeX: 0.007, quakeRoll: 0.0115,
  },
  {
    ...base, id: 'icehouse', name: 'Icehouse Ford',
    rule: 'It freezes and thaws every day.',
    brief: 'The whole bridge shrinks and stretches in every test. Spring feet let it move, but they bounce with the band and slip in a gale.',
    bays: 9, piers: [3, 6], thaw: 0.12, stock: { slab: 9, arch: 9, post: 10, cable: 4, brace: 6, spring: 4 },
    order: ['frost', 'band', 'weight', 'quake', 'wind', 'flood'],
    cart: 4, bandHz: 2, band: 1.3, gale: 0.68, frost: 8e-4, quakeX: 0.0077, quakeRoll: 0.0105,
  },
  {
    ...base, id: 'shelf', name: 'Rumble Shelf',
    rule: 'The right cliff creeps away a little each day.',
    brief: 'The gap is wider every morning, so a firm bridge starts each test already stretched. Take the gale early if you can.',
    bays: 10, piers: [4, 6], creep: 0.0003,
    order: ['quake', 'wind', 'weight', 'frost', 'flood', 'band'],
    cart: 3.2, bandHz: 1.8, band: 1.1, gale: 0.5, frost: 5e-4, quakeX: 0.0055, quakeRoll: 0.0125, quakeShake: 0.0005,
  },
  {
    ...base, id: 'drop', name: 'The Long Drop',
    rule: 'No river, no arch: only what the masts can carry.',
    brief: 'Share the cables between both masts and leave no long gap between them. Thick slabs stand up to the wind.',
    bays: 13, piers: [], hasFrame: false, hasRiver: false, stock: { slab: 13, arch: 0, post: 0, cable: 10, brace: 8, spring: 2 },
    order: ['weight', 'frost', 'wind', 'band', 'quake', 'flood'],
    cart: 1.6, bandHz: 2, band: 0.8, gale: 0.3, logs: 7.5, frost: 3.5e-4, quakeX: 0.005, quakeShake: 0.0004,
  },
];
export const levelById = (id: string): Level => LEVELS.find((l) => l.id === id)!;

// ---------- the daily gorge ----------
type Mood = 'calm' | 'windy' | 'frosty';
const MOODS: Record<Mood, { name: string; rule: string; brief: string; set: Partial<Level> }> = {
  calm: { name: 'Today’s Gap', rule: 'Two tests, then the festival.', brief: 'A firm, braced bridge and a springy one answer different tests. Rebuild between them.', set: {} },
  windy: { name: 'Today’s Draughty Gap', rule: 'A light side wind blows all day.', brief: 'The wind never quite stops, so keep the end bays braced for the festival.', set: { windBase: 0.08 } },
  frosty: { name: 'Today’s Chilly Gap', rule: 'It freezes and thaws a little in every test.', brief: 'Firm bridges start each test a little stretched. Spring feet help until the band arrives.', set: { thaw: 0.12 } },
};
/** Loads by length; every mix below is replayed with its worked answers in tests/proof.test.ts. */
const SIZES: Record<number, Partial<Level>> = {
  7: { piers: [3, 5], cart: 6, bandHz: 2.8, gale: 1.3, frost: 7e-4, quakeX: 0.011 },
  8: { piers: [3, 5], cart: 5, bandHz: 2.8, gale: 1.1, frost: 6.5e-4, quakeX: 0.011 },
  9: { piers: [3, 6], cart: 4, bandHz: 2.4, gale: 0.9, frost: 6e-4, quakeX: 0.009 },
};
/** One test for firm feet and one for soft ones, so the day asks for a rebuild. */
const PAIRS: TestKind[][] = [['wind', 'frost'], ['band', 'frost'], ['weight', 'frost'], ['wind', 'quake'], ['band', 'quake'], ['weight', 'quake']].flatMap(([a, b]) => [[a, b], [b, a]] as TestKind[][]);

export function dailyVariants(): Level[] {
  const out: Level[] = [];
  for (const n of [7, 8, 9]) for (const mood of Object.keys(MOODS) as Mood[]) for (const order of PAIRS) {
    const m = MOODS[mood];
    out.push({
      ...base, id: `daily-${out.length}`, name: m.name, rule: m.rule, brief: m.brief,
      bays: n, days: 3, order, clay: n * 4, light: [25, 28, 32][n - 7],
      stock: { slab: n, arch: n, post: n + 1, cable: 4, brace: 4, spring: 4 }, ...SIZES[n], ...m.set,
    });
  }
  return out;
}
/** The same short gorge for everyone on a given date (any text works as the seed). */
export function dailyLevel(dateString: string): Level {
  let h = 2166136261;
  for (const c of dateString) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  const all = dailyVariants();
  return { ...all[(h >>> 0) % all.length], id: `daily-${dateString}` };
}
