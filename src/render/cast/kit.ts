/** Small modelling kit: paint primitive shapes with vertex colours and fuse them, so one toy costs few draw calls. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../../contracts.ts';

export type V3 = readonly [number, number, number];
/** fixed colour, or a painter that gets the vertex in the shape's own space (before placement) */
export type Paint = number | ((p: THREE.Vector3, out: THREE.Color) => void);
export interface Place { at?: V3; rot?: V3; scale?: V3 | number }

export const C = {
  porcelain: 0xf7f4ea, cobalt: 0x1d3fb4, navy: 0x14235f, ink: 0x10142e, red: 0xe3301c, amber: 0xf6b21b, teal: 0x169a80,
  wood: 0xa85f2e, woodLight: 0xcf8a4a, woodDark: 0x7c421f, hair: 0x3a1a24, rope: 0xd9b77c, blush: 0xf0705a, mouth: 0x9c1524,
  cheese: 0xf8d054, cheeseDark: 0xd99f27, goat: 0xf6efe4, horn: 0xb8935a, steel: 0xdfe6f2,
} as const;
export const SKIN = [0xf0b48c, 0x7a4526, 0xc98350, 0x5e3522] as const;

export class Shape {
  private parts: THREE.BufferGeometry[] = [];
  add(src: THREE.BufferGeometry, paint: Paint, place: Place = {}): this {
    const size = place.scale ?? 1;
    // buttons, eyes and noses do not need the full ball
    const small = src.userData['small'] as THREE.BufferGeometry | undefined;
    const g = (small && Math.max(...(typeof size === 'number' ? [size] : size)) < 0.085 ? small : src).clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.morphAttributes = {};
    const pos = g.getAttribute('position');
    if (!g.index) g.setIndex(Array.from({ length: pos.count }, (_, i) => i));
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color(), p = new THREE.Vector3();
    if (typeof paint === 'number') c.setHex(paint);
    for (let i = 0; i < pos.count; i++) {
      if (typeof paint !== 'number') paint(p.fromBufferAttribute(pos, i), c);
      c.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(place.at ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(place.rot ?? [0, 0, 0]))),
      typeof size === 'number' ? new THREE.Vector3(size, size, size) : new THREE.Vector3(...size),
    );
    g.applyMatrix4(m);
    this.parts.push(g);
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

export interface Kit {
  quality: Quality;
  ball: THREE.BufferGeometry;
  /** finer ball for painted faces */
  face: THREE.BufferGeometry;
  /** unit cylinder: radius 1, height 1, centred */
  rod: THREE.BufferGeometry;
  /** unit box */
  box: THREE.BufferGeometry;
  seg: (high: number) => number;
  lathe(profile: readonly (readonly [number, number])[], smooth?: boolean): THREE.BufferGeometry;
  ring(radius: number, tube: number, arc?: number): THREE.BufferGeometry;
  /** tube through points whose radius is given along its length, with round ends */
  worm(points: readonly V3[], radius: (t: number) => number, sides?: number, closed?: boolean): THREE.BufferGeometry;
  /** part of a sphere, from the top down to an edge angle that varies around it; around = 0 is the front (+z) */
  cap(radius: number, edge: (around: number) => number): THREE.BufferGeometry;
  /** run once per key, for geometry shared between instances */
  once(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry;
  clay: THREE.MeshStandardMaterial;
  gloss: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  dispose(): void;
}

export function createKit(quality: Quality): Kit {
  const high = quality === 'high';
  const seg = (n: number): number => (high ? n : Math.max(6, Math.round(n * 0.55)));
  const store = new Map<string, THREE.BufferGeometry>();
  const std = (roughness: number, metalness: number): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  const ball = new THREE.SphereGeometry(1, seg(26), seg(18));
  ball.userData['small'] = new THREE.SphereGeometry(1, seg(14), seg(10));
  const glow = std(0.7, 0);
  glow.emissive.setHex(0xffb266);
  glow.emissiveIntensity = 0.85;
  const kit: Kit = {
    quality, seg,
    ball,
    face: new THREE.SphereGeometry(1, seg(44), seg(30)),
    rod: new THREE.CylinderGeometry(1, 1, 1, seg(24)),
    box: new THREE.BoxGeometry(1, 1, 1),
    lathe(profile, smooth = true) {
      let pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
      if (smooth) pts = new THREE.SplineCurve(pts).getPoints(seg(20)).map((p) => p.setX(Math.max(0, p.x)));
      return new THREE.LatheGeometry(pts, seg(36));
    },
    ring: (radius, tube, arc = Math.PI * 2) => new THREE.TorusGeometry(radius, tube, seg(tube < 0.03 ? 7 : 12), seg(radius < 0.12 ? 18 : 36), arc),
    worm(points, radius, sides = 12, closed = false) {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
      const n = seg(points.length === 2 ? 2 : points.length * 6), m = seg(sides);
      const frames = curve.computeFrenetFrames(n, closed);
      const pos: number[] = [], nor: number[] = [], idx: number[] = [];
      const p = new THREE.Vector3(), d = new THREE.Vector3(), len = curve.getLength();
      const rows: { t: number; r: number; push: number; lean: number }[] = [];
      if (!closed) for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI / 2; rows.push({ t: 0, r: Math.sin(a), push: -Math.cos(a), lean: -Math.cos(a) }); }
      for (let i = 0; i <= n; i++) rows.push({ t: i / n, r: 1, push: 0, lean: 0 });
      if (!closed) for (let k = 3; k >= 0; k--) { const a = (k / 4) * Math.PI / 2; rows.push({ t: 1, r: Math.sin(a), push: Math.cos(a), lean: Math.cos(a) }); }
      rows.forEach((row, i) => {
        const f = Math.round(row.t * n), R = radius(row.t);
        const T = frames.tangents[f]!, N = frames.normals[f]!, B = frames.binormals[f]!;
        curve.getPointAt(Math.min(1, Math.max(0, row.t)), p).addScaledVector(T, row.push * R * (len > 0 ? 1 : 0));
        for (let j = 0; j <= m; j++) {
          const a = (j / m) * Math.PI * 2;
          d.set(0, 0, 0).addScaledVector(N, Math.cos(a)).addScaledVector(B, Math.sin(a));
          pos.push(p.x + d.x * R * row.r, p.y + d.y * R * row.r, p.z + d.z * R * row.r);
          d.multiplyScalar(Math.sqrt(1 - row.lean * row.lean)).addScaledVector(T, row.lean).normalize();
          nor.push(d.x, d.y, d.z);
          if (i > 0 && j > 0) { const w = m + 1, a1 = (i - 1) * w + j - 1, b1 = i * w + j - 1; idx.push(a1, a1 + 1, b1, b1, a1 + 1, b1 + 1); }
        }
      });
      return raw(pos, nor, idx);
    },
    cap(radius, edge) {
      const m = seg(72), n = seg(16), pos: number[] = [], nor: number[] = [], idx: number[] = [];
      for (let i = 0; i <= n + 2; i++) for (let j = 0; j <= m; j++) {
        const a = Math.PI + (j / m) * Math.PI * 2, end = edge(a % (Math.PI * 2));
        const th = i <= n ? (i / n) * end : end + 0.03, r = i <= n ? radius : radius * (i === n + 1 ? 0.97 : 0.86);
        const x = Math.sin(th) * Math.sin(a), y = Math.cos(th), z = Math.sin(th) * Math.cos(a);
        pos.push(x * r, y * r, z * r);
        // the last rows curl under, so their normals look down along the surface
        if (i <= n) nor.push(x, y, z); else nor.push(Math.cos(th) * Math.sin(a), -Math.sin(th), Math.cos(th) * Math.cos(a));
        if (i > 0 && j > 0) { const w = m + 1, p = (i - 1) * w + j - 1, q = i * w + j - 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
      }
      return raw(pos, nor, idx);
    },
    once(key, make) {
      let g = store.get(key);
      if (!g) store.set(key, (g = make()));
      return g;
    },
    clay: std(0.62, 0),
    gloss: std(0.28, 0),
    steel: std(0.24, 0.25),
    glow,
    dispose() {
      for (const g of store.values()) g.dispose();
      store.clear();
      for (const g of [ball, ball.userData['small'] as THREE.BufferGeometry, kit.face, kit.rod, kit.box]) g.dispose();
      for (const m of [kit.clay, kit.gloss, kit.steel, kit.glow]) m.dispose();
    },
  };
  return kit;
}

function raw(pos: number[], nor: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** flat shaded faces; each face is a convex fan turned to look away from (or towards) a reference point */
export function facets(faces: readonly { p: readonly V3[]; from: V3; inward?: boolean }[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), r = new THREE.Vector3();
  for (const f of faces) for (let i = 1; i + 1 < f.p.length; i++) {
    a.set(...f.p[0]!); b.set(...f.p[i]!); c.set(...f.p[i + 1]!);
    n.subVectors(b, a).cross(r.subVectors(c, a));
    const out = n.dot(r.subVectors(a, new THREE.Vector3(...f.from))) > 0;
    const flip = out === !!f.inward;
    for (const v of flip ? [a, c, b] : [a, b, c]) pos.push(v.x, v.y, v.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function mesh(g: THREE.BufferGeometry, m: THREE.Material, cast = true): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}

/** skin with soft round blushes; cheeks are given on the unit ball */
export function blushed(skin: number, cheeks: readonly V3[], size = 0.3, amount = 0.6): Paint {
  const s = new THREE.Color(skin), b = new THREE.Color(C.blush), v = cheeks.map((c) => new THREE.Vector3(...c).normalize());
  return (p, out) => {
    let k = 0;
    for (const c of v) k = Math.max(k, 1 - Math.min(1, p.distanceTo(c) / size));
    out.copy(s).lerp(b, amount * Math.min(1, k * 1.7));
  };
}

/** colour that darkens towards one height: cheap contact shade where parts meet */
export function shaded(color: number, y0: number, y1: number, dark = 0.6): Paint {
  const base = new THREE.Color(color);
  return (p, out) => {
    const t = Math.min(1, Math.max(0, (p.y - y0) / (y1 - y0)));
    out.copy(base).multiplyScalar(dark + (1 - dark) * t * (2 - t));
  };
}

const UP = new THREE.Vector3(0, 1, 0);
const dir = new THREE.Vector3();
/** lay an object that is modelled along +y (length `len`) from a to b */
export function span(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, len: number): void {
  dir.subVectors(b, a);
  const d = Math.max(1e-4, dir.length());
  o.position.copy(a);
  o.quaternion.setFromUnitVectors(UP, dir.divideScalar(d));
  o.scale.y = d / len;
}
