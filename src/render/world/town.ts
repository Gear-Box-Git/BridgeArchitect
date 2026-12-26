import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Bank } from './cliffs.ts';
import type { Look } from './look.ts';
import { bar, clayMaterial, lerp, merge, patch, rng, tint, treeDepthMaterial, type Shared } from './util.ts';

type G = THREE.BufferGeometry;
const place = (parts: G[], x: number, y: number, z: number, turn = 0, scale = 1, lean = 0): G[] => {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, lean, 'ZYX')), new THREE.Vector3(scale, scale, scale));
  for (const p of parts) p.applyMatrix4(m);
  return parts;
};

/** Bottle kiln, about 11 m tall at scale 1. */
const kiln = (body: string, low: boolean): G[] => {
  const seg = low ? 14 : 22;
  const pts: [number, number][] = [[3.15, 0], [3.35, 0.4], [3.3, 2.6], [3.12, 3.05], [2.95, 3.7], [2.5, 5], [1.95, 6.3], [1.45, 7.6], [1.18, 8.7], [1.08, 9.7], [1.06, 10.3]];
  const curve = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const wall = new THREE.LatheGeometry(curve.getPoints(low ? 12 : 16), seg);
  const base = new THREE.Color(body), dark = base.clone().multiplyScalar(0.72), c2 = base.clone().lerp(new THREE.Color('#ffb27a'), 0.18);
  const out: G[] = [
    tint(wall, (_x, y, _z, o) => { if (y < 3) o.copy(dark).lerp(base, y / 3); else o.copy(base).lerp(c2, Math.min(1, (y - 3) / 6)); }),
    tint(new THREE.TorusGeometry(3.3, 0.16, 8, seg).rotateX(Math.PI / 2).translate(0, 2.95, 0), dark),
    tint(new THREE.CylinderGeometry(1.36, 1.3, 0.55, seg).translate(0, 10.35, 0), base),
    tint(new THREE.CylinderGeometry(1.0, 1.0, 0.06, seg).translate(0, 10.64, 0), '#5b2417', 0, 0),
    // fire door: a rounded arch that glows a little by day and a lot at night
    tint(new THREE.CapsuleGeometry(1.02, 0.9, 6, 16).scale(1, 1, 0.42).translate(0, 0.95, 3.12), '#f08a45', 0.75, 0),
    tint(new THREE.TorusGeometry(1.1, 0.13, 6, 14, Math.PI).translate(0, 1.4, 3.42), dark, 0, 0),
  ];
  return out;
};

const house = (wall: string, roof: string, low: boolean, wide = 1): G[] => {
  const w = 3.6 * wide, d = 3.2, h = 2.7;
  const cobalt = '#4a7fd6';
  const shell = tint(new RoundedBoxGeometry(w, h, d, low ? 1 : 2, 0.1).translate(0, h / 2, 0), (_x, y, _z, o) => o.set(wall).multiplyScalar(lerp(0.86, 1, Math.min(1, y / 1.2))));
  // hipped roof with a short ridge, eaves overhanging
  const ew = w / 2 + 0.42, ed = d / 2 + 0.42, rl = w * 0.24, y0 = h - 0.08, y1 = h + 1.85, t = 0.16;
  const v = [[-ew, y0, ed], [ew, y0, ed], [ew, y0, -ed], [-ew, y0, -ed], [-ew, y0 + t, ed], [ew, y0 + t, ed], [ew, y0 + t, -ed], [-ew, y0 + t, -ed], [-rl, y1, 0], [rl, y1, 0]];
  const f = [[0, 3, 2], [0, 2, 1], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7], [4, 5, 9], [4, 9, 8], [5, 6, 9], [6, 7, 8], [6, 8, 9], [7, 4, 8]];
  const roofG = new THREE.BufferGeometry();
  roofG.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3));
  roofG.computeVertexNormals();
  roofG.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(f.length * 6), 2));
  const out: G[] = [
    shell, tint(roofG, roof),
    tint(new THREE.CapsuleGeometry(0.1, rl * 2, 3, 6).rotateZ(Math.PI / 2).translate(0, y1, 0), roof),
    tint(new RoundedBoxGeometry(0.55, 1.7, 0.55, 1, 0.06).translate(w * 0.24, h + 1.35, -0.35), '#c8502f'),
    tint(new RoundedBoxGeometry(0.72, 0.2, 0.72, 1, 0.05).translate(w * 0.24, h + 2.2, -0.35), '#a63d24'),
    tint(new RoundedBoxGeometry(0.82, 1.42, 0.16, 1, 0.05).translate(w * 0.05, 0.71, d / 2 + 0.02), '#e33a28', 0, 0),
  ];
  const win = (x: number, z: number, side: boolean): void => {
    const frame = new THREE.BoxGeometry(0.82, 0.92, 0.12), pane = new THREE.BoxGeometry(0.66, 0.76, 0.14);
    const bars = [new THREE.BoxGeometry(0.05, 0.76, 0.17), new THREE.BoxGeometry(0.66, 0.05, 0.17)];
    const put = (g: G): G => (side ? g.rotateY(Math.PI / 2) : g).translate(x, 1.62, z);
    out.push(tint(put(frame), '#fbf6e6', 0.1, 0), tint(put(pane), cobalt, 1, 0));
    if (!low) for (const b of bars) out.push(tint(put(b), '#fbf6e6', 0, 0));
  };
  win(-w * 0.31, d / 2 + 0.01, false); win(w * 0.34, d / 2 + 0.01, false);
  win(w / 2 + 0.01, 0.3, true); win(-w / 2 - 0.01, 0.3, true);
  return out;
};

