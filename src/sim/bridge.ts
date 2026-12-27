import { Frame, type Bar, type Beam, type Element, type Section, type Spring } from './frame.ts';
import * as P from './params.ts';
import { anchorAt, roadOf } from './site.ts';
import { idOf, lengthOf, ptKey, type Anchor, type Design, type Level, type Piece, type PieceId, type PieceKind, type Pt } from './types.ts';

export const pieceMass = (p: Piece): number => (p.kind === 'spring' ? P.MASS.spring : P.MASS[p.kind] * lengthOf(p) * (p.thick ? P.THICK.mass : 1));
export const clay = (d: Design): number => d.pieces.reduce((s, p) => s + pieceMass(p), 0);
export const countKind = (d: Design, k: PieceKind) => d.pieces.reduce((s, p) => s + (p.kind === k ? 1 : 0), 0);

/** The ways a piece can be overloaded. */
export type How = 'bent' | 'pulled' | 'squeezed' | 'buckled' | 'shoved' | 'folded';
export interface Stress { use: number; how: How; /** force along the piece, kN: + pulled, - squeezed */ force: number }

export interface PieceState {
  piece: Piece;
  id: PieceId;
  kind: PieceKind;
  elements: Element[];
  nodes: number[];
  mat: P.Material | null;
  mass: number;
  /** share of strength in use right now, 1 = nominal limit */
  use: number;
  how: How;
  /** the worst moment of this test */
  peak: Stress;
  /** builds up while overloaded, breaks at 1 */
  damage: number;
  /** what the crackle shows, 0..1 */
  crackle: number;
  gone: boolean;
  /** spring feet only: what the seat can take */
  seat?: { side: number; lift: number };
}
export interface Support { anchor: Anchor; spring: Spring; soft: boolean; node: number }

export interface Model {
  frame: Frame;
  level: Level;
  design: Design;
  pieces: PieceState[];
  byId: Map<PieceId, PieceState>;
  /** joint number of each used grid point */
  nodeAt: Map<string, number>;
  /** slabs from left to right */
  road: PieceState[];
  supports: Support[];
}

const thicker = (m: P.Material): P.Material => ({
  ...m,
  sec: { ...m.sec, A: m.sec.A * P.THICK.A, Iz: m.sec.Iz * P.THICK.I, Iy: m.sec.Iy * P.THICK.I, J: m.sec.J * P.THICK.I },
  Sz: m.Sz * P.THICK.S, Sy: m.Sy * P.THICK.S, St: m.St * P.THICK.S,
});
const MATERIAL: Partial<Record<PieceKind, P.Material>> = { slab: P.SLAB, arch: P.ARCH, post: P.POST };

