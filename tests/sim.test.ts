import { describe, expect, it } from 'vitest';
import { player } from '../scripts/pilot.ts';
import { ANSWERS } from '../src/sim/answers.ts';
import { applyWeight, buildModel, clay, stressOf, swayOf } from '../src/sim/bridge.ts';
import { Frame, type Beam, type Section } from '../src/sim/frame.ts';
import { dailyLevel, dailyVariant, DAILY_COUNT, levelById } from '../src/sim/levels.ts';
import { parse } from '../src/sim/notation.ts';
import * as P from '../src/sim/params.ts';
import { Trial, runTrial } from '../src/sim/trial.ts';
import type { Level } from '../src/sim/types.ts';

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
    f.pointOnBeam(parts[0], 0.5, 0, -W, 0); f.solveStatic();
    near((parts[0].f[11] - parts[0].f[5]) / 2 + parts[0].m0, (W * L) / 4);
  });
  it('a sloping beam bends only under the part of the load that is square to it', () => {
    const f = new Frame(1 / 480), a = f.addNode([0, 0, 0]), b = f.addNode([6, 3, 0]), e = Frame.beam(f.pos, a, b, sec);
    f.elements.push(e, ...[a, b].map((n) => Frame.spring(n, [1e10, 1e10, 1e10, 1e10, 0, 0]))); f.finalise();
    f.pointOnBeam(e, 0.5, 0, -W, 0); f.solveStatic();
    near(Math.abs((e.f[11] - e.f[5]) / 2 + e.m0), (W * 6) / 4);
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

const site = (id: string): Level => levelById(id)!;
const worked = (id: string, name: string) => parse(site(id), ANSWERS.find((a) => a.gorge === id && a.name === name)!.text);

describe('bridge model', () => {
  const l = site('potters'), arch = worked('potters', 'arch');
  it('the ground carries exactly the weight of the bridge', () => {
    for (const a of ANSWERS) {
      const here = site(a.gorge), d = parse(here, a.text), m = buildModel(here, d);
      applyWeight(m, 1); m.frame.solveStatic();
      near(m.supports.reduce((s, x) => s + x.spring.f[1], 0), clay(d) * P.G, 0.02);
    }
  });
  it('a mirrored bridge is stressed as a mirror image', () => {
    const m = buildModel(l, arch); applyWeight(m, 1); m.frame.solveStatic();
    near(stressOf(m.byId.get('arch:-8,-4>-5,-2')!).use, stressOf(m.byId.get('arch:5,-2>8,-4')!).use, 1e-6);
  });
  it('same design, same seed, same story', () => {
    const go = () => { const t = new Trial(l, arch, 'wind', { seed: 5 }); while (t.phase !== 'done') t.step(); return [t.peak, t.broken.join(), t.t]; };
    expect(go()).toEqual(go());
  });
  it('cables hold a road up that falls without them', () => {
    const here = site('ferry'), d = worked('ferry', 'stayed'), bare = { pieces: d.pieces.filter((p) => p.kind === 'slab') };
    expect(runTrial(here, d, 'weight').passed).toBe(true);
    expect(runTrial(here, bare, 'weight').passed).toBe(false);
  });
  it('a collapse is reported with what gave way first, how and when', () => {
    const v = runTrial(l, parse(l, 'slab -8,0 -4,0 0,0 4,0 8,0'), 'weight');
    expect(v.passed).toBe(false);
    expect(v.first!.id).toMatch(/^slab:/); expect(v.first!.how).toBe('bent'); expect(v.first!.at).toBeGreaterThanOrEqual(0);
  });
  it('a crumbling cliff fails when it is leant on, and only then', () => {
    const weak = site('ledge'), d = worked('ledge', 'stayed');
    expect(runTrial(weak, d, 'weight').passed).toBe(true);
    expect(runTrial({ ...weak, ledge: 15 }, d, 'weight').first?.id).toBe('ledge');
  });
  it('spring feet take the frost out of a tight bridge', () => {
    const cold = site('icehouse'), sprung = worked('icehouse', 'soft arch'), tight = { pieces: sprung.pieces.filter((p) => p.kind !== 'spring') };
    const peak = (d: typeof sprung) => { const t = new Trial(cold, d, 'frost', { unbreakable: true }); while (t.phase !== 'done') t.step(); return t.peak; };
    expect(peak(tight)).toBeGreaterThan(peak(sprung) * 1.15);
  });
  it('the pole relieves the piece it holds, and can save a cart too heavy for the bridge', () => {
    const run = (up: boolean) => { const t = new Trial(l, arch, 'weight', { unbreakable: true }); let force = 0; while (t.phase !== 'done') { t.step([{ x: 0, up }]); force = Math.max(force, t.poles[0].force); } return force; };
    expect(run(false)).toBe(0); expect(run(true)).toBeGreaterThan(5);
    const saved = ANSWERS.some((a) => { const s = site(a.gorge), heavy = { ...s, cart: s.cart * 1.6 }, d = parse(s, a.text); return !runTrial(heavy, d, 'weight').passed && runTrial(heavy, d, 'weight', {}, player()).passed; });
    expect(saved).toBe(true);
  });
  it('shouting "Break step!" calms a bridge that swings with the band', () => {
    const here = site('icehouse'), d = worked('icehouse', 'trestle');
    expect(swayOf(here, d).closeness).toBeGreaterThan(0.6);
    const run = (shout: boolean) => {
      const t = new Trial({ ...here, band: 3 }, d, 'band', { unbreakable: true }); while (t.clock < 8) t.step();
      if (shout) t.shout();
      let low = 0, high = 0; const f = t.model.frame, at = f.eq[t.model.nodeAt.get('0,0')!] + 1;
      while (t.phase === 'load') { t.step(); if (t.clock > 11) { low = Math.min(low, f.u[at]); high = Math.max(high, f.u[at]); } }
      return high - low;
    };
    expect(run(true)).toBeLessThan(run(false) * 0.8);
  });
});

describe('daily gap', () => {
  it('is the same for the same date, and does not repeat for a hundred days', () => {
    expect(dailyLevel('2026-12-26')).toEqual(dailyLevel('2026-12-26'));
    const key = (l: Level) => `${l.span}${l.rule}${l.tests}`, all = new Set(Array.from({ length: DAILY_COUNT }, (_, i) => key(dailyVariant(i))));
    const seen = new Set(Array.from({ length: 100 }, (_, i) => key(dailyLevel(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)))));
    expect(all.size).toBe(100); expect(seen).toEqual(all);
  });
});
