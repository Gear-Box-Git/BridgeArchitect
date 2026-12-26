import type { Bar, Beam } from './frame.ts';
import { Frame } from './frame.ts';
import * as P from './params.ts';
import { applyWeight, buildModel, pieceUse, span, type Model, type PieceState } from './bridge.ts';
import type { Design, Level, SlotId, TrialKind } from './types.ts';

export interface PoleInput { x: number; up: boolean }
export interface Pole { x: number; up: boolean; slot: SlotId | null; force: number; spent: number; held: number }
export type Phase = 'settle' | 'load' | 'after' | 'done';

export type TrialEvent =
  | { type: 'break'; slot: SlotId; first: boolean }
  | { type: 'fall'; slot: SlotId }
  | { type: 'log'; x: number; hit: boolean }
  | { type: 'beat'; strong: boolean }
  | { type: 'shout' }
  | { type: 'ledge' }
  | { type: 'fail' }
  | { type: 'pass' };

export interface Log { x: number; z: number; hitAt: number; target: number; node: number; done: boolean }
export interface Marcher { x: number; phase: number }

/** A pole pressed against the inside of a span: one spring upwards, one sideways. */
interface Rig { lift: Bar; side: Bar; beam: Beam | null; load: Float64Array; moment: number; from: number }

export interface TrialOptions {
  day?: number; seed?: number;
  /** balancing only: overloads are recorded but nothing ever snaps, so margins can be compared */
  unbreakable?: boolean;
}

const SETTLE = 2.2, AFTER = 3.2;
const DURATION: Record<TrialKind, number> = { weight: 26, band: 28, wind: 24, flood: 26, frost: 24, quake: 22, festival: 60 };

