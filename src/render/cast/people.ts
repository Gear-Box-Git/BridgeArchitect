/** Small townsfolk: the marching band and the cart pusher share one body plan. Modelled facing +z, turned to +x by the caller. */
import * as THREE from 'three';
import type { Walker } from '../../contracts.ts';
import { C, SKIN, Shape, blushed, mesh, shaded, span, type Kit } from './kit.ts';

const ARM = 0.38;
const HIP = 0.24;
const HEAD_Y = 0.68;

export interface Person {
  /** faces +z, feet at y = 0 */
  readonly root: THREE.Group;
  readonly head: THREE.Group;
  readonly arms: [THREE.Mesh, THREE.Mesh];
  /** walking gait: phase in footfalls */
  gait(phase: number, lift: number, stride: number, rise: number): void;
  /** hand target of side 0 (x < 0) or 1 (x > 0) in person space */
  reach(side: 0 | 1, x: number, y: number, z: number): void;
}
interface Look { skin: number; coat: number; trim: number; hat: 'shako' | 'cap'; hatColor: number; hold: 'none' | 'sticks' | 'mallets'; open: boolean }

function headShape(k: Kit, l: Look): THREE.BufferGeometry {
  const s = new Shape();
  const r = 0.245, y = 0.2;
  s.add(k.face, blushed(l.skin, [[-0.66, -0.22, 0.72], [0.66, -0.22, 0.72]], 0.3, l.skin === SKIN[1] || l.skin === SKIN[3] ? 0.45 : 0.7), { at: [0, y, 0], scale: [r, r * 0.97, r] });
  s.add(k.ball, l.skin, { at: [0, y - 0.035, 0.245], scale: [0.03, 0.026, 0.026] });
  for (const x of [-1, 1]) s.add(k.ball, l.skin, { at: [x * 0.24, y + 0.0, 0], scale: [0.03, 0.05, 0.04] });
  if (l.hat === 'shako') {
    const wall = k.lathe([[0.222, 0], [0.205, 0.12], [0.205, 0.24], [0.222, 0.36], [0.232, 0.4]]);
    s.add(wall, l.hatColor, { at: [0, y + 0.125, 0] });
    s.add(k.rod, l.hatColor, { at: [0, y + 0.517, 0], scale: [0.231, 0.012, 0.231] });
    s.add(k.ring(0.23, 0.011), l.hatColor === C.porcelain ? C.amber : C.cobalt, { at: [0, y + 0.522, 0], rot: [Math.PI / 2, 0, 0] });
    s.add(k.rod, l.hatColor === C.porcelain ? C.red : C.porcelain, { at: [0, y + 0.160, 0], scale: [0.227, 0.052, 0.227] });
    s.add(k.ball, C.amber, { at: [0, y + 0.285, 0.2], scale: [0.045, 0.055, 0.02] });
    s.add(k.ball, shaded(C.red, -1, 0, 0.65), { at: [0, y + 0.635, 0.06], scale: [0.066, 0.125, 0.066] });
    s.add(brim(k, 0.235, 0.12), C.navy, { at: [0, y + 0.133, 0.0], rot: [0.12, 0, 0] });
  } else {
    s.add(k.lathe([[0.262, 0], [0.27, 0.03], [0.272, 0.1], [0.25, 0.17], [0.16, 0.215], [0, 0.225]]), l.hatColor, { at: [0, y + 0.06, -0.01] });
    s.add(k.ring(0.268, 0.016), C.navy, { at: [0, y + 0.07, -0.01], rot: [Math.PI / 2, 0, 0] });
    s.add(brim(k, 0.255, 0.17), C.cobalt, { at: [0, y + 0.075, 0.01], rot: [0.08, 0, 0] });
    s.add(k.ball, l.hatColor, { at: [0, y + 0.29, -0.01], scale: 0.03 });
  }
  return s.build();
}

/** crescent visor in front of a hat of radius r */
export function brim(k: Kit, r: number, reach: number): THREE.BufferGeometry {
  const edge: THREE.Vector2[] = [];
  const n = k.seg(24);
  for (let i = 0; i <= n; i++) { const a = -0.05 + (i / n) * (Math.PI + 0.1); edge.push(new THREE.Vector2(Math.cos(a) * r * 1.02, -Math.sin(a) * (r + reach))); }
  for (let i = n; i >= 0; i--) { const a = (i / n) * Math.PI; edge.push(new THREE.Vector2(Math.cos(a) * r * 0.9, -Math.sin(a) * r * 0.9)); }
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(edge), { depth: r * 0.05, bevelEnabled: true, bevelSize: r * 0.03, bevelThickness: r * 0.03, bevelSegments: 2 });
  return g.rotateX(-Math.PI / 2);
}

