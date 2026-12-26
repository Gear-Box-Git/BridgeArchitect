import * as THREE from 'three';
import type { Bank } from './cliffs.ts';
import { BACK_Z } from './cliffs.ts';
import type { Look } from './look.ts';
import { NOISE, patch, rng, type Shared } from './util.ts';

export interface WaterColours { uDeep: THREE.IUniform<THREE.Color>; uFar: THREE.IUniform<THREE.Color>; uSky: THREE.IUniform<THREE.Color>; uBank: THREE.IUniform<THREE.Color> }

export const buildRiver = (left: Bank, right: Bank, half: number, look: Look, u: Shared, low: boolean): { mesh: THREE.Mesh; colours: WaterColours } => {
  const colours: WaterColours = {
    uDeep: { value: new THREE.Color(look.waterDeep) }, uFar: { value: new THREE.Color(look.waterFar) },
    uSky: { value: new THREE.Color(look.skyLow) }, uBank: { value: new THREE.Color(look.left[5]) },
  };
  // a sheet whose columns follow the banks, so that `aBank` (0 at a bank, 1 mid-river) needs no search in the shader
  const cols = 14, pos: number[] = [], bank: number[] = [], idx: number[] = [];
  const rows: number[] = [];
  for (let z = BACK_Z; z < 2.5; z += low ? 4 : 2) rows.push(z);
  rows.push(3, 7, 14, 24, 34);
  rows.forEach((z) => {
    const open = z > 3;
    const l = open ? -(half + 62) : -left.edgeAt(z) - 3, r = open ? half + 62 : right.edgeAt(z) + 3;
    for (let i = 0; i <= cols; i++) {
      const t = i / cols;
      const x = l + (r - l) * t;
      pos.push(x, 0, z);
      bank.push(open ? 1 : Math.max(0, Math.min(x - l - 2.2, r - x - 2.2)) / 5);
    }
  });
  const m = cols + 1;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < cols; i++) {
    const a = j * m + i, c = a + m;
    idx.push(a, c, a + 1, a + 1, c, c + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aBank', new THREE.Float32BufferAttribute(bank, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);

  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0 }), 'ba-river', {
    uniforms: { ...u, ...colours } as Record<string, THREE.IUniform>,
    vertexHead: 'attribute float aBank; varying float vBank; varying vec3 vWP;',
    vertexBody: 'vBank = aBank; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    fragmentHead: /* glsl */ `
      uniform float uFlow; uniform float uFrost; uniform float uFlood; uniform float uDusk; uniform float uTime;
      uniform vec3 uDeep; uniform vec3 uFar; uniform vec3 uSky; uniform vec3 uBank;
      varying float vBank; varying vec3 vWP;
      ${NOISE}
      vec3 gRef; float gStreak;`,
    fragmentColor: /* glsl */ `
      vec2 w = vWP.xz;
      float dist = length(cameraPosition - vWP);
      float calm = 1.0 - uFrost * 0.95;
      // short crests lying across the stream, which is what makes painted water read as water
      vec2 q = vec2(w.x * 0.42, w.y * 2.1 - uFlow * 1.6);
      q.x += sin(w.y * 0.6 - uFlow * 0.4) * 0.35;
      float a = vnoise(q), b = vnoise(q * vec2(2.3, 2.1) + 7.7), c = vnoise(w * vec2(0.11, 0.17) - vec2(0.0, uFlow * 0.10));
      float fine = smoothstep(120.0, 25.0, dist);
      gStreak = (a * 0.6 + b * 0.4 - 0.5) * mix(0.45, 1.0, fine);
      float farT = smoothstep(26.0, 84.0, dist);
      vec3 body = mix(uDeep, uFar, farT * 0.85);
      body *= 0.86 + 0.34 * c;
      // big soft patches, as if the cliffs and clouds were mirrored
      float patchy = smoothstep(0.42, 0.72, vnoise(w * vec2(0.12, 0.09) + 3.1));
      body = mix(body, body * vec3(1.1, 1.18, 1.08) + vec3(0.02, 0.03, 0.05), patchy * 0.6);
      body = mix(mix(body, uBank * 0.32, 0.62), body, smoothstep(0.0, 0.7, vBank + gStreak * 0.25));
      // scale rather than subtract: a negative blue turns the troughs brown
      body *= 1.0 + gStreak * 0.75;
      body += max(gStreak, 0.0) * mix(vec3(0.02, 0.11, 0.22), vec3(0.16, 0.26, 0.32), farT) * (1.0 - 0.45 * uDusk);
      // the lip of light where water meets clay
      float rim = smoothstep(0.075, 0.03, abs(vBank - 0.085 - 0.03 * sin(w.y * 1.7 + uFlow * 0.7)));
      body = mix(body, uSky, rim * 0.22 * (1.0 - 0.6 * uDusk));
      // flood: long pale rags of foam and a little silt
      float rag = smoothstep(0.035, 0.012, abs(vnoise(vec2(w.x * 0.32 + sin(w.y * 0.35) * 0.3, w.y * 0.09 - uFlow * 0.17)) - 0.5) + (b - 0.5) * 0.03);
      body = mix(body, mix(body, vec3(0.03, 0.22, 0.42), 0.4), uFlood);
      body = mix(body, vec3(0.80, 0.90, 0.95), rag * uFlood * 0.6);
      // ice: pale plates with white seams
      float plate = vnoise(w * 0.23 + 11.0), seam = abs(vnoise(w * 0.33 + 5.0) - 0.5);
      vec3 ice = mix(vec3(0.36, 0.60, 0.67), vec3(0.58, 0.78, 0.83), plate * 0.75 + 0.25 * vnoise(w * vec2(0.5, 3.0)));
      ice = mix(ice, vec3(0.90, 0.96, 0.98), smoothstep(0.018, 0.0, seam) * 0.65);
      ice = mix(ice, vec3(0.90, 0.96, 0.98), smoothstep(0.5, 0.0, vBank) * 0.6);
      body = mix(body, ice, smoothstep(0.12, 0.8, uFrost + (plate - 0.5) * 0.3 * (1.0 - uFrost) - vBank * 0.1 * (1.0 - uFrost)) * step(0.001, uFrost));
      diffuseColor.rgb = body;
      gRef = mix(uSky, uFar, 0.45) * mix(vec3(0.35, 0.72, 1.15), vec3(1.0), uFrost);`,
    fragmentNormal: /* glsl */ `
      {
        vec3 wn = normalize(vec3((b - 0.5) * 0.10 * calm, 1.0, (a - 0.5) * 0.34 * calm));
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
      }`,
    fragmentGlow: /* glsl */ `
      {
        vec3 vdir = normalize(cameraPosition - vWP);
        float fres = pow(1.0 - clamp(vdir.y + gStreak * 0.10, 0.0, 1.0), 5.0);
        totalEmissiveRadiance += gRef * fres * mix(0.42, 0.25, uFrost) * smoothstep(0.1, 1.0, vBank);
        // keep the blue alive inside shadows
        totalEmissiveRadiance += diffuseColor.rgb * mix(0.17, 0.05, uFrost);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  if (look.id === 'ledge') {
    // the thin cliff has open water behind it as well
    const back = new THREE.PlaneGeometry(66, 34, 4, 4).rotateX(-Math.PI / 2).translate(half + 36, -0.01, -14);
    back.setAttribute('aBank', new THREE.Float32BufferAttribute(new Float32Array(25).fill(1), 1));
    const far = new THREE.Mesh(back, mat);
    far.receiveShadow = true;
    mesh.add(far);
  }
  return { mesh, colours };
};

/** Layers of drifting mist for the gorge that has no bottom. */
export const buildMist = (half: number, colour: string, u: Shared, low: boolean): { group: THREE.Group; tint: THREE.IUniform<THREE.Color> } => {
  const group = new THREE.Group();
  const tintU: THREE.IUniform<THREE.Color> = { value: new THREE.Color(colour) };
  const heights = low ? [-13.5, -18, -25] : [-11.8, -14, -16.6, -19.6, -24];
  const g = new THREE.PlaneGeometry(half * 2 + 120, 130).rotateX(-Math.PI / 2).translate(0, 0, -30);
  heights.forEach((y, i) => {
    const seed = { value: i * 7.3 }, dens = { value: 0.42 + (i / (heights.length - 1)) * 0.75 };
    const mat = patch(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: true }), 'ba-mist', {
      uniforms: { ...u, uMist: tintU, uSeed: seed, uDens: dens },
      vertexHead: 'varying vec3 vWP;', vertexBody: 'vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      fragmentHead: `uniform float uTime; uniform float uSeed; uniform float uDens; uniform vec3 uMist; varying vec3 vWP; ${NOISE}`,
      fragmentColor: /* glsl */ `
        vec2 q = vWP.xz * vec2(0.075, 0.11) + vec2(uTime * 0.035 * (1.0 + 0.3 * sin(uSeed)), uSeed);
        float n = vnoise(q) * 0.55 + vnoise(q * 2.3 + 4.0) * 0.3 + vnoise(q * 5.1) * 0.15;
        diffuseColor = vec4(mix(uMist * 0.93, uMist * 1.05, n), clamp(smoothstep(0.28, 0.72, n) * uDens + uDens - 0.62, 0.0, 1.0));`,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.y = y;
    mesh.renderOrder = 2 + (heights.length - i);
    group.add(mesh);
  });
  return { group, tint: tintU };
};

/** Foam puffs where the fall meets the river. */
export const foamSpots = (seed: number, x: number, z: number, w: number, n: number): THREE.Matrix4[] => {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const s = 0.8 + r() * 0.9;
    return new THREE.Matrix4().makeScale(s * 1.25, s * 0.75, s).setPosition(x + ((i + 0.5) / n - 0.5) * w, 0.05, z + r() * 0.9);
  });
};
