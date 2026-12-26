/**
 * Replays the stored answers with the real rules: pieces snap, nobody holds a pole.
 * See docs/BALANCE.md for what this does and does not prove.
 */
import { describe, expect, it } from 'vitest';
import { LEVELS, dailyVariants } from '../src/sim/levels.ts';
import { NEAREST, dailySolutions, solutionsFor, type Solution } from '../src/sim/solutions.ts';
import { allSlots, clay, countKind, slotProblem } from '../src/sim/bridge.ts';
import { runTrial } from '../src/sim/trial.ts';
import { PIECES, TESTS, type Design, type Level, type TestKind, type TrialKind } from '../src/sim/types.ts';

function checkLegal(l: Level, d: Design): void {
  const slots = new Set(allSlots(l)), used = d.pieces.map((p) => p.slot);
  expect(new Set(used).size).toBe(used.length);
  for (const s of used) {
    expect(slots.has(s), s).toBe(true);
    expect(slotProblem(l, { ...d, pieces: d.pieces.filter((p) => p.slot !== s) }, s)).toBeNull();
  }
  for (const k of PIECES) expect(countKind(d, k), k).toBeLessThanOrEqual(l.stock[k]);
  expect(clay(d)).toBeLessThanOrEqual(l.clay);
  for (let i = 0; i < l.bays; i++) expect(used).toContain(`slab:${i}`);
}
const kindOf = (s: Solution): TrialKind => (s.test === 'light' ? 'festival' : s.test);
function checkStands(l: Level, s: Solution, day: number): void {
  const v = runTrial(l, s.design, kindOf(s), { day });
  expect(v.passed, `${l.id} ${s.test} on day ${day}, first to go ${v.first}`).toBe(true);
  expect(v.broken).toEqual([]);
  expect(v.usedPole).toBe(false);
  expect(0.6 * v.peak + 0.4 * v.worst!, `${l.id} ${s.test} margin`).toBeLessThanOrEqual(0.9);
}
/** A test this design fails, on the day it would come if nothing had failed before. */
function firstFailure(l: Level, d: Design): TestKind | null {
  const likely: TestKind[] = ['frost', 'wind', 'weight', 'flood', 'quake', 'band'];
  return likely.find((k) => !runTrial(l, d, k, { day: l.order.indexOf(k) + 1 }).passed) ?? null;
}

for (const l of LEVELS) describe(l.name, () => {
  const answers = solutionsFor(l.id);
  it('has a legal answer to everything', () => {
    expect(answers.map((s) => s.test).sort()).toEqual([...TESTS, 'festival', 'light'].sort());
    for (const s of answers) { checkLegal(l, s.design); expect(s.why.length).toBeGreaterThan(20); }
    expect(clay(answers.find((s) => s.test === 'light')!.design)).toBeLessThan(l.light);
    expect([...l.order].sort()).toEqual([...TESTS].sort());
  });
  it('every answer stands hands-off, on its own day and on the last one', () => {
    for (const s of answers) {
      const own = kindOf(s) === 'festival' ? l.days : l.order.indexOf(s.test as TestKind) + 1;
      // the day only matters where the cliff creeps
      for (const day of l.creep ? new Set([own, l.days]) : [own]) checkStands(l, s, day);
    }
  });
  it('no stored answer passes all six tests, nor does the nearest miss the search found', () => {
    for (const s of answers) expect(firstFailure(l, s.design), s.test).not.toBeNull();
    const miss = NEAREST[l.id];
    checkLegal(l, miss.design);
    expect(firstFailure(l, miss.design)).not.toBeNull();
  });
});

describe('daily gorges', () => {
  it('every possible day can be won with the worked answers', () => {
    const done = new Set<string>();
    for (const l of dailyVariants()) for (const s of dailySolutions(l)) {
      checkLegal(l, s.design);
      if (s.test === 'light') expect(clay(s.design)).toBeLessThan(l.light);
      const key = `${l.bays} ${l.rule} ${kindOf(s)}`;
      if (done.has(key)) continue;
      done.add(key);
      checkStands(l, s, 3);
    }
    expect(done.size).toBe(54);
  });
});