function faceShape(k: Kit, open: boolean): THREE.BufferGeometry {
  const s = new Shape();
  const y = 0.2;
  for (const x of [-1, 1]) {
    s.add(k.ball, C.ink, { at: [x * 0.088, y + 0.012, 0.226], rot: [0, x * 0.38, 0], scale: [0.03, 0.041, 0.016] });
    s.add(k.ball, 0xffffff, { at: [x * 0.088 - 0.008, y + 0.027, 0.242], scale: [0.009, 0.01, 0.006] });
  }
  if (open) s.add(k.ball, C.mouth, { at: [0, y - 0.085, 0.226], scale: [0.032, 0.03, 0.02] });
  else s.add(k.ring(0.055, 0.0095, Math.PI * 0.8), C.mouth, { at: [0, y - 0.052, 0.226], rot: [0.28, 0, Math.PI * 1.1] });
  return s.build();
}

function torsoShape(k: Kit, l: Look): THREE.BufferGeometry {
  const s = new Shape();
  s.add(k.lathe([[0, 0.165], [0.2, 0.168], [0.258, 0.185], [0.25, 0.3], [0.222, 0.44], [0.18, 0.57], [0.13, 0.67], [0, 0.71]]),
    shaded(l.coat, 0.71, 0.55, 0.62));
  if (l.hat === 'shako') {
    s.add(k.lathe([[0.254, 0.205], [0.263, 0.208], [0.26, 0.25], [0.247, 0.253]], false), l.trim);
    s.add(k.ring(0.127, 0.024), l.trim, { at: [0, 0.665, 0], rot: [Math.PI / 2, 0, 0] });
    for (const y of [0.33, 0.42, 0.51]) for (const x of [-0.05, 0.05])
      s.add(k.ball, l.coat === C.red ? C.amber : l.trim, { at: [x, y, 0.246 - (y - 0.3) * 0.2], scale: 0.017 });
    for (const x of [-1, 1]) s.add(k.ball, C.amber, { at: [x * 0.158, 0.655, 0], rot: [0, 0, -x * 0.5], scale: [0.075, 0.022, 0.07] });
  } else {
    s.add(k.worm([[-0.1, 0.65, 0.1], [0, 0.61, 0.17], [0.1, 0.65, 0.1]], () => 0.035), C.amber);
    s.add(k.ring(0.125, 0.036), C.amber, { at: [0, 0.66, 0], rot: [Math.PI / 2, 0, 0] });
  }
  return s.build();
}

function armShape(k: Kit, l: Look): THREE.BufferGeometry {
  const s = new Shape();
  s.add(k.worm([[0, 0, 0], [0, ARM * 0.5, 0], [0, ARM * 0.82, 0]], (t) => 0.068 + 0.008 * t), l.coat);
  if (l.hat === 'shako') s.add(k.ring(0.072, 0.014), l.trim, { at: [0, ARM * 0.83, 0], rot: [Math.PI / 2, 0, 0] });
  s.add(k.ball, l.skin, { at: [0, ARM, 0], scale: 0.077 });
  // +z in arm space is down once the arm points forward
  if (l.hold === 'sticks') s.add(k.worm([[0, ARM - 0.05, -0.01], [0, ARM + 0.2, 0.1]], () => 0.014), C.woodLight);
  if (l.hold === 'mallets') {
    s.add(k.worm([[0, ARM - 0.06, 0], [0, ARM + 0.2, 0]], () => 0.015), C.woodLight);
    s.add(k.ball, C.amber, { at: [0, ARM + 0.23, 0], scale: 0.055 });
  }
  return s.build();
}

function legShape(k: Kit): THREE.BufferGeometry {
  return new Shape()
    .add(k.worm([[0, 0, 0], [0, -0.17, 0]], () => 0.062), C.navy)
    .add(k.ball, C.ink, { at: [0, 0.062 - HIP, 0.05], scale: [0.078, 0.062, 0.135] })
    .build();
}

