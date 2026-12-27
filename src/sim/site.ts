import * as P from './params.ts';
import { ptKey, same, type Anchor, type Design, type Level, type Pt, type Zone } from './types.ts';

/** Where rock, water and rules leave room to build. Pure geometry: no strength, no drawing. */
export const half = (l: Level) => l.span / 2;
export const roadEnds = (l: Level): [Pt, Pt] => [[-half(l), l.banks[0]], [half(l), l.banks[1]]];
export const anchorAt = (l: Level, p: Pt): Anchor | undefined => l.anchors.find((a) => same(a.at, p));

/** Inside the ground, not just touching it. */
export function solid(l: Level, x: number, y: number): boolean {
  const h = half(l), e = 0.02;
  if (x < -h - e && y < l.banks[0] - e) return true;
  if (x > h + e && y < l.banks[1] - e) return true;
  if (y < P.BED_Y - e) return true;
  const s = l.stack;
  return !!s && Math.abs(x - s.x) < s.half - e && y < s.top - e;
}
const crosses = (z: Zone, a: Pt, b: Pt): boolean => {
  // clip the segment to the slightly shrunk box: running along its edge is allowed
  const e = 0.02, d = [b[0] - a[0], b[1] - a[1]];
  let t0 = 0, t1 = 1;
  for (const [p, v, lo, hi] of [[a[0], d[0], z.x0 + e, z.x1 - e], [a[1], d[1], z.y0 + e, z.y1 - e]]) {
    if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    const u = (lo - p) / v, w = (hi - p) / v;
    t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w));
  }
  return t0 < t1;
};

/** Why nothing can be joined here, or null. */
export function pointProblem(l: Level, p: Pt): string | null {
  if (anchorAt(l, p)) return null;
  const [x, y] = p, h = half(l);
  if (y > Math.max(...l.banks) + P.SKY) return 'Higher than the crane can reach';
  if (solid(l, x, y) || y <= P.BED_Y) return 'That is inside the rock';
  // bare rock face or turf with nothing to fix to
  if ((x <= -h && y <= l.banks[0]) || (x >= h && y <= l.banks[1])) return 'No anchor in the rock here';
  if (Math.abs(x) > h + 9) return 'Too far from the gap';
  const s = l.stack;
  if (s && Math.abs(x - s.x) <= s.half && y <= s.top) return 'No anchor in the rock here';
  return null;
}
/** Why a straight piece cannot run from a to b, or null. */
export function lineProblem(l: Level, a: Pt, b: Pt): string | null {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4);
  for (let i = 1; i < n; i++) if (solid(l, a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return 'The rock is in the way';
  return l.zones.find((z) => crosses(z, a, b))?.why ?? null;
}

/** The road from left to right: slabs in order, or null while it has a gap. */
export function roadOf(l: Level, d: Design) {
  const [from, to] = roadEnds(l), out = [];
  let at = from;
  const slabs = d.pieces.filter((p) => p.kind === 'slab');
  while (!same(at, to)) {
    const next = slabs.find((p) => same(p.a, at));
    if (!next) return null;
    out.push(next); at = next.b;
  }
  return out;
}
/** Joints that no chain of pieces ties to the ground. */
export function looseJoints(l: Level, d: Design): Set<string> {
  const next = new Map<string, string[]>(), link = (a: string, b: string) => { const x = next.get(a); if (x) x.push(b); else next.set(a, [b]); };
  for (const p of d.pieces) { link(ptKey(p.a), ptKey(p.b)); link(ptKey(p.b), ptKey(p.a)); }
  const loose = new Set(next.keys()), todo = l.anchors.map((a) => ptKey(a.at)).filter((k) => loose.has(k));
  for (const k of todo) loose.delete(k);
  while (todo.length) for (const k of next.get(todo.pop()!)!) if (loose.delete(k)) todo.push(k);
  return loose;
}
