/** Stand-alone look at the world: /preview/world.html?id=potters&dusk=1&cam=hero&bridge=1 ... ; drives itself unless &still=1 */
import * as THREE from 'three';
import type { PieceKind } from '../src/sim/types.ts';
import type { Quality } from '../src/contracts.ts';
import { LEVELS } from '../src/sim/levels.ts';
import { createWorld } from '../src/render/world.ts';

const q = new URLSearchParams(location.search), num = (k: string, d = 0): number => Number(q.get(k) ?? d);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = q.get('tone') === 'aces' ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
document.body.append(renderer.domElement);

const id = q.get('id') ?? 'potters';
const level = { ...LEVELS[0], ...(LEVELS.find((l) => l.id === id) ?? {}), id, hasRiver: id !== 'drop' };
if (q.has('bays')) level.bays = num('bays');
const scene = new THREE.Scene();
const world = createWorld(level, (q.get('quality') ?? 'high') as Quality);
scene.add(world.root);
const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 400);
if (q.get('cam') === 'hero') { cam.position.set(1.5, 6.5, 34); cam.lookAt(0, -3, 0); } else if (q.has('at')) {
  const [x, y, z, a, b, c] = q.get('at')!.split(',').map(Number);
  cam.position.set(x, y, z); cam.lookAt(a, b, c);
} else { cam.position.set(0, 1, 27); cam.lookAt(0, -3.5, 0); }

const half = (level.bays * level.bay) / 2;
if (q.get('bridge') !== '0') {
  // a plain stand-in for the real bridge, to judge where the cliffs meet it
  const white = new THREE.MeshStandardMaterial({ color: '#f7f4ea', roughness: 0.4 }), rise = q.get('arch') === 'tall' ? 7.4 : 4.6;
  const add = (g: THREE.BufferGeometry, x: number, y: number, r = 0): void => {
    const m = new THREE.Mesh(g, white); m.position.set(x, y, 0); m.rotation.z = r; m.castShadow = m.receiveShadow = true; scene.add(m);
  };
  const f = (x: number): number => -1.5 - rise * (x / half) ** 2;
  for (let i = 0; i < level.bays; i++) {
    const x0 = -half + i * level.bay, x1 = x0 + level.bay, dy = f(x1) - f(x0);
    add(new THREE.BoxGeometry(level.bay - 0.08, 0.3, 2.7), (x0 + x1) / 2, 0);
    add(new THREE.BoxGeometry(Math.hypot(level.bay, dy) - 0.1, 0.9, 2.2), (x0 + x1) / 2, (f(x0) + f(x1)) / 2, Math.atan2(dy, level.bay));
    if (i) add(new THREE.CylinderGeometry(0.18, 0.18, -f(x0)), x0, f(x0) / 2);
  }
}
const state = { dusk: num('dusk'), frost: num('frost'), wind: num('wind'), waterRise: num('rise'), cliff: [num('cx'), num('cy'), num('cz')] as [number, number, number], cheer: num('cheer'), rubble: num('rubble') };
if (q.has('aim')) { const [x, y, z] = q.get('aim')!.split(',').map(Number); world.aimCrane(new THREE.Vector3(x, y, z), (q.get('carry') as PieceKind | null) ?? null); }

let t = num('t', 20);
const step = (dt: number): void => { t += dt; world.update(dt, t, state); };
for (let i = 0; i < 90; i++) step(1 / 30);
declare global { interface Window { ready?: { calls: number; triangles: number; programs: number }; drop?: () => string } }
const draw = (): void => {
  renderer.render(scene, cam);
  window.ready = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length ?? 0 };
  const big: string[] = [];
  scene.traverse((o) => { if (o instanceof THREE.Mesh) { const g = o.geometry as THREE.BufferGeometry; const n = Math.round(((g.index?.count ?? g.getAttribute('position').count) / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1)); if (n > 4000) big.push(`${n}`); } });
  if (q.has('big')) console.warn(big.join(' '));
};
window.drop = () => { world.dispose(); renderer.render(scene, cam); return JSON.stringify(renderer.info.memory); };
if (q.has('still')) { draw(); } else renderer.setAnimationLoop(() => { step(1 / 60); draw(); });