export function person(k: Kit, l: Look): Person {
  const root = new THREE.Group(), trunk = new THREE.Group(), head = new THREE.Group();
  const id = `${l.skin}-${l.coat}-${l.hat}-${l.hatColor}`;
  head.position.y = HEAD_Y;
  head.add(mesh(k.once(`head-${id}`, () => headShape(k, l)), k.clay), mesh(k.once(`face-${l.open}`, () => faceShape(k, l.open)), k.gloss, false));
  const armGeo = k.once(`arm-${l.hold}-${id}`, () => armShape(k, l));
  const arms: [THREE.Mesh, THREE.Mesh] = [mesh(armGeo, k.clay), mesh(armGeo, k.clay)];
  const legGeo = k.once('leg', () => legShape(k));
  const legs = [mesh(legGeo, k.clay), mesh(legGeo, k.clay)];
  trunk.add(mesh(k.once(`torso-${id}`, () => torsoShape(k, l)), k.clay), head, ...arms);
  root.add(trunk, ...legs);
  const shoulders = [new THREE.Vector3(-0.165, 0.6, 0.01), new THREE.Vector3(0.165, 0.6, 0.01)];
  const hand = new THREE.Vector3();
  const reach = (side: 0 | 1, x: number, y: number, z: number): void => span(arms[side], shoulders[side]!, hand.set(x, y, z), ARM);
  reach(0, -0.27, 0.27, 0.06);
  reach(1, 0.27, 0.27, 0.06);
  return {
    root, head, arms, reach,
    gait(phase, lift, stride, rise) {
      for (let i = 0; i < 2; i++) {
        const u = (((phase + i) / 2) % 1 + 1) % 1;
        // first half: foot planted and sliding back; second half: knee up and forward
        const air = u < 0.5 ? 0 : Math.sin((u - 0.5) * Math.PI * 2);
        const swing = u < 0.5 ? 1 - u * 4 : -Math.cos((u - 0.5) * Math.PI * 2);
        const leg = legs[i]!;
        leg.position.set(i ? 0.105 : -0.105, HIP + air * rise * lift, (swing * stride * 0.35 + air * rise * 0.55) * lift);
        leg.rotation.x = -(swing * stride * 2.2 + air * 0.55) * lift;
      }
      const s = Math.sin(Math.PI * phase), beat = Math.abs(s);
      trunk.position.y = beat * 0.045 * lift;
      trunk.rotation.set(0.03 * lift, s * 0.1 * lift, s * 0.055 * lift);
      head.rotation.z = -s * 0.07 * lift;
      head.rotation.x = -0.05 * beat * lift;
    },
  };
}

function trumpetShape(k: Kit): THREE.BufferGeometry {
  const s = new Shape();
  const horn: [number, number][] = [[0.028, 0], [0.012, 0.03], [0.013, 0.1], [0.015, 0.4], [0.024, 0.52], [0.048, 0.62], [0.09, 0.69], [0.125, 0.71]];
  s.add(k.lathe(horn), C.steel, { rot: [Math.PI / 2, 0, 0] });
  s.add(k.lathe([...horn].reverse().map(([r, y]) => [Math.max(0, r - 0.008), y + 0.004] as const)), 0x8f9bb8, { rot: [Math.PI / 2, 0, 0] });
  s.add(k.worm([[0, 0, 0.18], [0, -0.05, 0.13], [0, -0.09, 0.2], [0, -0.09, 0.36], [0, -0.05, 0.42], [0, 0, 0.36]], () => 0.013), C.steel);
  for (const z of [0.23, 0.275, 0.32]) {
    s.add(k.rod, C.steel, { at: [0, -0.04, z], scale: [0.017, 0.13, 0.017] });
    s.add(k.ball, C.amber, { at: [0, 0.035, z], scale: [0.018, 0.012, 0.018] });
  }
  return s.build();
}

function snareShape(k: Kit): THREE.BufferGeometry {
  const s = new Shape();
  s.add(k.rod, C.red, { scale: [0.262, 0.28, 0.262] });
  for (const y of [-0.135, 0.135]) s.add(k.ring(0.262, 0.02), C.porcelain, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  s.add(k.rod, C.porcelain, { at: [0, 0.14, 0], scale: [0.255, 0.012, 0.255] });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, b = a + Math.PI / 10, c = b + Math.PI / 10, R = 0.266;
    s.add(k.worm([[Math.cos(a) * R, 0.12, Math.sin(a) * R], [Math.cos(b) * R, -0.12, Math.sin(b) * R], [Math.cos(c) * R, 0.12, Math.sin(c) * R]], () => 0.006, 6), C.porcelain);
  }
  return s.build();
}

