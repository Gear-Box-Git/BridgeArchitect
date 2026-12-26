import * as THREE from 'three';
import { lerp, patch, rng, tint, type Rng, type Shared } from './util.ts';

/** Long white ribbons that slide along their own wavy path. The path is computed in the shader. */
const ribbons = (u: Shared, low: boolean, r: Rng, half: number): THREE.Mesh => {
  const count = low ? 5 : 9, steps = low ? 40 : 72, sides = 6;
  const pos: number[] = [], path: number[] = [], seed: number[] = [], idx: number[] = [];
  for (let k = 0; k < count; k++) {
    const base = pos.length / 3, y = lerp(-6.5, 7.2, (k + 0.3 + r() * 0.4) / count), z = lerp(-5, 5.5, r());
    const s = [y, z, (k * 0.618) % 1, r() * 6.28];
    for (let i = 0; i <= steps; i++) for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      pos.push(0, Math.cos(a), Math.sin(a)); path.push(i / steps); seed.push(...s);
      if (i < steps) {
        const p = base + i * sides + j, q = base + i * sides + ((j + 1) % sides);
        idx.push(p, q, p + sides, q, q + sides, p + sides);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPath', new THREE.Float32BufferAttribute(path, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  g.setIndex(idx);
  const mat = patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, emissive: '#ffffff', emissiveIntensity: 0.3, fog: false }), 'ba-ribbon', {
    uniforms: { ...u, uHalf: { value: half + 14 } },
    vertexHead: 'attribute float aPath; attribute vec4 aSeed; uniform float uGust; uniform float uWind; uniform float uHalf;',
    vertexBody: /* glsl */ `
      {
        float run = fract(aSeed.z + uGust * 0.15);
        float len = uHalf * (0.75 + 0.45 * fract(aSeed.z * 7.0));
        float x = mix(-uHalf - len, uHalf + len * 0.2, run) + aPath * len;
        float w = x * 0.19 + aSeed.w;
        float y = aSeed.x + sin(w) * 0.85 + sin(w * 2.1 + 1.0) * 0.22;
        float fat = 0.125 * smoothstep(0.0, 0.05, aPath) * smoothstep(1.0, 0.95, aPath) * smoothstep(0.02 + 0.55 * fract(aSeed.z * 3.0), 0.25 + 0.6 * fract(aSeed.z * 3.0), uWind);
        transformed = vec3(x, y, aSeed.y + cos(w * 0.7) * 1.1) + position * fat;
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return mesh;
};

const leaves = (u: Shared, low: boolean, r: Rng, half: number): THREE.InstancedMesh => {
  const n = low ? 18 : 46, seeds = new Float32Array(n * 4), g = new THREE.SphereGeometry(1, 8, 5).scale(0.34, 0.07, 0.17).deleteAttribute('uv');
  for (let i = 0; i < n; i++) seeds.set([r(), lerp(-7.5, 7, r()), lerp(-9, 7, r()), r() * 6.28], i * 4);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  const spin = /* glsl */ `
    float la = uGust * 5.0 + aSeed.w * 3.0, lb = uGust * 3.1 + aSeed.w;
    mat3 lr = mat3(cos(la), sin(la), 0.0, -sin(la), cos(la), 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, cos(lb), sin(lb), 0.0, -sin(lb), cos(lb));`;
  const mat = patch(new THREE.MeshStandardMaterial({ color: '#1f8259', roughness: 0.7 }), 'ba-leaf', {
    uniforms: { ...u, uHalf: { value: half + 10 } },
    vertexHead: 'attribute vec4 aSeed; uniform float uGust; uniform float uWind; uniform float uHalf;',
    vertexNormal: `${spin} objectNormal = lr * objectNormal;`,
    vertexBody: /* glsl */ `
      {
        float t = fract(aSeed.x + uGust * (0.11 + 0.05 * fract(aSeed.w)));
        float x = mix(-uHalf, uHalf, t);
        transformed = lr * transformed * smoothstep(aSeed.x * 0.7, aSeed.x * 0.7 + 0.25, uWind) * smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.95, t);
        transformed += vec3(x, aSeed.y + sin(x * 0.35 + aSeed.w) * 1.1, aSeed.z);
      }`,
  });
  const mesh = new THREE.InstancedMesh(g, mat, n), id = new THREE.Matrix4();
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, id);
  mesh.frustumCulled = false;
  return mesh;
};

const snow = (u: Shared, low: boolean, r: Rng, half: number): THREE.InstancedMesh => {
  const n = low ? 110 : 240, seeds = new Float32Array(n * 4), g = new THREE.OctahedronGeometry(0.125, 1).deleteAttribute('uv');
  for (let i = 0; i < n; i++) seeds.set([r(), (r() * 2 - 1) * (half + 11), lerp(-26, 14, r()), r()], i * 4);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  const mat = patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.35, fog: false }), 'ba-snow', {
    uniforms: { ...u },
    vertexHead: 'attribute vec4 aSeed; uniform float uTime; uniform float uFrost;',
    vertexBody: /* glsl */ `
      {
        float t = fract(aSeed.x + uTime * (0.035 + 0.03 * aSeed.w));
        transformed *= (0.65 + 0.8 * aSeed.w) * smoothstep(aSeed.w * 0.7, aSeed.w * 0.7 + 0.3, uFrost) * smoothstep(1.0, 0.94, t);
        transformed += vec3(aSeed.y + sin(uTime * 0.8 + aSeed.w * 40.0) * 0.6, 15.0 - t * 27.0, aSeed.z + cos(uTime * 0.6 + aSeed.x * 30.0) * 0.4);
      }`,
  });
  const mesh = new THREE.InstancedMesh(g, mat, n), id = new THREE.Matrix4();
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, id);
  mesh.frustumCulled = false;
  return mesh;
};

export interface Weather { group: THREE.Group; update(dt: number, wind: number, frost: number, rubble: number, waterY: number): void }

export const buildWeather = (u: Shared, low: boolean, seed: number, half: number, clay: THREE.Material): Weather => {
  const r = rng(seed), group = new THREE.Group();
  const gale = ribbons(u, low, r, half), leaf = leaves(u, low, r, half), flakes = snow(u, low, r, half);
  group.add(gale, leaf, flakes);

  // boulders are few and must react to `rubble` starting and stopping, so they live on the CPU
  const n = low ? 10 : 22;
  const g = new THREE.IcosahedronGeometry(1, low ? 1 : 2);
  const lumps = new THREE.Vector3(), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    lumps.fromBufferAttribute(p, i);
    lumps.multiplyScalar(1 + 0.10 * Math.sin(lumps.x * 3.1 + 1) + 0.09 * Math.sin(lumps.y * 3.7 + lumps.z * 2.6));
    p.setXYZ(i, lumps.x, lumps.y * 0.86, lumps.z);
  }
  g.deleteAttribute('normal');
  const rockG = tint(g, '#e9a24b', 0, 0);
  rockG.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(rockG, clay, n), c = new THREE.Color();
  rocks.castShadow = true;
  rocks.frustumCulled = false;
  const px = new Float32Array(n), py = new Float32Array(n).fill(-99), pz = new Float32Array(n), vx = new Float32Array(n), vy = new Float32Array(n), size = new Float32Array(n), rot = new Float32Array(n), rate = new Float32Array(n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), axis = new THREE.Vector3(0.4, 0.25, 1).normalize();
  for (let i = 0; i < n; i++) rocks.setColorAt(i, c.setScalar(0.85 + r() * 0.3));
  group.add(rocks);
  let wait = 0;

  return {
    group,
    update(dt, wind, frost, rubble, waterY) {
      gale.visible = leaf.visible = wind > 0.02;
      flakes.visible = frost > 0.02;
      wait -= dt;
      let alive = false;
      for (let i = 0; i < n; i++) {
        if (py[i] < waterY - 1.5) {
          if (rubble > 0.03 && wait <= 0) {
            wait = lerp(0.6, 0.09, rubble) * (0.6 + r() * 0.8);
            size[i] = lerp(0.3, 0.85, r() * r()) * lerp(0.7, 1.1, rubble);
            // most start under the lip in front of the arch foot, a few further back
            pz[i] = r() < 0.65 ? 2.1 + r() * 2.2 : -2.6 - r() * 7;
            px[i] = half + 0.2 - size[i] * 0.8 + (pz[i] > 3 ? 1.4 : 0); py[i] = -0.6 - r() * 3;
            vx[i] = -0.7 - r() * 1.8; vy[i] = 0.8 * r(); rot[i] = r() * 6; rate[i] = (r() - 0.5) * 9;
          } else { s.setScalar(0); rocks.setMatrixAt(i, m.compose(v.set(0, -40, 0), q.identity(), s)); continue; }
        }
        alive = true;
        vy[i] -= 9.8 * dt; px[i] += vx[i] * dt; py[i] += vy[i] * dt; rot[i] += rate[i] * dt;
        s.setScalar(size[i]);
        rocks.setMatrixAt(i, m.compose(v.set(px[i], py[i], pz[i]), q.setFromAxisAngle(axis, rot[i]), s));
      }
      rocks.visible = alive;
      rocks.instanceMatrix.needsUpdate = true;
    },
  };
};
