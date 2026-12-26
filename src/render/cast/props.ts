/** River and festival bits: log, lanterns, lamp, music notes. */
import * as THREE from 'three';
import { C, Shape, facets, mesh, type Kit, type V3 } from './kit.ts';

/** wobbly closed foam line around an oval */
function foamLine(k: Kit, a: number, b: number, seed: number, from = 0, to = 1): THREE.BufferGeometry {
  const pts: V3[] = [], n = 26, closed = to - from >= 1;
  for (let i = 0; i < n + (closed ? 0 : 1); i++) {
    const t = (from + (i / n) * (to - from)) * Math.PI * 2;
    const w = 1 + 0.045 * Math.sin(t * 5 + seed) + 0.035 * Math.sin(t * 8 + seed * 2.3);
    pts.push([Math.cos(t) * a * w, 0, Math.sin(t) * b * w]);
  }
  return k.worm(pts, () => 0.045, 8, closed);
}

export function log(k: Kit): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 'log';
  g.add(mesh(k.once('log', () => {
    const s = new Shape(), bark = 0xa9521d, dark = 0x7d3913;
    const side: V3 = [0, 0, Math.PI / 2], R = 0.42;
    s.add(k.lathe([[R * 0.8, -1.9], [R * 0.96, -1.86], [R, -1.75], [R * 0.97, -0.6], [R * 1.02, 0.5], [R, 1.75], [R * 0.96, 1.86], [R * 0.8, 1.9]]), bark, { rot: side });
    for (const x of [-1, 1]) {
      // cut face with a couple of year rings
      s.add(k.rod, 0xe2a765, { at: [x * 1.895, 0, 0], rot: side, scale: [R * 0.83, 0.03, R * 0.83] });
      for (const r of [0.12, 0.23]) s.add(k.ring(r, 0.011), 0xb8763a, { at: [x * 1.912, 0, 0], rot: [0, Math.PI / 2, 0] });
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + (i % 2) * 0.2, x = -1.35 + ((i * 1.13) % 1.9), l = 0.5 + (i % 3) * 0.22;
      s.add(k.worm([[x, Math.cos(a) * R * 0.985, Math.sin(a) * R * 0.985], [x + l, Math.cos(a + 0.06) * R * 0.985, Math.sin(a + 0.06) * R * 0.985]], () => 0.02, 6), dark);
    }
    s.add(k.worm([[0.55, 0.3, 0.12], [0.72, 0.58, 0.2]], (t) => 0.12 - 0.015 * t), bark);
    s.add(k.ball, 0xe2a765, { at: [0.775, 0.672, 0.227], rot: [0.3, 0, -0.5], scale: [0.085, 0.02, 0.085] });
    return s.build();
  }), k.clay));
  g.children[0]!.position.y = 0.06;
  const foam = mesh(k.once('foam', () => new Shape()
    .add(foamLine(k, 2.45, 0.92, 1), 0xf4fbff)
    .add(foamLine(k, 2.12, 0.66, 4, 0.04, 0.46), 0xf4fbff)
    .build()), k.gloss, false);
  foam.name = 'foam';
  foam.position.y = 0.04;
  g.add(foam);
  return g;
}

export function riverLantern(k: Kit): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 'river-lantern';
  g.add(mesh(k.once('raft', () => {
    const s = new Shape(), h = 0.5, i = 0.36, y = 0.05;
    const c: V3[] = [[-i, y, -i], [i, y, -i], [i, y, i], [-i, y, i]];
    const o: V3[] = [[-h, 0.17, -h], [h, 0.17, -h], [h, 0.17, h], [-h, 0.17, h]];
    const m: V3[] = [[0, 0.09, -h * 0.98], [h * 0.98, 0.09, 0], [0, 0.09, h * 0.98], [-h * 0.98, 0.09, 0]];
    const faces: { p: V3[]; from: V3; inward?: boolean }[] = [{ p: c, from: [0, -1, 0] }];
    for (let n = 0; n < 4; n++) {
      const e = (n + 1) % 4;
      for (const inward of [true, false]) {
        // paper folded up at the corners: two leaves a side, seen from both sides
        faces.push({ p: [c[n]!, o[n]!, m[n]!], from: [0, 2, 0], inward }, { p: [c[n]!, m[n]!, c[e]!], from: [0, 2, 0], inward }, { p: [c[e]!, m[n]!, o[e]!], from: [0, 2, 0], inward });
      }
    }
    s.add(facets(faces), 0xffe9cf);
    s.add(k.rod, C.woodLight, { at: [0, 0.09, 0], scale: [0.19, 0.06, 0.19] });
    return s.build();
  }), k.clay));
  const globe = mesh(k.once('globe', () => new Shape().add(k.ball, 0xffe2bd, { at: [0, 0.43, 0], scale: [0.27, 0.33, 0.27] }).build()), k.glow);
  g.add(globe);
  return g;
}

export function deckLamp(k: Kit): THREE.Object3D {
  const g = new THREE.Group();
  g.name = 'deck-lamp';
  g.add(mesh(k.once('lamp-post', () => new Shape()
    .add(k.rod, C.navy, { at: [0, 0.62, 0], scale: [0.034, 1.24, 0.034] })
    .add(k.lathe([[0, 0], [0.13, 0], [0.13, 0.05], [0.05, 0.11], [0.034, 0.18]], false), C.navy)
    .add(k.lathe([[0.03, 1.12], [0.11, 1.2], [0.15, 1.23], [0, 1.25]], false), C.navy)
    .add(k.ball, C.cobalt, { at: [0, 1.75, 0], scale: [0.09, 0.045, 0.09] })
    .add(k.ball, C.cobalt, { at: [0, 1.81, 0], scale: 0.04 })
    .build()), k.gloss));
  g.add(mesh(k.once('lamp-globe', () => new Shape().add(k.ball, 0xffe2bd, { at: [0, 1.48, 0], scale: [0.25, 0.28, 0.25] }).build()), k.glow));
  return g;
}

export function note(k: Kit, red: boolean): THREE.Object3D {
  const color = red ? C.red : C.cobalt;
  const m = mesh(k.once(`note-${red}`, () => new Shape()
    .add(k.ball, color, { at: [-0.13, -0.33, 0], rot: [0, 0, 0.35], scale: [0.17, 0.125, 0.09] })
    .add(k.worm([[0.015, -0.3, 0], [0.09, 0.42, 0]], () => 0.026), color)
    .add(k.worm([[0.09, 0.42, 0], [0.18, 0.33, 0], [0.29, 0.22, 0]], (t) => 0.05 - 0.015 * t), color)
    .build()), k.gloss, false);
  const g = new THREE.Group();
  g.name = 'note';
  g.add(m);
  return g;
}
