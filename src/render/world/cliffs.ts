import * as THREE from 'three';
import type { Look } from './look.ts';
import { bar, lerp, merge, rng, smooth, tint } from './util.ts';

export const BACK_Z = -74;
const TOP = 0.1;

/** Height of the meadow. Flat round the bridge; it climbs gently behind so a low camera still sees the town. */
const meadow = (z: number): number => TOP + 0.045 * Math.max(0, -z - 7);
const TERRACE = 2.4;

/** One bank as control points along the gorge edge, from the waterfall forward and then outward along the front. */
interface Outline { pts: THREE.Vector2[]; nrm: THREE.Vector2[] }
export interface Bank {
  geometry: THREE.BufferGeometry;
  /** x of the top edge at z, always positive (distance from the gorge axis on that side) */
  edgeAt(z: number): number;
  /** height of the ground at |x|, terraces included */
  groundAt(x: number, z: number): number;
  /** moves |x| outwards until something of radius r stands clear of the terrace walls */
  settle(x: number, z: number, r: number): number;
}
const alongEdge = (q: THREE.Vector2[], z: number, none: number): number => {
  for (let i = 0; i < q.length - 1; i++) if (z >= q[i].y && z <= q[i + 1].y) return lerp(q[i].x, q[i + 1].x, (z - q[i].y) / Math.max(1e-6, q[i + 1].y - q[i].y));
  return none;
};

const soften = (ctrl: THREE.Vector2[]): THREE.Vector2[] => {
  // straight chunky runs with rounded corners, like cut foam, rather than a smooth spline
  const out: THREE.Vector2[] = [ctrl[0].clone()];
  for (let i = 1; i < ctrl.length - 1; i++) {
    const a = ctrl[i].clone().lerp(ctrl[i - 1], 0.3), b = ctrl[i].clone().lerp(ctrl[i + 1], 0.3), m = ctrl[i];
    out.push(a, a.clone().multiplyScalar(0.25).addScaledVector(m, 0.5).addScaledVector(b, 0.25), b);
  }
  out.push(ctrl[ctrl.length - 1].clone());
  return out;
};
const normals = (pts: THREE.Vector2[]): THREE.Vector2[] => pts.map((_, i) => {
  const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
  const t = b.clone().sub(a).normalize();
  return new THREE.Vector2(-t.y, t.x); // points out of the rock, towards the river
});

/** x of the river's middle line and its half width, before chunky jitter */
const riverMid = (z: number): number => (z > -8 ? 0 : 2.6 * Math.sin((z + 8) * 0.075) * smooth(-8, -26, z));
const riverHalf = (half: number, z: number, tight: number): number => half * lerp(1, tight, smooth(-4, -62, z));

export interface BankSpec { half: number; side: 1 | -1; look: Look; seed: number; low: boolean; deep: boolean }

