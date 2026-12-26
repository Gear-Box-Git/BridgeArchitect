/**
 * One worked answer for every test in every gorge, all found standing hands-off by the real rules.
 * tests/proof.test.ts replays them, and the game may show `why` as a hint.
 */
import { levelById } from './levels.ts';
import type { Design, FrameShape, Level, TrialKind } from './types.ts';

export interface Recipe {
  shape?: FrameShape; arch?: boolean; posts?: boolean | number[]; piers?: number[]; braces?: number[];
  springs?: string[]; cables?: string[]; thick?: string[];
}
/** A full deck, arch and row of posts unless told otherwise. `thick` takes slots or whole kinds. */
export function build(l: Level, o: Recipe = {}): Design {
  const s: string[] = [], arch = o.arch ?? l.hasFrame;
  for (let i = 0; i < l.bays; i++) { s.push(`slab:${i}`); if (arch) s.push(`arch:${i}`); }
  if (arch && o.posts !== false) for (let i = 1; i < l.bays; i++) if (!Array.isArray(o.posts) || o.posts.includes(i)) s.push(`post:${i}`);
  o.piers?.forEach((i) => s.push(`pier:${i}`)); o.braces?.forEach((i) => s.push(`brace:${i}`));
  o.springs?.forEach((i) => s.push(`spring:${i}`)); o.cables?.forEach((i) => s.push(`cable:${i}`));
  return { shape: o.shape ?? 'low', pieces: s.map((slot) => o.thick?.some((t) => slot === t || slot.startsWith(t + ':')) ? { slot, thick: true } : { slot }) };
}

export interface Solution { gorge: string; test: TrialKind | 'light'; why: string; recipe: Recipe; design: Design }

