import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PIECES, type PieceKind } from '../../sim/types.ts';
import { bar, merge, tint } from './util.ts';

const RED = '#e33a28', NAVY = '#14235f', COBALT = '#1d3fb4', PORCELAIN = '#f7f4ea';
const JIB_Y = 7.3, PEAK_Y = 9.4, SLING = 1.15;

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string): THREE.BufferGeometry =>
  tint(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.18).translate(x, y, z), c, 0, 0);

/** Small stand-ins, hanging with their top at y = 0. */
const standIn = (kind: PieceKind): THREE.BufferGeometry => {
  switch (kind) {
    case 'slab': return merge([box(2.4, 0.42, 1.7, 0, -0.21, 0, PORCELAIN), box(2.2, 0.09, 1.74, 0, -0.27, 0, COBALT)]);
    case 'arch': {
      const s = new THREE.Shape([[-0.98, 0], [0.98, 0], [0.76, -1.15], [-0.76, -1.15]].map(([x, y]) => new THREE.Vector2(x, y)));
      return merge([
        tint(new THREE.ExtrudeGeometry(s, { depth: 1.4, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }).translate(0, -0.06, -0.7), PORCELAIN, 0, 0),
        box(1.25, 0.09, 0.06, 0, -0.98, 0.78, COBALT),
      ]);
    }
    case 'post': return merge([
      tint(new THREE.CylinderGeometry(0.2, 0.2, 1.9, 16).translate(0, -0.95, 0), PORCELAIN, 0, 0),
      ...[0.08, 1.82].map((y) => tint(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 16).translate(0, -y, 0), PORCELAIN, 0, 0)),
      ...[0.6, 1.3].map((y) => tint(new THREE.CylinderGeometry(0.212, 0.212, 0.09, 16).translate(0, -y, 0), COBALT, 0, 0)),
    ]);
    case 'cable': return merge([0, 1, 2].map((i) => tint(new THREE.TorusGeometry(0.62 - i * 0.05, 0.085, 8, 24).rotateX(0.12 * i).translate(0, -0.7, (i - 1) * 0.15), i === 1 ? PORCELAIN : COBALT, 0, 0)));
    case 'brace': return merge([
      tint(bar(v(-0.85, -0.1, 0), v(0.85, -1.4, 0), 0.085), COBALT, 0, 0), tint(bar(v(0.85, -0.1, 0.12), v(-0.85, -1.4, 0.12), 0.085), COBALT, 0, 0),
      ...[[-0.85, -0.1], [0.85, -0.1], [-0.85, -1.4], [0.85, -1.4]].map(([x, y]) => tint(new THREE.SphereGeometry(0.15, 10, 8).translate(x, y, 0.06), PORCELAIN, 0, 0)),
    ]);
    case 'spring': {
      const pts = Array.from({ length: 70 }, (_, i) => v(Math.cos(i * 0.36) * 0.4, -0.2 - (i / 69) * 0.9, Math.sin(i * 0.36) * 0.4));
      return merge([
        tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 140, 0.075, 6), COBALT, 0, 0),
        box(1.2, 0.18, 1.2, 0, -0.09, 0, PORCELAIN), box(1.2, 0.18, 1.2, 0, -1.2, 0, PORCELAIN),
      ]);
    }
  }
};

export interface Crane {
  object: THREE.Group;
  aim(at: THREE.Vector3 | null, carrying: PieceKind | null): void;
  update(dt: number, time: number, wind: number, bank: THREE.Vector3): void;
}

/**
 * The jib telescopes: a fixed one long enough for the far bank would cut across the sky over the whole
 * picture even while the crane works at its own feet.
 */