export function buildModel(level: Level, design: Design): Model {
  const f = new Frame(P.DT), pts = new Map<string, Pt>(), W = P.HALF_W;
  for (const p of design.pieces) { pts.set(ptKey(p.a), p.a); pts.set(ptKey(p.b), p.b); }
  // numbering joints from left to right keeps the solver's band narrow
  const nodeAt = new Map([...pts].sort(([, a], [, b]) => a[0] - b[0] || a[1] - b[1]).map(([k, p]) => [k, f.addNode([p[0], p[1], 0])]));
  const at = (p: Pt) => nodeAt.get(ptKey(p))!;

  const supports: Support[] = [];
  for (const [k, p] of pts) {
    const anchor = anchorAt(level, p);
    if (!anchor) continue;
    const soft = design.pieces.some((q) => q.kind === 'spring' && ptKey(q.a) === k), node = nodeAt.get(k)!;
    const spring = Frame.spring(node, stiffness(anchor, soft));
    f.elements.push(spring);
    supports.push({ anchor, spring, soft, node });
  }

  const pieces: PieceState[] = design.pieces.map((piece) => {
    const { kind, thick } = piece, a = at(piece.a), b = at(piece.b), k = thick ? P.THICK.S : 1;
    let els: Element[] = [], m: P.Material | null = null, seat: PieceState['seat'];
    const base = MATERIAL[kind];
    if (base) {
      m = thick ? thicker(base) : base;
      const sec: Section = { ...m.sec, Iz: m.sec.Iz * P.GIVE[kind as 'slab'] };
      els = [Frame.beam(f.pos, a, b, sec)];
    } else if (kind === 'cable') {
      els = [W, -W].map((z) => Frame.bar(f.pos, a, b, [0, 0, z], [0, 0, z], P.CABLE.EA * k, true));
    } else if (kind === 'brace') {
      // a rod along each side and a cross between them: the cross is what stops sideways sway
      els = [[W, W], [-W, -W], [W, -W], [-W, W]].map(([p, q]) => Frame.bar(f.pos, a, b, [0, 0, p], [0, 0, q], P.BRACE.EA * k));
    } else {
      const s = supports.find((q) => q.node === a)!;
      els = [s.spring]; seat = s.anchor.road ? P.SEAT.road : P.SEAT.rock;
    }
    if (kind !== 'spring') f.elements.push(...els);
    return { piece, id: idOf(piece), kind, elements: els, nodes: kind === 'spring' ? [a] : [a, b], mat: m, mass: pieceMass(piece), use: 0, how: 'bent', peak: { use: 0, how: 'bent', force: 0 }, damage: 0, crackle: 0, gone: false, seat };
  });

  f.finalise();
  for (const p of pieces) for (const q of p.nodes) f.addMass(q, p.mass / p.nodes.length, (p.mass / p.nodes.length) * 0.7);
  for (let i = 0; i < f.mass.length; i++) f.mass[i] = Math.max(f.mass[i], 2e-3);
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const model: Model = { frame: f, level, design, pieces, byId, nodeAt, road: (roadOf(level, design) ?? []).map((p) => byId.get(idOf(p))!), supports };
  fitOnSite(model);
  return model;
}
const stiffness = (a: Anchor, soft: boolean) => (a.road ? (soft ? P.SUPPORT.deckSpring : P.SUPPORT.deck) : soft ? P.SUPPORT.archSpring : P.SUPPORT.arch);

/**
 * What builders adjust once the pieces are up. Cables are tightened until they carry their share with the road at
 * the height it was drawn, and spring feet are wound until they carry the bridge at rest. After that both only
 * answer to what changes.
 */
function fitOnSite(m: Model): void {
  const soft = m.supports.filter((s) => s.soft), f = m.frame, ropes = m.pieces.filter((p) => p.kind === 'cable').flatMap((p) => p.elements as Bar[]);
  if (!soft.length && !ropes.length) return;
  for (const s of soft) s.spring.k.set(stiffness(s.anchor, false));
  const slack = ropes.map((e) => e.EA);
  for (const e of ropes) { e.EA *= STIFF; e.free = 0; }
  applyWeight(m, 1);
  f.solveStatic();
  ropes.forEach((e, i) => { e.EA = slack[i]; e.free = e.free0 = -Math.min(P.CABLE.strength, Math.max(P.CABLE.pre, e.N)) / e.EA; });
  for (const { spring, anchor } of soft) {
    for (let i = 0; i < 6; i++) spring.rest[i] = i < 2 ? spring.f[i] : 0;
    spring.k.set(stiffness(anchor, true));
  }
  f.clearLoads();
  f.u.fill(0);
  for (const e of ropes) { e.active = true; e.N = 0; }
  f.recover();
  for (const e of ropes) e.N = 0;
}
const STIFF = 40;

