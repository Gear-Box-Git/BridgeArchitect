import type { Anchor, Level, LookId, Pt, TestKind, Zone } from './types.ts';

// ---------- sites ----------
interface Site {
  span: number; banks?: readonly [number, number];
  /** depths below each road where the cliff will take a foot */
  left: number[]; right: number[];
  /** x of firm river bed */
  bed?: number[];
  /** distances back from each edge where a tower or a tie can be fixed to the turf */
  turfL?: number[]; turfR?: number[];
  /** the rock stack's own anchors */
  rock?: Pt[];
}
function site(s: Site): Pick<Level, 'span' | 'banks' | 'anchors'> {
  const h = s.span / 2, [yl, yr] = s.banks ?? [0, 0], anchors: Anchor[] = [];
  anchors.push({ at: [-h, yl], side: 'L', road: true }, { at: [h, yr], side: 'R', road: true });
  for (const d of s.left) anchors.push({ at: [-h, yl - d], side: 'L' });
  for (const d of s.right) anchors.push({ at: [h, yr - d], side: 'R' });
  for (const d of s.turfL ?? []) anchors.push({ at: [-h - d, yl], side: 'L' });
  for (const d of s.turfR ?? []) anchors.push({ at: [h + d, yr], side: 'R' });
  for (const x of s.bed ?? []) anchors.push({ at: [x, -13], side: 'bed' });
  for (const at of s.rock ?? []) anchors.push({ at, side: 'rock' });
  return { span: s.span, banks: [yl, yr], anchors };
}
const boats = (x0: number, x1: number, y1: number): Zone => ({ x0, x1, y0: -13, y1, kind: 'boats', why: 'The ships need that space' });
const flags = (h: number, y0: number): Zone => ({ x0: -h - 10, x1: h + 10, y0, y1: 14, kind: 'flags', why: 'That would foul the flag line' });

const base = {
  look: 'potters' as LookId, hasRiver: true, zones: [], stack: null, stock: {}, clay: 30, light: 20,
  cart: 4, bandHz: 2.2, band: 1.2, gale: 0.6, logs: 16, flood: 2.6, frost: 5e-4,
  quakeX: 0.008, quakeY: 0.004, quakeZ: 0.006, quakeRoll: 0.005, quakeShake: 0.0005, windBase: 0, ledge: 0, thaw: 0,
};
const TURF = [2, 7];

