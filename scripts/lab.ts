/**
 * Test bench: how a set of familiar designs does in every test.
 *   tsx scripts/lab.ts <level> [field=value ...] [day=6] [only=weight,band] [ds=plain,br4]
 * Fields override the level, so a change can be tried before it is written down.
 */
import { LEVELS } from '../src/sim/levels.ts';
import { clay, restingUse, swayOf } from '../src/sim/bridge.ts';
import { TESTS, type Design, type Level, type TrialKind } from '../src/sim/types.ts';
import { family, mk } from './designs.ts';
import { measure, override } from './search.ts';

export function table(l: Level, ds: Record<string, Design>, day: number, kinds: TrialKind[]): void {
  for (const [n, d] of Object.entries(ds)) {
    const rest = Math.max(...restingUse(l, d).values()), sw = swayOf(l, d);
    const cells = kinds.map((k) => { const v = measure(l, d, k, day); return `${k.slice(0, 4)} ${v.worst < 1 ? ' ' : 'X'}${v.peak.toFixed(2)} ${(v.slot ?? '').slice(0, 7).padEnd(7)}`; });
    console.log(n.padEnd(10), clay(d).toFixed(1).padStart(4), 'rest', rest.toFixed(2), 'hz', sw.hz.toFixed(1), sw.closeness.toFixed(2), '|', cells.join('|'));
  }
}
if (/lab(_\d+)?\.m?[tj]s$/.test(process.argv[1])) {
  const [, , id, ...rest] = process.argv;
  const pick = (k: string) => rest.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1);
  const l = override(LEVELS.find((x) => x.id === id)!, rest.filter((a) => !/^(day|only|ds)=/.test(a)));
  const kinds = (pick('only')?.split(',') ?? [...TESTS, 'festival']) as TrialKind[];
  table(l, Object.fromEntries(Object.entries(family(l)).filter(([n]) => !pick('ds') || pick('ds')!.split(',').includes(n)).map(([n, r]) => [n, mk(l, r)])), Number(pick('day') ?? 6), kinds);
}
