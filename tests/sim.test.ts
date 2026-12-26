import { player } from '../scripts/pilot.ts';
import { describe, expect, it } from 'vitest';
import { Frame, type Beam, type Section } from '../src/sim/frame.ts';
import * as P from '../src/sim/params.ts';
import { applyWeight, buildModel, clay, pieceUse, swayOf } from '../src/sim/bridge.ts';
import { LEVELS, dailyLevel, dailyVariants, levelById } from '../src/sim/levels.ts';
import { build, type Recipe } from '../src/sim/solutions.ts';
import { Trial, runTrial } from '../src/sim/trial.ts';
import type { Design, Level, TrialKind } from '../src/sim/types.ts';

const sec: Section = { E: 2e7, G: 8e6, A: 0.3, Iz: 1e-3, Iy: 2e-3, J: 3e-3 };
/** A straight beam of n pieces along x, on springs so stiff they act as pins. */
function beamOn(n: number, L: number, pinned: number[], clamp = false) {
  const f = new Frame(1 / 480), nodes = Array.from({ length: n + 1 }, (_, i) => f.addNode([(i * L) / n, 0, 0]));
  const parts: Beam[] = [];
  for (let i = 0; i < n; i++) parts.push(Frame.beam(f.pos, nodes[i], nodes[i + 1], sec));
  f.elements.push(...parts);
  const hold = pinned.map((i) => Frame.spring(nodes[i], [1e10, 1e10, 1e10, 1e10, clamp ? 1e10 : 0, clamp ? 1e10 : 0]));
  f.elements.push(...hold);
  f.finalise();
  return { f, nodes, parts, hold };
}
const near = (a: number, b: number, tol = 0.005) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(tol);
const peak = (l: Level, d: Design, k: TrialKind, day = 1) => {
  const t = new Trial(l, d, k, { unbreakable: true, day });
  while (t.phase === 'settle' || t.phase === 'load') t.step();
  return t.peak;
};

describe('frame solver against the textbook', () => {
  const L = 8, W = 12, EI = sec.E * sec.Iz;
  it('simply supported beam, load in the middle: PL³/48EI and PL/4', () => {
    const { f, nodes, parts } = beamOn(4, L, [0, 4]);
    f.force(nodes[2], 1, -W); f.solveStatic();
    near(-f.u[f.eq[nodes[2]] + 1], (W * L ** 3) / (48 * EI));
    near(Math.abs(parts[1].f[11]), (W * L) / 4);
  });
  it('a load inside one span gives the same answer as a load on a joint', () => {
    const { f, parts } = beamOn(1, L, [0, 1]);
    f.pointOnBeam(parts[0], 0.5, -W); f.solveStatic();
    near((parts[0].f[11] - parts[0].f[5]) / 2 + parts[0].m0, (W * L) / 4);
  });
  it('cantilever tip load, sideways: PL³/3EI and PL', () => {
    const { f, nodes, parts } = beamOn(3, L, [0], true);
    f.force(nodes[3], 2, W); f.solveStatic();
    near(f.u[f.eq[nodes[3]] + 2], (W * L ** 3) / (3 * sec.E * sec.Iy));
    near(Math.abs(parts[0].f[4]), W * L);
  });
  it('clamped at both ends: PL³/192EI and PL/8', () => {
    const { f, nodes, parts } = beamOn(4, L, [0, 4], true);
    f.force(nodes[2], 1, -W); f.solveStatic();
    near(-f.u[f.eq[nodes[2]] + 1], (W * L ** 3) / (192 * EI));
    near(Math.abs(parts[0].f[5]), (W * L) / 8);
  });
  it('first bounce of a simply supported beam: (π/2L²)·√(EI/m)', () => {
    const n = 12, m = 0.8, { f, nodes } = beamOn(n, L, [0, n]);
    nodes.forEach((q, i) => f.addMass(q, (m * L) / n * (i === 0 || i === n ? 0.5 : 1), 1e-6));
    const vertical = f.modes(6).find((x) => Math.abs(x.shape[f.eq[nodes[n / 2]] + 1]) > 0.1)!;
    near(vertical.hz, (Math.PI / (2 * L * L)) * Math.sqrt(EI / m), 0.01);
  });
  it('time stepping rings at the frequency the modes predict', () => {
    const n = 8, m = 0.8, { f, nodes } = beamOn(n, L, [0, n]);
    nodes.forEach((q, i) => f.addMass(q, (m * L) / n * (i === 0 || i === n ? 0.5 : 1), 1e-4));
    f.force(nodes[n / 2], 1, -W); f.solveStatic(); f.clearLoads();
    const at = f.eq[nodes[n / 2]] + 1, cross: number[] = [];
    let last = f.u[at];
    for (let i = 1; i < 960; i++) { f.step(); if (last < 0 && f.u[at] >= 0) cross.push(i / 480); last = f.u[at]; }
    near((cross.length - 1) / (cross[cross.length - 1] - cross[0]), (Math.PI / (2 * L * L)) * Math.sqrt(EI / m), 0.03);
  });
  it('a cable pulls but never pushes', () => {
    const f = new Frame(1 / 120), a = f.addNode([0, 5, 0], true), b = f.addNode([0, 0, 0]);
    const c = Frame.bar(f.pos, a, b, [0, 0, 0], [0, 0, 0], 5e4, true);
    f.elements.push(c, Frame.spring(b, [1e6, 100, 1e6, 1e6, 1e6, 1e6])); f.finalise();
    f.force(b, 1, -10); f.solveStatic();
    near(c.N, (10 * 5e4 / 5) / (5e4 / 5 + 100));
    f.clearLoads(); f.force(b, 1, 10); f.solveStatic();
    expect(c.N).toBe(0);
    near(f.u[f.eq[b] + 1], 0.1);
  });
});

