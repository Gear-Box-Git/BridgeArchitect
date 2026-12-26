import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Porcelain with a crackle that spreads as `strain` goes from 0 to 1. Every piece owns its strain value. */
export const WHITE = new THREE.Color('#f7f4ea'), COBALT = new THREE.Color('#1d3fb4');

let crackTexture: THREE.DataTexture | null = null;
/** A tiling map: distance to the edges of large and small cells, plus a slow noise that decides which cracks open first. */
function cracks(): THREE.DataTexture {
  if (crackTexture) return crackTexture;
  const S = 512, data = new Uint8Array(S * S * 4);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const layer = (n: number) => {
    const p = Array.from({ length: n * n }, () => [rnd(), rnd()] as const), out = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x / S) * n, v = (y / S) * n, cx = Math.floor(u), cy = Math.floor(v);
      let d1 = 9, d2 = 9;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const q = p[((cy + j + n) % n) * n + ((cx + i + n) % n)];
        const d = Math.hypot(cx + i + 0.1 + 0.8 * q[0] - u, cy + j + 0.1 + 0.8 * q[1] - v);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      out[y * S + x] = d2 - d1;
    }
    return out;
  };
  const a = layer(5), b = layer(11), ph = Array.from({ length: 6 }, () => rnd() * 6.283);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = (x / S) * 6.283, v = (y / S) * 6.283;
    const n = 0.5 + 0.17 * Math.sin(u + 2 * v + ph[0]) + 0.17 * Math.sin(3 * u - v + ph[1]) + 0.16 * Math.sin(2 * u + 3 * v + ph[2]);
    data[i * 4] = Math.min(255, a[i] * 420); data[i * 4 + 1] = Math.min(255, b[i] * 420); data[i * 4 + 2] = n * 255; data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (crackTexture = t);
}

export interface Porcelain { material: THREE.MeshPhysicalMaterial; strain: { value: number }; warn: { value: number } }

export function porcelain(env: THREE.Texture | null, offset: number): Porcelain {
  const strain = { value: 0 }, warn = { value: 0 };
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.18, envMap: env, envMapIntensity: 0.22, color: '#ece9e2' });
  m.onBeforeCompile = (s) => {
    s.uniforms.uStrain = strain; s.uniforms.uWarn = warn; s.uniforms.uCracks = { value: cracks() }; s.uniforms.uOffset = { value: offset };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position; vObjN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj; varying vec3 vObjN;
      uniform float uStrain, uWarn, uOffset; uniform sampler2D uCracks;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 an = abs(vObjN);
        vec2 uv = an.z > an.x && an.z > an.y ? vObj.xy : an.y > an.x ? vObj.xz + 3.7 : vObj.zy + 7.1;
        vec3 c = texture2D(uCracks, uv / 2.9 + uOffset).rgb;
        float glaze = smoothstep(0.35, 0.7, diffuseColor.r);
        // big cracks creep out from the weak spots first, then fine ones fill the gaps
        float s1 = smoothstep(0.25, 0.78, uStrain), s2 = smoothstep(0.62, 1.0, uStrain);
        float open1 = smoothstep(1.0 - s1 * 1.15, 1.12 - s1 * 1.15, c.b + 0.08), open2 = smoothstep(1.0 - s2 * 1.1, 1.15 - s2 * 1.1, c.b + 0.05);
        float w1 = mix(0.035, 0.16, s1 * s1) * (0.6 + 0.9 * c.b), w2 = mix(0.05, 0.13, s2);
        float px = fwidth(c.r) + 0.004, py = fwidth(c.g) + 0.004;
        float l1 = (1.0 - smoothstep(w1 - px, w1 + px, c.r)) * open1, l2 = (1.0 - smoothstep(w2 - py, w2 + py, c.g)) * open2;
        float blot = smoothstep(0.80, 0.9, c.b) * smoothstep(0.86, 1.0, uStrain);
        float ink = clamp(max(max(l1, l2 * 0.85), blot * 0.9), 0.0, 1.0) * glaze;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.72, 0.62), uWarn * glaze * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.045, 0.33), ink);
      }`);
  };
  m.customProgramCacheKey = () => 'porcelain';
  return { material: m, strain, warn };
}

// ---------- geometry helpers ----------
export function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g, n = f.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  f.setAttribute('color', new THREE.BufferAttribute(a, 3));
  f.deleteAttribute('uv');
  if (f !== g) g.dispose();
  return f;
}
export const box = (w: number, h: number, d: number, r: number, c: THREE.Color, x = 0, y = 0, z = 0) => {
  const g = paint(new RoundedBoxGeometry(w, h, d, 2, r), c); g.translate(x, y, z); return g;
};
/** Lathed profile of [radius, height] pairs standing on y = 0. */
export const turned = (p: [number, number][], c: THREE.Color, x = 0, y = 0, z = 0, seg = 18) => {
  const g = paint(new THREE.LatheGeometry(p.map(([r, h]) => new THREE.Vector2(r, h)), seg), c); g.translate(x, y, z); return g;
};
export const ball = (r: number, c: THREE.Color, x: number, y: number, z: number) => { const g = paint(new THREE.SphereGeometry(r, 14, 10), c); g.translate(x, y, z); return g; };
export const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, c: THREE.Color, seg = 8) => {
  const d = b.clone().sub(a), L = d.length(), g = paint(new THREE.CylinderGeometry(r, r, L, seg), c);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L)));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g;
};
export const join = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(parts); parts.forEach((p) => p.dispose()); return g;
};