const FEET = ['deckL', 'deckR', 'archL', 'archR'];
const LEAN = ['3:L', '4:L', '5:L', '6:L'];
const FAN = ['2:L', '3:L', '4:L', '5:L', '6:L', '7:R', '8:R', '9:R', '10:R', '11:R'];
const A: [string, Solution['test'], string, Recipe][] = [
  ['potters', 'weight', 'Two posts in the river hold up the middle, where the cart stops.', { piers: [3, 5] }],
  ['potters', 'flood', 'Take the posts out of the river and the logs have nothing to hit.', {}],
  ['potters', 'band', 'One cross brace at each end lifts the sway well above the band’s beat.', { braces: [0, 7] }],
  ['potters', 'wind', 'Braces at both ends and firm feet keep the deck from twisting in the gale.', { braces: [0, 1, 6, 7] }],
  ['potters', 'frost', 'Spring feet at all four corners let the bridge shrink without tearing.', { springs: FEET }],
  ['potters', 'quake', 'Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats.', { springs: FEET }],
  ['potters', 'festival', 'Two braces at each end answer both the band and the wind.', { braces: [0, 1, 6, 7] }],
  ['potters', 'light', 'A plain arch with one brace at each end is enough.', { braces: [0, 7] }],

  ['narrows', 'wind', 'Braces at both ends and firm feet keep the deck from twisting in the gale.', { braces: [0, 1, 7, 8] }],
  ['narrows', 'weight', 'A heavy cart needs river posts under the middle and two braces at each end.', { piers: [3, 6], braces: [0, 1, 7, 8] }],
  ['narrows', 'frost', 'Spring feet at all four corners let the bridge shrink without tearing.', { springs: FEET }],
  ['narrows', 'band', 'Two braces at each end lift the sway well above the band’s beat.', { braces: [0, 1, 7, 8] }],
  ['narrows', 'flood', 'No posts in the river for the logs to hit; the braces only have the side wind to hold.', { braces: [0, 8] }],
  ['narrows', 'quake', 'Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats.', { springs: FEET }],
  ['narrows', 'festival', 'River posts for the cart and braces for the band; there are no logs tonight.', { piers: [3, 6], braces: [0, 1, 7, 8] }],
  ['narrows', 'light', 'Three braces at each end do the work of the river posts.', { braces: [0, 1, 2, 6, 7, 8], thick: ['slab:3', 'slab:5'] }],

  ['ledge', 'band', 'Cables from the left mast take weight off the ledge, and braces lift the sway off the beat.', { braces: [0, 1, 8, 9], cables: LEAN }],
  ['ledge', 'weight', 'A tall arch pushes less on the ledge, and left-hand cables lift the middle.', { shape: 'tall', braces: [0, 1, 8, 9], cables: ['4:L', '5:L', '6:L', '7:L'] }],
  ['ledge', 'quake', 'A tall arch rests lightly on the ledge while spring feet follow the cliff.', { shape: 'tall', springs: FEET }],
  ['ledge', 'flood', 'A low arch stays above the logs, and left-hand cables ease the ledge.', { braces: [0, 1, 8, 9], cables: LEAN }],
  ['ledge', 'wind', 'Braced ends stand firm in the gale while left-hand cables ease the ledge.', { braces: [0, 1, 8, 9], cables: LEAN }],
  ['ledge', 'frost', 'A tall arch rests lightly on the ledge while spring feet let it shrink.', { shape: 'tall', springs: FEET }],
  ['ledge', 'festival', 'A tall, braced arch with cables from the left mast keeps the ledge happy all evening.', { shape: 'tall', braces: [0, 1, 8, 9], cables: ['4:L', '5:L', '6:L', '7:L'] }],
  ['ledge', 'light', 'A tall, braced arch with one long cable; the posts beside the cliffs can be spared.', { shape: 'tall', braces: [0, 1, 8, 9], posts: [2, 3, 4, 5, 6, 7, 8], cables: ['5:L'] }],

  ['icehouse', 'frost', 'Spring feet at all four corners let the bridge shrink without tearing.', { springs: FEET }],
  ['icehouse', 'band', 'Firm feet and braces keep the bridge off the beat.', { braces: [0, 1, 7, 8] }],
  ['icehouse', 'weight', 'River posts carry the cart, and springs on the right let the frost pull.', { piers: [3, 6], springs: ['deckR', 'archR'] }],
  ['icehouse', 'quake', 'Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats.', { springs: FEET }],
  ['icehouse', 'wind', 'Firm feet and braced ends hold still in the gale.', { braces: [0, 1, 7, 8] }],
  ['icehouse', 'flood', 'Nothing stands in the river, and springs take care of the frost.', { springs: FEET }],
  ['icehouse', 'festival', 'Firm feet and two braces at each end answer the band and the wind.', { braces: [0, 1, 7, 8] }],
  ['icehouse', 'light', 'Two braces at each end and nothing in the river.', { braces: [0, 1, 7, 8] }],

  ['shelf', 'quake', 'Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats.', { springs: FEET }],
  ['shelf', 'wind', 'Braced ends and firm feet hold still in the gale.', { braces: [0, 1, 8, 9] }],
  ['shelf', 'weight', 'Springs under the deck give way to the creeping cliff, and braces stiffen the arch for the cart.', { braces: [0, 1, 8, 9], springs: ['deckL', 'deckR'] }],
  ['shelf', 'frost', 'Spring feet at all four corners let the bridge shrink without tearing.', { springs: FEET }],
  ['shelf', 'flood', 'A low arch and nothing in the river give the logs no target.', { springs: FEET }],
  ['shelf', 'band', 'Two braces at each end lift the sway well above the band’s beat.', { braces: [0, 1, 8, 9] }],
  ['shelf', 'festival', 'Two braces at each end on firm feet.', { braces: [0, 1, 8, 9] }],
  ['shelf', 'light', 'Two braces at each end; the posts beside the cliffs can be spared.', { braces: [0, 1, 8, 9], posts: [2, 3, 4, 5, 6, 7, 8] }],

  ['drop', 'weight', 'Cables shared between both masts and thick slabs carry the cart.', { cables: FAN, thick: ['slab'] }],
  ['drop', 'frost', 'Springs under both ends of the deck let it shrink.', { cables: FAN, springs: ['deckL', 'deckR'] }],
  ['drop', 'wind', 'Thick slabs, braced ends and firm feet stand up to the gale.', { cables: FAN, braces: [0, 1, 11, 12], thick: ['slab'] }],
  ['drop', 'band', 'Firm ends and thick slabs barely bounce under the band.', { cables: FAN, thick: ['slab'] }],
  ['drop', 'quake', 'Springs under both ends of the deck follow the moving cliff.', { cables: FAN, springs: ['deckL', 'deckR'] }],
  ['drop', 'flood', 'Thick slabs and braced, firm ends shrug off the logs that come over the falls.', { cables: FAN, braces: [0, 1, 11, 12], thick: ['slab'] }],
  ['drop', 'festival', 'Thick slabs, firm ends and two braces at each end.', { cables: FAN, braces: [0, 1, 11, 12], thick: ['slab'] }],
  ['drop', 'light', 'The same bridge is already light: there is no arch to pay for.', { cables: FAN, braces: [0, 1, 11, 12], thick: ['slab'] }],
];
export const SOLUTIONS: Solution[] = A.map(([gorge, test, why, recipe]) => ({ gorge, test, why, recipe, design: build(levelById(gorge), recipe) }));
export const solutionsFor = (gorge: string): Solution[] => SOLUTIONS.filter((s) => s.gorge === gorge);

