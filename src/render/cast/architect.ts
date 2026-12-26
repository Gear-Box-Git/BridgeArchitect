/** The two architects, their boat or basket, and the striped pole that holds a weak piece up. */
import * as THREE from 'three';
import type { Architect, ArchitectMood } from '../../contracts.ts';
import { C, Shape, blushed, facets, mesh, shaded, span, type Kit, type V3 } from './kit.ts';
import { brim } from './people.ts';

const FLOOR = 0.12;
const UPPER = 0.43;
const FORE = 0.4;
const HEAD_Y = 1.13;
const HEAD_R = 0.46;
const STRIPE = 1.3;
const MOODS: ArchitectMood[] = ['idle', 'hold', 'shout', 'dismay', 'cheer'];

function boatShape(k: Kit): THREE.BufferGeometry {
  const ring = (x: number, xm: number, z: number, zm: number, y: number, tip: number): V3[] =>
    [[x, tip, 0], [xm, y, z], [0, y, zm], [-xm, y, z], [-x, tip, 0], [-xm, y, -z], [0, y, -zm], [xm, y, -z]];
  const rim = ring(2.5, 1.5, 0.86, 1.02, 0.66, 0.74), keel = ring(1.8, 1.12, 0.5, 0.62, -0.32, -0.3);
  const ledge = ring(2.26, 1.4, 0.74, 0.89, 0.62, 0.68), floor = ring(1.72, 1.1, 0.5, 0.62, FLOOR, FLOOR);
  const s = new Shape();
  const wall = (a: V3[], b: V3[], from: V3, inward: boolean): THREE.BufferGeometry =>
    facets(a.map((_, i) => { const j = (i + 1) % 8; return { p: [a[i]!, a[j]!, b[j]!, b[i]!], from, inward }; }));
  s.add(wall(rim, keel, [0, 0, 0], false), shaded(C.wood, -0.35, 0.6, 0.68));
  s.add(facets([{ p: keel, from: [0, 1, 0] }]), C.woodDark);
  s.add(wall(rim, ledge, [0, -5, 0], false), C.wood);
  s.add(wall(ledge, floor, [0, 1.2, 0], true), shaded(C.woodLight, 0, 0.7, 0.72));
  s.add(facets([{ p: floor, from: [0, -1, 0] }]), 0xb87339);
  return s.build();
}

function boatRim(k: Kit): THREE.BufferGeometry {
  const s = new Shape();
  const p: V3[] = [[2.5, 0.74, 0], [1.5, 0.66, 0.86], [0, 0.66, 1.02], [-1.5, 0.66, 0.86], [-2.5, 0.74, 0], [-1.5, 0.66, -0.86], [0, 0.66, -1.02], [1.5, 0.66, -0.86]];
  p.forEach((a, i) => s.add(k.worm([a, p[(i + 1) % 8]!], () => 0.072), C.cobalt));
  return s.build();
}

