/** The drawing board: every way a design can be changed, and why a change is refused. */
import { clay, countKind } from './bridge.ts';
import * as P from './params.ts';
import { anchorAt, lineProblem, looseJoints, pointProblem, roadOf } from './site.ts';
import { idOf, lengthOf, make, ptKey, same, type Design, type Level, type Piece, type PieceId, type PieceKind, type Pt } from './types.ts';

export type Edit = { design: Design; why: null } | { design: null; why: string };
const no = (why: string): Edit => ({ design: null, why });
const yes = (pieces: Piece[]): Edit => ({ design: { pieces }, why: null });
export const PLURAL: Record<PieceKind, string> = { slab: 'Slabs', arch: 'Blocks', post: 'Posts', cable: 'Cables', brace: 'Braces', spring: 'Spring feet' };

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** Grid points strictly between a and b. */
export function between(a: Pt, b: Pt): Pt[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], n = gcd(Math.abs(dx), Math.abs(dy));
  return Array.from({ length: Math.max(0, n - 1) }, (_, i) => [a[0] + (dx / n) * (i + 1), a[1] + (dy / n) * (i + 1)] as const);
}
const used = (d: Design) => new Set(d.pieces.flatMap((p) => [ptKey(p.a), ptKey(p.b)]));

export function pieceProblem(l: Level, p: Piece): string | null {
  if (l.stock[p.kind] === 0) return `${PLURAL[p.kind]} are not allowed here`;
  if (p.kind === 'spring') return anchorAt(l, p.a) ? null : 'A spring foot sits on an anchor';
  if (same(p.a, p.b)) return 'Too short';
  if (lengthOf(p) > P.REACH[p.kind] + 1e-9) return `Too long: ${PLURAL[p.kind].toLowerCase()} reach ${P.REACH[p.kind]} m`;
  if (p.kind === 'slab' && Math.abs(p.b[1] - p.a[1]) > (p.b[0] - p.a[0]) * P.STEEP + 1e-9) return 'Too steep for a goat';
  return pointProblem(l, p.a) ?? pointProblem(l, p.b) ?? lineProblem(l, p.a, p.b);
}
/** Everything a whole design can get wrong before a single test. Null when it is legal, finished or not. */
export function designProblem(l: Level, d: Design): string | null {
  const ids = new Set(d.pieces.map((p) => `${ptKey(p.a)}>${ptKey(p.b)}`)), slabs = d.pieces.filter((p) => p.kind === 'slab');
  if (ids.size !== d.pieces.length) return 'Two pieces in the same place';
  for (const p of d.pieces) { const why = pieceProblem(l, p); if (why) return why; }
  if (slabs.some((p, i) => slabs.some((q, j) => j > i && p.a[0] < q.b[0] && q.a[0] < p.b[0]))) return 'There is already road above or below';
  return budgetProblem(l, d);
}
export function budgetProblem(l: Level, d: Design): string | null {
  for (const [k, n] of Object.entries(l.stock) as [PieceKind, number][]) if (countKind(d, k) > n) return `Only ${n} ${PLURAL[k].toLowerCase()} on this job`;
  return clay(d) > l.clay + 1e-9 ? 'Over the clay budget' : null;
}

/** Cut any piece that runs straight through one of these points, so crossing a joint always joins it. */
function cutAt(pieces: Piece[], pts: Pt[]): Piece[] {
  return pieces.flatMap((p) => {
    if (p.kind === 'spring' || p.kind === 'cable') return [p];
    const cuts = between(p.a, p.b).filter((q) => pts.some((r) => same(q, r)));
    return cuts.length ? chain(p.kind, [p.a, ...cuts, p.b], !!p.thick) : [p];
  });
}
const chain = (kind: PieceKind, pts: Pt[], thick: boolean) => pts.slice(1).map((q, i) => make(kind, pts[i], q, thick));

