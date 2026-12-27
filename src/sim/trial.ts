import type { Bar, Beam } from './frame.ts';
import { Frame } from './frame.ts';
import * as P from './params.ts';
import { applyWeight, buildModel, stressOf, type How, type Model, type PieceState } from './bridge.ts';
import { half } from './site.ts';
import type { Design, Level, PieceId, TrialKind } from './types.ts';

export interface PoleInput { x: number; up: boolean }
export interface Pole { x: number; up: boolean; id: PieceId | null; force: number; spent: number; held: number }
export type Phase = 'settle' | 'load' | 'after' | 'done';

export type TrialEvent =
  | { type: 'break'; id: PieceId; first: boolean }
  | { type: 'fall'; id: PieceId }
  | { type: 'log'; x: number; hit: boolean }
  | { type: 'beat'; strong: boolean }
  | { type: 'shout' }
  | { type: 'ledge' }
  | { type: 'fail' }
  | { type: 'pass' };

export interface Log { x: number; z: number; hitAt: number; target: PieceState | null; done: boolean }
export interface Marcher { x: number; phase: number }

/** A pole pressed against the inside of a span: one spring upwards, one sideways. */
interface Rig { lift: Bar; side: Bar; beam: Beam | null; at: number; from: number }

export interface TrialOptions {
  seed?: number;
  /** balancing only: overloads are recorded but nothing ever snaps, so margins can be compared */
  unbreakable?: boolean;
}

const SETTLE = 2.2, AFTER = 3.2;
const DURATION: Record<TrialKind, number> = { weight: 22, band: 24, wind: 20, flood: 24, frost: 20, quake: 20, festival: 50 };

/** a marching step lands twice as sharply as a sine: the second harmonic of the beat */
export const FOOTFALL = 0.45;
/** metres a joint can wander before the shape has folded rather than bent */
const FOLD = 0.45;
/** share of the wind each kind of piece catches */
const CATCH: Record<PieceState['kind'], number> = { slab: 1, arch: 0.45, post: 0.15, brace: 0.05, cable: 0.02, spring: 0 };
const middle = (p: PieceState) => (p.piece.a[0] + p.piece.b[0]) / 2;

const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** One run of one stress test. Deterministic for a given design, seed and pole input. */
export class Trial {
  readonly model: Model;
  readonly duration: number;
  t = 0;
  phase: Phase = 'settle';
  /** seconds into the load phase */
  clock = 0;
  events: TrialEvent[] = [];
  poles: Pole[];
  /** what gave way first, how, and when (seconds into the load) */
  first: { id: PieceId | 'ledge'; how: How; force: number; at: number } | null = null;
  broken: PieceId[] = [];
  failed = false;
  /** worst use of strength seen, ignoring the settling */
  peak = 0;
  peakId: PieceId | 'ledge' | null = null;
  usedPole = false;
  shouted = false;
  // what the renderer draws
  cartX = NaN;
  band: Marcher[] = [];
  wind = 0;
  water = 0;
  cold = 0;
  cliff: [number, number, number] = [0, 0, 0];
  logs: Log[] = [];
  ledgeUse = 0;
  private ledgeDamage = 0;
  private rand: () => number;
  private poleSprings: Rig[];
  private beatPhase = 0;
  private endClock = 0;
  private rattlePhase = 0;
  /** worst damage reached, for balancing */
  worst = 0;

  constructor(readonly level: Level, readonly design: Design, readonly kind: TrialKind, private opts: TrialOptions = {}, poleCount = 1) {
    this.rand = rng(opts.seed ?? 1);
    this.model = buildModel(level, design);
    this.duration = DURATION[kind];
    const h = half(level);
    this.poles = Array.from({ length: poleCount }, (_, i) => ({ x: poleCount === 1 ? 0 : i ? h / 2 : -h / 2, up: false, id: null, force: 0, spent: 0, held: 0 }));
    const f = this.model.frame;
    this.poleSprings = this.poles.map(() => {
      const [a, b] = this.model.pieces[0].nodes, mk = () => { const e = Frame.bar(f.pos, a, b, [0, 0, 0], [0, 0, 0], 0); e.active = false; f.elements.push(e); return e; };
      return { lift: mk(), side: mk(), beam: null, at: 0, from: 0 };
    });
    if (kind === 'band' || kind === 'festival') {
      const count = kind === 'band' ? 9 : 6;
      this.band = Array.from({ length: count }, () => ({ x: NaN, phase: 0 }));
    }
    if (kind === 'flood') this.planLogs();
  }

