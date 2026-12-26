/** ?view=boat|boat2|basket|basket2|band|bandclose|cart|cheese|goat|pusher|props|game & mood=, t=, q=low, dusk=1, live=1 */
import * as THREE from 'three';
import { createCast } from '../src/render/cast.ts';
import type { ArchitectMood } from '../src/contracts.ts';

const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'game', mood = (q.get('mood') ?? 'idle') as ArchitectMood, at = Number(q.get('t') ?? 1.4), dusk = q.has('dusk');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(dusk ? 0x4a3a8a : 0xb5dfdc);
scene.add(new THREE.HemisphereLight(dusk ? 0x8a7ae0 : 0xeaf6ff, dusk ? 0x40305a : 0x9fc7b4, dusk ? 1 : 2.3));
const sun = new THREE.DirectionalLight(dusk ? 0xffa070 : 0xfff0d8, dusk ? 1 : 3);
sun.position.set(-12, 18, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const S = view === 'game' ? 16 : 5;
Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 70 });
sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
const look = (p: number[], t: number[], fov = 30): void => { cam.fov = fov; cam.position.set(p[0]!, p[1]!, p[2]!); cam.lookAt(t[0]!, t[1]!, t[2]!); cam.updateProjectionMatrix(); sun.target.position.set(t[0]!, t[1]!, t[2]!); sun.position.set(t[0]! - 12, t[1]! + 18, t[2]! + 16); };
const slab = (y: number, color: number, w = 60, d = 60, x = 0, z = 0): void => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
  m.position.set(x, y - 0.15, z); m.receiveShadow = true; m.castShadow = true; scene.add(m);
};
const cast = createCast(q.get('q') === 'low' ? 'low' : 'high');
const ticks: ((dt: number, t: number) => void)[] = [];

if (view.startsWith('boat') || view.startsWith('basket')) {
  const v = view.endsWith('2') ? 1 : 0;
  const a = cast.architect(v, view.startsWith('basket'));
  scene.add(a.root);
  if (view.startsWith('boat')) slab(0, 0x1746b8);
  const tip = mood === 'hold' || q.has('tip') ? new THREE.Vector3(Number(q.get('x') ?? 0.6), Number(q.get('y') ?? 6), 0) : null;
  ticks.push((dt, t) => a.pose(mood, tip, dt, t));
  if (tip) look([0, 7, 16], [0, 2.6, 0], 33); else look([0, 4.6, 9.5], [0.1, 1.15, 0], 26);
  if (q.has('face')) look([0.5, 2.6, 5], [-0.4, 1.6, 0], 30);
  if (q.has('back')) look([-3, 3, -7], [0, 1.2, 0], 26);
} else if (view.startsWith('band')) {
  const close = view === 'bandclose', from = Number(q.get('from') ?? 0);
  const n = close ? 4 : 7;
  slab(0, 0xf7f4ea, 14, 2.7);
  for (let i = 0; i < n; i++) {
    const w = cast.bandMember(i + from);
    w.root.position.x = ((n - 1) / 2 - i) * 1.25;
    scene.add(w.root);
    ticks.push((_, t) => w.step(t * 1.8 + (q.has('spread') ? i * 0.5 : 0), Number(q.get('lift') ?? 1)));
  }
  if (close) look(q.has('front') ? [6, 1.8, 4.5] : [0.6, 1.5, 7.5], [0, 0.85, 0], q.has('front') ? 30 : 26); else look([0, 2.2, 14], [0, 0.9, 0], 26);
} else if (['cart', 'cheese', 'goat', 'pusher'].includes(view)) {
  const c = cast.cart();
  slab(0, 0xf7f4ea, 14, 2.7);
  scene.add(c.root);
  ticks.push((_, t) => c.roll(t * 1.1, !q.has('stop'), t));
  if (view === 'cart') look([0.5, 2.6, 15.5], [0.6, 1.55, 0], 26);
  if (view === 'cheese') look([-2.5, 2.8, 8], [0, 1.6, 0], 28);
  if (view === 'goat') look([5.4, 2, 6], [3.7, 1.15, 0], 28);
  if (view === 'pusher') look([-1, 1.6, 5.5], [-2.3, 1, 0], 28);
} else if (view === 'props') {
  slab(0, dusk ? 0x24308a : 0x1746b8);
  const l = cast.log(); l.position.set(-2.2, 0, 0); l.rotation.y = 0.25;
  const r = cast.riverLantern(); r.position.set(1.3, 0, 0.6);
  const d = cast.deckLamp(); d.position.set(2.6, 0, 0);
  const n1 = cast.note(true), n2 = cast.note(false); n1.position.set(3.6, 1.2, 0); n2.position.set(4.5, 1.4, 0);
  scene.add(l, r, d, n1, n2);
  look([0.6, 4, 11], [0.6, 0.7, 0], 30);
} else {
  slab(0.15, 0xf7f4ea, 24, 2.7);
  slab(-10.5, 0x1746b8, 26, 60);
  slab(-4, 0x6fbfa0, 4, 12, -14); slab(-4, 0x6fbfa0, 4, 12, 14);
  const c = cast.cart(); c.root.position.set(-4, 0.15, 0); scene.add(c.root);
  ticks.push((_, t) => c.roll(t, true, t));
  for (let i = 0; i < 5; i++) { const w = cast.bandMember(i); w.root.position.set(9 - i * 1.5, 0.15, 0); scene.add(w.root); ticks.push((_, t) => w.step(t * 1.8, 1)); }
  const a = cast.architect(0, false); a.root.position.set(-0.5, -10.5, 4); scene.add(a.root);
  const tip = new THREE.Vector3(0, -0.4, 1);
  ticks.push((dt, t) => a.pose('hold', tip, dt, t));
  const b = cast.architect(1, false); b.root.position.set(6, -10.5, 4); scene.add(b.root);
  ticks.push((dt, t) => b.pose('shout', null, dt, t));
  const l = cast.log(); l.position.set(-7, -10.5, 2); scene.add(l);
  for (let i = 0; i < 4; i++) { const n = cast.note(i % 2 === 0); n.position.set(3 + i * 1.6, 3 + (i % 2) * 0.6, 0); scene.add(n); }
  look([0, 1, 27], [0, -3.5, 0], 45);
}

// settle blends without drawing, then draw one frame (or keep running with ?live)
let t = at - 1.5;
for (; t < at; t += 1 / 60) for (const f of ticks) f(1 / 60, t);
renderer.render(scene, cam);
let meshes = 0;
scene.traverse((o) => { if (o instanceof THREE.Mesh) meshes++; });
document.title = `ready calls=${renderer.info.render.calls} tris=${renderer.info.render.triangles} meshes=${meshes}`;
if (q.has('live')) { let last = performance.now(); renderer.setAnimationLoop((now) => { const dt = (now - last) / 1000; last = now; t += dt; for (const f of ticks) f(dt, t); renderer.render(scene, cam); }); }