const iceHouse = (low: boolean): G[] => {
  const s = low ? 14 : 24;
  const dome = new THREE.SphereGeometry(2.3, s, s / 2, 0, Math.PI * 2, 0, Math.PI / 2);
  const out = [
    tint(dome, (_x, y, _z, o) => o.set('#a9d6e4').lerp(new THREE.Color('#eefafc'), Math.min(1, y / 2))),
    tint(new THREE.CapsuleGeometry(0.95, 1.3, 5, 12).rotateX(Math.PI / 2).translate(0, 0.45, 2.1), '#cfeaf2'),
    tint(new THREE.CircleGeometry(0.68, 16).translate(0, 0.62, 3.72), '#2a5fae', 1, 0),
    tint(new RoundedBoxGeometry(0.4, 1.1, 0.4, 1, 0.05).translate(0.9, 2.3, -0.4), '#c8502f'),
  ];
  // block courses, so it reads as cut ice and not as a snowball
  for (const y of [0.62, 1.24, 1.8]) out.push(tint(new THREE.TorusGeometry(Math.sqrt(2.3 * 2.3 - y * y) + 0.005, 0.035, 5, s).rotateX(Math.PI / 2).translate(0, y, 0), '#6fb3cc', 0, 0));
  return out;
};
const iceStack = (): G[] => [[-0.75, 0.6, 0], [0.75, 0.6, 0.1], [0, 1.8, 0.05]].map(([x, y, z], i) =>
  tint(new RoundedBoxGeometry(1.4, 1.15, 1.3, 2, 0.14).rotateY(i * 0.12).translate(x, y, z), '#a5dcec'));
const clayStack = (): G[] => [[-0.95, 0.62, 0], [0.95, 0.62, 0.12], [-0.1, 1.86, 0.05]].map(([x, y, z], i) =>
  tint(new RoundedBoxGeometry(1.75, 1.2, 1.4, 2, 0.13).rotateY((i - 1) * 0.09).translate(x, y, z), '#f7f4ea'));

/** One cloudlet tree. Leaves are pale so that the instance colour sets the green. */
const treeGeometry = (low: boolean): G => {
  const d = low ? 0 : 1;
  const blob = (x: number, y: number, z: number, r: number): G =>
    tint(new THREE.IcosahedronGeometry(r, r > 1 ? d + 1 : d).translate(x, y, z), (_x, py, _z, o) => o.setScalar(lerp(0.58, 1.1, Math.min(1, Math.max(0, (py - 1.5) / 2.6)))));
  // an icosphere has flat normals; weld by pointing them away from the blob centre
  const round = (g: G, x: number, y: number, z: number): G => {
    const p = g.getAttribute('position'), nn = g.getAttribute('normal'), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.set(p.getX(i) - x, p.getY(i) - y, p.getZ(i) - z).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
    return g;
  };
  const b: [number, number, number, number][] = [[0, 2.95, 0, 1.12], [0.82, 2.4, 0.15, 0.72], [-0.8, 2.35, 0.1, 0.68], [0.1, 2.3, 0.62, 0.66]];
  // trunk colour is divided by the average leaf tint so it still looks brown after the instance colour
  return merge([tint(new THREE.CylinderGeometry(0.15, 0.22, 2.2, 8).translate(0, 1.1, 0), new THREE.Color(1.75, 0.34, 0.32)), ...b.map((q) => round(blob(...q), q[0], q[1], q[2]))]);
};

export interface Town { object: THREE.Group; spinners: THREE.Object3D[]; doors: THREE.Vector3[] }