  /** footfalls so far, for drawing the march */
  get beats(): number { return this.beatPhase; }
  get beat(): number { return this.level.bandHz; }
  get progress(): number { return Math.min(1, this.clock / this.duration); }

  private planLogs(): void {
    const l = this.level, h = half(l) - 2, top = P.WATER_Y + l.flood + 0.6, low = (p: PieceState) => Math.min(p.piece.a[1], p.piece.b[1]);
    const targets = this.model.pieces.filter((p) => p.kind !== 'spring' && low(p) < top && Math.abs(p.piece.a[0] + p.piece.b[0]) / 2 < h + 1);
    for (let i = 0; i < 9; i++) {
      const hitAt = 4 + i * 1.9 + this.rand() * 0.8, target = targets.length && i % 3 !== 2 ? targets[(i * 5 + 1) % targets.length] : null;
      const s = target ? this.wetAt(target) : 0, x = target ? target.piece.a[0] + (target.piece.b[0] - target.piece.a[0]) * s : (this.rand() * 2 - 1) * h;
      this.logs.push({ x, z: -60, hitAt, target, done: false });
    }
  }
  /** Where along a piece the high water meets it. */
  private wetAt(p: PieceState): number {
    const { a, b } = p.piece, y = P.WATER_Y + this.level.flood - 0.2, d = b[1] - a[1];
    return Math.abs(d) < 0.5 ? 0.5 : Math.max(0.15, Math.min(0.85, (y - a[1]) / d));
  }
  /** Push on a piece from the side, part way along. */
  private shove(p: PieceState, s: number, kN: number): void {
    if (p.gone) return;
    const f = this.model.frame, e = p.elements[0];
    if (e.type === 'beam') f.pointOnBeam(e, s, 0, 0, kN);
    else { f.force(p.nodes[0], 2, kN * (1 - s)); f.force(p.nodes[1], 2, kN * s); }
  }

  /** What a pole at x would hold: the lowest piece overhead, or a higher one when that is the one in trouble. */
  pieceAbove(x: number): PieceState | null {
    let best: PieceState | null = null, low = Infinity;
    for (const p of this.model.pieces) {
      const { a, b } = p.piece;
      if (p.gone || p.elements[0].type !== 'beam' || b[0] - a[0] < Math.abs(b[1] - a[1]) * 0.6 || x < a[0] || x > b[0]) continue;
      const y = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
      if (y < P.WATER_Y + 2) continue;
      const worse = best && p.crackle > 0.4 && p.crackle > best.crackle + 0.08, calmer = best && best.crackle > 0.4 && best.crackle > p.crackle + 0.08;
      if (!best || worse || (y < low && !calmer)) { best = p; low = y; }
    }
    return best;
  }

  shout(): boolean {
    if (this.shouted || this.phase !== 'load' || !this.band.length) return false;
    this.shouted = true;
    for (const b of this.band) b.phase = this.rand();
    this.events.push({ type: 'shout' });
    return true;
  }

  private movePoles(input: PoleInput[]): void {
    const h = half(this.level) - 1.2;
    this.poles.forEach((pole, k) => {
      const want = input[k] ?? { x: pole.x, up: false };
      const rig = this.poleSprings[k];
      if (!pole.id) {
        const d = Math.max(-h, Math.min(h, want.x)) - pole.x, s = P.POLE.speed * P.DT;
        pole.x += Math.max(-s, Math.min(s, d));
      }
      const held = pole.id ? this.model.byId.get(pole.id)! : null;
      const away = Math.abs(Math.max(-h, Math.min(h, want.x)) - pole.x);
      // holding on while the pointer moves off lets go, follows it and pushes again when the boat is there
      if (pole.id && (!want.up || !held || held.gone || away > 1.6)) this.release(pole, rig);
      if (!pole.id && away > 0.3) { pole.up = false; pole.force = 0; return; }
      if (!pole.id && want.up && this.phase !== 'done') {
        const target = this.pieceAbove(pole.x);
        if (target) this.press(pole, rig, target);
      }
      pole.up = want.up;
      if (pole.id) {
        this.usedPole = true;
        pole.spent += P.DT;
        pole.force = 0;
        rig.lift.free = rig.from + P.POLE.push / P.POLE.k * smooth(pole.held / 0.3);
        pole.held += P.DT;
        const f = -rig.lift.N;
        // a pole pushes, it cannot pull
        const on = rig.lift.active ? f > -0.2 : f > 0.2;
        if (on !== rig.lift.active) { rig.lift.active = on; this.model.frame.invalidate(); }
        pole.force = on ? Math.max(0, f) : 0;
      } else pole.force = 0;
    });
  }

