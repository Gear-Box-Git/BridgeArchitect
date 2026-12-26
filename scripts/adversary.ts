/**
 * Tries to break the game: looks for one legal design that passes several tests hands-off.
 * Each test runs on the day it would come if nothing ever failed, which is the kindest case for the player.
 *   tsx scripts/adversary.ts <level> <all6|wind,frost> <seconds> <seed> [field=value ...]
 * It starts from the best stored answers, familiar designs, or crossings of two answers, and anneals.
 */
import { LEVELS } from '../src/sim/levels.ts';
import { solutionsFor } from '../src/sim/solutions.ts';
import { TESTS, type Design, type TrialKind } from '../src/sim/types.ts';
import { slotProblem } from '../src/sim/bridge.ts';
import { legal, override, score, search, short, starts } from './search.ts';

const [, , id, goal, secs, seedText, ...changes] = process.argv;
const l = override(LEVELS.find((x) => x.id === id)!, changes), seed = Number(seedText);
const goals: TrialKind[] = goal === 'all6' ? TESTS : (goal.split(',') as TrialKind[]);
const dayOf = (k: TrialKind) => (k === 'festival' ? 12 : l.order.indexOf(k) + 1);
const known = solutionsFor(l.id).map((s) => s.design);
const cross = (a: Design, b: Design): Design => {
  const seen = new Map([...a.pieces, ...b.pieces].map((p) => [p.slot, p]));
  let d: Design = { shape: a.shape, pieces: [...seen.values()] };
  d = { ...d, pieces: d.pieces.filter((p) => slotProblem(l, { ...d, pieces: d.pieces.filter((q) => q !== p) }, p.slot) === null) };
  return d;
};
const crossed = known.flatMap((a) => known.map((b) => cross(a, b))).filter((d) => legal(l, d));
const unique = [...new Map([...known, ...crossed, ...starts(l, ['weight'])].map((d) => [short(d), d])).values()].filter((d) => legal(l, d));
const ranked = unique.map((d) => ({ d, s: Math.max(...goals.map((k) => score(l, d, k, dayOf(k)))) })).sort((a, b) => a.s - b.s).slice(0, 8);
const r = search(l, goals, Number(secs), seed, l.clay, ranked.map((x) => x.d), dayOf);
console.log(JSON.stringify({
  level: id, goal, seed, score: +r.score.toFixed(3), start: +ranked[seed % ranked.length].s.toFixed(2), tried: r.evals + unique.length, short: short(r.design),
  each: Object.fromEntries(goals.map((k) => [k, +score(l, r.design, k, dayOf(k)).toFixed(2)])), design: r.design,
}));
