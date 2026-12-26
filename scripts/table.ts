/** Prints the worked-answer tables for docs/BALANCE.md.  tsx scripts/table.ts */
import { LEVELS } from '../src/sim/levels.ts';
import { solutionsFor } from '../src/sim/solutions.ts';
import { clay } from '../src/sim/bridge.ts';
import { measure } from './search.ts';
for (const l of LEVELS) {
  console.log(`### ${l.name} (${l.bays} bays)\n\n| Test | Clay | Use | Weakest | Answer |\n|---|---|---|---|---|`);
  for (const s of solutionsFor(l.id)) {
    const k = s.test === 'light' ? 'festival' : s.test, days = k === 'festival' ? [12] : [l.order.indexOf(k) + 1, 12];
    const v = days.map((d) => measure(l, s.design, k, d)).sort((a, b) => b.peak - a.peak)[0];
    console.log(`| ${s.test} | ${clay(s.design).toFixed(1)} t | ${v.peak.toFixed(2)} | ${v.slot} | ${s.why} |`);
  }
  console.log('');
}