  private press(pole: Pole, rig: Rig, target: PieceState): void {
    const f = this.model.frame, beam = target.elements[0] as Beam, [a, b] = target.nodes, xa = f.pos[a][0], xb = f.pos[b][0];
    const s = Math.min(0.9, Math.max(0.1, (pole.x - xa) / (xb - xa))), L = beam.L, r = 1 - s, sin = beam.R[1], cos = beam.R[4];
    // what a unit push at this point does to the two ends of the piece
    const q = new Float64Array(12);
    q[0] = sin * r; q[6] = sin * s;
    q[1] = cos * r * r * (1 + 2 * s); q[7] = cos * s * s * (1 + 2 * r);
    q[5] = cos * s * r * r * L; q[11] = -cos * s * s * r * L;
    rig.at = s;
    const { lift, side } = rig, R = beam.R;
    lift.B.fill(0); side.B.fill(0);
    for (const o of [0, 6]) {
      lift.B[o] = R[0] * q[o] + R[3] * q[o + 1]; lift.B[o + 1] = R[1] * q[o] + R[4] * q[o + 1]; lift.B[o + 5] = q[o + 5];
      side.B[o + 2] = o ? s : r;
    }
    let up = 0, across = 0;
    for (const e of [lift, side]) { e.a = a; e.b = b; e.L = 1; e.active = true; }
    lift.EA = P.POLE.k; side.EA = P.POLE.side;
    [a, b].forEach((n, i) => { const g = f.eq[n]; for (let d = 0; d < 6; d++) { up += lift.B[i * 6 + d] * f.u[g + d]; across += side.B[i * 6 + d] * f.u[g + d]; } });
    rig.from = up; lift.free = up; side.free = across; lift.N = 0;
    rig.beam = beam; pole.id = target.id; pole.held = 0;
    f.invalidate();
  }

  private release(pole: Pole, rig: Rig): void {
    rig.lift.active = rig.side.active = false; rig.lift.EA = rig.side.EA = 0;
    rig.beam = null; pole.id = null; pole.force = 0;
    this.model.frame.invalidate();
  }

  private deckLoad(x: number, kN: number): boolean {
    const h = half(this.level);
    if (x < -h || x >= h) return true;
    const slab = this.model.road.find((p) => x < p.piece.b[0]);
    if (!slab || slab.gone) return false;
    const [a, b] = [slab.piece.a[0], slab.piece.b[0]];
    this.model.frame.pointOnBeam(slab.elements[0] as Beam, (x - a) / (b - a), 0, -kN, 0);
    return true;
  }