function basketShape(k: Kit): THREE.BufferGeometry {
  const s = new Shape(), R = 1.12;
  const radius = (y: number): number => 0.86 + (R - 0.86) * Math.sin(Math.min(1, (y + 0.2) / 0.95) * Math.PI / 2);
  for (let i = 0; i < 9; i++) {
    const y = -0.14 + i * 0.1;
    s.add(k.ring(radius(y), 0.062), i % 2 ? 0xb98647 : 0xd2a262, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
    s.add(k.worm([-0.16, 0.1, 0.35, 0.66].map((y): V3 => [c * (radius(y) + 0.05), y, n * (radius(y) + 0.05)]), () => 0.036, 8), C.wood);
  }
  s.add(k.rod, C.wood, { at: [0, FLOOR - 0.06, 0], scale: [1.0, 0.12, 1.0] });
  s.add(k.rod, C.woodDark, { at: [0, -0.17, 0], scale: [0.86, 0.06, 0.86] });
  // the ropes run far out of the top of the picture
  for (const [x, z] of [[-1, 0], [1, 0]] as const) {
    s.add(k.worm([[x * R, 0.7, z * R], [x * (R + 0.02), 14, z], [x * (R + 0.04), 28, z]], () => 0.04, 8), C.rope);
    s.add(k.worm([[x * (R + 0.08), 0.3, 0], [x * (R + 0.09), 0.5, 0], [x * R, 0.86, 0]], () => 0.06), C.rope);
    for (const y of [0.92, 1.02, 1.12]) s.add(k.ring(0.052, 0.03), C.rope, { at: [x * R, y, 0], rot: [Math.PI / 2, 0.2, 0] });
  }
  return s.build();
}

function coatShape(k: Kit, v: 0 | 1): THREE.BufferGeometry {
  const s = new Shape(), coat = v ? C.teal : C.red;
  const fat = v ? 1.1 : 1;
  s.add(k.lathe([[0, 0.085], [0.32, 0.085], [0.44, 0.13], [0.465, 0.26], [0.44, 0.5], [0.385, 0.76], [0.31, 0.98], [0.2, 1.13], [0, 1.2]]),
    shaded(coat, 1.22, 0.98, 0.6), { scale: [fat, 1, fat * 0.94] });
  for (const x of [-1, 1]) {
    s.add(k.ball, C.ink, { at: [x * 0.19, 0.075, 0.1], scale: [0.15, 0.085, 0.25] });
    s.add(k.rod, C.navy, { at: [x * 0.19, 0.1, 0], scale: [0.11, 0.16, 0.11] });
  }
  if (v) {
    s.add(k.ring(0.2, 0.07), C.amber, { at: [0, 1.12, 0], rot: [Math.PI / 2, 0, 0] });
    for (const y of [0.42, 0.6, 0.78]) s.add(k.ball, C.amber, { at: [0, y, 0.51 - (y - 0.2) * 0.21], scale: [0.035, 0.035, 0.02] });
  } else {
    // small collar and buttons
    for (const x of [-1, 1]) s.add(k.ball, 0xf0452c, { at: [x * 0.115, 1.06, 0.2], rot: [0.7, x * 0.35, x * -0.5], scale: [0.13, 0.03, 0.075] });
    for (const y of [0.5, 0.68, 0.86]) s.add(k.ball, 0xb81f12, { at: [0, y, 0.464 - (y - 0.3) * 0.22], scale: [0.03, 0.03, 0.02] });
  }
  // rolled plan slung across the back
  const band = v ? C.red : C.cobalt;
  const at: V3 = [0, 0.78, -0.5], rot: V3 = [0.06, 0, -0.62];
  const roll = new Shape().add(k.worm([[0, -0.6, 0], [0, 0.6, 0]], () => 0.13), C.porcelain);
  for (const y of [-0.42, 0.42]) roll.add(k.rod, band, { at: [0, y, 0], scale: [0.137, 0.1, 0.137] });
  // the strap hugs the coat from the left hip over the right shoulder
  const strap: V3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, y = 0.36 + 0.7 * t, around = -2.1 + 3.7 * t;
    const r = (0.475 - 0.02 * Math.max(0, y - 0.3) - 0.29 * Math.max(0, y - 0.34) ** 1.6) * fat;
    strap.push([Math.sin(around) * r, y, Math.cos(around) * r * 0.94]);
  }
  s.add(k.worm(strap, () => 0.026, 8), v ? C.woodDark : C.navy);
  const g = roll.build();
  const paint = g.getAttribute('color');
  // re-adding a painted shape: carry its colours over by vertex order
  let i = 0;
  s.add(g, (_, out) => { out.setRGB(paint.getX(i), paint.getY(i), paint.getZ(i)); i++; }, { at, rot });
  return s.build();
}