export const buildTown = (half: number, side: 1 | -1, look: Look, bank: Bank, u: Shared, low: boolean, seed: number, clay: THREE.Material): Town => {
  const r = rng(seed), object = new THREE.Group(), spinners: THREE.Object3D[] = [], doors: THREE.Vector3[] = [], parts: G[] = [];
  const thin = look.id === 'ledge' && side === 1, narrow = look.id === 'narrows', icy = look.id === 'icehouse', leaning = look.id === 'shelf' && side === 1;
  const y = (x: number, z: number): number => bank.groundAt(x, z);
  const X = (d: number, z: number, r = 0): number => bank.settle((z < -8 ? bank.edgeAt(z) : half) + d, z, r);
  const terracotta = icy ? '#d9714f' : look.id === 'drop' ? '#cf7f78' : '#e8623a';
  const smokeAt: THREE.Matrix4[] = [];

  // [distance from the gorge edge, z, scale]
  const kilns: [number, number, number][] = thin ? [[7.2, -25, 0.85]] : narrow ? [[7.5, -20, 0.8], [16, -27, 0.95]]
    : side === 1 ? [[15.5, -21, 1.02], [27, -30, 1.15], [6.5, -48, 0.95]] : [[13, -17.5, 1], [21.5, -25, 1.12], [9, -50, 0.9]];
  for (const [d, z, s] of kilns) {
    const x = X(d, z, 3.5 * s), turn = -side * 0.3;
    parts.push(...place(kiln(terracotta, low), x * side, y(x, z), z, turn, s, leaning ? -0.06 : 0));
    if (doors.length < 1) doors.push(new THREE.Vector3(x * side - side * 1.4, y(x, z) + 1.7, z + 5));
    smokeAt.push(new THREE.Matrix4().makeScale(s, s, s).setPosition(x * side, y(x, z) + 10.8 * s, z));
  }

  const walls = ['#f6e3a6', '#f7efd8', '#f3d99a', '#dff0ee'];
  const roof = look.id === 'drop' ? '#4a58a8' : icy ? '#2f56b0' : '#2338a8';
  const spots: [number, number, number][] = thin ? [[5.0, -13, 0.9], [15.5, -30, 1], [22, -32, 1], [4, -36, 1]]
    : narrow ? [[4.6, -20.5, 0.85], [11.4, -17.6, 0.95], [6, -33, 0.95], [13, -36, 1], [21, -19, 1]]
      : side === 1 ? [[8.4, -13.5, 1.05], [5.8, -24, 1], [14.8, -11.5, 1.1], [20.8, -15.5, 1.08], [22, -23, 1], [9.5, -36, 1], [17, -40, 1]]
        : [[6.4, -22.5, 1.02], [14.4, -9.6, 1.12], [7.5, -31, 1], [20.5, -14, 1.06], [15, -37, 1], [5.5, -42, 0.95], [23, -21, 1]];
  spots.forEach(([d, z, s], i) => {
    if (low && i > 4) return;
    const x = X(d, z, 2.7), turn = -side * (0.12 + r() * 0.3), lean = leaning ? (i % 2 ? 0.13 : -0.17) : 0;
    const made = icy && i % 2 === 0 ? iceHouse(low) : house(walls[(i + (side === 1 ? 0 : 1)) % walls.length], roof, low, 0.95 + r() * 0.25);
    parts.push(...place(made, x * side, y(x, z) - Math.abs(lean) * 0.8, z, turn, s, lean));
  });
  if (icy) parts.push(...place(iceStack(), (half + 9) * side, 0.1, -5.5, 0.2, 1));
  else if (!thin && side === 1) parts.push(...place(clayStack(), half + 10.6, 0.1, -4.2, -0.15, 1));

  const mesh = new THREE.Mesh(merge(parts), clay);
  mesh.castShadow = mesh.receiveShadow = true;
  object.add(mesh);

  // ---- trees
  const treeSpots: [number, number, number][] = thin
    ? [[2.6, -14.5, 0.9], [4.4, -8.9, 0.75], [3, -24, 1], [12.5, -24.5, 1.1], [4, -40, 1], [10, -38, 1]]
    : [[3.4, -9.4, 0.98], [11.6, -8, 1.2], [2.6, -27, 1.05], [4.2, -29, 1.15], [3, -38, 1.1], [18.2, -8.6, 1.25], [10.8, -22.5, 1.1], [1.8, -17, 0.8],
      [6, -45, 1.1], [12, -44, 1.2], [20, -47, 1.2], [26, -12, 1.3], [30, -20, 1.3], [33, -34, 1.4], [16, -56, 1.3], [26, -58, 1.4], [7, -60, 1.2], [36, -48, 1.4], [13.5, -30, 1.1]];
  const count = low ? Math.min(9, treeSpots.length) : treeSpots.length;
  const trees = new THREE.InstancedMesh(treeGeometry(low), clayMaterial(u, true), count);
  trees.customDepthMaterial = treeDepthMaterial(u);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const greens = look.id === 'drop' ? ['#5c9aa0', '#76aeb2'] : icy ? ['#4fa39a', '#76bdb2'] : ['#2f9a63', '#1f8259', '#4fae78'];
  for (let i = 0; i < count; i++) {
    const [d, z, s] = treeSpots[i], x = X(d + (side === -1 ? 0.6 : 0), z, 0.7), k = s * (0.92 + r() * 0.2);
    trees.setMatrixAt(i, m.compose(v.set(x * side, y(x, z) - 0.05, z), q.setFromAxisAngle(up, r() * 6.28), sc.set(k, k * (0.95 + r() * 0.15), k)));
    trees.setColorAt(i, c.set(greens[i % greens.length]));
  }
  trees.castShadow = trees.receiveShadow = true;
  trees.frustumCulled = false;
  object.add(trees);

  // ---- smoke
  const puffs = low ? 5 : 8;
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.85, low ? 1 : 2), smokeMaterial(u), smokeAt.length * puffs);
  const phase = new Float32Array(smokeAt.length * puffs);
  smokeAt.forEach((mm, i) => { for (let j = 0; j < puffs; j++) { smoke.setMatrixAt(i * puffs + j, mm); phase[i * puffs + j] = j / puffs + i * 0.37; } });
  smoke.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  smoke.frustumCulled = false;
  object.add(smoke);

  if (narrow || look.id === 'ledge') {
    // toys that show the wind which never stops here
    const poles: [number, number, boolean][] = narrow ? [[2.6, -6.4, true], [6.6, -8.4, false], [4.2, -3.4, false]] : [[1.8, -7.6, false]];
    for (const [d, z, pin] of poles) {
      const x = (half + d) * side, h = pin ? 4.2 : 5;
      const pole = new THREE.Mesh(tint(new THREE.CylinderGeometry(0.07, 0.09, h, 8).translate(x, h / 2, z), '#f7f4ea', 0, 0), clay);
      pole.castShadow = true;
      object.add(pole);
      const spin = new THREE.Mesh(pin ? pinwheel() : windsock(), clay);
      spin.position.set(x + (pin ? 0 : 0.05), h - (pin ? 0.1 : 0.25), z + (pin ? 0.22 : 0));
      spin.castShadow = true;
      spin.userData.pin = pin;
      spinners.push(spin); object.add(spin);
    }
  }
  return { object, spinners, doors };
};

