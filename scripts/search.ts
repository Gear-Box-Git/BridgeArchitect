/** Improves a worked bridge by trial and error: npx tsx scripts/search.ts <gorge> <part of name> [seconds] [seed] [mirror: 0|1] */
import { ANSWERS } from '../src/sim/answers.ts';
import { clay } from '../src/sim/bridge.ts';
import { draw, erase, moveJoint, mirrored, notReady, setThick } from '../src/sim/board.ts';
import { levelById } from '../src/sim/levels.ts';
import { format, parse } from '../src/sim/notation.ts';
import { runTrial } from '../src/sim/trial.ts';
import { idOf, ptKey, same, type Design, type PieceKind, type Pt, type TrialKind } from '../src/sim/types.ts';
const [id, name, secs = '40', seed = '1', flip] = process.argv.slice(2);
const l = levelById(id)!, start = parse(l, ANSWERS.find((a) => a.gorge === id && a.name.includes(name))!.text);
const mirror = flip ? flip === '1' : l.banks[0] === l.banks[1] && !l.stack && !l.ledge;
let r = Number(seed) * 7919; const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; }, pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const kinds: TrialKind[] = [...l.tests, 'festival'];
const big = { ...l, clay: l.clay * 1.5 };
/** Over 100 while anything is overloaded; below that, the clay it costs. */
function score(d: Design, limit = Infinity): number {
  if (notReady(big, d)) return Infinity;
  let bad = 0; const cost = clay(d);
  for (const k of kinds) {
    const v = runTrial(l, d, k, { unbreakable: true }), m = 0.6 * v.peak + 0.4 * v.worst;
    bad += Math.max(0, Math.min(6, m) - 0.88);
    if (bad > 0 && 100 + bad * 100 > limit) return Infinity;
  }
  return bad > 0 ? 100 + bad * 100 + cost : cost;
}
function tweak(d: Design): Design | null {
  const joints = [...new Map(d.pieces.flatMap((p) => [[ptKey(p.a), p.a], [ptKey(p.b), p.b]] as [string, Pt][])).values()], p = pick(d.pieces), q = rnd();
  const both = (f: (d: Design, m: (p: Pt) => Pt) => Design | null): Design | null => { const one = f(d, (x) => x); return one && mirror ? f(one, mirrored) ?? null : one; };
  if (q < 0.45) { const j = pick(joints), to: Pt = [j[0] + pick([-1, 0, 0, 1]), j[1] + pick([-1, 0, 1])]; if (same(j, to) || (mirror && j[0] === 0 && to[0] !== 0)) return null; return both((x, m) => (j[0] === 0 && x !== d ? x : moveJoint(big, x, m(j), m(to)).design)); }
  if (q < 0.6) { if (p.kind === 'slab') return null; const mid = mirror && idOf(p) === idOf({ ...p, a: mirrored(p.b), b: mirrored(p.a) }); return both((x, m) => (mid && x !== d ? x : erase(x, x.pieces.filter((y) => y.kind === p.kind && ((same(y.a, m(p.a)) && same(y.b, m(p.b))) || (same(y.b, m(p.a)) && same(y.a, m(p.b))))).map(idOf)))); }
  if (q < 0.75) return both((x, m) => { const y = x.pieces.find((y) => y.kind === p.kind && ((same(y.a, m(p.a)) && same(y.b, m(p.b))) || (same(y.b, m(p.a)) && same(y.a, m(p.b))))); return y ? setThick(big, x, idOf(y), !p.thick).design ?? x : x; });
  const a = pick(joints), b = pick(joints), k = pick<PieceKind>(['arch', 'post', 'cable', 'brace', 'brace', 'spring']);
  return both((x, m) => draw(big, x, k, m(a), k === 'spring' ? m(a) : m(b)).design ?? x);
}
let now = start, s = score(now), best = now, bs = s; const end = Date.now() + Number(secs) * 1000, t0 = Date.now();
let n = 0;
while (Date.now() < end) {
  const T = (s > 100 ? 12 : 0.6) * (1 - (Date.now() - t0) / (end - t0)), d = rnd() < 0.3 ? tweak(tweak(now) ?? now) : tweak(now); if (!d) continue; n++;
  const e = score(d, s + 6 * T);
  if (e < s || rnd() < Math.exp((s - e) / T)) { now = d; s = e; if (e < bs) { best = d; bs = e; } }
}
console.log(`${id} / ${name} seed ${seed}: ${score(start).toFixed(1)} -> ${bs.toFixed(1)} after ${n}\n  ${format(best)}`);