function headShape(k: Kit, v: 0 | 1): THREE.BufferGeometry {
  const s = new Shape(), r = HEAD_R, y = 0.42;
  const skin = v ? 0xb97547 : 0xf3b78e;
  s.add(k.face, blushed(skin, [[-0.62, -0.32, 0.72], [0.62, -0.32, 0.72]], 0.32, 0.75), { at: [0, y, 0], scale: [r, r * 0.97, r] });
  const deg = Math.PI / 180;
  if (v === 0) {
    s.add(k.ball, 0xf0a67c, { at: [0, y - 0.115, 0.455], scale: [0.042, 0.036, 0.036] });
    s.add(k.cap(r * 1.075, (a) => {
      const side = Math.min(a, Math.PI * 2 - a) / deg;
      const line = side < 55 ? 69 : side < 80 ? 69 + (side - 55) * 1.7 : Math.min(122, 111.5 + (side - 80) * 0.2);
      // little scallops along the fringe
      return (line + (side < 60 ? 1.6 * Math.abs(Math.sin(a * 11)) : 0)) * deg;
    }), shaded(C.hair, 0.5, -0.4, 1.25), { at: [0, y, -0.008] });
    s.add(k.ball, shaded(C.hair, -1, -0.45, 0.6), { at: [0, y + 0.72, -0.05], scale: [0.285, 0.275, 0.285] });
    s.add(k.ring(0.17, 0.045), C.red, { at: [0, y + 0.495, -0.04], rot: [Math.PI / 2, 0, 0] });
  } else {
    const hair = 0xc2571f, ball = (at: V3, scale: V3 | number): void => { s.add(k.ball, shaded(hair, -1.2, 0.2, 0.7), { at, scale }); };
    s.add(k.ball, 0xa86338, { at: [0, y - 0.05, 0.48], scale: [0.085, 0.075, 0.075] });
    // beard: one big bib with curls along the edge
    ball([0, y - 0.31, 0.2], [0.36, 0.27, 0.29]);
    for (const [x, dy, z, q] of [[0.36, -0.16, 0.2, 0.13], [0.33, -0.33, 0.24, 0.14], [0.2, -0.5, 0.3, 0.15], [0.42, 0.0, 0.06, 0.1]] as const)
      for (const e of [-1, 1]) ball([e * x, y + dy, z], q);
    ball([0, y - 0.58, 0.3], 0.16);
    for (const e of [-1, 1]) {
      s.add(k.worm([[0.01 * e, y - 0.135, 0.485], [0.13 * e, y - 0.165, 0.475], [0.25 * e, y - 0.12, 0.41]], (t) => 0.06 - 0.03 * t), hair);
      s.add(k.worm([[0.1 * e, y + 0.14, 0.45], [0.17 * e, y + 0.17, 0.425], [0.25 * e, y + 0.145, 0.375]], () => 0.026), hair);
      s.add(k.ball, skin, { at: [e * 0.46, y - 0.0, 0.0], scale: [0.06, 0.09, 0.075] });
      ball([e * 0.37, y + 0.12, -0.18], 0.17); ball([e * 0.34, y - 0.08, -0.26], 0.17);
    }
    ball([0, y - 0.03, -0.36], [0.33, 0.24, 0.16]);
    // flat cap
    s.add(k.lathe([[0.43, 0], [0.5, 0.03], [0.56, 0.11], [0.52, 0.22], [0.34, 0.3], [0, 0.325]]), shaded(C.cobalt, 0, 0.12, 0.75), { at: [0, y + 0.25, -0.05], rot: [-0.06, 0, 0] });
    s.add(k.lathe([[0.462, 0], [0.475, 0.02], [0.475, 0.07], [0.462, 0.09]]), C.amber, { at: [0, y + 0.2, -0.03], rot: [-0.06, 0, 0], scale: [0.93, 1, 0.93] });
    s.add(brim(k, 0.42, 0.13), C.cobalt, { at: [0, y + 0.225, 0.0], rot: [0.06, 0, 0] });
    s.add(k.ball, C.amber, { at: [0, y + 0.575, -0.07], scale: [0.06, 0.04, 0.06] });
  }
  return s.build();
}

function eyeShape(k: Kit): THREE.BufferGeometry {
  const s = new Shape();
  for (const e of [-1, 1]) {
    s.add(k.ball, C.ink, { at: [e * 0.158, 0, 0.425], rot: [0, e * 0.36, 0], scale: [0.062, 0.078, 0.03] });
    s.add(k.ball, 0xffffff, { at: [e * 0.158 - 0.012, 0.03, 0.454], scale: [0.019, 0.021, 0.01] });
  }
  return s.build();
}

function glassesShape(k: Kit): THREE.BufferGeometry {
  const s = new Shape();
  for (const e of [-1, 1]) {
    s.add(k.ring(0.138, 0.025), C.navy, { at: [e * 0.163, 0, 0.462], rot: [0, e * 0.26, 0] });
    s.add(k.worm([[e * 0.29, 0.02, 0.42], [e * 0.42, 0.03, 0.26], [e * 0.49, 0.03, 0.05]], () => 0.018, 8), C.navy);
  }
  s.add(k.worm([[-0.04, 0.015, 0.495], [0, 0.035, 0.505], [0.04, 0.015, 0.495]], () => 0.018, 8), C.navy);
  return s.build();
}

