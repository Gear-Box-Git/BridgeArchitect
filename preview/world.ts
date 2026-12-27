/** Stand-alone look at the world: /preview/world.html?id=potters&dusk=1&cam=hero ... ; drives itself unless &still=1 */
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
const scene = new THREE.Scene();
const world = createWorld(level, (q.get('quality') ?? 'high') as Quality);
scene.add(world.root);
const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 400);
if (q.get('cam') === 'hero') { cam.position.set(1.5, 6.5, 34); cam.lookAt(0, -3, 0); } else if (q.has('at')) {
  const [x, y, z, a, b, c] = q.get('at')!.split(',').map(Number);
  cam.position.set(x, y, z); cam.lookAt(a, b, c);
} else { cam.position.set(0, 1, 27); cam.lookAt(0, -3.5, 0); }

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