  private loads(): void {
    const { level: l, model: m, kind } = this, f = m.frame, c = this.clock, h = half(l);
    f.clearLoads();
    const settle = smooth(this.t / 1.6);
    applyWeight(m, settle);
    // the held piece carries the push inside its span, so its own bending has to know about it
    this.poles.forEach((p, k) => {
      const rig = this.poleSprings[k];
      if (!rig.beam || !rig.lift.active || p.force <= 0) return;
      const { a, b } = rig.beam, e = [f.eq[a], f.eq[b]], keep = e.map((g) => f.F.slice(g, g + 6));
      f.pointOnBeam(rig.beam, rig.at, 0, p.force, 0);
      e.forEach((g, i) => f.F.set(keep[i], g)); // the pole's own spring already pushes on the joints
    });
    for (const k of m.supports) k.spring.wound = settle;
    const on = this.phase === 'load', festival = kind === 'festival';

    // ---- cart ----
    if (on && !this.failed && (kind === 'weight' || festival)) {
      const from = -h - 3, to = h + 4, mid = 0, T = this.duration;
      const p = c / T;
      // the goat stops for a look half way
      const a = 0.44, b = 0.56;
      const start = festival ? from - 1 : from;
      this.cartX = p < a ? start + (mid - start) * (p / a) : p < b ? mid : mid + (to - mid) * ((p - b) / (1 - b));
      const W = l.cart * P.G * (festival ? 0.72 : 1);
      this.deckLoad(this.cartX - 1.1, W * 0.45); this.deckLoad(this.cartX + 1.1, W * 0.45);
      this.deckLoad(this.cartX + 3.6, W * 0.1);
    }
    // ---- band ----
    if (on && !this.failed && this.band.length) {
      const gapM = 1.5, len = gapM * (this.band.length - 1), start = festival ? 7 : 0.4;
      const T = festival ? 29 : this.duration - start;
      const head = -h - 1 + (2 * h + len + 3) * Math.max(0, (c - start) / T);
      // out of step they also stop stamping
      const loud = (0.55 + 0.35 * Math.min(1, Math.max(0, (c - start) / T))) * (this.shouted ? 0.45 : 1);
      const before = this.beatPhase;
      this.beatPhase += l.bandHz * P.DT;
      if (Math.floor(before) !== Math.floor(this.beatPhase)) this.events.push({ type: 'beat', strong: !this.shouted });
      const each = l.band * P.G / this.band.length * (festival ? 0.6 : 1);
      this.band.forEach((b, i) => {
        b.x = c < start ? -h - 1 - i * gapM : head - i * gapM;
        const drift = this.shouted ? b.phase + c * (0.13 * ((i * 7) % 5) - 0.26) : 0;
        const w = 2 * Math.PI * (this.beatPhase + drift);
        this.deckLoad(b.x, each * (1 + loud * (Math.sin(w) + FOOTFALL * Math.sin(2 * w + 0.6))));
      });
    }
    // ---- wind ----
    {
      const gust = 0.72 + 0.2 * Math.sin(c * 1.9) + 0.14 * Math.sin(c * 4.3 + 1) + 0.1 * Math.sin(c * 7.7 + 2);
      let w = l.windBase * settle * gust;
      if (on && kind === 'wind') w = Math.max(w, smooth(c / 6) * smooth((this.duration - c) / 2) * gust * (0.75 + 0.35 * smooth((c - 10) / 6)));
      if (on && festival) w = Math.max(w, 0.5 * smooth(c / 8) * gust);
      this.wind = w;
      if (w > 0) {
        for (const p of m.pieces) {
          if (p.gone || p.kind === 'spring') continue;
          // wide deck slabs catch the wind and get twisted; the rest only gets pushed, harder the higher it stands
          const { a, b } = p.piece, high = 1 + Math.max(0, (a[1] + b[1]) / 2) * 0.06, q = (l.gale * w * CATCH[p.kind] * high * Math.hypot(b[0] - a[0], b[1] - a[1])) / 2;
          for (const n of p.nodes) {
            f.force(n, 2, q);
            if (p.kind === 'slab') { f.force(n, 3, q * 0.85); f.force(n, 1, q * 0.3 * Math.sin(c * 3.1)); }
          }
        }
      }
    }
    // ---- water ----
    {
      const flood = kind === 'flood', rise = flood ? 1 : festival ? 0.55 : 0;
      this.water = on ? rise * smooth(c / 4) * smooth((this.duration + 1 - c) / 3 + 0.0) : this.phase === 'after' ? this.water * 0.995 : 0;
      if (on && rise && l.hasRiver) for (const p of m.pieces) {
        if (p.kind === 'spring' || Math.min(p.piece.a[1], p.piece.b[1]) > P.WATER_Y + l.flood * rise) continue;
        this.shove(p, this.wetAt(p), (p.kind === 'cable' || p.kind === 'brace' ? 1.5 : 5) * this.water);
      }
      if (on && flood) {
        for (const g of this.logs) {
          const dt = c - g.hitAt;
          g.z = dt < 0 ? dt * 7 : g.target ? Math.min(dt * 5, 60) : dt * 7;
          if (g.target && dt >= 0 && dt < 0.5) this.shove(g.target, this.wetAt(g.target), l.logs * Math.sin((Math.PI * dt) / 0.5));
          if (dt >= 0 && !g.done) { g.done = true; this.events.push({ type: 'log', x: g.x, hit: !!g.target }); }
        }
      }
    }
    // ---- frost ----
    {
      let cold = l.thaw * settle * (0.5 - 0.5 * Math.cos(this.t * 0.5));
      if (on && kind === 'frost') cold = Math.max(cold, smooth(c / 12) * smooth((this.duration - c) / 3));
      this.cold = cold;
      const eps = -l.frost * cold;
      for (const p of m.pieces) for (const e of p.elements) if (e.type !== 'spring') e.free = eps + e.free0 * (e.type === 'bar' ? settle : 1); // cables are wound tight as the frame comes away
    }
    // ---- moving cliff ----
    {
      let x = 0, y = 0, z = 0, roll = 0;
      if (kind === 'quake' && (on || this.phase === 'after')) {
        const s = smooth(c / 12), shake = Math.exp(-(((c - 8) / 5) ** 2)) * 0.06;
        x += l.quakeX * (s + shake * Math.sin(c * 5)); y -= l.quakeY * (s + shake * Math.sin(c * 6.1 + 1));
        z = l.quakeZ * (s + shake * Math.sin(c * 4.1 + 2));
        // a fast rattle that slowly rises in pitch: loose bridges ride it out, stiff ones ring with it
        const hz = P.RATTLE.from + (P.RATTLE.to - P.RATTLE.from) * Math.min(1, c / 18), rattle = l.quakeShake * smooth(c / 3) * smooth((18 - c) / 3);
        this.rattlePhase += hz * P.DT;
        y += rattle * Math.sin(2 * Math.PI * this.rattlePhase);
        roll = l.quakeRoll * (s + shake * Math.sin(c * 5.3));
      }
      this.cliff = [x, y, z];
      // the cliff tips about road level, so anchors far below also swing sideways
      for (const { spring, anchor } of m.supports) if (anchor.side === 'R') { spring.ground[0] = x; spring.ground[1] = y; spring.ground[2] = z + roll * (anchor.at[1] - l.banks[1]); spring.ground[3] = roll; }
    }
  }

