/**
 * Tests the worked bridges with the real rules: pieces snap, nobody holds a pole.
 * See docs/BALANCE.md for what this does and does not prove.
 */
import { describe, expect, it } from 'vitest';
import { ANSWERS, dailyAnswers } from '../src/sim/answers.ts';
import { designProblem, notReady } from '../src/sim/board.ts';
import { clay } from '../src/sim/bridge.ts';
import { DAILY_COUNT, dailyVariant, LEVELS } from '../src/sim/levels.ts';
import { parse } from '../src/sim/notation.ts';
import { runTrial } from '../src/sim/trial.ts';
import { type Design, type Level, type TrialKind } from '../src/sim/types.ts';

const all = (l: Level): TrialKind[] => [...l.tests, 'festival'];
const stands = (l: Level, d: Design) => all(l).every((k) => runTrial(l, d, k).passed);
/** Slabs from edge to edge and nothing else: what someone who ignores the gap would draw. */
function plainRoad(l: Level): Design {
  const [y0, y1] = l.banks, h = l.span / 2, xs = [-h]; while (xs[xs.length - 1] < h) xs.push(Math.min(h, xs[xs.length - 1] + (y0 === y1 ? 4 : 3)));
  return parse(l, `slab ${xs.map((x) => `${x},${Math.round(y0 + ((y1 - y0) * (x + h)) / l.span)}`).join(' ')}`);
}

for (const l of LEVELS) describe(l.name, () => {
  const mine = ANSWERS.filter((a) => a.gorge === l.id).map((a) => ({ name: a.name, d: parse(l, a.text) }));
  it('has at least two different bridges that pass everything, hands off', () => {
    expect(mine.length).toBeGreaterThanOrEqual(2);
    for (const { name, d } of mine) {
      expect(notReady(l, d), name).toBeNull(); expect(designProblem(l, d), name).toBeNull();
      for (const k of all(l)) { const v = runTrial(l, d, k); expect(v.passed, `${name} in ${k}, first to go ${v.first?.id}`).toBe(true); expect(v.usedPole).toBe(false); }
    }
  });
  it('has one of them under the light mark', () => { expect(Math.min(...mine.map((x) => clay(x.d)))).toBeLessThan(l.light); });
  it('is not solved by a plain road', () => { expect(stands(l, plainRoad(l))).toBe(false); });
  it('says what it needs without saying how', () => { expect(l.brief + l.rule).not.toMatch(/\b(arch(es)?|cables?|braces?|posts?|spring f(oo|ee)t)\b/i); });
});

describe('the ten gaps ask for different bridges', () => {
  it('no stock scheme works on even half of them', () => {
    const wins = Array.from({ length: dailyAnswers(LEVELS[0]).length }, (_, i) => LEVELS.filter((l) => { try { const d = parse(l, dailyAnswers(l)[i]); return !notReady(l, d) && stands(l, d); } catch { return false; } }).length);
    expect(Math.max(...wins)).toBeLessThanOrEqual(4);
  });
  it('every gap differs from every other in more than its name', () => {
    const facts = LEVELS.map((l) => JSON.stringify([l.span, l.banks, l.anchors, l.zones, l.stack, l.stock, l.tests, l.ledge, l.thaw, l.windBase]));
    expect(new Set(facts).size).toBe(LEVELS.length);
  });
});

describe('daily gaps', () => {
  for (let part = 0; part < 5; part++) it(`every one can be won, under the light mark (${part + 1} of 5)`, () => {
    for (let n = part; n < DAILY_COUNT; n += 5) {
      const l = dailyVariant(n);
      const won = dailyAnswers(l).some((t) => { try { const d = parse(l, t); return !notReady(l, d) && clay(d) < l.light && stands(l, d); } catch { return false; } });
      expect(won, `variant ${n}: ${l.span} m, ${l.rule}, ${l.tests}`).toBe(true);
    }
  });
});
