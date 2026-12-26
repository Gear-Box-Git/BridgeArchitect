import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export type Rng = () => number;
export const rng = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Uniforms shared by every patched material of one world, so update() writes each number once. */
export interface Shared {
  uTime: THREE.IUniform<number>;
  /** distance the river has run; it stops while frozen, so it cannot be derived from time */
  uFlow: THREE.IUniform<number>;
  /** travelled phase of the gale, so its speed can change without a jump */
  uGust: THREE.IUniform<number>;
  uDusk: THREE.IUniform<number>;
  uFrost: THREE.IUniform<number>;
  uWind: THREE.IUniform<number>;
  /** lean the trees keep in still air */
  uBend: THREE.IUniform<number>;
  uCheer: THREE.IUniform<number>;
  uFlood: THREE.IUniform<number>;
}
export const makeShared = (): Shared => ({
  uTime: { value: 0 }, uFlow: { value: 0 }, uGust: { value: 0 }, uDusk: { value: 0 }, uFrost: { value: 0 },
  uWind: { value: 0 }, uBend: { value: 0 }, uCheer: { value: 0 }, uFlood: { value: 0 },
});

export interface Patch {
  uniforms: Record<string, THREE.IUniform>;
  vertexHead?: string;
  /** runs before the normal is transformed; may change objectNormal */
  vertexNormal?: string;
  /** may change `transformed` */
  vertexBody?: string;
  fragmentHead?: string;
  /** may change diffuseColor */
  fragmentColor?: string;
  /** may change `normal` */
  fragmentNormal?: string;
  /** may change totalEmissiveRadiance (lit materials only) */
  fragmentGlow?: string;
}
export const patch = <M extends THREE.Material>(m: M, key: string, p: Patch): M => {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, p.uniforms);
    s.vertexShader = `${p.vertexHead ?? ''}\n${s.vertexShader}`
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${p.vertexNormal ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vertexBody ?? ''}`);
    s.fragmentShader = `${p.fragmentHead ?? ''}\n${s.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>\n${p.fragmentColor ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.fragmentNormal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${p.fragmentGlow ?? ''}`);
  };
  m.customProgramCacheKey = () => key;
  return m;
};

export const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y);
}`;

// ---------------------------------------------------------------- clay: the one material most things share
/** aFx.x = window glow at dusk, aFx.y = how snow settles (0 never, 1 on upward faces, 2 everywhere) */
export const clayMaterial = (u: Shared, tree = false): THREE.MeshStandardMaterial => patch(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 }),
  tree ? 'ba-tree' : 'ba-clay',
  {
    uniforms: { ...u },
    vertexHead: `attribute vec2 aFx; varying vec2 vFx; varying vec3 vWN; varying vec3 vWP; ${tree ? TREE_HEAD : ''}`,
    vertexNormal: /* glsl */ `
      vFx = aFx;
      #ifdef USE_INSTANCING
        vWN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;
      #else
        vWN = mat3(modelMatrix) * objectNormal;
      #endif`,
    vertexBody: /* glsl */ `
      ${tree ? TREE_BODY : ''}
      #ifdef USE_INSTANCING
        vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`,
    fragmentHead: `uniform float uDusk; uniform float uFrost; varying vec2 vFx; varying vec3 vWN; varying vec3 vWP; ${NOISE}`,
    fragmentColor: /* glsl */ `
      if (uFrost > 0.001 && vFx.y > 0.01) {
        float up = normalize(vWN).y;
        float n = vnoise(vWP.xz * 1.1 + vWP.y * 0.7) * 0.6 + vnoise(vWP.xz * 3.7) * 0.25;
        float whole = clamp(vFx.y - 1.0, 0.0, 1.0);
        float lay = smoothstep(0.60, 0.80, up + n * 0.22);
        // the grass cap turns white right over its lip and ends in soft drips
        float drip = smoothstep(-1.75, -1.5, vWP.y + (vnoise(vec2(vWP.x + vWP.z, 0.0) * 0.9) - 0.5) * 0.5);
        float cover = max(lay * mix(0.62, 1.0, whole), whole * drip);
        cover *= smoothstep(0.0, 1.0, clamp(uFrost * 1.7 - n * 0.7, 0.0, 1.0)) * min(vFx.y, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.885, 0.93), cover);
      }`,
    fragmentGlow: 'totalEmissiveRadiance += vFx.x * uDusk * vec3(1.9, 0.98, 0.34);',
  },
);
const TREE_HEAD = 'uniform float uTime; uniform float uWind; uniform float uBend;';
const TREE_BODY = /* glsl */ `
  #ifdef USE_INSTANCING
  {
    float ph = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z;
    float push = uBend + uWind * (0.75 + 0.3 * sin(uTime * 5.0 + ph)) + 0.03 * sin(uTime * 1.1 + ph);
    vec3 dir = transpose(mat3(instanceMatrix)) * vec3(1.0, 0.0, 0.0);
    transformed += normalize(dir) * push * transformed.y * transformed.y * 0.085;
    transformed.y -= push * push * transformed.y * transformed.y * 0.012;
  }
  #endif`;
export const treeDepthMaterial = (u: Shared): THREE.MeshDepthMaterial => patch(
  new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'ba-tree-depth',
  { uniforms: { ...u }, vertexHead: TREE_HEAD, vertexBody: TREE_BODY },
);

export type Paint = THREE.ColorRepresentation | ((x: number, y: number, z: number, out: THREE.Color) => void);
/** Bakes colour, glow and snow into a geometry so that it can be merged with anything else made of clay. */
export const tint = (g: THREE.BufferGeometry, paint: Paint, glow = 0, snow = 1): THREE.BufferGeometry => {
  g.deleteAttribute('uv');
  const out = g.index ? g : mergeVertices(g);
  const p = out.getAttribute('position');
  const col = new Float32Array(p.count * 3), fx = new Float32Array(p.count * 2);
  const c = new THREE.Color();
  if (typeof paint !== 'function') c.set(paint);
  for (let i = 0; i < p.count; i++) {
    if (typeof paint === 'function') paint(p.getX(i), p.getY(i), p.getZ(i), c);
    c.toArray(col, i * 3);
    fx[i * 2] = glow; fx[i * 2 + 1] = snow;
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aFx', new THREE.BufferAttribute(fx, 2));
  return out;
};
export const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(parts, false);
  if (!g) throw new Error('world: geometries do not match');
  for (const p of parts) p.dispose();
  return g;
};
const UP = new THREE.Vector3(0, 1, 0);
/** a round bar between two points */
export const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 8): THREE.BufferGeometry => {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
};
