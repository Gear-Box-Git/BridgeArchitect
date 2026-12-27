/**
 * A small 3D structural frame solver: beams, bars and springs on 6-DOF nodes,
 * with a banded LDL^T factorisation and Newmark time stepping.
 *
 * Units: metres, tonnes, seconds, kilonewtons (1 kN = 1 t·m/s²).
 * Axes: x along the bridge, y up, z across the bridge (towards the viewer).
 */
export type Vec3 = [number, number, number];

export interface Section {
  E: number; G: number;
  A: number; Iz: number; Iy: number; J: number;
}

export interface Beam {
  type: 'beam';
  a: number; b: number;
  sec: Section;
  L: number;
  /** direction cosines rows: local x, y, z */
  R: number[];
  /** local stiffness terms */
  k: { ea: number; gj: number; z: number; y: number };
  /** free strain (thermal), positive = wants to be longer */
  free: number;
  /** free strain it was built with; tests add to this */
  free0: number;
  /** fixed end forces from loads inside the span, local, reset every step */
  fef: Float64Array;
  /** simple-beam sagging moment at mid span from loads inside the span */
  m0: number;
  /** the same for loads from the side */
  m0y: number;
  /** recovered local end forces */
  f: Float64Array;
  mass: number;
}

/** Axial-only member between two points rigidly offset from their nodes. */
export interface Bar {
  type: 'bar';
  a: number; b: number;
  ra: Vec3; rb: Vec3;
  EA: number; L: number;
  B: Float64Array; // 12: elongation = B · [ua, ub]
  free: number;
  free0: number;
  tensionOnly: boolean;
  active: boolean;
  N: number;
  /** the pull its sideways stiffness was last worked out for: a taut rope resists being plucked, a slack one does not */
  taut: number;
}

export interface Spring {
  type: 'spring';
  /** b = -1 connects to the prescribed motion in `ground` */
  a: number;
  k: Float64Array; // 6 diagonal terms
  ground: Float64Array; // 6 prescribed displacements
  f: Float64Array; // force on the node
  rest: Float64Array; // force the spring is wound up to, scaled by `wound`
  wound: number;
  active: boolean;
}

export type Element = Beam | Bar | Spring;

const DOF = 6;

export class Frame {
  n = 0;
  readonly pos: Vec3[] = [];
  /** fixed nodes have prescribed displacement and no equations */
  readonly fixed: boolean[] = [];
  readonly eq: number[] = [];
  elements: Element[] = [];
  mass!: Float64Array;
  u!: Float64Array; v!: Float64Array; a!: Float64Array;
  F!: Float64Array;
  /** prescribed displacement for fixed nodes, 6 per node */
  presc: Float64Array[] = [];
  private bw = 0;
  private K!: Float64Array;
  private L!: Float64Array;
  private D!: Float64Array;
  private dirty = true;
  /** first filled column of each row: everything left of it stays zero through the factorisation */
  private first!: Int32Array;
  /** K·u, K·v and K·a, carried along so a time step needs no matrix product */
  private Ku!: Float64Array; private Kv!: Float64Array; private Ka!: Float64Array;
  private age = 0;
  private tmp!: Float64Array;
  private rhs!: Float64Array;

  // Newmark constants, with a touch of numerical damping for clean breaks
  private readonly gamma = 0.55;
  private readonly beta = 0.275625;
  alphaR = 0.25;
  betaR = 0.0016;

  constructor(readonly dt: number) {}

  addNode(p: Vec3, fixed = false): number {
    this.pos.push(p);
    this.fixed.push(fixed);
    this.eq.push(fixed ? -1 : this.n++ * DOF);
    this.presc.push(new Float64Array(DOF));
    return this.pos.length - 1;
  }

  finalise(): void {
    const N = this.n * DOF;
    this.mass = new Float64Array(N);
    this.u = new Float64Array(N); this.v = new Float64Array(N); this.a = new Float64Array(N);
    this.F = new Float64Array(N); this.tmp = new Float64Array(N); this.rhs = new Float64Array(N);
    let bw = DOF;
    for (const e of this.elements) {
      if (e.type === 'spring') continue;
      const ea = this.eq[e.a], eb = this.eq[e.b];
      if (ea >= 0 && eb >= 0) bw = Math.max(bw, Math.abs(ea - eb) + DOF);
    }
    this.bw = bw;
    this.K = new Float64Array(N * bw);
    this.L = new Float64Array(N * bw);
    this.D = new Float64Array(N);
    this.first = new Int32Array(N);
    this.Ku = new Float64Array(N); this.Kv = new Float64Array(N); this.Ka = new Float64Array(N);
    this.dirty = true;
  }

