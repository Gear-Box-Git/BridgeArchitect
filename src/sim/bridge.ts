import { Frame, type Bar, type Beam, type Element, type Section, type Spring } from './frame.ts';
import * as P from './params.ts';
import { slotIndex, slotKind, type Design, type Level, type Piece, type PieceKind, type SlotId } from './types.ts';

export type Side = 'L' | 'R';
export type SpringSlot = 'deckL' | 'deckR' | 'archL' | 'archR';

// ---------- layout ----------
export const span = (l: Level) => l.bays * l.bay;
export const jointX = (l: Level, i: number) => i * l.bay - span(l) / 2;
export const archY = (l: Level, shape: Design['shape'], i: number) => {
  const t = (2 * i) / l.bays - 1;
  return P.DECK_Y - P.CROWN_GAP - P.RISE[shape] * t * t;
};
export const has = (d: Design, slot: SlotId) => d.pieces.some((p) => p.slot === slot);
const archAt = (d: Design, i: number) => has(d, `arch:${i - 1}`) || has(d, `arch:${i}`);

/** Every slot this gorge offers, whatever is built already. */
export function allSlots(l: Level): SlotId[] {
  const out: SlotId[] = [];
  for (let i = 0; i < l.bays; i++) {
    out.push(`slab:${i}`);
    if (l.hasFrame) out.push(`arch:${i}`);
    out.push(`brace:${i}`);
  }
  for (let i = 1; i < l.bays; i++) {
    if (l.hasFrame) out.push(`post:${i}`);
    if (l.hasRiver && l.piers.includes(i)) out.push(`pier:${i}`);
    out.push(`cable:${i}:L`, `cable:${i}:R`);
  }
  out.push('spring:deckL', 'spring:deckR');
  if (l.hasFrame) out.push('spring:archL', 'spring:archR');
  return out;
}

/** Why a slot cannot take a piece right now, or null when it can. */
export function slotProblem(l: Level, d: Design, slot: SlotId): string | null {
  if (has(d, slot)) return 'Already built';
  const [k, a] = slot.split(':');
  const i = Number(a);
  if (k === 'post' && !archAt(d, i)) return 'A post needs an arch block to stand on';
  return null;
}

export const pieceMass = (p: Piece): number => {
  const k = p.slot.split(':')[0] as keyof typeof P.MASS;
  return P.MASS[k] * (p.thick ? P.THICK.mass : 1);
};
export const clay = (d: Design): number => d.pieces.reduce((s, p) => s + pieceMass(p), 0);
export const countKind = (d: Design, k: PieceKind) => d.pieces.filter((p) => slotKind(p.slot) === k).length;
export const canThicken = (slot: SlotId) => /^(slab|arch|post|pier)/.test(slot);

// ---------- structural model ----------
export interface PieceState {
  piece: Piece;
  slot: SlotId;
  kind: PieceKind;
  elements: Element[];
  nodes: number[];
  mat: P.Material | null;
  mass: number;
  /** share of strength in use right now, 1 = nominal limit */
  use: number;
  /** builds up while overloaded, breaks at 1 */
  damage: number;
  /** what the crackle shows, 0..1 */
  crackle: number;
  gone: boolean;
  /** spring feet only: what the seat can take */
  seat?: { side: number; lift: number };
}

export interface Model {
  frame: Frame;
  level: Level;
  design: Design;
  pieces: PieceState[];
  bySlot: Map<SlotId, PieceState>;
  deck: number[];
  arch: number[];
  pierMid: number[];
  pierBase: number[];
  mast: Record<Side, number>;
  supports: Record<SpringSlot, Spring>;
}

const thicker = (m: P.Material): P.Material => ({
  ...m,
  sec: { ...m.sec, A: m.sec.A * P.THICK.A, Iz: m.sec.Iz * P.THICK.I, Iy: m.sec.Iy * P.THICK.I, J: m.sec.J * P.THICK.I },
  Sz: m.Sz * P.THICK.S, Sy: m.Sy * P.THICK.S, St: m.St * P.THICK.S,
});