/** a marching step lands twice as sharply as a sine: the second harmonic of the beat */
export const FOOTFALL = 0.45;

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
  firstBreak: SlotId | null = null;
  broken: SlotId[] = [];
  failed = false;
  /** worst use of strength seen, ignoring the settling */
  peak = 0;
  peakSlot: SlotId | null = null;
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
  readonly day: number;
  /** worst damage reached, for balancing */
  worst = 0;

  constructor(readonly level: Level, readonly design: Design, readonly kind: TrialKind, private opts: TrialOptions = {}, poleCount = 1) {
    this.day = opts.day ?? 1;
    this.rand = rng(opts.seed ?? 1);
    this.model = buildModel(level, design);
    this.duration = DURATION[kind];
    const half = span(level) / 2;
    this.poles = Array.from({ length: poleCount }, (_, i) => ({ x: poleCount === 1 ? 0 : (i ? half / 2 : -half / 2), up: false, slot: null, force: 0, spent: 0, held: 0 }));
    const f = this.model.frame;
    this.poleSprings = this.poles.map(() => {
      const [a, b] = this.model.deck, mk = () => { const e = Frame.bar(f.pos, a, b, [0, 0, 0], [0, 0, 0], 0); e.active = false; f.elements.push(e); return e; };
      return { lift: mk(), side: mk(), beam: null, load: new Float64Array(12), moment: 0, from: 0 };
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
    const m = this.model, l = this.level, targets: { x: number; node: number }[] = [];
    m.pierMid.forEach((q, i) => { if (q >= 0) targets.push({ x: m.frame.pos[q][0], node: q }); });
    const floodTop = P.WATER_Y + P.FLOOD_RISE;
    // arch joints the high water can reach
    m.arch.forEach((q, i) => {
      if (i === 0 || i === l.bays) return;
      const near = m.frame.pos[q][1] < floodTop + 1.7;
      if (near && m.pieces.some((p) => p.kind === 'arch' && p.nodes.includes(q))) targets.push({ x: m.frame.pos[q][0], node: q });
    });
    // with no river the storm sends logs over the upper cliff onto the deck itself
    if (!l.hasRiver) for (const i of [1, Math.round(l.bays / 2), l.bays - 1]) targets.push({ x: m.frame.pos[m.deck[i]][0], node: m.deck[i] });
    const half = span(l) / 2 - 4;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const hitAt = 4 + i * 2.2 + this.rand() * 0.8;
      const aim = targets.length && (i % 3 !== 2 || !l.hasRiver) ? targets[i % targets.length] : null;
      const x = aim ? aim.x : (this.rand() * 2 - 1) * half;
      this.logs.push({ x, z: -60, hitAt, target: x, node: aim ? aim.node : -1, done: false });
    }
  }

  /** What a pole at x would hold: the arch block, or the slab above it when that is the one in trouble. */
  pieceAbove(x: number): PieceState | null {
    const l = this.level, i = Math.floor((x + span(l) / 2) / l.bay);
    const a = this.model.bySlot.get(`arch:${i}`), s = this.model.bySlot.get(`slab:${i}`);
    const A = a && !a.gone ? a : null, S = s && !s.gone ? s : null;
    return A && S ? (S.crackle > 0.4 && S.crackle > A.crackle + 0.08 ? S : A) : A ?? S;
  }

  shout(): boolean {
    if (this.shouted || this.phase !== 'load' || !this.band.length) return false;
    this.shouted = true;
    for (const b of this.band) b.phase = this.rand();
    this.events.push({ type: 'shout' });
    return true;
  }

  private movePoles(input: PoleInput[]): void {
    const half = span(this.level) / 2 - 1.2;
    this.poles.forEach((pole, k) => {
      const want = input[k] ?? { x: pole.x, up: false };
      const rig = this.poleSprings[k];
      if (!pole.slot) {
        const d = Math.max(-half, Math.min(half, want.x)) - pole.x, s = P.POLE.speed * P.DT;
        pole.x += Math.max(-s, Math.min(s, d));
      }
      const held = pole.slot ? this.model.bySlot.get(pole.slot)! : null;
      const away = Math.abs(Math.max(-half, Math.min(half, want.x)) - pole.x);
      // holding on while the pointer moves off lets go, follows it and pushes again when the boat is there
      if (pole.slot && (!want.up || !held || held.gone || away > 1.6)) this.release(pole, rig);
      if (!pole.slot && away > 0.3) { pole.up = false; pole.force = 0; return; }
      if (!pole.slot && want.up && this.phase !== 'done') {
        const target = this.pieceAbove(pole.x);
        if (target) this.press(pole, rig, target);
      }
      pole.up = want.up;
      if (pole.slot) {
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
    const q = rig.load;
    q.fill(0);
    q[0] = sin * r; q[6] = sin * s;
    q[1] = cos * r * r * (1 + 2 * s); q[7] = cos * s * s * (1 + 2 * r);
    q[5] = cos * s * r * r * L; q[11] = -cos * s * s * r * L;
    rig.moment = -cos * Math.min(s, r) * L / 2;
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
    rig.beam = beam; pole.slot = target.slot; pole.held = 0;
    f.invalidate();
  }

  private release(pole: Pole, rig: Rig): void {
    rig.lift.active = rig.side.active = false; rig.lift.EA = rig.side.EA = 0;
    rig.beam = null; pole.slot = null; pole.force = 0;
    this.model.frame.invalidate();
  }

  private deckLoad(x: number, kN: number): boolean {
    const l = this.level, r = (x + span(l) / 2) / l.bay, i = Math.floor(r);
    if (i < 0 || i >= l.bays) return true;
    const slab = this.model.bySlot.get(`slab:${i}`);
    if (!slab || slab.gone) return false;
    this.model.frame.pointOnBeam(slab.elements[0] as Beam, r - i, -kN);
    return true;
  }

  private loads(): void {
    const { level: l, model: m, kind } = this, f = m.frame, c = this.clock, half = span(l) / 2;
    f.clearLoads();
    const settle = smooth(this.t / 1.6);
    applyWeight(m, settle);
    // the held piece carries the push inside its span, so its own bending has to know about it
    this.poles.forEach((p, k) => {
      const rig = this.poleSprings[k];
      if (!rig.beam || !rig.lift.active || p.force <= 0) return;
      for (let i = 0; i < 12; i++) rig.beam.fef[i] += rig.load[i] * p.force;
      rig.beam.m0 += rig.moment * p.force;
    });
    for (const k of ['deckL', 'deckR', 'archL', 'archR'] as const) m.supports[k].wound = settle;
    const on = this.phase === 'load', festival = kind === 'festival';

    // ---- cart ----
    if (on && !this.failed && (kind === 'weight' || festival)) {
      const from = -half - 3, to = half + 4, mid = 0, T = this.duration;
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
      const gapM = 1.5, len = gapM * (this.band.length - 1), start = festival ? 8 : 0.4;
      const T = festival ? 34 : this.duration - start;
      const head = -half - 1 + (2 * half + len + 3) * Math.max(0, (c - start) / T);
      const loud = 0.55 + 0.35 * Math.min(1, Math.max(0, (c - start) / T));
      const before = this.beatPhase;
      this.beatPhase += l.bandHz * P.DT;
      if (Math.floor(before) !== Math.floor(this.beatPhase)) this.events.push({ type: 'beat', strong: !this.shouted });
      const each = l.band * P.G / this.band.length * (festival ? 0.6 : 1);
      this.band.forEach((b, i) => {
        b.x = c < start ? -half - 1 - i * gapM : head - i * gapM;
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
          if (p.gone) continue;
          // wide deck slabs catch the wind and get twisted; the rest only gets pushed
          const q = l.gale * w * (p.kind === 'slab' ? 1 : p.kind === 'arch' ? 0.45 : p.kind === 'post' ? 0.12 : 0.03) * l.bay / 2;
          if (p.kind === 'spring' || p.kind === 'cable') continue;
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
      if (on && rise && l.hasRiver) m.pierMid.forEach((q) => { if (q >= 0) f.force(q, 2, 7 * this.water); });
      if (on && flood) {
        for (const g of this.logs) {
          const dt = c - g.hitAt;
          g.z = dt < 0 ? dt * 7 : g.node >= 0 ? Math.min(dt * 5, 60) : dt * 7;
          if (g.node >= 0 && dt >= 0 && dt < 0.5) f.force(g.node, 2, l.logs * Math.sin(Math.PI * dt / 0.5));
          if (dt >= 0 && !g.done) { g.done = true; this.events.push({ type: 'log', x: g.x, hit: g.node >= 0 }); }
        }
      }
    }
    // ---- frost ----
    {
      let cold = l.thaw * settle * (0.5 - 0.5 * Math.cos(this.t * 0.5));
      if (on && kind === 'frost') cold = Math.max(cold, smooth(c / 15) * smooth((this.duration - c) / 3));
      this.cold = cold;
      const eps = -l.frost * cold;
      for (const p of m.pieces) for (const e of p.elements) if (e.type !== 'spring') e.free = eps + e.free0 * (e.type === 'bar' ? settle : 1); // cables are wound tight as the frame comes away
    }
    // ---- moving cliff ----
    {
      let x = l.creep * (this.day - 1) * settle, y = 0, z = 0, roll = 0;
      if (kind === 'quake' && (on || this.phase === 'after')) {
        const s = smooth(c / 13), shake = Math.exp(-(((c - 8) / 5) ** 2)) * 0.06;
        x += l.quakeX * (s + shake * Math.sin(c * 5)); y -= l.quakeY * (s + shake * Math.sin(c * 6.1 + 1));
        z = l.quakeZ * (s + shake * Math.sin(c * 4.1 + 2));
        // a fast rattle that slowly rises in pitch: loose bridges ride it out, stiff ones ring with it
        const hz = P.RATTLE.from + (P.RATTLE.to - P.RATTLE.from) * Math.min(1, c / 18), rattle = l.quakeShake * smooth(c / 3) * smooth((19 - c) / 3);
        this.rattlePhase += hz * P.DT;
        y += rattle * Math.sin(2 * Math.PI * this.rattlePhase);
        roll = l.quakeRoll * (s + shake * Math.sin(c * 5.3));
      }
      this.cliff = [x, y, z];
      for (const s of [m.supports.deckR, m.supports.archR]) { s.ground[0] = x; s.ground[1] = y; s.ground[2] = z; s.ground[3] = roll; }
      // the cliff tips about deck level, so the arch foot also swings sideways
      m.supports.archR.ground[2] = z - roll * f.pos[m.arch[l.bays]][1] * -1;
      const pr = f.presc[m.mast.R]; pr[0] = x; pr[1] = y; pr[2] = z;
    }
  }

  private ledge(): void {
    const l = this.level, m = this.model;
    if (!l.ledge || this.phase === 'settle') return;
    let fx = 0, fy = 0;
    for (const s of [m.supports.deckR, m.supports.archR]) { fx += s.f[0]; fy += s.f[1]; }
    for (const p of m.pieces) if (p.kind === 'cable' && !p.gone && p.nodes[0] === m.mast.R)
      for (const e of p.elements) if (e.type === 'bar') { fx += e.N * -e.B[0] * -1; fy += e.N * Math.abs(e.B[1]); }
    this.ledgeUse = Math.hypot(fx * 0.7, fy) / l.ledge;
    this.ledgeDamage = this.hurt(this.ledgeDamage, this.ledgeUse);
    this.worst = Math.max(this.worst, this.ledgeDamage);
    if (this.ledgeUse > this.peak) { this.peak = this.ledgeUse; this.peakSlot = 'ledge'; }
    if (this.ledgeDamage >= 1 && !this.failed && !this.opts.unbreakable) {
      this.events.push({ type: 'ledge' });
      if (!this.firstBreak) this.firstBreak = 'ledge';
      for (const s of [m.supports.deckR, m.supports.archR]) { for (let i = 0; i < 6; i++) s.k[i] *= 0.004; s.rest.fill(0); }
      m.frame.invalidate();
      this.fail(this.level.bays);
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
    this.broken.push(p.slot);
    if (type === 'break') {
      this.events.push({ type, slot: p.slot, first: !this.firstBreak });
      this.firstBreak ??= p.slot;
    } else this.events.push({ type, slot: p.slot });
    // a missing slab stops the crossing, and an arch with a hole in it is no arch at all
    if (p.kind === 'slab' || p.kind === 'arch') this.fail(this.centre(p.slot));
  }

  private falling: { p: PieceState; at: number; snap: boolean }[] = [];
  /** Middle of a piece, counted in bays from the left cliff. */
  private centre(slot: SlotId): number {
    const [k, a] = slot.split(':');
    if (k === 'spring') return a.endsWith('L') ? 0 : this.level.bays;
    return Number(a) + (k === 'slab' || k === 'arch' || k === 'brace' ? 0.5 : 0);
  }
  /**
   * Once the bridge has failed the verdict is in, so the collapse is staged rather than solved: the bays around
   * the break come down in a ripple and the stubs by the cliffs stay up. That keeps the cause readable and the
   * rebuild short.
   */
  private planCollapse(at: number): void {
    const n = this.level.bays, up = this.model.pieces.filter((p) => !p.gone), down = new Set<PieceState>();
    const drop = (p: PieceState | undefined) => { if (p && !p.gone && !down.has(p)) { down.add(p); return true; } return false; };
    for (const p of up) if (p.kind !== 'spring' && Math.abs(this.centre(p.slot) - at) < 1.8) down.add(p);
    const alive = (s: SlotId) => { const p = this.model.bySlot.get(s); return p && !p.gone && !down.has(p) ? p : undefined; };
    const held = (j: number) => alive(`post:${j}`) || alive(`pier:${j}`) || alive(`cable:${j}:L`) || alive(`cable:${j}:R`);
    for (let again = true; again;) {
      again = false;
      // a slab sticking out over nothing cannot stay, except the one resting on the cliff
      for (let i = 1; i < n - 1; i++) {
        const s = alive(`slab:${i}`); if (!s) continue;
        if ((!alive(`slab:${i + 1}`) && !held(i + 1)) || (!alive(`slab:${i - 1}`) && !held(i))) again = drop(s) || again;
      }
      // arch blocks hang on only in an unbroken row from their own cliff
      let l = 0, r = n - 1;
      while (l < n && alive(`arch:${l}`)) l++;
      while (r >= 0 && alive(`arch:${r}`)) r--;
      for (let i = l; i <= r; i++) again = drop(alive(`arch:${i}`)) || again;
      for (let j = 1; j < n; j++) if (!alive(`arch:${j}`) && !alive(`arch:${j - 1}`)) again = drop(alive(`post:${j}`)) || again;
      for (const p of up) {
        const i = this.centre(p.slot) - 0.5;
        if (p.kind === 'brace' && (!alive(`slab:${i}`) || (this.model.bySlot.has(`arch:${i}`) && !alive(`arch:${i}`)))) again = drop(alive(p.slot)) || again;
        if (p.kind === 'cable' && !alive(`slab:${i + 0.5}`) && !alive(`slab:${i - 0.5}`)) again = drop(alive(p.slot)) || again;
      }
    }
    this.falling = [...down].map((p) => { const d = Math.abs(this.centre(p.slot) - at); return { p, at: 0.03 + d * 0.07 + (p.kind === 'arch' ? 0.1 : 0), snap: d < 1.2 && p.kind !== 'cable' && p.kind !== 'brace' }; });
  }

  /** Pieces no longer tied to a cliff or the river bed fall together. */
  private dropLoose(): void {
    const m = this.model, f = m.frame, seen = new Set<number>(), stack: number[] = [];
    const root = (n: number) => { if (n >= 0 && !seen.has(n)) { seen.add(n); stack.push(n); } };
    m.pierBase.forEach(root); root(m.mast.L); root(m.mast.R);
    for (const n of [m.deck[0], m.deck[m.deck.length - 1], m.arch[0], m.arch[m.arch.length - 1]]) root(n);
    while (stack.length) {
      const n = stack.pop()!;
      for (const p of m.pieces) if (!p.gone && p.nodes.includes(n)) p.nodes.forEach(root);
    }
    for (const p of m.pieces) {
      if (p.gone) continue;
      const loose = p.nodes.some((n) => !seen.has(n)) || p.nodes.some((n) => {
        const e = f.eq[n]; return e >= 0 && Math.hypot(f.u[e], f.u[e + 1], f.u[e + 2]) > 0.45;
      });
      if (loose) this.take(p, 'fall');
    }
  }

  private judge(): void {
    let snapped = false;
    for (const p of this.model.pieces) {
      if (p.gone) continue;
      p.use = pieceUse(p);
      const settling = this.phase === 'settle' && this.t < 0.8;
      // a piece with the pole under it is steadied: its cracks open more slowly
      if (!settling) p.damage = this.hurt(p.damage, this.poles.some((q) => q.slot === p.slot && q.force > 0) ? p.use * P.POLE.steady : p.use);
      const show = Math.min(1, Math.max(p.use * 0.86, p.damage * 0.35 + 0.65 * Math.min(1, p.use)));
      p.crackle += (show - p.crackle) * (show > p.crackle ? 0.25 : 0.02);
      if (this.phase === 'load' && p.use > this.peak) { this.peak = p.use; this.peakSlot = p.slot; }
      if (p.damage > this.worst) this.worst = p.damage;
      if (p.damage >= 1 && !this.opts.unbreakable) { this.take(p, 'break'); snapped = true; }
    }
    if (snapped && !this.failed) this.dropLoose();
  }

  step(input: PoleInput[] = []): void {
    if (this.phase === 'done') return;
    this.movePoles(input);
    this.loads();
    if (this.failed) {
      for (const f of this.falling) if (!f.p.gone && this.endClock >= f.at) this.take(f.p, f.snap ? 'break' : 'fall');
    } else {
      this.model.frame.step();
      this.judge();
      this.ledge();
    }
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

export interface Verdict { passed: boolean; peak: number; peakSlot: SlotId | null; first: SlotId | null; broken: SlotId[]; usedPole: boolean;
  /** closest any piece came to snapping, 1 = snapped */
  worst?: number }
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
  return { passed: !t.failed, peak: t.peak, peakSlot: t.peakSlot, first: t.firstBreak, broken: t.broken, usedPole: t.usedPole, worst: t.worst };
}