describe('bridge model', () => {
  const l = levelById('potters');
  it('the ground carries exactly the weight of the bridge', () => {
    for (const r of [{}, { braces: [0, 7] }, { shape: 'tall', springs: ['deckR', 'archR'] }] as Recipe[]) {
      const d = build(l, r), m = buildModel(l, d);
      applyWeight(m, 1); m.frame.solveStatic();
      const up = Object.values(m.supports).reduce((s, x) => s + x.f[1], 0), along = Object.values(m.supports).reduce((s, x) => s + x.f[0], 0);
      near(up, clay(d) * P.G, 1e-3);
      expect(Math.abs(along)).toBeLessThan(0.1);
    }
  });
  it('a mirrored bridge is stressed as a mirror image', () => {
    const m = buildModel(l, build(l)); applyWeight(m, 1); m.frame.solveStatic();
    near(pieceUse(m.bySlot.get('arch:1')!), pieceUse(m.bySlot.get('arch:6')!), 1e-6);
  });
  it('same design, same seed, same story', () => {
    const go = () => { const t = new Trial(l, build(l), 'wind', { seed: 5 }); while (t.phase !== 'done') t.step(); return [t.peak, t.broken.join(), t.t]; };
    expect(go()).toEqual(go());
  });
  it('an arch that does not close falls down, a closed one stands', () => {
    const open = build(l); open.pieces = open.pieces.filter((p) => p.slot !== 'arch:4');
    const v = runTrial(l, open, 'weight');
    expect(v.passed).toBe(false);
    expect(v.broken.length).toBeGreaterThan(3);
    expect(runTrial(l, build(l), 'flood').passed).toBe(true);
  });
  it('day one: the cart breaks a plain arch, unless the player follows it with the pole', () => {
    expect(runTrial(l, build(l), 'weight').passed).toBe(false);
    const follow = runTrial(l, build(l), 'weight', {}, player());
    expect(follow.passed).toBe(true);
    expect(follow.usedPole).toBe(true);
  });
  it('the pole relieves the block it holds and raises its neighbours', () => {
    const x = -1.5, held = 'arch:3', run = (up: boolean) => {
      const t = new Trial(l, build(l), 'weight', { unbreakable: true }), most = new Map<string, number>();
      let force = 0;
      while (t.phase === 'settle' || t.phase === 'load') {
        t.step([{ x, up: up && t.clock > 4 }]);
        force = Math.max(force, t.poles[0].force);
        if (t.clock > 5) for (const p of t.model.pieces) most.set(p.slot, Math.max(most.get(p.slot) ?? 0, p.use));
      }
      return { force, use: (s: string) => most.get(s)! };
    };
    const free = run(false), prop = run(true);
    expect(free.force).toBe(0);
    expect(prop.force).toBeGreaterThan(5);
    expect(prop.use(held)).toBeLessThan(free.use(held) * 0.7);
    expect(prop.use('arch:2')).toBeGreaterThan(free.use('arch:2') * 1.1);
  });
});

