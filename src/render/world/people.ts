import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Look } from './look.ts';
import { lerp, patch, rng, type Shared } from './util.ts';

/**
 * A whole crowd is one instanced mesh. Each vertex knows which slot of its owner's palette it takes and
 * whether it belongs to an arm or to one of the hats, so clothes, hats and waving all happen in the shader.
 */
const COAT = 0, SKIN = 1, HAIR = 2, DARK = 3, PINK = 4;
const SHOULDER = { x: 0.31, y: 1.3 };

const part = (g: THREE.BufferGeometry, slot: number, arm = 0, hat = 0): THREE.BufferGeometry => {
  g.deleteAttribute('uv');
  const o = g.index ? g : mergeVertices(g), n = o.getAttribute('position').count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = slot; a[i * 3 + 1] = arm; a[i * 3 + 2] = hat; }
  o.setAttribute('aPart', new THREE.BufferAttribute(a, 3));
  return o;
};
const personGeometry = (low: boolean): THREE.BufferGeometry => {
  const s = low ? 9 : 13, half = Math.max(7, Math.round(s * 0.6));
  const bean = new THREE.SplineCurve([[0, 0.2], [0.4, 0.22], [0.49, 0.36], [0.45, 0.75], [0.37, 1.15], [0.27, 1.42], [0, 1.52]].map(([x, y]) => new THREE.Vector2(x, y)));
  const parts = [
    part(new THREE.LatheGeometry(bean.getPoints(low ? 7 : 10), s), COAT),
    part(new THREE.SphereGeometry(0.47, s, half).scale(1, 0.98, 0.96).translate(0, 1.87, 0), SKIN),
    // bowl cut, cap with a peak, knitted turban with a bun
    part(new THREE.SphereGeometry(0.5, s, half - 3, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.42).translate(0, 1.9, -0.02), HAIR, 0, 1),
    part(new THREE.SphereGeometry(0.505, s, half - 4, 0, Math.PI * 2, 0, Math.PI * 0.46).scale(1.02, 0.92, 1.02).rotateX(-0.12).translate(0, 1.98, 0), HAIR, 0, 2),
    part(new THREE.CylinderGeometry(0.4, 0.42, 0.06, s).scale(1, 1, 0.75).rotateX(0.12).translate(0, 2.03, 0.34), HAIR, 0, 2),
    part(new THREE.SphereGeometry(0.52, s, half - 4, 0, Math.PI * 2, 0, Math.PI * 0.48).rotateX(-0.2).translate(0, 1.96, 0), HAIR, 0, 3),
    part(new THREE.SphereGeometry(0.2, 8, 6).translate(0, 2.52, -0.12), HAIR, 0, 3),
  ];
  for (const k of [-1, 1]) {
    parts.push(
      part(new THREE.CapsuleGeometry(0.115, 0.46, 3, low ? 6 : 8).translate(k * SHOULDER.x, SHOULDER.y - 0.3, 0), COAT, k),
      part(new THREE.SphereGeometry(0.145, 8, 6).translate(k * SHOULDER.x, SHOULDER.y - 0.7, 0), SKIN, k),
      part(new THREE.SphereGeometry(0.19, 8, 5).scale(1, 0.75, 1.35).translate(k * 0.2, 0.12, 0.08), DARK),
      part(new THREE.SphereGeometry(0.062, 6, 5).scale(1, 1.15, 0.6).translate(k * 0.165, 1.9, 0.435), DARK),
      part(new THREE.SphereGeometry(0.075, 6, 4).scale(1.1, 0.8, 0.45).translate(k * 0.275, 1.775, 0.372), PINK),
    );
  }
  parts.push(part(new THREE.TorusGeometry(0.125, 0.022, 4, 8, Math.PI * 0.86).rotateZ(Math.PI * 1.07).rotateX(0.12).translate(0, 1.79, 0.448), DARK));
  const g = mergeGeometries(parts, false);
  if (!g) throw new Error('world: person parts do not match');
  for (const p of parts) p.dispose();
  return g;
};

const HEAD = /* glsl */ `
  attribute vec3 aPart; attribute vec4 iVar; uniform float uTime; uniform float uCheer; uniform float uWind;`;
const MOVE = /* glsl */ `
  float gArmA = 0.0;
  if (abs(aPart.y) > 0.5) {
    float wave = aPart.y > 0.0 ? iVar.w : iVar.z;
    float up = clamp(uCheer * 1.25 + wave, 0.0, 1.0);
    gArmA = aPart.y * mix(0.42 + 0.06 * sin(uTime * 1.7 + iVar.x), 2.62, up);
    gArmA += up * 0.26 * sin(uTime * (4.0 + 4.5 * uCheer) + iVar.x * 3.0 + aPart.y);
  }
  float gArmC = cos(gArmA), gArmS = sin(gArmA);`;