  private ledge(): void {
    const l = this.level, m = this.model;
    if (!l.ledge || this.phase === 'settle') return;
    let fx = 0, fy = 0;
    const right = m.supports.filter((s) => s.anchor.side === 'R');
    for (const { spring } of right) { fx += spring.f[0]; fy += spring.f[1]; }
    this.ledgeUse = Math.hypot(fx * 0.7, fy) / l.ledge;
    this.ledgeDamage = this.hurt(this.ledgeDamage, this.ledgeUse);
    this.worst = Math.max(this.worst, this.ledgeDamage);
    if (this.ledgeUse > this.peak) { this.peak = this.ledgeUse; this.peakId = 'ledge'; }
    if (this.ledgeDamage >= 1 && !this.failed && !this.opts.unbreakable) {
      this.events.push({ type: 'ledge' });
      this.first ??= { id: 'ledge', how: 'squeezed', force: this.ledgeUse * l.ledge, at: this.clock };
      for (const { spring: s } of right) { for (let i = 0; i < 6; i++) s.k[i] *= 0.004; s.rest.fill(0); }
      m.frame.invalidate();
      this.fail(half(l));
    }
  }

  private hurt(d: number, use: number): number {
    if (use >= 1.6) return Math.max(1, d);
    if (use > 0.9) return d + ((use - 0.9) / 0.1) ** 2 * 0.3 * P.DT;
    return Math.max(0, d - 0.02 * P.DT);
  }

  private fail(at: number): void {
    if (this.failed) return;
    this.failed = true;
    this.planCollapse(at);
    this.events.push({ type: 'fail' });
    this.phase = 'after';
    this.endClock = 0;
  }

  private take(p: PieceState, type: 'break' | 'fall'): void {
    const f = this.model.frame;
    p.gone = true; p.crackle = 1;
    const live = new Set(p.elements);
    f.elements = f.elements.filter((e) => !live.has(e));
    for (const e of p.elements) if (e.type === 'spring') e.f.fill(0); // nothing rests on it any more
    for (const q of p.nodes) f.addMass(q, -p.mass / p.nodes.length * 0.98, -p.mass / p.nodes.length * 0.68);
    f.invalidate();
    this.broken.push(p.id);
    if (type === 'break') {
      this.events.push({ type, id: p.id, first: !this.first });
      this.first ??= { id: p.id, how: p.how, force: p.peak.force, at: this.clock };
    } else this.events.push({ type, id: p.id });
    // nobody can cross a road with a hole in it
    if (p.kind === 'slab') this.fail(middle(p));
  }

  private falling: { p: PieceState; at: number; snap: boolean }[] = [];
  /** The stretch around the break comes down in a ripple. What happens to the rest is left to the solver. */
  private planCollapse(at: number): void {
    for (const p of this.model.pieces) {
      const d = Math.abs(middle(p) - at);
      if (!p.gone && p.kind !== 'spring' && d < 3.6) this.falling.push({ p, at: 0.03 + d * 0.06 + (p.kind === 'slab' ? 0 : 0.1), snap: d < 2 && p.kind !== 'cable' && p.kind !== 'brace' });
    }
  }

