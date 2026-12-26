import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BACK_Z } from './cliffs.ts';
import type { Look } from './look.ts';
import { lerp, merge, NOISE, patch, rng, tint, type Shared } from './util.ts';

export interface SkyColours { uTop: THREE.IUniform<THREE.Color>; uMid: THREE.IUniform<THREE.Color>; uLow: THREE.IUniform<THREE.Color> }

export const buildSky = (look: Look, u: Shared): { mesh: THREE.Mesh; colours: SkyColours } => {
  const colours: SkyColours = { uTop: { value: new THREE.Color(look.skyTop) }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color(look.skyLow) } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...u, ...colours, uMoon: { value: look.id === 'drop' ? 1 : 0 } },
    // drawn on the far plane, so it works with any camera range
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uLow; uniform float uDusk; uniform float uMoon; uniform float uTime; varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        // at dusk the glow has to climb above the hills to be seen
        float e = clamp((d.y - 0.075 * uDusk) / 0.30, 0.0, 1.0);
        vec3 c = e < 0.34 ? mix(uLow, uMid, smoothstep(0.0, 0.34, e)) : mix(uMid, uTop, smoothstep(0.34, 1.0, e));
        vec2 s = vec2(atan(d.x, -d.z), d.y) * 46.0; vec2 id = floor(s); vec2 f = fract(s) - 0.5;
        float star = step(0.86, h21(id)) * smoothstep(0.09, 0.02, length(f + (vec2(h21(id + 3.0), h21(id + 9.0)) - 0.5) * 0.7));
        c += star * smoothstep(0.35, 0.8, e) * uDusk * vec3(0.8, 0.75, 1.0) * (0.6 + 0.4 * sin(uTime * 2.0 + h21(id) * 40.0));
        if (uMoon > 0.5) {
          float m = acos(clamp(dot(d, normalize(vec3(-0.21, 0.145, -1.0))), -1.0, 1.0));
          c = mix(c, vec3(1.0, 0.985, 0.95), smoothstep(0.0465, 0.0450, m) * 0.92);
          c += vec3(0.5, 0.5, 0.55) * exp(-m * 14.0) * 0.45;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, colours };
};

/** hills, stepped rock and far meadow: one mesh */
export const buildFar = (look: Look, low: boolean, midX: number, seed: number): THREE.BufferGeometry => {
  const r = rng(seed), seg = low ? 20 : 32, parts: THREE.BufferGeometry[] = [];
  const hill = new THREE.Color(look.hill), light = hill.clone().lerp(new THREE.Color('#ffffff'), 0.12);
  const hills: [number, number, number, number][] = [[-92, -150, 46, 27], [-36, -160, 44, 30], [24, -165, 46, 31], [84, -152, 46, 28], [-140, -160, 50, 34], [138, -160, 52, 32], [-4, -178, 40, 25]];
  for (const [x, z, w, h] of hills) {
    const k = 0.94 + r() * 0.1;
    parts.push(tint(new THREE.SphereGeometry(1, seg, seg / 2, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(w, h * k, 26).translate(x, 0, z), (_x, y, _z, o) => o.copy(hill).lerp(light, y / h)));
  }
  const y0 = 0.1 + 0.045 * (-BACK_Z - 7);
  parts.push(tint(new THREE.PlaneGeometry(420, 130).rotateX(-Math.PI / 2).translate(0, y0 - 0.06, BACK_Z - 64), look.grass, 0, 2));
  const rock = new THREE.Color(look.rock), rockDark = rock.clone().multiply(new THREE.Color(0.62, 0.78, 0.8));
  const slab = (w: number, y1: number, d: number, z: number, x: number): void => {
    parts.push(tint(new RoundedBoxGeometry(w, y1 + 30, d, low ? 2 : 3, 0.7).translate(x, (y1 - 30) / 2, z), (_x, y, _z, o) => o.copy(rockDark).lerp(rock, Math.min(1, Math.max(0, (y + 10) / (y1 + 10))))));
  };
  slab(25, 10.6, 9, BACK_Z - 3, midX);
  slab(21, 15.2, 8, BACK_Z - 6.2, midX + 0.6);
  if (look.id === 'narrows') { slab(15, 20, 8, BACK_Z - 9, midX - 1.5); slab(9, 25, 7, BACK_Z - 11, midX - 3); }
  if (look.id === 'drop') {
    // rock stacks standing in the mist under the bridge
    const tones = [look.left[1], look.left[2], look.left[3], look.left[4]];
    for (const [x, z, top, rad] of [[-4.5, -24, -5.4, 2.2], [3.8, -36, -3.2, 2.6], [-2.4, -52, -1, 2.4], [5.2, -17, -9.4, 1.9]] as const) {
      for (let i = 0; i < 11; i++) {
        const rr = rad * (1 + i * 0.10 + (r() - 0.5) * 0.12), pts = [[0, 0], [rr - 0.3, 0], [rr - 0.07, -0.1], [rr, -0.35], [rr, -1.6], [rr - 0.25, -1.85]].map(([a, b]) => new THREE.Vector2(a, b)).reverse();
        const g = new THREE.LatheGeometry(pts, low ? 9 : 14).translate(x + (r() - 0.5) * 0.4, top - i * 1.8, z);
        parts.push(tint(g, i === 0 ? look.grass : tones[i % 4]));
      }
    }
  }
  return merge(parts);
};

export const buildFall = (u: Shared, midX: number, low: boolean): THREE.Mesh => {
  const parts: THREE.BufferGeometry[] = [], n = 10, w = 1.16, top = 7.4;
  const a = new THREE.Color('#e9f8fa'), b = new THREE.Color('#9fd5e4');
  for (let i = 0; i < n; i++) {
    const x = midX + (i - (n - 1) / 2) * w;
    parts.push(tint(new THREE.CapsuleGeometry(w * 0.53, top + 13, 4, low ? 8 : 12).scale(1, 1, 0.7).translate(x, (top - 13) / 2 - 0.4, BACK_Z + 1.65), i % 2 ? a : b, 0, 0));
  }
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), 'ba-fall', {
    uniforms: { ...u }, vertexHead: 'varying vec3 vWP;', vertexBody: 'vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    fragmentHead: `uniform float uFlow; uniform float uFrost; varying vec3 vWP; ${NOISE}`,
    fragmentColor: /* glsl */ `
      float run = vnoise(vec2(floor(vWP.x / ${w.toFixed(2)} + 0.5) * 5.1, vWP.y * 0.32 + uFlow * 1.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.985, 1.0), smoothstep(0.55, 0.8, run) * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.91, 0.95), uFrost * 0.6);`,
    fragmentGlow: 'totalEmissiveRadiance += diffuseColor.rgb * 0.10;',
  });
  return new THREE.Mesh(merge(parts), mat);
};