const BODY = /* glsl */ `
  if (aPart.z > 0.5 && abs(aPart.z - iVar.y) > 0.5) transformed = vec3(0.0, 1.9, 0.0);
  if (abs(aPart.y) > 0.5) {
    vec2 sh = vec2(aPart.y * ${SHOULDER.x}, ${SHOULDER.y});
    vec2 d = transformed.xy - sh;
    transformed.xy = sh + vec2(gArmC * d.x - gArmS * d.y, gArmS * d.x + gArmC * d.y);
  }
  {
    float sway = 0.035 * sin(uTime * 1.6 + iVar.x) + uCheer * 0.10 * sin(uTime * 7.0 + iVar.x) - uWind * (0.12 + 0.03 * sin(uTime * 6.0 + iVar.x));
    float hop = uCheer * uCheer * 0.42 * abs(sin(uTime * 5.2 + iVar.x));
    float squash = 1.0 + 0.012 * sin(uTime * 2.3 + iVar.x) + uCheer * 0.05 * sin(uTime * 10.4 + iVar.x);
    transformed.y *= squash;
    transformed.x -= sway * transformed.y;
    transformed.y += hop;
  }`;

const SKINS = ['#f7c8a0', '#c07a4c', '#f5bf95', '#6e4128', '#f9cfaa', '#96603c'];
const COATS = ['#f6b21b', '#4aa3ea', '#0f9d7c', '#6b3fc4', '#fbf7ee', '#f7764f', '#e33a28', '#2f55c8'];
const HAIRS = ['#33202a', '#33202a', '#5a3422', '#1f1720'];
const HATS = ['#f7694a', '#2447cf', '#f6b21b', '#0f9d7c'];

export const buildCrowd = (half: number, side: 1 | -1, look: Look, u: Shared, low: boolean, seed: number): THREE.InstancedMesh => {
  const r = rng(seed), thin = look.id === 'ledge' && side === 1;
  // little groups shoulder to shoulder, as in the pictures, with the front of each group open to the camera
  const groups: [number, number, number][] = thin
    ? [[1.6, -3.3, 3], [3.3, -5.2, 2]] : [[1.5, -3.2, 4], [6.6, -3.5, 3], [3.2, -5.6, 3], [11.2 + (side === 1 ? 3 : 0), -5, 3], [9, -6.4, 2]];
  const spots: [number, number][] = [];
  for (const [d, z, n] of groups) for (let i = 0; i < n; i++) spots.push([d + i * 1.08 + (r() - 0.5) * 0.2, z - (i % 2) * 0.55 - r() * 0.25]);
  const n = low ? Math.min(7, spots.length) : spots.length;

  const g = personGeometry(low);
  const coat = new Float32Array(n * 3), skin = new Float32Array(n * 3), hair = new Float32Array(n * 3), vary = new Float32Array(n * 4), c = new THREE.Color();
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.62 }), 'ba-crowd', {
    uniforms: { ...u },
    vertexHead: `${HEAD} attribute vec3 iCoat; attribute vec3 iSkin; attribute vec3 iHair; varying vec3 vCol;`,
    vertexNormal: /* glsl */ `
      ${MOVE}
      objectNormal.xy = vec2(gArmC * objectNormal.x - gArmS * objectNormal.y, gArmS * objectNormal.x + gArmC * objectNormal.y);
      vCol = aPart.x < 0.5 ? iCoat * (0.8 + 0.2 * smoothstep(0.2, 0.7, position.y)) : aPart.x < 1.5 ? iSkin : aPart.x < 2.5 ? iHair : aPart.x < 3.5 ? vec3(0.016, 0.012, 0.024) : mix(iSkin, vec3(0.9, 0.2, 0.16), 0.55);`,
    vertexBody: BODY,
    fragmentHead: 'varying vec3 vCol;',
    fragmentColor: 'diffuseColor.rgb = vCol;',
  });
  const mesh = new THREE.InstancedMesh(g, mat, n);
  const depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'ba-crowd-depth', { uniforms: { ...u }, vertexHead: HEAD, vertexBody: MOVE + BODY });
  mesh.customDepthMaterial = depth;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const [d, z] = spots[i], s = lerp(1.02, 1.2, r());
    m.compose(new THREE.Vector3((half + d) * side, 0.1, z), q.setFromAxisAngle(up, -side * (0.1 + 0.45 * r())), new THREE.Vector3(s, s, s));
    mesh.setMatrixAt(i, m);
    const hat = 1 + Math.floor(r() * 3), k = i + (side === 1 ? 3 : 0);
    c.set(COATS[k % COATS.length]).toArray(coat, i * 3);
    c.set(SKINS[(k * 5 + 1) % SKINS.length]).toArray(skin, i * 3);
    c.set(hat === 1 ? HAIRS[i % HAIRS.length] : HATS[(k * 3) % HATS.length]).toArray(hair, i * 3);
    const w = r();
    vary.set([r() * 6.28, hat, w < 0.28 ? 1 : 0, w > 0.62 ? 1 : 0], i * 4);
  }
  g.setAttribute('iCoat', new THREE.InstancedBufferAttribute(coat, 3));
  g.setAttribute('iSkin', new THREE.InstancedBufferAttribute(skin, 3));
  g.setAttribute('iHair', new THREE.InstancedBufferAttribute(hair, 3));
  g.setAttribute('iVar', new THREE.InstancedBufferAttribute(vary, 4));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
};
