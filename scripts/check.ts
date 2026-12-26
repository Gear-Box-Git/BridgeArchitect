/** Replays every stored answer against every test.  tsx scripts/check.ts [level] [field=value ...] */
import { LEVELS } from '../src/sim/levels.ts';
import { build, solutionsFor } from '../src/sim/solutions.ts';
import { clay } from '../src/sim/bridge.ts';
import { TESTS, type TrialKind } from '../src/sim/types.ts';
import { legal, measure, override } from './search.ts';

const [, , id, ...changes] = process.argv;
for (const l0 of LEVELS.filter((x) => !id || x.id === id)) {
  const l = override(l0, changes);
  for (const s of solutionsFor(l.id)) {
    const d = build(l, s.recipe), kind: TrialKind = s.test === 'light' ? 'festival' : s.test;
    const days = kind === 'festival' ? [12] : [...new Set([l.order.indexOf(kind) + 1, 12])];
    const own = days.map((day) => { const v = measure(l, d, kind, day); return `${v.worst >= 1 ? 'XX' : 'ok'} ${v.peak.toFixed(2)}/${v.worst.toFixed(2)} ${v.slot}`; });
    const all = TESTS.map((k) => { const v = measure(l, d, k, 6, 1); return `${k.slice(0, 2)}${v.worst >= 1 ? '✗' : '·'}`; }).join(' ');
    console.log(l.id.padEnd(9), s.test.padEnd(9), clay(d).toFixed(1), legal(l, d, s.test === 'light' ? 33.99 : l.clay) ? '     ' : 'ILLEG', own.join(' | ').padEnd(50), all);
  }
}