describe('trade-offs', () => {
  const feet = ['deckL', 'deckR', 'archL', 'archR'];
  for (const l of LEVELS.filter((x) => ['potters', 'narrows'].includes(x.id))) {
    const n = l.bays, ends = [0, 1, n - 2, n - 1], plain = build(l), piers = build(l, { piers: l.piers }), braced = build(l, { braces: ends }), sprung = build(l, { springs: feet });
    it(`${l.name}: river posts help the cart and hurt in the flood`, () => {
      expect(peak(l, piers, 'weight')).toBeLessThan(peak(l, plain, 'weight') * 0.85);
      expect(peak(l, piers, 'flood')).toBeGreaterThan(peak(l, plain, 'flood') + 1);
    });
    it(`${l.name}: braces help band and gale`, () => {
      expect(peak(l, braced, 'band')).toBeLessThan(peak(l, plain, 'band') * 0.5);
      expect(peak(l, braced, 'wind')).toBeLessThan(peak(l, plain, 'wind') * 0.7);
    });
    it(`${l.name}: spring feet help frost and rumble, and hurt in the gale`, () => {
      expect(peak(l, sprung, 'frost')).toBeLessThan(peak(l, plain, 'frost') * 0.5);
      expect(peak(l, sprung, 'quake')).toBeLessThan(peak(l, plain, 'quake') * 0.7);
      expect(peak(l, sprung, 'wind')).toBeGreaterThan(peak(l, braced, 'wind') * 2);
    });
  }
  it('braces hurt in the rumble: the spring feet that ride it out alone are shoved off their seats by a stiff bridge', () => {
    for (const l of LEVELS.filter((x) => x.hasFrame)) {
      const n = l.bays, shape = l.id === 'ledge' ? 'tall' : 'low', braces = [0, 1, 2, n - 3, n - 2, n - 1];
      expect(peak(l, build(l, { shape, springs: feet, braces }), 'quake'), l.id).toBeGreaterThan(peak(l, build(l, { shape, springs: feet }), 'quake') * 1.15);
    }
  });
  it('spring feet under a braced bridge bring back the bounce', () => {
    const l = levelById('potters'), n = l.bays, braces = [0, 1, n - 2, n - 1];
    expect(peak(l, build(l, { braces, springs: ['deckR', 'archR'] }), 'band')).toBeGreaterThan(peak(l, build(l, { braces }), 'band') * 2);
  });
  it('shouting "Break step!" calms a bridge that swings with the band', () => {
    const l = levelById('potters'), d = build(l);
    const run = (shout: boolean) => {
      const t = new Trial(l, d, 'band', { unbreakable: true });
      while (t.clock < 8) t.step();
      if (shout) t.shout();
      let late = 0;
      while (t.phase === 'load') { t.step(); if (t.clock > 11) for (const p of t.model.pieces) late = Math.max(late, p.use); }
      return late;
    };
    expect(run(true)).toBeLessThan(run(false) * 0.8);
    expect(swayOf(l, d).closeness).toBeGreaterThan(0.6);
  });
});

describe('daily gorge', () => {
  it('is the same for the same date, short, and varies between dates', () => {
    expect(dailyLevel('2026-12-26')).toEqual(dailyLevel('2026-12-26'));
    const seen = new Set<string>();
    for (let i = 1; i < 60; i++) {
      const l = dailyLevel(`2027-01-${i}`);
      expect(l.bays).toBeGreaterThanOrEqual(7); expect(l.bays).toBeLessThanOrEqual(9);
      expect(l.days).toBe(3); expect(l.order).toHaveLength(2);
      seen.add(`${l.bays}${l.rule}${l.order}`);
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(dailyVariants().length).toBe(108);
  });
});
