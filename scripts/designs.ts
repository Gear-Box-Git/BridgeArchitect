import type { Level } from '../src/sim/types.ts';
import { build, type Recipe } from '../src/sim/solutions.ts';

export { build as mk, type Recipe };

/** Familiar designs a player might draw, used for the test bench and as starting points for the search. */
export function family(l: Level): Record<string, Recipe> {
  const n = l.bays, ends = (k: number) => Array.from({ length: k }, (_, i) => [i, n - 1 - i]).flat();
  const far = ['archR', 'deckR'], all = [...far, 'archL', 'deckL'], p = l.piers;
  if (!l.hasFrame) {
    // cables spread evenly, leaving the joints beside the cliffs and the middle one alone when there are not enough
    const half = Math.floor(l.stock.cable / 2), fanL = Array.from({ length: half }, (_, i) => Math.round(2 + i * (n / 2 - 2.5) / (half - 1)));
    const fan = [...fanL.map((i) => `${i}:L`), ...fanL.map((i) => `${n - i}:R`)], every = Array.from({ length: Math.min(n, l.stock.brace) }, (_, i) => (i % 2 ? n - 1 - (i >> 1) : i >> 1));
    const mid = every.map((_, i) => Math.round((n - every.length) / 2) + i), springs = ['deckL', 'deckR'];
    return {
      fan: { cables: fan }, thick: { cables: fan, thick: ['slab'] }, br: { cables: fan, braces: every }, mid: { cables: fan, braces: mid }, 'br+thick': { cables: fan, braces: every, thick: ['slab'] },
      spr: { cables: fan, springs }, 'spr+thick': { cables: fan, springs, thick: ['slab'] }, 'spr+br': { cables: fan, springs, braces: every }, 'spr+br+th': { cables: fan, springs, braces: every, thick: ['slab'] },
    };
  }
  return {
    left: { cables: [4, 5, 6, 7].map((i) => `${i}:L`) }, 'left+br4': { cables: [4, 5, 6, 7].map((i) => `${i}:L`), braces: ends(2) }, 'left+spr4': { cables: [4, 5, 6, 7].map((i) => `${i}:L`), springs: all },
    plain: {}, tall: { shape: 'tall' }, br2: { braces: ends(1) }, br4: { braces: ends(2) }, br6: { braces: ends(3) },
    spr2: { springs: far }, spr4: { springs: all }, 'br4+spr2': { braces: ends(2), springs: far }, 'br4+spr4': { braces: ends(2), springs: all },
    deck2: { springs: ['deckL', 'deckR'] }, 'br4+deck2': { braces: ends(2), springs: ['deckL', 'deckR'] }, 'full': { braces: Array.from({ length: Math.min(n, l.stock.brace) }, (_, i) => (i % 2 ? n - 1 - (i >> 1) : i >> 1)), springs: all },
    piers: { piers: p }, 'pier+br2': { piers: p, braces: ends(1) }, 'pier+br4': { piers: p, braces: ends(2) }, 'pier+spr2': { piers: p, springs: far },
    cables: { cables: ['2:L', '4:L', `${n - 4}:R`, `${n - 2}:R`] }, 'cab+br4': { cables: ['3:L', `${n - 3}:R`], braces: ends(2) },
  };
}