/** Worked answers for any daily gorge. */
export function dailySolutions(l: Level): Solution[] {
  const n = l.bays, ends = [0, 1, n - 2, n - 1];
  const say: Record<TrialKind | 'light', [string, Recipe]> = {
    weight: ['Braces stiffen the arch so a heavy cart cannot rock it.', { braces: ends }],
    flood: ['Take the posts out of the river and the logs have nothing to hit.', { braces: ends }],
    band: ['Two braces at each end lift the sway above the band’s beat.', { braces: ends }],
    wind: ['Braced ends and firm feet hold still in the gale.', { braces: ends }],
    frost: ['Spring feet at all four corners let the bridge shrink without tearing.', { springs: FEET }],
    quake: ['Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats.', { springs: FEET }],
    festival: ['Two braces at each end answer both the band and the wind.', { braces: ends }],
    light: ['Two braces at each end and nothing in the river.', { braces: ends }],
  };
  return [...l.order, 'festival' as const, 'light' as const].map((test) => ({ gorge: l.id, test, why: say[test][0], recipe: say[test][1], design: build(l, say[test][1]) }));
}

/**
 * The closest the search came to one design for all six tests, and how far off its worst test still was
 * (over 1 is a failure; see docs/BALANCE.md). Kept so the proof test can replay the near misses.
 */
const unpack = (shape: FrameShape, text: string): Design => ({
  shape, pieces: text.split(' ').map((s) => (s.endsWith('*') ? { slot: s.slice(0, -1), thick: true } : { slot: s })),
});
export const NEAREST: Record<string, { score: number; design: Design }> = {
  // <nearest>
  potters: { score: 2.6, design: unpack('low', 'slab:0* arch:0* slab:1* arch:1 slab:2 slab:3 slab:4 slab:5* slab:6* arch:6 slab:7 arch:7* brace:0 brace:7 spring:deckL brace:2 brace:5 brace:1 brace:6 post:1* post:3* post:5* post:7* cable:6:L arch:3 cable:2:R arch:2 arch:5') },
  narrows: { score: 2.92, design: unpack('low', 'slab:0* arch:0* slab:1* arch:1 slab:2* arch:2 slab:3 arch:3* slab:4 arch:4 slab:5 arch:5* slab:6 arch:6* slab:7 arch:7* slab:8 arch:8 post:2 brace:2 brace:6 brace:8 spring:archR spring:archL brace:5 brace:3 post:8 post:1 post:7 cable:3:R cable:6:L post:4* post:5 cable:1:R post:3 brace:4') },
  ledge: { score: 2.42, design: unpack('low', 'slab:0 arch:0 slab:1* arch:1 slab:2* slab:3 arch:3 slab:4 arch:4 slab:5 arch:5* slab:6 arch:6 slab:7 slab:8 arch:8* slab:9 spring:deckR brace:9 brace:0 cable:2:R post:6 arch:2 arch:7 post:3 cable:8:L arch:9* post:4 post:9* cable:1:R brace:7 cable:5:L post:1') },
  icehouse: { score: 2.39, design: unpack('low', 'slab:0 arch:0 slab:1* slab:2 slab:3 arch:3 slab:4 arch:4 slab:5 arch:5 slab:6* slab:7 slab:8 arch:8* post:2* post:3 post:6 post:7 brace:0 brace:8 spring:deckL spring:deckR brace:1 brace:7 brace:4 arch:1* arch:7* arch:2 arch:6* cable:1:R cable:8:L post:8* post:1*') },
  shelf: { score: 2.4, design: unpack('tall', 'slab:0 arch:0 slab:1 arch:1* slab:2 arch:2 slab:3 arch:3 slab:4 arch:4* slab:5 arch:5* slab:6 arch:6 slab:7 arch:7 slab:8 arch:8 slab:9 arch:9 post:1 post:2* post:3* post:4* post:5 post:6 post:7* post:8* post:9 brace:0 brace:1 brace:8 brace:9 spring:deckL spring:deckR') },
  drop: { score: 2.6, design: unpack('low', 'slab:0* slab:1* slab:2* slab:3* slab:4* slab:5* slab:6* slab:7* slab:8* slab:9* slab:10* slab:11* slab:12* cable:2:L cable:3:L cable:4:L cable:5:L cable:6:L cable:11:R cable:10:R cable:9:R cable:8:R cable:7:R') },
  // </nearest>
};