/** Paper lanterns drifting up over the town, with soft halos. */
export const buildLanterns = (u: Shared, low: boolean, seed: number): THREE.Object3D[] => {
  const n = low ? 36 : 90, r = rng(seed), seeds = new Float32Array(n * 4), at = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const z = lerp(-14, -88, Math.sqrt(r())), wide = (27 - z) * 0.8;
    at.set([(r() * 2 - 1) * wide, 0, z], i * 3);
    seeds.set([r(), 0.35 + r() * 0.65, r() * 6.28, 0.75 + r() * 0.5], i * 4);
  }
  const move = /* glsl */ `
    float lt = fract(aSeed.x + uTime * 0.008 * aSeed.y);
    float tall = 5.0 + (27.0 - aAt.z) * 0.30;
    vec3 lp = aAt + vec3(sin(uTime * 0.25 + aSeed.z) * 1.2 + lt * 3.0 + uWind * lt * 20.0, 2.5 + lt * tall, 0.0);
    float show = smoothstep(aSeed.x * 0.5 + 0.15, aSeed.x * 0.5 + 0.5, uDusk) * smoothstep(0.0, 0.08, lt) * (1.0 - smoothstep(0.94, 1.0, lt));`;
  const g = new THREE.CapsuleGeometry(0.46, 0.26, 3, low ? 7 : 9).deleteAttribute('uv');
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 3));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  const head = 'attribute vec3 aAt; attribute vec4 aSeed; uniform float uTime; uniform float uDusk; uniform float uWind;';
  const body = new THREE.InstancedMesh(g, patch(new THREE.MeshBasicMaterial({ fog: false }), 'ba-lantern', {
    uniforms: { ...u }, vertexHead: `${head} varying float vH;`,
    vertexBody: `${move} vH = position.y; transformed = transformed * aSeed.w * show * vec3(1.0 - 0.12 * step(position.y, -0.3), 1.0, 1.0) + lp;`,
    fragmentHead: 'varying float vH;',
    fragmentColor: 'diffuseColor.rgb = mix(vec3(1.0, 0.86, 0.60), vec3(1.0, 0.60, 0.26), smoothstep(-0.1, 0.55, vH));',
  }), n);
  const id = new THREE.Matrix4();
  for (let i = 0; i < n; i++) body.setMatrixAt(i, id);
  body.frustumCulled = false;
  if (low) return [body];
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(at, 3));
  pg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const halo = new THREE.Points(pg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...u },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform float uDusk; uniform float uWind; varying float vS;
      void main(){ vec3 aAt = position; ${move} vS = show * uDusk; vec4 mv = viewMatrix * vec4(lp, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = projectionMatrix[1][1] * 1700.0 * show / -mv.z; }`,
    fragmentShader: 'varying float vS; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.0) * 0.5 * vS; gl_FragColor = vec4(vec3(1.0, 0.62, 0.32) * a, a); }',
  }));
  halo.frustumCulled = false;
  halo.renderOrder = 5;
  return [body, halo];
};