/** a pole whose stripes keep their size while the mesh stretches */
function stripeMaterial(length: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.35 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms['poleLength'] = length;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlong;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlong;\nuniform float poleLength;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float s = vAlong * poleLength / ${STRIPE.toFixed(2)};
        float w = max(fwidth(s), 1e-4);
        float d = abs(fract(s) - 0.5) - 0.25;
        diffuseColor.rgb = mix(vec3(0.76, 0.03, 0.012), vec3(0.93, 0.905, 0.82), smoothstep(-w, w, d));`);
  };
  m.customProgramCacheKey = () => 'architect-pole';
  return m;
}

type Goals = [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
const ease = (t: number): number => t * t * (3 - 2 * t);

export function architect(k: Kit, variant: 0 | 1, basket: boolean): Architect {
  const root = new THREE.Group(), craft = new THREE.Group(), figure = new THREE.Group(), trunk = new THREE.Group(), head = new THREE.Group(), face = new THREE.Group();
  root.name = `architect-${variant}`;
  root.add(craft);
  if (basket) craft.add(mesh(k.once('basket', () => basketShape(k)), k.clay),
    mesh(k.once('basket-rim', () => new Shape().add(k.ring(1.13, 0.08), C.cobalt, { at: [0, 0.76, 0], rot: [Math.PI / 2, 0, 0] }).build()), k.gloss));
  else craft.add(mesh(k.once('boat', () => boatShape(k)), k.clay), mesh(k.once('boat-rim', () => boatRim(k)), k.gloss));
  craft.add(figure);
  figure.add(trunk);
  trunk.add(mesh(k.once(`coat-${variant}`, () => coatShape(k, variant)), k.clay), head);
  head.position.y = HEAD_Y;
  head.add(mesh(k.once(`architect-head-${variant}`, () => headShape(k, variant)), k.clay), face);
  face.position.set(0, variant ? 0.44 : 0.4, 0);
  const eyes = mesh(k.once('architect-eyes', () => eyeShape(k)), k.gloss, false);
  const smile = mesh(k.once('smile', () => new Shape().add(k.ring(0.085, 0.015, Math.PI * 0.8), C.mouth, { rot: [0.45, 0, Math.PI * 1.1] }).build()), k.gloss, false);
  const mouth = mesh(k.once('mouth', () => new Shape().add(k.ball, C.mouth, { scale: [0.078, 0.095, 0.04] })
    .add(k.ball, 0xe8606a, { at: [0, -0.05, 0.022], scale: [0.045, 0.032, 0.022] }).build()), k.gloss, false);
  face.add(eyes, smile, mouth);
  if (variant === 0) face.add(mesh(k.once('glasses', () => glassesShape(k)), k.gloss, false));
  smile.position.set(0, variant ? -0.185 : -0.165, variant ? 0.485 : 0.425);
  mouth.position.set(0, variant ? -0.265 : -0.235, variant ? 0.472 : 0.395);
  mouth.rotation.x = 0.3;

  const coat = variant ? C.teal : C.red, skin = variant ? 0xb97547 : 0xf3b78e;
  const upperGeo = k.once(`upper-${coat}`, () => new Shape().add(k.worm([[0, 0, 0], [0, UPPER, 0]], () => 0.125), coat).build());
  const foreGeo = k.once(`fore-${coat}`, () => new Shape().add(k.worm([[0, 0, 0], [0, FORE * 0.76, 0]], (t) => 0.125 + 0.008 * t), coat).build());
  const handGeo = k.once(`hand-${variant}`, () => new Shape().add(k.ball, skin, { scale: 0.142 }).build());
  const arms = [-1, 1].map((e) => {
    const a = {
      e, upper: mesh(upperGeo, k.clay), fore: mesh(foreGeo, k.clay), hand: mesh(handGeo, k.clay),
      shoulder: new THREE.Vector3(e * 0.285, 0.95, 0.03), at: new THREE.Vector3(e * 0.6, 0.5, 0.15), hint: new THREE.Vector3(),
      goal: MOODS.map(() => new THREE.Vector3()),
    };
    trunk.add(a.upper, a.fore, a.hand);
    return a;
  });

  const length = { value: 1 };
  const pole = mesh(k.once('pole', () => new THREE.CylinderGeometry(0.078, 0.078, 1, k.seg(18), 1).translate(0, 0.5, 0)), stripeMaterial(length));
  const cup = mesh(k.once('cup', () => new Shape()
    .add(k.lathe([[0.085, -0.4], [0.12, -0.36], [0.36, -0.13], [0.4, -0.11]], false), shaded(C.red, -0.42, -0.1, 0.62))
    .add(k.lathe([[0.4, -0.11], [0.415, -0.09], [0.415, -0.02], [0.395, 0], [0, 0]], false), C.red).build()), k.gloss);
  craft.add(pole, cup);

  const weight = MOODS.map((_, i) => (i === 0 ? 1 : 0));
  // raised: 0 = pole stowed, 1 = under the bridge. side: which way the figure stands and leans
  let raised = 0, side = 1, sideGoal = 1;
  const tipWorld = new THREE.Vector3(), tip = new THREE.Vector3(1, 6, 0), foot = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const along = new THREE.Vector3(), grip = new THREE.Vector3(), elbow = new THREE.Vector3(), mid = new THREE.Vector3(), axis = new THREE.Vector3(), out = new THREE.Vector3();
  const inverse = new THREE.Matrix4();
  const stowA = basket ? new THREE.Vector3(0.3, FLOOR + 0.05, 0.45) : new THREE.Vector3(0.12, 0.26, 0.2);
  const stowB = basket ? new THREE.Vector3(1.5, 2.2, 0.62) : new THREE.Vector3(2.95, 1.12, -0.02);

  const pose = (mood: ArchitectMood, target: THREE.Vector3 | null, dt: number, time: number): void => {
    const quick = 1 - Math.exp(-Math.min(dt, 0.1) * 9);
    let sum = 0;
    for (let i = 0; i < 5; i++) { weight[i]! += ((MOODS[i] === mood ? 1 : 0) - weight[i]!) * quick; sum += weight[i]!; }
    for (let i = 0; i < 5; i++) weight[i]! /= sum;
    const idle = weight[0]!, hold = weight[1]!, shout = weight[2]!, dismay = weight[3]!, cheer = weight[4]!;

    // the craft rides the water, or swings on its ropes
    if (basket) { craft.position.set(Math.sin(time * 0.7) * 0.06, 0, 0); craft.rotation.set(0, 0, Math.sin(time * 0.7 + 0.5) * 0.006); }
    else {
      craft.position.y = Math.sin(time * 1.25) * 0.045;
      craft.rotation.set(Math.sin(time * 1.05 + 1) * 0.022, 0.2, Math.sin(time * 0.85) * 0.022);
    }
    craft.updateWorldMatrix(true, false);
    inverse.copy(craft.matrixWorld).invert();

    if (target) {
      if (raised < 0.02) tipWorld.copy(target); else tipWorld.lerp(target, 1 - Math.exp(-Math.min(dt, 0.1) * 16));
      tip.copy(tipWorld).applyMatrix4(inverse);
      if (tip.x < -1.6) sideGoal = -1; else if (tip.x > -0.6) sideGoal = 1;
    }
    raised = Math.min(1, Math.max(0, raised + (target ? 1 : -1) * Math.min(dt, 0.1) * 2.6));
    side += (sideGoal - side) * quick * 0.6;
    const p = ease(raised);

    figure.position.set((basket ? -0.34 : -0.5) * side, FLOOR, basket ? -0.12 : -0.05);
    figure.rotation.y = (0.42 + 0.22 * p) * side;
    const hop = Math.abs(Math.sin(time * 6.5));
    trunk.position.y = cheer * hop * 0.09 + shout * Math.abs(Math.sin(time * 9)) * 0.025;
    trunk.scale.y = 1 + 0.008 * Math.sin(time * 2.1);
    trunk.rotation.set(-0.05 * shout + 0.05 * hold * p, Math.sin(time * 0.9) * 0.05 * idle, Math.sin(time * 1.25 + 0.6) * 0.02 + cheer * Math.sin(time * 6.5) * 0.05);
    head.rotation.set(
      -0.04 * idle - 0.16 * hold - 0.2 * shout - 0.02 * dismay - 0.1 * cheer,
      (-0.12 + Math.sin(time * 0.55) * 0.14) * idle * side - (0.1 * shout + 0.32 * hold) * side + dismay * Math.sin(time * 7) * 0.13,
      0.05 * idle * Math.sin(time * 0.8) - 0.07 * shout + 0.05 * cheer * Math.sin(time * 6.5));

    // pole: from its place in the boat to a line from the floor to the tip
    foot.set((basket ? 0.32 : 0.3) * side, FLOOR + 0.04, basket ? 0.45 : 0.42);
    a.copy(stowA).lerp(foot, p);
    b.copy(stowB).lerp(tip, p);
    along.subVectors(b, a);
    const len = along.length();
    along.divideScalar(len);
    length.value = len - 0.3;
    span(pole, a, mid.copy(b).addScaledVector(along, -0.3), 1);
    cup.position.copy(b);
    cup.quaternion.copy(pole.quaternion);

    figure.updateMatrix(); trunk.updateMatrix();
    inverse.multiplyMatrices(figure.matrix, trunk.matrix).invert();
    for (const arm of arms) {
      const e = arm.e, [gi, gh, gs, gd, gc] = arm.goal as Goals;
      gi.set(e * 0.66, 0.37 + Math.sin(time * 2.1) * 0.012, 0.2);
      gs.set(e * (0.8 + 0.04 * Math.sin(time * 9 + e)), 1.82 + 0.06 * Math.sin(time * 9 + e), 0.16);
      gd.set(e * 0.52, 1.7 + 0.02 * Math.sin(time * 14), 0.2);
      if (e < 0) gc.set(-0.62 + 0.2 * Math.sin(time * 9), 1.84, 0.14);
      else gc.set(0.8, 1.36 + 0.14 * Math.sin(time * 6.5), 0.3);
      // the far hand takes the upper grip
      const height = e * side > 0 ? 0.92 : 1.42;
      grip.copy(a).addScaledVector(along, (height - a.y) / Math.max(0.3, along.y));
      out.set(grip.x - figure.position.x, 0, grip.z - figure.position.z).normalize();
      grip.addScaledVector(out, 0.07).applyMatrix4(inverse);
      gh.copy(gi).lerp(grip, p);
      // while the pole is up, one hand never lets go of it
      if (e * side > 0) { gs.lerp(grip, p); gc.lerp(grip, p); }
      arm.at.set(0, 0, 0);
      for (let i = 0; i < 5; i++) arm.at.addScaledVector(arm.goal[i]!, weight[i]!);
      arm.hint.set(e, -0.35 * (1 - dismay) - 0.5 * hold * p, 0.15 - 0.3 * idle).normalize();

      // two-bone reach; sleeves stretch a touch rather than letting go
      const d = axis.subVectors(arm.at, arm.shoulder).length();
      axis.divideScalar(Math.max(1e-4, d));
      const x = Math.min(d, UPPER + FORE) / 2 + (UPPER * UPPER - FORE * FORE) / (2 * Math.max(0.1, d));
      const h = d >= UPPER + FORE ? 0 : Math.sqrt(Math.max(0, UPPER * UPPER - x * x));
      out.copy(arm.hint).addScaledVector(axis, -arm.hint.dot(axis)).normalize();
      elbow.copy(arm.shoulder).addScaledVector(axis, d >= UPPER + FORE ? d * 0.52 : x).addScaledVector(out, h);
      span(arm.upper, arm.shoulder, elbow, UPPER);
      span(arm.fore, elbow, arm.at, FORE);
      arm.hand.position.copy(arm.at);
    }

    const open = Math.min(1, 0.5 * hold + shout * (1 + 0.12 * Math.sin(time * 18)) + dismay * 0.85 + cheer * 0.75);
    mouth.visible = open > 0.12;
    mouth.scale.set(0.55 + 0.45 * open + 0.35 * cheer, Math.max(0.05, open), 1);
    smile.visible = open < 0.45;
    smile.scale.setScalar(Math.max(0.01, 1 - open * 1.6));
    const blink = time % 3.7;
    const wide = 1 + 0.14 * (shout + dismay);
    eyes.scale.set(1, blink < 0.13 ? 0.12 : wide, 1);
  };
  pose('idle', null, 0, 0);
  return { root, pose };
}