export function buildModel(level: Level, design: Design): Model {
  const f = new Frame(P.DT);
  const n = level.bays, deck: number[] = [], arch: number[] = [], pierMid: number[] = [], pierBase: number[] = [];
  const used = (i: number) => archAt(design, i);
  for (let i = 0; i <= n; i++) {
    deck[i] = f.addNode([jointX(level, i), P.DECK_Y, 0]);
    arch[i] = f.addNode([jointX(level, i), archY(level, design.shape, i), 0]);
    pierMid[i] = has(design, `pier:${i}`) ? f.addNode([jointX(level, i), P.WATER_Y + 0.6, 0]) : -1;
  }
  for (let i = 0; i <= n; i++) pierBase[i] = pierMid[i] < 0 ? -1 : f.addNode([jointX(level, i), P.BED_Y, 0], true);
  const half = span(level) / 2;
  const mast = {
    L: f.addNode([-half - 2.4, P.MAST_H, 0], true),
    R: f.addNode([half + 2.4, P.MAST_H, 0], true),
  };
  const spr = (node: number, slot: SpringSlot, kind: 'deck' | 'arch') => {
    const s = Frame.spring(node, has(design, `spring:${slot}`) ? P.SUPPORT[`${kind}Spring`] : P.SUPPORT[kind]);
    f.elements.push(s);
    return s;
  };
  const supports = {
    deckL: spr(deck[0], 'deckL', 'deck'), deckR: spr(deck[n], 'deckR', 'deck'),
    archL: spr(arch[0], 'archL', 'arch'), archR: spr(arch[n], 'archR', 'arch'),
  };

  const pieces: PieceState[] = [];
  const beam = (a: number, b: number, sec: Section): Beam => Frame.beam(f.pos, a, b, sec);
  const bar = (a: number, b: number, ra: [number, number, number], rb: [number, number, number], EA: number, t = false): Bar =>
    Frame.bar(f.pos, a, b, ra, rb, EA, t);
  const W = P.HALF_W;

  for (const piece of design.pieces) {
    const [k, a1, side] = piece.slot.split(':');
    const i = Number(a1);
    let els: Element[] = [], m: P.Material | null = null, nodes: number[] = [];
    const pick = (x: P.Material) => (m = piece.thick ? thicker(x) : x).sec;
    if (k === 'slab') { nodes = [deck[i], deck[i + 1]]; els = [beam(deck[i], deck[i + 1], pick(P.SLAB))]; }
    else if (k === 'arch') { nodes = [arch[i], arch[i + 1]]; els = [beam(arch[i], arch[i + 1], pick(P.ARCH))]; }
    else if (k === 'post') { nodes = [arch[i], deck[i]]; 
      // collars let short posts rock a little, otherwise the stubby ones by the crown take every side load
      const sec = pick(P.POST), h = P.DECK_Y - archY(level, design.shape, i), rock = P.ROCK * Math.min(1, (h / 3.2) ** 3);
      els = [beam(arch[i], deck[i], { ...sec, Iz: sec.Iz * rock })];
    }
    else if (k === 'pier') {
      const top = used(i) ? arch[i] : deck[i], sec = pick(P.PIER);
      nodes = [pierBase[i], pierMid[i], top];
      els = [beam(pierBase[i], pierMid[i], sec), beam(pierMid[i], top, sec)];
    } else if (k === 'cable') {
      const t = mast[side as Side];
      nodes = [t, deck[i]];
      els = [W, -W].map((z) => bar(t, deck[i], [0, 0, z], [0, 0, z], P.CABLE.EA, true));
      for (const e of els as Bar[]) e.free = e.free0 = -P.CABLE.pre / P.CABLE.EA;
    } else if (k === 'brace') {
      const panel = used(i) && used(i + 1) && has(design, `arch:${i}`);
      const [d0, d1, a, b] = [deck[i], deck[i + 1], arch[i], arch[i + 1]];
      if (panel) {
        nodes = [d0, d1, a, b];
        for (const z of [W, -W]) els.push(bar(d0, b, [0, 0, z], [0, 0, z], P.BRACE.EA), bar(d1, a, [0, 0, z], [0, 0, z], P.BRACE.EA));
        els.push(bar(d0, a, [0, 0, W], [0, 0, -W], P.BRACE.EA), bar(d1, b, [0, 0, -W], [0, 0, W], P.BRACE.EA));
        // ties along both edges and a flat cross, top and bottom: this is what stops sideways sway
        for (const [p, q] of [[d0, d1], [a, b]]) for (const z of [W, -W])
          els.push(bar(p, q, [0, 0, z], [0, 0, z], P.BRACE.EA * P.BRACE.flat), bar(p, q, [0, 0, z], [0, 0, -z], P.BRACE.EA * P.BRACE.flat));
      } else {
        nodes = [d0, d1];
        const y = -0.55;
        for (const z of [W, -W]) els.push(bar(d0, d1, [0, y, z], [0, y, -z], P.BRACE.EA * 1.6), bar(d0, d1, [0, y, z], [0, y, z], P.BRACE.EA));
      }
    } else if (k === 'spring') {
      nodes = [{ deckL: deck[0], deckR: deck[n], archL: arch[0], archR: arch[n] }[a1 as SpringSlot]];
      els = [supports[a1 as SpringSlot]];
    }
    if (k !== 'spring') f.elements.push(...els);
    pieces.push({ piece, slot: piece.slot, kind: slotKind(piece.slot), elements: els, nodes, mat: m, mass: pieceMass(piece), use: 0, damage: 0, crackle: 0, gone: false,
      seat: k !== 'spring' ? undefined : a1.startsWith('arch') ? P.SEAT.arch : level.hasFrame ? P.SEAT.deck : P.SEAT.bare });
  }

  f.finalise();
  for (const p of pieces) {
    const live = p.nodes.filter((q) => !f.fixed[q]);
    for (const q of live) f.addMass(q, p.mass / p.nodes.length, p.mass / p.nodes.length * 0.7);
  }
  for (let i = 0; i < f.mass.length; i++) f.mass[i] = Math.max(f.mass[i], 2e-3);
  const model: Model = { frame: f, level, design, pieces, bySlot: new Map(pieces.map((p) => [p.slot, p])), deck, arch, pierMid, pierBase, mast, supports };
  settleParts(model);
  return model;
}