export const buildCrane = (base: THREE.Vector3, half: number, clay: THREE.Material): Crane => {
  const object = new THREE.Group();
  object.position.copy(base);
  const mesh = (g: THREE.BufferGeometry, parent: THREE.Object3D): THREE.Mesh => {
    const m = new THREE.Mesh(g, clay);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  mesh(merge([
    tint(new THREE.CylinderGeometry(0.36, 0.42, JIB_Y - 0.2, 18).translate(0, (JIB_Y - 0.2) / 2, 0), RED, 0, 0),
    tint(new THREE.CylinderGeometry(0.85, 1.0, 0.45, 20).translate(0, 0.22, 0), NAVY, 0, 0),
  ]), object);

  const turret = new THREE.Group();
  object.add(turret);
  const tail = 3.7;
  mesh(merge([
    tint(new THREE.CapsuleGeometry(0.36, PEAK_Y - JIB_Y, 5, 16).translate(0, (PEAK_Y + JIB_Y) / 2 - 0.25, 0), RED, 0, 0),
    tint(bar(v(0.2, JIB_Y, 0), v(-tail, JIB_Y, 0), 0.27, 16), RED, 0, 0),
    tint(new THREE.SphereGeometry(0.27, 14, 10).translate(-tail, JIB_Y, 0), RED, 0, 0),
    tint(bar(v(0, PEAK_Y, 0), v(-tail + 0.2, JIB_Y + 0.2, 0), 0.05), NAVY, 0, 0),
    box(1.75, 1.35, 1.3, -tail + 0.55, JIB_Y - 0.95, 0, COBALT),
  ]), turret);
  const jib = mesh(tint(new THREE.CylinderGeometry(0.25, 0.29, 1, 16).rotateZ(-Math.PI / 2).translate(0.5, 0, 0), RED, 0, 0), turret);
  jib.position.y = JIB_Y;
  const nose = mesh(tint(new THREE.SphereGeometry(0.29, 14, 10), RED, 0, 0), turret);
  const stay = mesh(tint(new THREE.CylinderGeometry(0.05, 0.05, 1, 6).translate(0, 0.5, 0), NAVY, 0, 0), turret);
  stay.position.y = PEAK_Y;

  const trolley = mesh(merge([box(0.72, 0.3, 0.66, 0, -0.32, 0, NAVY)]), turret);
  const swing = new THREE.Group();
  turret.add(swing);
  const rope = mesh(tint(new THREE.CylinderGeometry(0.045, 0.045, 1, 6).translate(0, -0.5, 0), NAVY, 0, 0), swing);
  const hook = new THREE.Group();
  swing.add(hook);
  mesh(merge([
    tint(new THREE.SphereGeometry(0.2, 12, 10), '#f6b21b', 0, 0),
    tint(new THREE.TorusGeometry(0.2, 0.055, 6, 14, Math.PI * 1.45).rotateZ(Math.PI * 0.85).translate(0, -0.36, 0), NAVY, 0, 0),
  ]), hook);
  const sling = mesh(merge([-1, 1].flatMap((x) => [-1, 1].map((z) => tint(bar(v(0, -0.1, 0), v(x * 0.7, -SLING, z * 0.45), 0.035, 5), NAVY, 0, 0)))), hook);
  const loads = new Map<PieceKind, THREE.Mesh>();
  for (const k of PIECES) {
    const m = mesh(standIn(k), hook);
    m.position.y = -SLING + 0.02;
    m.visible = false;
    loads.set(k, m);
  }
  sling.visible = false;

  const parked = v(half + 1.2, 3.6, -9.5), goal = parked.clone(), local = v(0, 0, 0), d = v(0, 0, 0), up = v(0, 1, 0);
  let yaw = Math.PI, reach = 8, drop = 4, lean = 0, first = true, aimed = false;
  return {
    object,
    aim(at, carrying) {
      aimed = at !== null;
      if (at) goal.copy(at);
      sling.visible = carrying !== null;
      loads.forEach((m, k) => { m.visible = k === carrying; });
    },
    update(dt, time, wind, bank) {
      local.copy(aimed ? goal : parked).sub(base);
      // while aimed the hook stays over its world point even if the bank has moved
      if (aimed) local.sub(bank);
      let want = Math.atan2(-local.z, local.x);
      if (want < -Math.PI / 2) want += Math.PI * 2; // take the way round over the gorge, never through the town
      const r = Math.max(2, Math.hypot(local.x, local.z)), h = Math.max(0.7, JIB_Y - 0.4 - local.y);
      const k = first ? 1 : 1 - Math.exp(-dt * 5.5);
      first = false;
      const before = yaw;
      yaw += (want - yaw) * k; reach += (r - reach) * k; drop += (h - drop) * k;
      lean += ((yaw - before) * 4 - lean) * Math.min(1, dt * 4);
      turret.rotation.y = yaw;
      jib.scale.x = Math.max(9, reach + 1);
      nose.position.set(jib.scale.x, JIB_Y, 0);
      d.set(jib.scale.x * 0.93, JIB_Y + 0.22 - PEAK_Y, 0);
      stay.scale.y = d.length();
      stay.quaternion.setFromUnitVectors(up, d.normalize());
      trolley.position.set(reach, JIB_Y, 0);
      swing.position.set(reach, JIB_Y - 0.4, 0);
      swing.rotation.x = Math.max(-0.2, Math.min(0.2, lean)) + Math.sin(time * 1.3) * 0.012;
      swing.rotation.z = wind * (0.05 + 0.03 * Math.sin(time * 2.1)) * Math.cos(yaw);
      rope.scale.y = drop;
      hook.position.y = -drop;
      hook.rotation.y = -yaw; // loads stay square to the bridge
    },
  };
};