/** How hard a piece is working, from the recovered member forces. */
export function stressOf(p: PieceState): Stress {
  const k = p.piece.thick ? P.THICK.S : 1;
  if (p.kind === 'cable') {
    const n = (p.elements as Bar[]).map((e) => e.N);
    return { use: Math.max(...n) / (P.CABLE.strength * k), how: 'pulled', force: n[0] + n[1] };
  }
  if (p.kind === 'brace') {
    let use = 0, how: How = 'pulled', force = 0;
    for (const e of p.elements as Bar[]) {
      const u = e.N > 0 ? e.N / P.BRACE.tension : -e.N / P.BRACE.squeeze;
      force += e.N;
      if (u > use) { use = u; how = e.N > 0 ? 'pulled' : 'squeezed'; }
    }
    return { use: use / k, how, force };
  }
  if (p.kind === 'spring') {
    // a spring foot shrugs off slow stretching, but jumps its seat when shoved sideways or bounced
    const s = p.elements[0] as Spring, cap = p.seat!;
    return { use: Math.hypot(s.f[2] / cap.side, (s.f[1] - s.rest[1] * s.wound) / cap.lift), how: 'shoved', force: -s.f[1] };
  }
  const { sec, Sz, Sy, St, ft, fc } = p.mat!, e = p.elements[0] as Beam, f = e.f;
  const force = (f[6] - f[0]) / 2, axial = force / sec.A, twist = 0.6 * Math.abs(f[9]) / St;
  const bend = twist + Math.max(
    Math.abs(f[5]) / Sz + Math.abs(f[4]) / Sy,
    Math.abs(f[11]) / Sz + Math.abs(f[10]) / Sy,
    Math.abs((f[11] - f[5]) / 2 + e.m0) / Sz + Math.abs((f[4] - f[10]) / 2 + e.m0y) / Sy,
  );
  // long thin members buckle before they crush
  const euler = (Math.PI ** 2 * sec.E * sec.Iz) / (e.L * e.L) / sec.A, crush = 1 / (1 / fc + 1 / euler);
  const pull = force > 0 ? force / (P.PULL[p.kind as 'slab'] * k) : 0;
  const top = Math.max((bend + axial) / ft, pull), low = (bend - axial) / crush;
  if (low > top) return { use: low, force, how: -axial < bend ? 'bent' : euler < fc ? 'buckled' : 'squeezed' };
  return { use: top, force, how: pull > bend / ft ? 'pulled' : 'bent' };
}

/** Resting state under own weight, for the crackle you see while building. */
export function restingStress(level: Level, design: Design): Map<PieceId, Stress> {
  const m = buildModel(level, design);
  applyWeight(m, 1);
  m.frame.solveStatic();
  return new Map(m.pieces.map((p) => [p.id, stressOf(p)]));
}

export function applyWeight(m: Model, g: number): void {
  for (const p of m.pieces) {
    if (p.gone) continue;
    const w = (-p.mass * P.G * g) / p.nodes.length;
    for (const q of p.nodes) m.frame.force(q, 1, w);
  }
}

export interface Sway { hz: number; beat: number; closeness: number }
/** The speed the road likes to bounce at that sits closest to the band's beat. */
export function swayOf(level: Level, design: Design): Sway {
  const m = buildModel(level, design), beat = level.bandHz, f = m.frame, road = new Set(m.road.flatMap((p) => p.nodes));
  let best: Sway = { hz: 9, beat, closeness: 0 };
  for (const mode of f.modes(10)) {
    let up = 0, deckUp = 0;
    road.forEach((q) => { deckUp = Math.max(deckUp, Math.abs(mode.shape[f.eq[q] + 1])); });
    for (let i = 0; i < mode.shape.length; i += 6) up += mode.shape[i + 1] ** 2 * f.mass[i + 1];
    if (up < 0.25 || deckUp < 0.05) continue;
    const r = beat / mode.hz;
    const gain = (1 / Math.sqrt((1 - r * r) ** 2 + (0.05 * r) ** 2)) * r * r;
    const c = Math.min(1, gain / 8);
    if (c > best.closeness) best = { hz: mode.hz, beat, closeness: c };
  }
  return best;
}