export const LEVELS: Level[] = [
  {
    ...base, ...site({ span: 16, left: [2, 4, 6], right: [2, 4, 6], bed: [0], turfL: TURF, turfR: TURF }), id: 'potters', name: 'Potters’ Gap',
    rule: 'Short, calm and open. Build what you like.',
    brief: 'We want a road over to the kilns. A cheese cart goes across once a week. How it looks is up to you.',
    tests: ['weight'], cart: 5, clay: 20, light: 11,
  },
  {
    ...base, ...site({ span: 24, left: [2, 4, 6, 8], right: [2, 4, 6, 8], bed: [-9, 9], turfL: TURF, turfR: TURF }), id: 'ferry', name: 'Ferry Reach',
    rule: 'Tall ships pass right under the middle.',
    brief: 'The channel stays open, masts and all. The band marches over to meet the ferry, so it must not bounce.',
    zones: [boats(-7, 7, -1)], tests: ['weight', 'band'], cart: 3.5, clay: 34, light: 19,
  },
  {
    ...base, ...site({ span: 20, banks: [-2, 2], left: [2, 4, 6], right: [2, 4, 6, 8, 10], bed: [-4, 2] }), id: 'steps', name: 'Goat Steps',
    rule: 'One bank is four metres higher than the other.',
    brief: 'The goats will not climb steeper than one in three. In spring the river comes up fast and brings the forest with it.',
    look: 'shelf', tests: ['weight', 'flood'], cart: 4, flood: 4.5, logs: 26, clay: 28, light: 16,
  },
  {
    ...base, ...site({ span: 18, left: [2, 5, 8], right: [2, 5, 8] }), id: 'narrows', name: 'Whistling Narrows',
    rule: 'The wind never stops, and sometimes it means it.',
    brief: 'The last three bridges stood up to the cart and then blew over sideways. Do not make it four.',
    look: 'narrows', tests: ['wind', 'weight'], windBase: 0.3, gale: 2.2, clay: 26, light: 14,
  },
  {
    ...base, ...site({ span: 20, left: [2, 4, 6, 8], right: [1], turfL: [2, 7] }), id: 'ledge', name: 'Weak Ledge',
    rule: 'The right cliff is crumbling and can hold very little.',
    brief: 'The surveyor will sign for the left cliff. The right one, with a finger to the wind, is good for a hundred kilonewtons.',
    look: 'ledge', ledge: 100, tests: ['weight', 'quake'], cart: 3, clay: 28, light: 17,
  },
  {
    ...base, ...site({ span: 22, left: [2, 4, 6, 8], right: [2, 4, 6, 8], bed: [-4, 4] }), id: 'icehouse', name: 'Icehouse Ford',
    rule: 'Everything shrinks in the cold, and it is always cold.',
    brief: 'We send ice down the valley by the cartload, on the coldest mornings of the year. Heavy cart, hard frost.',
    look: 'icehouse', tests: ['frost', 'weight'], thaw: 0.2, frost: 9e-4, cart: 5, clay: 40, light: 27,
  },
  {
    ...base, ...site({ span: 20, left: [2, 4, 6, 8], right: [2, 4, 6, 8], turfL: TURF }), id: 'shelf', name: 'Rumble Shelf',
    rule: 'The right cliff shifts when the mountain stretches.',
    brief: 'It moves a thumb’s width and it does not ask first. The band still wants to march on Saturdays.',
    look: 'shelf', tests: ['quake', 'band'], quakeX: 0.014, quakeRoll: 0.012, quakeShake: 0.0008, bandHz: 2, clay: 34, light: 17,
  },
  {
    ...base, ...site({ span: 24, left: [2, 4], right: [2, 4], bed: [-4, 4] }), id: 'bunting', name: 'Bunting Street',
    rule: 'Flags overhead, floodwater underneath.',
    brief: 'The flag line has hung there for two hundred years and it stays. So does the river, most of the time.',
    zones: [flags(12, 1)], tests: ['weight', 'flood', 'band'], flood: 5.5, logs: 34, cart: 3, clay: 34, light: 20,
  },
  {
    ...base, ...site({ span: 32, left: [2, 4, 6], right: [2, 4, 6], rock: [[3, -4], [5, -4], [7, -4]], turfL: TURF, turfR: TURF }), id: 'needle', name: 'The Needle',
    rule: 'A lone rock stands in the gap, but not in the middle.',
    brief: 'Too wide to jump in one go, and the rock is where it is. The wind comes round it from both sides.',
    look: 'narrows', stack: { x: 5, half: 2, top: -4 }, tests: ['weight', 'wind', 'band'], gale: 0.6, clay: 40, light: 27,
  },
  {
    ...base, ...site({ span: 36, left: [2], right: [2], turfL: [1, 8], turfR: [1, 8] }), id: 'drop', name: 'The Long Drop',
    rule: 'Thirty-six metres of nothing.',
    brief: 'No river, no bottom that anyone has found. The kilns can spare eight blocks. Bring rope.',
    look: 'drop', hasRiver: false, stock: { arch: 8 }, tests: ['weight', 'wind', 'frost'], cart: 2.5, gale: 0.28, frost: 4e-4, band: 0.8, clay: 44, light: 31,
  },
];
export const levelById = (id: string): Level | undefined => LEVELS.find((l) => l.id === id);
export type { TestKind };

// ---------- the daily gap ----------
const SPANS = [12, 14, 16, 18];
const TWISTS: { rule: string; brief: string; make: (h: number) => Partial<Level> }[] = [
  { rule: 'Ships pass under the middle.', brief: 'Keep the channel clear, masts and all.', make: () => ({ zones: [boats(-4, 4, -1)] }) },
  { rule: 'A flag line hangs just above the road.', brief: 'Nothing goes higher than the railings.', make: (h) => ({ zones: [flags(h, 1)] }) },
  { rule: 'The wind never drops.', brief: 'It blows from the side, all day.', make: () => ({ windBase: 0.3, gale: 1.1, look: 'narrows' }) },
  { rule: 'The kiln is out of arch blocks.', brief: 'Everything else is in stock.', make: () => ({ stock: { arch: 0 } }) },
  { rule: 'The right cliff is crumbling.', brief: 'It is good for a hundred kilonewtons and no more.', make: () => ({ ledge: 100, look: 'ledge' }) },
];
const SECOND: TestKind[] = ['band', 'wind', 'flood', 'frost', 'quake'];
export const DAILY_COUNT = SPANS.length * TWISTS.length * SECOND.length;
/** One of the hundred daily gaps. Every one of them is proven beatable in the tests. */
export function dailyVariant(n: number): Level {
  const span = SPANS[n % SPANS.length], twist = TWISTS[Math.floor(n / SPANS.length) % TWISTS.length], second = SECOND[Math.floor(n / (SPANS.length * TWISTS.length)) % SECOND.length];
  return {
    ...base, ...site({ span, left: [2, 4, 6], right: [2, 4, 6], bed: [0], turfL: TURF, turfR: TURF }), id: 'daily', name: 'Daily gap', rule: twist.rule, brief: twist.brief,
    tests: ['weight', second], cart: 3, clay: 14 + span * 0.7, light: 2.5 + span * 0.72, gale: 0.8, ...twist.make(span / 2),
  };
}
/** The same gap for everyone on the same date, and no repeats for a hundred days. */
export function dailyLevel(date: string): Level {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
  return dailyVariant((((day * 37 + 11) % DAILY_COUNT) + DAILY_COUNT) % DAILY_COUNT);
}