  static beam(pos: Vec3[], a: number, b: number, sec: Section): Beam {
    const pa = pos[a], pb = pos[b];
    const dx = pb[0] - pa[0], dy = pb[1] - pa[1], dz = pb[2] - pa[2];
    const L = Math.hypot(dx, dy, dz);
    const x: Vec3 = [dx / L, dy / L, dz / L];
    // all beams lie in the x-y plane, so local z is global z
    const z: Vec3 = [0, 0, 1];
    const y: Vec3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return {
      type: 'beam', a, b, sec, L, R: [...x, ...y, ...z],
      k: { ea: sec.E * sec.A / L, gj: sec.G * sec.J / L, z: sec.E * sec.Iz, y: sec.E * sec.Iy },
      free: 0, free0: 0, fef: new Float64Array(12), m0: 0, m0y: 0, f: new Float64Array(12), mass: 0,
    };
  }

  static bar(pos: Vec3[], a: number, b: number, ra: Vec3, rb: Vec3, EA: number, tensionOnly = false): Bar {
    const pa = pos[a], pb = pos[b];
    const d: Vec3 = [pb[0] + rb[0] - pa[0] - ra[0], pb[1] + rb[1] - pa[1] - ra[1], pb[2] + rb[2] - pa[2] - ra[2]];
    const L = Math.hypot(...d);
    const n: Vec3 = [d[0] / L, d[1] / L, d[2] / L];
    const cr = (r: Vec3): Vec3 => [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]];
    const ca = cr(ra), cb = cr(rb);
    const B = new Float64Array([-n[0], -n[1], -n[2], -ca[0], -ca[1], -ca[2], n[0], n[1], n[2], cb[0], cb[1], cb[2]]);
    return { type: 'bar', a, b, ra, rb, EA, L, B, free: 0, free0: 0, tensionOnly, active: true, N: 0, taut: 0 };
  }

  static spring(a: number, k: number[]): Spring {
    return { type: 'spring', a, k: new Float64Array(k), ground: new Float64Array(DOF), f: new Float64Array(DOF), rest: new Float64Array(DOF), wound: 1, active: true };
  }

  invalidate(): void { this.dirty = true; }

  /** Local 12x12 stiffness, written densely. */
  private static localK(e: Beam, k: Float64Array): void {
    k.fill(0);
    const L = e.L, { ea, gj } = e.k;
    const s = (i: number, j: number, v: number) => { k[i * 12 + j] = v; k[j * 12 + i] = v; };
    s(0, 0, ea); s(6, 6, ea); s(0, 6, -ea);
    s(3, 3, gj); s(9, 9, gj); s(3, 9, -gj);
    const z = e.k.z, y = e.k.y;
    const L2 = L * L, L3 = L2 * L;
    // bending in the x-y plane (Mz)
    s(1, 1, 12 * z / L3); s(7, 7, 12 * z / L3); s(1, 7, -12 * z / L3);
    s(1, 5, 6 * z / L2); s(1, 11, 6 * z / L2); s(5, 7, -6 * z / L2); s(7, 11, -6 * z / L2);
    s(5, 5, 4 * z / L); s(11, 11, 4 * z / L); s(5, 11, 2 * z / L);
    // bending in the x-z plane (My)
    s(2, 2, 12 * y / L3); s(8, 8, 12 * y / L3); s(2, 8, -12 * y / L3);
    s(2, 4, -6 * y / L2); s(2, 10, -6 * y / L2); s(4, 8, 6 * y / L2); s(8, 10, 6 * y / L2);
    s(4, 4, 4 * y / L); s(10, 10, 4 * y / L); s(4, 10, 2 * y / L);
  }

  private static kl = new Float64Array(144);
  private static kg = new Float64Array(144);
  private static t1 = new Float64Array(144);

  private static globalK(e: Beam): Float64Array {
    const k = Frame.kl, g = Frame.kg, t = Frame.t1, R = e.R;
    Frame.localK(e, k);
    // t = k * T, g = T' * t, with T block diagonal of R
    for (let i = 0; i < 12; i++) for (let b = 0; b < 4; b++) for (let j = 0; j < 3; j++) {
      const o = b * 3;
      t[i * 12 + o + j] = k[i * 12 + o] * R[j] + k[i * 12 + o + 1] * R[3 + j] + k[i * 12 + o + 2] * R[6 + j];
    }
    for (let j = 0; j < 12; j++) for (let b = 0; b < 4; b++) for (let i = 0; i < 3; i++) {
      const o = b * 3;
      g[(o + i) * 12 + j] = R[i] * t[o * 12 + j] + R[3 + i] * t[(o + 1) * 12 + j] + R[6 + i] * t[(o + 2) * 12 + j];
    }
    return g;
  }

  private add(K: Float64Array, i: number, j: number, v: number): void {
    if (j > i) return;
    K[i * this.bw + (j - i + this.bw - 1)] += v; // row i, lower band
  }

  private assemble(): void {
    const K = this.K; K.fill(0);
    for (const e of this.elements) {
      if (e.type === 'beam') {
        const g = Frame.globalK(e);
        const ea = this.eq[e.a], eb = this.eq[e.b];
        for (let i = 0; i < 12; i++) {
          const gi = i < 6 ? (ea < 0 ? -1 : ea + i) : (eb < 0 ? -1 : eb + i - 6);
          if (gi < 0) continue;
          for (let j = 0; j < 12; j++) {
            const gj = j < 6 ? (ea < 0 ? -1 : ea + j) : (eb < 0 ? -1 : eb + j - 6);
            if (gj >= 0) this.add(K, gi, gj, g[i * 12 + j]);
          }
        }
      } else if (e.type === 'bar') {
        if (!e.active) continue;
        const c = e.EA / e.L, ea = this.eq[e.a], eb = this.eq[e.b];
        for (let i = 0; i < 12; i++) {
          const gi = i < 6 ? (ea < 0 ? -1 : ea + i) : (eb < 0 ? -1 : eb + i - 6);
          if (gi < 0) continue;
          for (let j = 0; j < 12; j++) {
            const gj = j < 6 ? (ea < 0 ? -1 : ea + j) : (eb < 0 ? -1 : eb + j - 6);
            if (gj >= 0) this.add(K, gi, gj, c * e.B[i] * e.B[j]);
          }
        }
        if (e.tensionOnly) {
          e.taut = e.N;
          const g = e.taut / e.L;
          for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
            const v = g * ((i === j ? 1 : 0) - e.B[i] * e.B[j]);
            if (ea >= 0) this.add(K, ea + i, ea + j, v);
            if (eb >= 0) this.add(K, eb + i, eb + j, v);
            if (ea >= 0 && eb >= 0) { this.add(K, ea + i, eb + j, -v); this.add(K, eb + i, ea + j, -v); }
          }
        }
      } else if (e.active) {
        const ea = this.eq[e.a];
        for (let i = 0; i < 6; i++) this.add(K, ea + i, ea + i, e.k[i]);
      }
    }
    const N = this.n * DOF, bw = this.bw;
    for (let i = 0; i < N; i++) {
      const r = i * bw - i + bw - 1;
      let j = Math.max(0, i - bw + 1);
      while (j < i && K[r + j] === 0) j++;
      this.first[i] = j;
    }
  }

  private factor(kScale: number, mScale: number, eps: number): void {
    const N = this.n * DOF, bw = this.bw, L = this.L, D = this.D, K = this.K, first = this.first;
    for (let i = 0; i < N * bw; i++) L[i] = K[i] * kScale;
    for (let i = 0; i < N; i++) L[i * bw + bw - 1] += this.mass[i] * mScale + eps;
    // banded LDL^T, row oriented
    for (let i = 0; i < N; i++) {
      const j0 = first[i];
      const ri = i * bw - i + bw - 1;
      for (let j = j0; j < i; j++) {
        const rj = j * bw - j + bw - 1;
        const k0 = Math.max(j0, first[j]);
        let s = L[ri + j];
        for (let k = k0; k < j; k++) s -= L[ri + k] * L[rj + k];
        L[ri + j] = s; // holds L_ij * D_j for now
      }
      let d = L[ri + i];
      for (let j = j0; j < i; j++) {
        const w = L[ri + j], l = w / D[j];
        d -= w * l;
        L[ri + j] = l;
      }
      D[i] = Math.abs(d) < 1e-12 ? 1e-12 : d;
    }
  }

  private solve(b: Float64Array): void {
    const N = this.n * DOF, bw = this.bw, L = this.L, D = this.D, first = this.first;
    for (let i = 0; i < N; i++) {
      const r = i * bw - i + bw - 1;
      let s = b[i];
      for (let j = first[i]; j < i; j++) s -= L[r + j] * b[j];
      b[i] = s;
    }
    for (let i = 0; i < N; i++) b[i] /= D[i];
    for (let i = N - 1; i >= 0; i--) {
      const r = i * bw - i + bw - 1, s = b[i];
      if (s === 0) continue;
      for (let j = first[i]; j < i; j++) b[j] -= L[r + j] * s;
    }
  }

  private mulK(x: Float64Array, y: Float64Array): void {
    const N = this.n * DOF, bw = this.bw, K = this.K, first = this.first;
    y.fill(0);
    for (let i = 0; i < N; i++) {
      const r = i * bw - i + bw - 1;
      let s = K[r + i] * x[i];
      for (let j = first[i]; j < i; j++) { const k = K[r + j]; s += k * x[j]; y[j] += k * x[i]; }
      y[i] += s;
    }
  }

  addMass(node: number, m: number, inertia: number): void {
    const e = this.eq[node];
    if (e < 0) return;
    for (let i = 0; i < 3; i++) this.mass[e + i] += m;
    for (let i = 3; i < 6; i++) this.mass[e + i] += inertia;
  }

  clearLoads(): void {
    this.F.fill(0);
    for (const e of this.elements) if (e.type === 'beam') { e.fef.fill(0); e.m0 = 0; e.m0y = 0; }
  }

  force(node: number, dof: number, f: number): void {
    const e = this.eq[node];
    if (e >= 0) this.F[e + dof] += f;
  }

  /** A point load in global directions at fraction s along a beam at any slope. */
  pointOnBeam(e: Beam, s: number, X: number, Y: number, Z: number): void {
    const { L, R, fef } = e, a = s * L, b = L - a, L2 = L * L, L3 = L2 * L;
    const p = [R[0] * X + R[1] * Y + R[2] * Z, R[3] * X + R[4] * Y + R[5] * Z, R[6] * X + R[7] * Y + R[8] * Z];
    const n1 = b * b * (3 * a + b) / L3, n2 = a * a * (a + 3 * b) / L3, m1 = a * b * b / L2, m2 = a * a * b / L2;
    const q = [p[0] * b / L, p[1] * n1, p[2] * n1, 0, -p[2] * m1, p[1] * m1, p[0] * a / L, p[1] * n2, p[2] * n2, 0, p[2] * m2, -p[1] * m2];
    for (let t = 0; t < 4; t++) for (let j = 0; j < 3; j++) this.force(t < 2 ? e.a : e.b, (t % 2) * 3 + j, R[j] * q[t * 3] + R[3 + j] * q[t * 3 + 1] + R[6 + j] * q[t * 3 + 2]);
    for (let i = 0; i < 12; i++) fef[i] += q[i];
    e.m0 -= p[1] * Math.min(a, b) / 2;
    e.m0y -= p[2] * Math.min(a, b) / 2;
  }

  /** Loads that come from stretching: thermal strain and moving supports. */
  private strainLoads(F: Float64Array): void {
    for (const e of this.elements) {
      if (e.type === 'beam') {
        if (e.free === 0) continue;
        const N = e.k.ea * e.L * e.free;
        const ea = this.eq[e.a], eb = this.eq[e.b];
        for (let i = 0; i < 3; i++) {
          if (ea >= 0) F[ea + i] -= N * e.R[i];
          if (eb >= 0) F[eb + i] += N * e.R[i];
        }
      } else if (e.type === 'bar') {
        if (!e.active) continue;
        const ea = this.eq[e.a], eb = this.eq[e.b];
        let N = e.EA * e.free;
        if (ea < 0) for (let i = 0; i < 6; i++) N -= e.EA / e.L * e.B[i] * this.presc[e.a][i];
        if (eb < 0) for (let i = 0; i < 6; i++) N -= e.EA / e.L * e.B[6 + i] * this.presc[e.b][i];
        if (ea >= 0) for (let i = 0; i < 6; i++) F[ea + i] += N * e.B[i];
        if (eb >= 0) for (let i = 0; i < 6; i++) F[eb + i] += N * e.B[6 + i];
      } else if (e.active) {
        const ea = this.eq[e.a];
        for (let i = 0; i < 6; i++) F[ea + i] += e.k[i] * e.ground[i] + e.rest[i] * e.wound;
      }
    }
  }

  private nodeU(node: number, i: number): number {
    const e = this.eq[node];
    return e < 0 ? this.presc[node][i] : this.u[e + i];
  }

  private static ul = new Float64Array(12);

  recover(): boolean {
    let slackChanged = false;
    for (const e of this.elements) {
      if (e.type === 'beam') {
        const R = e.R, ul = Frame.ul;
        for (let b = 0; b < 4; b++) {
          const node = b < 2 ? e.a : e.b, o = (b % 2) * 3;
          const x = this.nodeU(node, o), y = this.nodeU(node, o + 1), z = this.nodeU(node, o + 2);
          for (let r = 0; r < 3; r++) ul[b * 3 + r] = R[r * 3] * x + R[r * 3 + 1] * y + R[r * 3 + 2] * z;
        }
        const f = e.f, L = e.L, L2 = L * L, L3 = L2 * L, { ea, gj } = e.k, z = e.k.z, y = e.k.y;
        const N = ea * (ul[6] - ul[0] - e.free * L);
        f[0] = -N; f[6] = N;
        const T = gj * (ul[9] - ul[3]); f[3] = -T; f[9] = T;
        const dv = ul[1] - ul[7];
        const V = 12 * z / L3 * dv + 6 * z / L2 * (ul[5] + ul[11]);
        f[1] = V; f[7] = -V;
        f[5] = 6 * z / L2 * dv + 4 * z / L * ul[5] + 2 * z / L * ul[11];
        f[11] = 6 * z / L2 * dv + 2 * z / L * ul[5] + 4 * z / L * ul[11];
        const dw = ul[2] - ul[8];
        const W = 12 * y / L3 * dw - 6 * y / L2 * (ul[4] + ul[10]);
        f[2] = W; f[8] = -W;
        f[4] = -6 * y / L2 * dw + 4 * y / L * ul[4] + 2 * y / L * ul[10];
        f[10] = -6 * y / L2 * dw + 2 * y / L * ul[4] + 4 * y / L * ul[10];
        for (let i = 0; i < 12; i++) f[i] -= e.fef[i];
      } else if (e.type === 'bar') {
        let d = 0;
        for (let i = 0; i < 6; i++) d += e.B[i] * this.nodeU(e.a, i) + e.B[6 + i] * this.nodeU(e.b, i);
        const N = e.EA * (d / e.L - e.free);
        if (e.tensionOnly) {
          if (e.active && N < -0.05) { e.active = false; slackChanged = true; }
          else if (!e.active && N > 0.05) { e.active = true; slackChanged = true; }
          e.N = Math.max(0, N);
          if (Math.abs(e.N - e.taut) > 3 + 0.3 * e.taut) slackChanged = true;
        } else e.N = N;
      } else {
        for (let i = 0; i < 6; i++) e.f[i] = e.k[i] * (e.ground[i] - this.u[this.eq[e.a] + i]) + e.rest[i] * e.wound;
      }
    }
    if (slackChanged) this.dirty = true;
    return slackChanged;
  }

  /** Static solution for the current loads. Loose parts get a soft floor so the matrix stays solvable. */
  solveStatic(): void {
    for (let it = 0; it < 14; it++) {
      this.assemble();
      this.factor(1, 0, 1e-3);
      this.u.set(this.F);
      this.strainLoads(this.u);
      this.solve(this.u);
      if (!this.recover()) break;
    }
    this.v.fill(0); this.a.fill(0);
    this.dirty = true;
  }

  step(): void {
    const { dt, gamma, beta, alphaR, betaR } = this;
    const a0 = 1 / (beta * dt * dt), a1 = gamma / (beta * dt), a2 = 1 / (beta * dt);
    const a3 = 1 / (2 * beta) - 1, a4 = gamma / beta - 1, a5 = dt / 2 * (gamma / beta - 2);
    const N = this.n * DOF, { u, v, a, F, rhs, tmp, mass, Ku, Kv, Ka } = this;
    const kS = 1 + a1 * betaR, mS = a0 + a1 * alphaR, eps = 1e-6;
    if (this.dirty) {
      this.assemble();
      this.factor(kS, mS, eps);
      this.dirty = false;
      this.age = 0;
    }
    // refreshed now and then so rounding never builds up
    if (this.age++ % 50 === 0) { this.mulK(u, Ku); this.mulK(v, Kv); this.mulK(a, Ka); }
    for (let i = 0; i < N; i++) {
      const w = a1 * u[i] + a4 * v[i] + a5 * a[i], Kw = a1 * Ku[i] + a4 * Kv[i] + a5 * Ka[i];
      rhs[i] = Kw * betaR + F[i] + mass[i] * (a0 * u[i] + a2 * v[i] + a3 * a[i] + alphaR * w);
    }
    this.strainLoads(rhs);
    tmp.set(rhs);
    this.solve(rhs);
    for (let i = 0; i < N; i++) {
      const un = rhs[i];
      const an = a0 * (un - u[i]) - a2 * v[i] - a3 * a[i];
      v[i] += dt * ((1 - gamma) * a[i] + gamma * an);
      a[i] = an; u[i] = un;
      // the solved system itself gives K·u for free
      const kn = (tmp[i] - (mass[i] * mS + eps) * un) / kS;
      const ka = a0 * (kn - Ku[i]) - a2 * Kv[i] - a3 * Ka[i];
      Kv[i] += dt * ((1 - gamma) * Ka[i] + gamma * ka);
      Ka[i] = ka; Ku[i] = kn;
    }
    this.recover();
  }

  /** Lowest natural modes by subspace iteration. Returns frequencies in Hz and mass-normalised shapes. */
  modes(count: number): { hz: number; shape: Float64Array }[] {
    const N = this.n * DOF, m = Math.min(count + 4, N);
    this.assemble();
    this.factor(1, 0, 1e-3);
    this.dirty = true;
    let X: Float64Array[] = [];
    let seed = 7;
    for (let k = 0; k < m; k++) {
      const x = new Float64Array(N);
      for (let i = 0; i < N; i++) { seed = (seed * 16807) % 2147483647; x[i] = seed / 2147483647 - 0.5; }
      X.push(x);
    }
    const lam = new Float64Array(m);
    for (let it = 0; it < 14; it++) {
      for (let k = 0; k < m; k++) {
        const y = X[k];
        for (let i = 0; i < N; i++) y[i] *= this.mass[i];
        this.solve(y);
        // modified Gram-Schmidt in the mass inner product, deflating lower modes first
        for (let j = 0; j < k; j++) {
          let d = 0; const xj = X[j];
          for (let i = 0; i < N; i++) d += xj[i] * this.mass[i] * y[i];
          for (let i = 0; i < N; i++) y[i] -= d * xj[i];
        }
        let nrm = 0;
        for (let i = 0; i < N; i++) nrm += y[i] * y[i] * this.mass[i];
        nrm = Math.sqrt(nrm) || 1;
        for (let i = 0; i < N; i++) y[i] /= nrm;
        lam[k] = 1 / nrm;
      }
    }
    const t = new Float64Array(N);
    const out = X.slice(0, count).map((shape) => {
      this.mulK(shape, t);
      let q = 0;
      for (let i = 0; i < N; i++) q += shape[i] * t[i];
      return { hz: Math.sqrt(Math.max(q, 0)) / (2 * Math.PI), shape };
    });
    return out.sort((p, q) => p.hz - q.hz);
  }
}