/** Fit the parts that are adjusted on site: with firm feet first, posts are trimmed and then the springs wound. */
function settleParts(m: Model): void {
  const soft = (Object.keys(m.supports) as SpringSlot[]).filter((s) => has(m.design, `spring:${s}`));
  for (const s of soft) m.supports[s].k.set(P.SUPPORT[s.startsWith('deck') ? 'deck' : 'arch']);
  trimPiers(m);
  tightenSprings(m, soft);
}

/** River posts are cut to length after the arch has sagged, so at rest they touch it without propping it up. */
function trimPiers(m: Model): void {
  const piers = m.pieces.filter((p) => p.slot.startsWith('pier') && m.arch.includes(p.nodes[2]));
  if (!piers.length) return;
  const f = m.frame, all = f.elements, own = new Set(piers.flatMap((p) => p.elements));
  f.elements = all.filter((e) => !own.has(e));
  applyWeight(m, 1);
  f.solveStatic();
  for (const p of piers) {
    const y = f.pos[p.nodes[2]][1] - P.BED_Y;
    const cut = Math.min(P.PIER_CUT, Math.max(0, -f.u[f.eq[p.nodes[2]] + 1]));
    for (const e of p.elements as Beam[]) e.free = e.free0 = -cut / y;
  }
  f.elements = all;
  f.clearLoads();
  f.u.fill(0);
  f.recover();
}