/** Draw a line of pieces from a to b. Long lines are divided into pieces that can be fired, and at every joint on the way. */
export function draw(l: Level, d: Design, kind: PieceKind, a: Pt, b: Pt, thick = false): Edit {
  if (kind === 'spring') {
    const p = make('spring', a, a), old = d.pieces.find((q) => idOf(q) === idOf(p));
    const why = pieceProblem(l, p); if (why) return no(why);
    if (old) return no('There is a spring foot here already');
    if (!used(d).has(ptKey(a))) return no('Join something to this anchor first');
    return check(l, yes([...d.pieces, p]));
  }
  if (same(a, b)) return no('Too short');
  const why = pointProblem(l, a) ?? pointProblem(l, b); if (why) return no(why);
  const known = used(d), stops: Pt[] = [a];
  if (kind !== 'cable') {
    const grid = [...between(a, b), b], fits = (p: Pt, q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= P.REACH[kind] + 1e-9;
    let from = a;
    grid.forEach((q, i) => {
      // stop at joints and anchors that are already there, and wherever the next point would be out of reach
      const next = grid[i + 1];
      if (next && !known.has(ptKey(q)) && !anchorAt(l, q) && fits(from, next)) return;
      stops.push(q); from = q;
    });
  } else stops.push(b);
  const fresh = chain(kind, stops, thick);
  for (const p of fresh) { const bad = pieceProblem(l, p); if (bad) return no(bad); }
  // drawing over a piece replaces it
  const place = (p: Piece) => `${ptKey(p.a)}>${ptKey(p.b)}`, over = new Set(fresh.map(place));
  if (fresh.every((p) => d.pieces.some((q) => idOf(q) === idOf(p) && !!q.thick === thick))) return no('Already built');
  const rest = cutAt(d.pieces, stops).filter((p) => !over.has(place(p)));
  if (kind === 'slab' && fresh.some((p) => rest.some((q) => q.kind === 'slab' && p.a[0] < q.b[0] && q.a[0] < p.b[0]))) return no('There is already road above or below');
  return check(l, yes([...rest, ...fresh]));
}
const check = (l: Level, e: Edit): Edit => { const why = e.design && budgetProblem(l, e.design); return why ? no(why) : e; };

/** Taking away the last piece on an anchor also takes its spring foot. */
export function erase(d: Design, ids: PieceId[]): Design {
  const pieces = d.pieces.filter((p) => !ids.includes(idOf(p))), held = new Set(pieces.filter((p) => p.kind !== 'spring').flatMap((p) => [ptKey(p.a), ptKey(p.b)]));
  return { pieces: pieces.filter((p) => p.kind !== 'spring' || held.has(ptKey(p.a))) };
}
export function setThick(l: Level, d: Design, id: PieceId, thick: boolean): Edit {
  const p = d.pieces.find((q) => idOf(q) === id);
  if (!p) return no('Nothing here');
  if (p.kind === 'spring') return no('Spring feet come in one size');
  return check(l, yes(d.pieces.map((q) => (q === p ? make(q.kind, q.a, q.b, thick) : q))));
}
/** Drag a joint and everything fixed to it somewhere else. */
export function moveJoint(l: Level, d: Design, from: Pt, to: Pt): Edit {
  if (same(from, to)) return yes(d.pieces);
  if (d.pieces.some((p) => p.kind === 'spring' && same(p.a, from))) return no('Take the spring foot off first');
  const swap = (p: Pt): Pt => (same(p, from) ? to : p);
  const pieces = d.pieces.map((p) => (same(p.a, from) || same(p.b, from) ? make(p.kind, swap(p.a), swap(p.b), !!p.thick) : p));
  const next = { pieces }, why = designProblem(l, next);
  return why ? no(why) : yes(pieces);
}
export const mirrored = (p: Pt): Pt => [p[0] === 0 ? 0 : -p[0], p[1]];

/** What still has to be done before the public can be let on, or null. */
export function notReady(l: Level, d: Design): string | null {
  if (!roadOf(l, d)) return 'The road has a gap';
  if (looseJoints(l, d).size) return 'Some pieces are fixed to nothing';
  return designProblem(l, d);
}
/** The same for any order of drawing, so a test result can be tied to exactly this bridge. */
export const printOf = (d: Design): string => d.pieces.map((p) => idOf(p) + (p.thick ? '*' : '')).sort().join(' ');