const pinwheel = (): G => {
  const out: G[] = [tint(new THREE.SphereGeometry(0.17, 12, 8), '#f6b21b', 0, 0)];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.quadraticCurveTo(0.75, 0.05, 1.15, 0.5); s.quadraticCurveTo(0.6, 0.62, 0, 0);
    out.push(tint(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 6 }).rotateX(-0.25).rotateZ((i / 6) * Math.PI * 2), i % 2 ? '#e33a28' : '#1d3fb4', 0, 0));
  }
  return merge(out);
};
const windsock = (): G => {
  const out: G[] = [];
  for (let i = 0; i < 5; i++) {
    const a = 0.42 - i * 0.055;
    out.push(tint(new THREE.CylinderGeometry(a - 0.055, a, 0.52, 14, 1, false).rotateZ(-Math.PI / 2).translate(0.3 + i * 0.5, 0, 0), i % 2 ? '#fbf7ee' : '#e33a28', 0, 0));
  }
  return merge(out);
};

const smokeMaterial = (u: Shared): THREE.Material => patch(
  new THREE.MeshStandardMaterial({ color: '#fbfaf4', roughness: 0.95, emissive: '#fbfaf4', emissiveIntensity: 0.12 }), 'ba-smoke', {
    uniforms: { ...u },
    vertexHead: 'attribute float aPhase; uniform float uTime; uniform float uWind;',
    vertexBody: /* glsl */ `
      {
        float t = fract(uTime * 0.075 + aPhase);
        float grow = smoothstep(0.0, 0.12, t) * (0.55 + 1.25 * t) * (1.0 - smoothstep(0.78, 1.0, t));
        transformed *= grow;
        transformed += vec3(sin(aPhase * 40.0 + t * 4.0) * 0.5 * t + t * t * (1.4 + uWind * 14.0), t * (7.5 - uWind * 4.5), cos(aPhase * 31.0) * 0.7 * t);
      }`,
  });