/** Spring feet are wound up until they carry the bridge at rest, so they only give when something changes. */
function tightenSprings(m: Model, soft: SpringSlot[]): void {
  if (!soft.length) return;
  const f = m.frame;
  f.clearLoads();
  applyWeight(m, 1);
  f.solveStatic();
  for (const s of soft) {
    const sp = m.supports[s], k = P.SUPPORT[s.startsWith('deck') ? 'deckSpring' : 'archSpring'];
    for (let i = 0; i < 6; i++) sp.rest[i] = i < 2 ? sp.f[i] : 0;
    sp.k.set(k);
  }
  f.clearLoads();
  f.u.fill(0);
  f.recover();
}

/** Share of strength in use, from the recovered member forces. */
export function pieceUse(p: PieceState): number {
  if (p.kind === 'cable') return Math.max(...p.elements.map((e) => (e as Bar).N)) / P.CABLE.strength;
  if (p.kind === 'brace') {
    let u = 0;
    for (const e of p.elements as Bar[]) u = Math.max(u, e.N > 0 ? e.N / P.BRACE.tension : -e.N / P.BRACE.squeeze);
    return u;
  }
  if (p.kind === 'spring') {
    // a spring foot shrugs off slow stretching, but jumps its seat when shoved sideways or bounced
    const s = p.elements[0] as Spring, cap = p.seat!;
    return Math.hypot(s.f[2] / cap.side, (s.f[1] - s.rest[1] * s.wound) / cap.lift);
  }
  if (!p.mat) return 0;
  const { sec, Sz, Sy, St, ft, fc } = p.mat;
  let u = 0;
  for (const el of p.elements) {
    const e = el as Beam, f = e.f;
    const axial = (f[6] - f[0]) / 2 / sec.A;
    const twist = 0.6 * Math.abs(f[9]) / St;
    const bend = Math.max(
      Math.abs(f[5]) / Sz + Math.abs(f[4]) / Sy,
      Math.abs(f[11]) / Sz + Math.abs(f[10]) / Sy,
      Math.abs((f[11] - f[5]) / 2 + e.m0) / Sz + Math.abs(f[4] - f[10]) / 2 / Sy,
    ) + twist;
    // long thin members buckle before they crush
    const euler = Math.PI ** 2 * sec.E * sec.Iz / (e.L * e.L) / sec.A;
    const crush = 1 / (1 / fc + 1 / euler);
    u = Math.max(u, (bend + axial) / ft, (bend - axial) / crush);
  }
  return u;
}

/** Resting state under own weight, for the crackle you see while building. */
export function restingUse(level: Level, design: Design): Map<SlotId, number> {
  const m = buildModel(level, design);
  applyWeight(m, 1);
  m.frame.solveStatic();
  return new Map(m.pieces.map((p) => [p.slot, pieceUse(p)]));
}

export function applyWeight(m: Model, g: number): void {
  for (const p of m.pieces) {
    if (p.gone) continue;
    const w = -p.mass * P.G * g / p.nodes.length;
    for (const q of p.nodes) m.frame.force(q, 1, w);
  }
}

export interface Sway { hz: number; beat: number; closeness: number }
/** The speed the bridge likes to bounce at that sits closest to the band's beat. */
export function swayOf(level: Level, design: Design): Sway {
  const m = buildModel(level, design), beat = level.bandHz;
  let best: Sway = { hz: 9, beat, closeness: 0 };
  for (const mode of m.frame.modes(10)) {
    let up = 0, deckUp = 0;
    m.deck.forEach((q) => { deckUp = Math.max(deckUp, Math.abs(mode.shape[m.frame.eq[q] + 1])); });
    for (let i = 0; i < mode.shape.length; i += 6) up += mode.shape[i + 1] ** 2 * m.frame.mass[i + 1];
    if (up < 0.25 || deckUp < 0.05) continue;
    const r = beat / mode.hz;
    const gain = 1 / Math.sqrt((1 - r * r) ** 2 + (0.05 * r) ** 2) * r * r;
    const c = Math.min(1, gain / 8);
    if (c > best.closeness) best = { hz: mode.hz, beat, closeness: c };
  }
  return best;
}
