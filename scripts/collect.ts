/** Reads adversary output (JSON lines), re-scores every design on all six tests and writes the nearest miss per gorge
 *  into src/sim/solutions.ts.  tsx scripts/collect.ts <repo root> <file...> */
import { readFileSync, writeFileSync } from 'node:fs';
import { LEVELS } from '../src/sim/levels.ts';
import { TESTS, type Design } from '../src/sim/types.ts';
import { score } from './search.ts';

const [, , root, ...files] = process.argv;
const rows = files.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n')).map((t) => JSON.parse(t) as { level: string; goal: string; score: number; tried: number; design: Design });
const lines: string[] = [];
for (const l of LEVELS) {
  const mine = rows.filter((r) => r.level === l.id);
  const all = mine.map((r) => {
    const each = TESTS.map((k) => [k, +score(l, r.design, k, l.order.indexOf(k) + 1).toFixed(2)] as const);
    return { r, each, s: Math.max(...each.map((e) => e[1])) };
  }).sort((a, b) => a.s - b.s);
  const best = all[0];
  if (!best) continue;
  const groups = [...new Set(mine.map((r) => r.goal))].map((g) => { const x = mine.filter((r) => r.goal === g); return `${g}: ${x.length} runs, ${x.reduce((s, r) => s + r.tried, 0)} designs, best ${Math.min(...x.map((r) => r.score))}`; });
  console.log(l.id, best.s, best.each.map((e) => e.join(' ')).join(', '), '|', groups.join(' | '));
  lines.push(`  ${l.id}: { score: ${best.s}, design: unpack('${best.r.design.shape}', '${best.r.design.pieces.map((p) => p.slot + (p.thick ? '*' : '')).join(' ')}') },`);
}
const path = `${root}/src/sim/solutions.ts`, text = readFileSync(path, 'utf8');
writeFileSync(path, text.replace(/(  \/\/ <nearest>\n)[\s\S]*?(  \/\/ <\/nearest>)/, (_, a: string, b: string) => `${a}${lines.join('\n')}\n${b}`));