export const buildBank = (s: BankSpec): Bank => {
  const { half, side, look } = s;
  const r = rng(s.seed);
  const tight = look.id === 'narrows' ? 0.42 : 0.52;
  const weak = side === 1;
  const thin = look.id === 'ledge' && weak;
  const fault = look.id === 'shelf' && weak;
  const colours = weak ? look.right : look.left;

  // every layer shares these control stations, so boundaries between layers line up
  const zs = [BACK_Z, -66, -59, -52, -45.5, -39, -33, -27.5, -22.5, -18, -14, -10.5, -7.5, -4.8, -2.4, 0, 1.7];
  const front = 3;
  const baseCtrl = zs.map((z) => {
    const quiet = smooth(-2.4, -8, z);
    const x = side * riverMid(z) + riverHalf(half, z, tight) + (r() - 0.5) * 3 * quiet;
    return new THREE.Vector2(x, z);
  });
  const reach = thin ? 5.4 : 62;
  baseCtrl.push(new THREE.Vector2(half + 1.25, front + 0.1), new THREE.Vector2(half + (thin ? 3.4 : 4.6), front + (thin ? 0.1 : 0.5)));
  if (thin) {
    // a slab of land with open air behind it
    baseCtrl.push(new THREE.Vector2(half + reach, front - 1.9), new THREE.Vector2(half + reach + 0.9, -5), new THREE.Vector2(half + reach + 3.2, -13), new THREE.Vector2(half + reach + 12, -21), new THREE.Vector2(half + 62, -27));
  } else {
    baseCtrl.push(new THREE.Vector2(half + 8.6, front - 0.35), new THREE.Vector2(half + 14, front + 0.6), new THREE.Vector2(half + 22, front - 0.2), new THREE.Vector2(half + 34, front + 1), new THREE.Vector2(half + reach, front));
  }

  const nLayers = s.deep ? 13 : 7;
  const thick = 1.92;
  // how far each layer sticks out into the gorge at the bridge line. Layers that carry arch feet stay flush.
  const step = [0, -0.18, -0.02, -0.2, 0, 0.42, 0.85];
  if (thin) { step[1] = -1.9; step[2] = -1.5; step[5] = 0.1; step[6] = 0.5; }

  const yJit: number[][] = [];
  for (let k = 0; k <= nLayers; k++) yJit.push(baseCtrl.map(() => (r() - 0.5) * 0.46));

  const layers: Outline[] = [];
  for (let k = 0; k < nLayers; k++) {
    const inn = k < 7 ? step[k] : 0.85 - (k - 6) * 0.12;
    const ctrl = baseCtrl.map((p, i) => {
      const z = p.y;
      const isFront = i >= zs.length;
      const quiet = isFront ? 1 : smooth(-2, -7, z);
      const jag = k === 0 ? 0 : (r() - 0.5) * 1.35 * quiet;
      const out = inn + jag + (k > 0 ? quiet * (isFront ? 0.12 : 0.1) * k : 0);
      if (!isFront) return new THREE.Vector2(p.x - out, z);
      if (i === zs.length) return new THREE.Vector2(p.x - out * 0.7, z + out * 0.7);
      if (thin && i > zs.length + 1) return new THREE.Vector2(p.x + out * 0.75, z + out * 0.3);
      return new THREE.Vector2(p.x, z + out);
    });
    const pts = soften(ctrl);
    layers.push({ pts, nrm: normals(pts) });
  }
  const n = layers[0].pts.length;
  const lerpCtrl = (arr: number[], i: number): number => {
    // soften() emits 1 + 3 per inner control point
    const c = Math.min(arr.length - 1, Math.max(0, (i + 1) / 3)), a = Math.floor(c);
    return lerp(arr[a], arr[Math.min(arr.length - 1, a + 1)], c - a);
  };
  const boundary = (k: number, i: number): number => {
    const z = layers[0].pts[i].y;
    const rise = 0.045 * Math.max(0, -z - 7);
    if (k === 0) return TOP + rise;
    const slip = fault && i < n - 3 ? -0.95 * smooth(-4.6, -5.4, z) + 0.8 * smooth(-19, -20, z) : 0;
    return TOP - 0.15 - k * thick + rise * Math.max(0, 1 - k / 5) + lerpCtrl(yJit[k], i) + slip;
  };

  const parts: THREE.BufferGeometry[] = [];
  const flip = side === -1;
  /** joins rings of points into a skin */
  const skin = (rings: { p: THREE.Vector3[]; c: THREE.Color; snow: number }[]): void => {
    const m = rings[0].p.length;
    const pos: number[] = [], col: number[] = [], fx: number[] = [], idx: number[] = [];
    for (const g of rings) for (const p of g.p) { pos.push(p.x * side, p.y, p.z); col.push(g.c.r, g.c.g, g.c.b); fx.push(0, g.snow); }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < m - 1; i++) {
      const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
      if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 2));
    parts.push(g);
  };

  const shade = (hex: string, f: number): THREE.Color => {
    const c = new THREE.Color(hex);
    // dark creases drift to teal instead of grey, the way coloured clay does
    return f <= 1 ? c.multiply(new THREE.Color(f * 0.92, f, Math.min(1, f * 1.04))) : c.lerp(new THREE.Color('#e9fff0'), f - 1);
  };
  const arc = s.low ? [0, 0.5, 1] : [0, 0.33, 0.67, 1];

  const layerSkin = (o: Outline, yTop: (i: number) => number, yBot: (i: number) => number, hex: string, snow: number, ledge: number, shelf = ledge > 0): void => {
    const rTop = 0.34, rBot = 0.2;
    const ring = (inset: number, y: (i: number) => number): THREE.Vector3[] =>
      o.pts.map((p, i) => new THREE.Vector3(p.x - o.nrm[i].x * inset, y(i), p.y - o.nrm[i].y * inset));
    const rings: { p: THREE.Vector3[]; c: THREE.Color; snow: number }[] = [];
    rings.push({ p: ring(ledge, yBot), c: shade(hex, 0.3), snow });
    for (const t of arc) {
      const a = (t * Math.PI) / 2;
      rings.push({ p: ring(rBot * (1 - Math.sin(a)), (i) => yBot(i) + rBot * (1 - Math.cos(a))), c: shade(hex, lerp(0.42, 0.78, t)), snow });
    }
    rings.push({ p: ring(0, (i) => lerp(yBot(i), yTop(i), 0.45)), c: shade(hex, 0.97), snow });
    for (const t of arc) {
      const a = (t * Math.PI) / 2;
      rings.push({ p: ring(rTop * (1 - Math.cos(a)), (i) => yTop(i) - rTop * (1 - Math.sin(a))), c: shade(hex, lerp(1.02, 1.14, t)), snow });
    }
    if (shelf) {
      rings.push({ p: ring(0.6, yTop), c: shade(hex, 1.0), snow });
      rings.push({ p: ring(ledge, yTop), c: shade(hex, 0.5), snow });
    }
    skin(rings);
  };

  for (let k = 0; k < nLayers; k++) {
    layerSkin(layers[k], (i) => boundary(k, i), (i) => boundary(k + 1, i) - 0.06, colours[Math.min(k, 6) - (k > 6 ? (k % 2 ? 1 : 0) : 0)], k === 0 ? 2 : 1, 2.6, k > 0);
  }

  // the meadow: from the lip inwards to a far line, fanned so that no two spokes cross
  const top = layers[0];
  const spokes = [0, 0.02, 0.06, 0.14, 0.3, 0.6, 1];
  const far = (i: number): THREE.Vector2 => {
    const t = i / (n - 1);
    if (thin) return new THREE.Vector2(half + lerp(62, reach * 0.6, smooth(0.55, 0.72, t)) , lerp(BACK_Z, -4, Math.min(1, t * 1.35))).lerp(new THREE.Vector2(half + 62, -30), smooth(0.86, 1, t));
    return new THREE.Vector2(half + reach, lerp(BACK_Z, front - 0.5, t));
  };
  const grass = new THREE.Color(look.grass);
  skin(spokes.map((t) => ({
    p: top.pts.map((p, i) => {
      const q = far(i);
      const x = lerp(p.x - top.nrm[i].x * 0.34, q.x, t), z = lerp(p.y - top.nrm[i].y * 0.34, q.y, t);
      return new THREE.Vector3(x, meadow(z), z);
    }),
    c: t < 0.01 ? shade(look.grass, 1.12) : grass, snow: 2,
  })));

  const terraces: { pts: THREE.Vector2[]; front: number }[] = [];
  if (look.id === 'narrows') {
    // extra terraces behind the bridge turn the gap into a slot
    for (const [zc, back, lift, hex] of [[-11.5, 1.4, 0, colours[1]], [-15, 4.2, 2.4, colours[2]]] as const) {
      const ctrl = zs.filter((z) => z < zc - 1).map((z) => new THREE.Vector2(side * riverMid(z) + riverHalf(half, z, tight) + back + 1.1 + r() * 1.2, z));
      const lastX = ctrl[ctrl.length - 1].x;
      ctrl.push(new THREE.Vector2(lastX + 0.4, zc), new THREE.Vector2(lastX + 4, zc + 0.5), new THREE.Vector2(lastX + 12, zc - 0.4), new THREE.Vector2(half + 62, zc));
      const pts = soften(ctrl), o = { pts, nrm: normals(pts) };
      terraces.push({ pts, front: zc });
      const y = (z: number): number => meadow(z) + lift;
      layerSkin(o, (i) => y(pts[i].y) + TERRACE, (i) => y(pts[i].y) - 0.25, hex, 2, 0);
      skin([0, 0.05, 0.2, 1].map((t) => ({
        p: pts.map((p, i) => {
          const x = lerp(p.x - o.nrm[i].x * 0.34, half + 62, t), z = lerp(p.y - o.nrm[i].y * 0.34, lerp(BACK_Z, zc, i / (pts.length - 1)), t);
          return new THREE.Vector3(x, y(z) + TERRACE, z);
        }), c: grass, snow: 2,
      })));
    }
  }

  // ---- cracks: dark ropes laid on the face, from a station along the edge and a depth
  const onFace = (st: number, y: number): THREE.Vector3 => {
    const i = Math.min(n - 2, Math.max(0, Math.floor(st))), f = st - i;
    let k = 0;
    while (k < nLayers - 1 && y < lerp(boundary(k + 1, i), boundary(k + 1, i + 1), f)) k++;
    const p = layers[k].pts[i].clone().lerp(layers[k].pts[i + 1], f), q = layers[k].nrm[i].clone().lerp(layers[k].nrm[i + 1], f);
    return new THREE.Vector3((p.x + q.x * 0.01) * side, y, p.y + q.y * 0.01);
  };
  const crack = (from: [number, number], to: [number, number], w: number, segs: number, wild: number): void => {
    let last = onFace(from[0], from[1]);
    for (let i = 1; i <= segs; i++) {
      const t = i / segs, j = i === segs ? 0 : wild * (r() - 0.5);
      const p = onFace(lerp(from[0], to[0], t) + j * 0.8, lerp(from[1], to[1], t) + j);
      parts.push(tint(bar(last, p, w * lerp(1, 0.4, t), 5), '#1c4a48', 0, 0));
      last = p;
    }
  };
  const bridgeStation = zs.length * 3 - 7; // the point at z = 0
  if (thin) {
    crack([bridgeStation + 4.5, 0.05], [bridgeStation + 5.4, -2], 0.09, 5, 0.5);
    crack([bridgeStation + 5.0, -0.9], [bridgeStation + 6.8, -1.6], 0.06, 4, 0.4);
    crack([bridgeStation - 3, 0.05], [bridgeStation - 1.5, -1.9], 0.09, 5, 0.5);
    crack([bridgeStation - 6, 0.05], [bridgeStation - 8, -1.8], 0.08, 5, 0.6);
    crack([bridgeStation + 9, 0.05], [bridgeStation + 8, -1.9], 0.08, 5, 0.5);
    // the crack also runs across the grass where the ledge wants to leave
    let a = new THREE.Vector3((half + 2.2) * side, TOP + 0.01, 2.9);
    for (let i = 1; i <= 7; i++) {
      const b = new THREE.Vector3((half + 2.4 + (r() - 0.5) * 1.1) * side, TOP + 0.01, lerp(2.9, -9, i / 7));
      parts.push(tint(bar(a, b, 0.06, 5), '#2d6a55', 0, 0)); a = b;
    }
    // timber props under the overhang, the town's own cure
    const at = (k: number, i: number, inset: number, y: number): THREE.Vector3 => {
      const p = layers[k].pts[i], q = layers[k].nrm[i];
      return new THREE.Vector3((p.x - q.x * inset) * side, y, p.y - q.y * inset);
    };
    for (const i of [bridgeStation - 9, bridgeStation - 5, bridgeStation + 6, bridgeStation + 9]) {
      const a = at(3, i, 0.75, boundary(3, i) - 0.05), b = at(0, i, 0.55, boundary(1, i) + 0.05);
      parts.push(tint(bar(a, b, 0.17, 10), '#d98842', 0, 0), tint(new THREE.CylinderGeometry(0.34, 0.34, 0.16, 12).translate(b.x, b.y - 0.1, b.z), '#b5652c', 0, 0), tint(new THREE.CylinderGeometry(0.34, 0.34, 0.16, 12).translate(a.x, a.y + 0.08, a.z), '#b5652c', 0, 0));
    }
  }
  if (fault) {
    crack([bridgeStation - 8, 0], [bridgeStation - 3, -12], 0.1, 16, 0.8);
    crack([bridgeStation + 4.0, 0], [bridgeStation + 7.4, -12], 0.1, 16, 0.8);
    crack([bridgeStation + 5, -4], [bridgeStation + 8.5, -7.5], 0.08, 6, 0.5);
    crack([bridgeStation - 14, 0], [bridgeStation - 9.5, -11], 0.11, 13, 0.7);
  }

  return {
    geometry: merge(parts),
    edgeAt: (z) => alongEdge(top.pts, z, half),
    groundAt: (x, z) => meadow(z) + TERRACE * terraces.filter((t) => z < t.front && x > alongEdge(t.pts, z, Infinity)).length,
    settle: (x, z, rad) => {
      let at = x;
      const blocked = (): boolean => terraces.some((t) => z < t.front + rad && Math.abs(at - alongEdge(t.pts, z, -99)) < rad);
      while (blocked()) at += 0.4;
      return at;
    },
  };
};