function bassShape(k: Kit): THREE.BufferGeometry {
  const s = new Shape(), side: [number, number, number] = [0, 0, Math.PI / 2];
  s.add(k.lathe([[0.36, -0.165], [0.368, -0.08], [0.368, 0.08], [0.36, 0.165]]), C.red, { rot: side });
  for (const x of [-1, 1]) {
    s.add(k.ring(0.357, 0.022), C.red, { at: [x * 0.17, 0, 0], rot: [0, Math.PI / 2, 0] });
    s.add(k.ball, C.porcelain, { at: [x * 0.165, 0, 0], scale: [0.022, 0.35, 0.35] });
    s.add(k.ring(0.23, 0.007), C.cobalt, { at: [x * 0.181, 0, 0], rot: [0, Math.PI / 2, 0] });
  }
  return s.build();
}

function batonShape(k: Kit): THREE.BufferGeometry {
  return new Shape()
    .add(k.rod, C.porcelain, { scale: [0.017, 0.72, 0.017] })
    .add(k.ball, C.amber, { at: [0, 0.4, 0], scale: 0.062 })
    .add(k.ball, C.amber, { at: [0, -0.37, 0], scale: 0.028 })
    .build();
}

export function bandMember(k: Kit, index: number): Walker {
  const lead = index === 0;
  const play = lead ? 'baton' : (['trumpet', 'snare', 'bass'] as const)[(index - 1) % 3]!;
  const p = person(k, {
    // stepping by a number coprime with the instruments keeps skin and instrument from pairing up
    skin: SKIN[(index * 7 + (index >> 2) + 2) % 4]!, coat: lead ? C.red : C.cobalt, trim: C.porcelain,
    hat: 'shako', hatColor: lead ? C.porcelain : C.cobalt,
    hold: play === 'snare' ? 'sticks' : play === 'bass' ? 'mallets' : 'none', open: play === 'trumpet' || lead,
  });
  const root = new THREE.Group();
  root.name = `band-${play}`;
  p.root.rotation.y = Math.PI / 2;
  p.root.scale.setScalar(1.065);
  root.add(p.root);
  const trunk = p.head.parent!;
  const tool = mesh(k.once(play, () => (play === 'trumpet' ? trumpetShape(k) : play === 'snare' ? snareShape(k) : play === 'bass' ? bassShape(k) : batonShape(k))),
    play === 'trumpet' ? k.steel : k.clay);
  // heads turn a little towards the audience (world +z)
  const glance = play === 'trumpet' ? -0.3 : -0.58;
  if (play === 'trumpet') { tool.position.set(0, 0.115, 0.235); p.head.add(tool); }
  else trunk.add(tool);
  if (play === 'snare') { tool.position.set(0, 0.42, 0.49); tool.rotation.x = 0.1; }
  if (play === 'bass') tool.position.set(0, 0.55, 0.62);
  const step = (phase: number, lift: number): void => {
    p.gait(phase, lift, 0.2, 0.18);
    p.head.rotation.y = glance;
    const s = Math.sin(Math.PI * phase), a = Math.max(0, s), b = Math.max(0, -s), swing = Math.cos(Math.PI * phase) * lift;
    if (play === 'trumpet') {
      p.head.rotation.z = 0;
      p.head.rotation.x = -0.08 - 0.09 * Math.abs(s) * lift;
      p.reach(0, -0.1, 0.735, 0.43);
      p.reach(1, 0.0, 0.725, 0.48);
    } else if (play === 'snare') {
      p.reach(0, -0.14, 0.67 + 0.13 * a * lift, 0.36);
      p.reach(1, 0.14, 0.67 + 0.13 * b * lift, 0.36);
    } else if (play === 'bass') {
      p.reach(0, -0.27 - 0.13 * a * lift, 0.56, 0.36);
      p.reach(1, 0.27 + 0.13 * b * lift, 0.56, 0.36);
    } else {
      p.reach(1, 0.27, 0.36, 0.1 + 0.22 * swing);
      const y = 0.7 + 0.16 * Math.abs(s) * lift;
      p.reach(0, -0.36, y, 0.3);
      tool.position.set(-0.37, y + 0.08, 0.33);
      tool.rotation.set(0.2 - 0.25 * Math.abs(s) * lift, 0, 0.1);
    }
  };
  step(0, 0);
  return { root, step };
}
