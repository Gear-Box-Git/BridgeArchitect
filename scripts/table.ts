/** How every worked bridge does in its own gorge: npx tsx scripts/table.ts [gorge] */
import { ANSWERS } from '../src/sim/answers.ts';
import { clay, swayOf } from '../src/sim/bridge.ts';
import { notReady } from '../src/sim/board.ts';
import { levelById } from '../src/sim/levels.ts';
import { parse } from '../src/sim/notation.ts';
import { runTrial } from '../src/sim/trial.ts';
import type { TrialKind } from '../src/sim/types.ts';
for (const a of ANSWERS) {
  if (process.argv[2] && !process.argv[2].split(',').includes(a.gorge)) continue;
  try { const l = levelById(a.gorge)!, d = parse(l, a.text), s = swayOf(l, d);
  const out = ([...l.tests, 'festival'] as TrialKind[]).map((k) => { const v = runTrial(l, d, k), u = v.passed ? v.peak : v.first?.at ?? 0; return `${v.passed ? 'ok ' : 'NO '}${k} ${v.passed ? u.toFixed(2) : `${v.first?.how} @${u.toFixed(0)}s`} ${v.passed ? v.peakId : v.first?.id}`; });
  console.log(`${a.gorge} / ${a.name}  ${clay(d).toFixed(1)} t of ${l.clay} (${l.light})  sway ${s.hz.toFixed(1)}/${l.bandHz} ${s.closeness.toFixed(2)}  ${notReady(l, d) ?? ''}\n    ${out.join('\n    ')}`); } catch (e) { console.log(String(e)); }
}