  /** Pieces no longer tied to the ground fall, and so does anything that has folded far out of shape. */
  private dropLoose(): void {
    const m = this.model, f = m.frame, seen = new Set(m.supports.map((s) => s.node)), stack = [...seen];
    while (stack.length) {
      const n = stack.pop()!;
      for (const p of m.pieces) if (!p.gone && p.nodes.includes(n)) for (const q of p.nodes) if (!seen.has(q)) { seen.add(q); stack.push(q); }
    }
    const far = (n: number) => { const e = f.eq[n]; return Math.hypot(f.u[e], f.u[e + 1], f.u[e + 2]) > FOLD; };
    for (const p of m.pieces) {
      if (p.gone) continue;
      const folded = p.nodes.some(far);
      if (folded && !this.first) this.first = { id: p.id, how: 'folded', force: 0, at: this.clock };
      if (folded || p.nodes.some((n) => !seen.has(n))) this.take(p, 'fall');
    }
  }

  private judge(): void {
    let look = false;
    const f = this.model.frame;
    for (let i = 0; i < f.u.length && !look; i += 6) look = Math.abs(f.u[i]) > FOLD * 0.7 || Math.abs(f.u[i + 1]) > FOLD * 0.7 || Math.abs(f.u[i + 2]) > FOLD * 0.7;
    for (const p of this.model.pieces) {
      if (p.gone) continue;
      const now = stressOf(p);
      p.use = now.use; p.how = now.how;
      const settling = this.phase === 'settle' && this.t < 0.8;
      // a piece with the pole under it is steadied: its cracks open more slowly
      if (!settling) p.damage = this.hurt(p.damage, this.poles.some((q) => q.id === p.id && q.force > 0) ? p.use * P.POLE.steady : p.use);
      const show = Math.min(1, Math.max(p.use * 0.86, p.damage * 0.35 + 0.65 * Math.min(1, p.use)));
      p.crackle += (show - p.crackle) * (show > p.crackle ? 0.25 : 0.02);
      if (!settling && !this.failed && now.use > p.peak.use) p.peak = now;
      if (this.phase === 'load' && now.use > this.peak) { this.peak = now.use; this.peakId = p.id; }
      if (p.damage > this.worst) this.worst = p.damage;
      if (p.damage >= 1 && !this.opts.unbreakable) { this.take(p, 'break'); look = true; }
    }
    if (look && !this.opts.unbreakable) this.dropLoose();
  }

  step(input: PoleInput[] = []): void {
    if (this.phase === 'done') return;
    this.movePoles(input);
    this.loads();
    for (const f of this.falling) if (!f.p.gone && this.endClock >= f.at) this.take(f.p, f.snap ? 'break' : 'fall');
    if (this.model.pieces.some((p) => !p.gone)) { this.model.frame.step(); this.judge(); }
    if (!this.failed) this.ledge();
    this.t += P.DT;
    if (this.phase === 'settle') { if (this.t >= SETTLE) this.phase = 'load'; }
    else if (this.phase === 'load') {
      this.clock += P.DT;
      if (this.clock >= this.duration) { this.phase = 'after'; this.endClock = 0; if (!this.failed) this.events.push({ type: 'pass' }); }
    } else {
      this.endClock += P.DT;
      if (this.endClock >= (this.failed ? AFTER : 1.2)) this.phase = 'done';
    }
  }

  drain(): TrialEvent[] { const e = this.events; this.events = []; return e; }
}

export interface Verdict { passed: boolean; peak: number; peakId: PieceId | 'ledge' | null; first: Trial['first']; usedPole: boolean;
  /** closest any piece came to snapping, 1 = snapped */
  worst: number }
export type Pilot = (t: Trial) => { poles: PoleInput[]; shout?: boolean };

/** Run a whole trial without drawing it. */
export function runTrial(level: Level, design: Design, kind: TrialKind, opts: TrialOptions = {}, pilot?: Pilot, poleCount = 1): Verdict {
  const t = new Trial(level, design, kind, opts, poleCount);
  while (t.phase !== 'done') {
    const a = pilot?.(t);
    if (a?.shout) t.shout();
    t.step(a?.poles);
    if (t.failed) break;
    if (t.phase === 'after') break;
  }
  return { passed: !t.failed, peak: t.peak, peakId: t.peakId, first: t.first, usedPole: t.usedPole, worst: t.worst };
}
