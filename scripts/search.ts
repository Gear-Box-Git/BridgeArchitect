/**
 * Adversarial design search: simulated annealing over every legal design (slots, thickness, frame shape),
 * within the gorge's clay and stock, minimising the worst result over a set of trials.
 *   tsx scripts/search.ts <level> <goal,goal|all6> <seconds> [seed] [maxClay]
 * Prints one JSON line. score < 1 means every goal is passed with no pole.
 */
import { LEVELS } from '../src/sim/levels.ts';
import { Trial } from '../src/sim/trial.ts';
import { allSlots, canThicken, clay, countKind, slotProblem } from '../src/sim/bridge.ts';
import { family, mk } from './designs.ts';
import { PIECES, TESTS, slotKind, type Design, type Level, type Piece, type TrialKind } from '../src/sim/types.ts';

export function override(l: Level, args: string[]): Level {
  const o = { ...l } as unknown as Record<string, unknown>;
  for (const a of args) { const [k, v] = a.split('='); o[k] = v.startsWith('[') || v.startsWith('{') ? JSON.parse(v) : Number(v); }
  return o as unknown as Level;
}
export interface Reading { peak: number; worst: number; slot: string | null }
/** One trial with nothing allowed to snap, so margins can be compared. Stops early once it is clearly worse than `giveUp`. */
export function measure(l: Level, d: Design, k: TrialKind, day = 6, giveUp = Infinity): Reading {
  const t = new Trial(l, d, k, { unbreakable: true, day });
  let n = 0;
  while (t.phase === 'settle' || t.phase === 'load') {
    t.step();
    if (++n % 60 === 0 && t.worst >= 1 && 1 + t.peak > giveUp) break;
  }
  return { peak: t.peak, worst: t.worst, slot: t.peakSlot };
}
/** Under 1: stands, lower is safer. Over 1: something would snap, by how much. */
export function score(l: Level, d: Design, k: TrialKind, day = 6, giveUp = Infinity): number {
  const t = measure(l, d, k, day, giveUp);
  return t.worst >= 1 ? 1 + t.peak : Math.min(0.99, 0.6 * t.peak + 0.4 * t.worst);
}
export function legal(l: Level, d: Design, maxClay = l.clay): boolean {
  if (clay(d) > maxClay) return false;
  for (const k of PIECES) if (countKind(d, k) > l.stock[k]) return false;
  for (let i = 0; i < l.bays; i++) if (!d.pieces.some((p) => p.slot === `slab:${i}`)) return false;
  return d.pieces.every((p) => slotProblem(l, { ...d, pieces: d.pieces.filter((q) => q !== p) }, p.slot) === null);
}
const mirror = (l: Level, s: string): string => {
  const [k, a, c] = s.split(':');
  if (k === 'spring') return `spring:${a.slice(0, -1)}${a.endsWith('L') ? 'R' : 'L'}`;
  const i = Number(a);
  if (k === 'slab' || k === 'arch' || k === 'brace') return `${k}:${l.bays - 1 - i}`;
  return `${k}:${l.bays - i}${c ? (c === 'L' ? ':R' : ':L') : ''}`;
};
/** The familiar designs that are legal here, best first for these goals. */
export function starts(l: Level, goals: TrialKind[], maxClay = l.clay, day = 6): Design[] {
  // over budget: leave posts out from the middle first, then braces and arch blocks
  const trim = (d: Design): Design => {
    const mid = (s: string) => Math.abs(Number(s.split(':')[1]) - l.bays / 2), kinds = ['post', 'pier', 'brace', 'arch'];
    let p = [...d.pieces];
    for (const k of kinds) while (clay({ ...d, pieces: p }) > maxClay) {
      const c = p.filter((x) => x.slot.startsWith(k)).sort((a, b) => mid(a.slot) - mid(b.slot))[0];
      if (!c) break;
      p = p.filter((x) => x !== c);
    }
    return { ...d, pieces: p };
  };
  return Object.values(family(l)).map((r) => trim(mk(l, r))).filter((d) => legal(l, d, maxClay))
    .map((d) => ({ d, s: Math.max(...goals.map((k) => score(l, d, k, day))) })).sort((p, q) => p.s - q.s).map((x) => x.d);
}
export function search(l: Level, goals: TrialKind[], seconds: number, seed: number, maxClay = l.clay, begin?: Design[], dayOf: (k: TrialKind) => number = () => 6) {
  let s = seed * 7919 + 13;
  const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  const slots = allSlots(l).filter((q) => !q.startsWith('slab'));
  const order = [...goals];
  const evalD = (d: Design, giveUp: number) => {
    let w = 0;
    for (let i = 0; i < order.length; i++) {
      const v = score(l, d, order[i], dayOf(order[i]), giveUp);
      if (v > w) w = v;
      if (w > giveUp) { order.unshift(order.splice(i, 1)[0]); return w; }
    }
    return w;
  };
  const pool = begin ?? starts(l, goals, maxClay).slice(0, 6);
  let cur = pool[seed % pool.length], cs = evalD(cur, Infinity), best = cur, bs = cs, evals = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < seconds * 1000) {
    const frac = (Date.now() - t0) / (seconds * 1000), T = 0.25 * (1 - frac) ** 2 + 0.005;
    const map = new Map(cur.pieces.map((p) => [p.slot, { ...p } as Piece]));
    let shape = cur.shape;
    const moves = 1 + Math.floor(rnd() * 3), sym = rnd() < 0.6;
    for (let m = 0; m < moves; m++) {
      const r = rnd();
      if (r < 0.04) shape = shape === 'low' ? 'tall' : 'low';
      else if (r < 0.4) { const ks = [...map.keys()].filter(canThicken), q = ks[Math.floor(rnd() * ks.length)]; for (const x of sym ? [q, mirror(l, q)] : [q]) { const p = map.get(x); if (p) p.thick = !p.thick; } }
      else { const q = slots[Math.floor(rnd() * slots.length)], on = map.has(q); for (const x of sym ? [q, mirror(l, q)] : [q]) { if (on) map.delete(x); else if (!map.has(x)) map.set(x, { slot: x }); } }
    }
    let d: Design = { shape, pieces: [...map.values()] };
    d = { shape, pieces: d.pieces.filter((p) => slotProblem(l, { ...d, pieces: d.pieces.filter((q) => q !== p) }, p.slot) === null) };
    if (!legal(l, d, maxClay)) continue;
    const limit = cs - T * Math.log(rnd() + 1e-9);
    const v = evalD(d, limit); evals++;
    if (v <= limit) { cur = d; cs = v; if (v < bs) { bs = v; best = d; } }
  }
  return { score: bs, design: best, evals };
}
export const short = (d: Design) => {
  const g: Record<string, string[]> = {};
  for (const p of d.pieces) { const [k, ...r] = p.slot.split(':'); (g[k] ??= []).push(r.join('') + (p.thick ? '*' : '')); }
  return `${d.shape} ${clay(d).toFixed(1)}t ` + Object.entries(g).map(([k, v]) => `${k}[${v.join(' ')}]`).join(' ');
};
if (/search(_\d+)?\.m?[tj]s$/.test(process.argv[1])) {
  const [, , id, goal, secs, seed = '1', max, ...changes] = process.argv;
  const l = override(LEVELS.find((x) => x.id === id)!, changes);
  const goals = goal === 'all6' ? TESTS : (goal.split(',') as TrialKind[]);
  const r = search(l, goals, Number(secs), Number(seed), Number(max) || l.clay);
  console.log(JSON.stringify({ level: id, goal, seed, score: +r.score.toFixed(3), evals: r.evals, short: short(r.design), each: Object.fromEntries(goals.map((k) => [k, +score(l, r.design, k).toFixed(2)])) }));
}
