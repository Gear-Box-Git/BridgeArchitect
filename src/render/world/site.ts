import * as THREE from 'three';
import { BED_Y, WATER_Y } from '../../sim/params.ts';
import type { Level } from '../../sim/types.ts';
import type { Look } from './look.ts';
import { bar, merge, rng, tint } from './util.ts';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The rock stack in the gap: rounded slabs piled up, a little askew, with a flat top the bridge can stand on. */
export function buildStack(l: Level, look: Look): THREE.BufferGeometry | null {
  const s = l.stack; if (!s) return null;
  const r = rng(77), parts: THREE.BufferGeometry[] = [], bottom = l.hasRiver ? BED_Y : BED_Y - 14, n = Math.round((s.top - bottom) / 1.7), h = (s.top - bottom) / n;
  for (let i = 0; i < n; i++) {
    const wide = s.half + 0.12 + (i ? 0.18 + 0.12 * i + r() * 0.3 : 0), g = new THREE.CylinderGeometry(wide * 0.97, wide, h + 0.02, 11, 1).rotateY(r() * 3).scale(1, 1, 0.95);
    parts.push(tint(g.translate(s.x + (i ? (r() - 0.5) * 0.3 : 0), s.top - h * (i + 0.5), 0), look.left[i % look.left.length], 0, i ? 0.4 : 2));
  }
  return merge(parts);
}
/** A line of flags from bank to bank, just above everyone's heads. */
export function buildFlags(l: Level): THREE.BufferGeometry | null {
  const z = l.zones.find((q) => q.kind === 'flags'); if (!z) return null;
  const h = l.span / 2 + 3, parts: THREE.BufferGeometry[] = [], y = (x: number) => 3.1 + 1.7 * (x / h) ** 2, colours = ['#e33a28', '#f7f4ea', '#1d3fb4', '#f6b21b'];
  for (const s of [-1, 1]) parts.push(tint(new THREE.CylinderGeometry(0.11, 0.16, 5.1, 10).translate(s * h, 2.5, -1.7), '#c4773a', 0, 0), tint(new THREE.SphereGeometry(0.22, 10, 8).translate(s * h, 5.1, -1.7), '#f6b21b', 0, 0));
  const N = 34;
  for (let i = 0; i < N; i++) {
    const a = (i / N * 2 - 1) * h, b = ((i + 1) / N * 2 - 1) * h, m = (a + b) / 2;
    parts.push(tint(bar(v(a, y(a), -1.7), v(b, y(b), -1.7), 0.035, 5), '#14235f', 0, 0));
    const g = new THREE.CylinderGeometry(0.36, 0.02, 0.62, 3, 1).scale(1, 1, 0.14).translate(m, y(m) - 0.36, -1.7);
    parts.push(tint(g, colours[i % 4], 0, 0));
  }
  return merge(parts);
}
/** A tall ship waiting in the channel, its mast just under the line the client drew. Origin at the waterline. */
export function buildShip(l: Level): THREE.Group | null {
  const z = l.zones.find((q) => q.kind === 'boats'); if (!z) return null;
  const top = z.y1 - WATER_Y - 0.7, parts: THREE.BufferGeometry[] = [];
  const hull = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.7, 1.15, 4.2).translate(0, 1.05, 0);
  parts.push(tint(hull, '#e2603a', 0, 0), tint(new THREE.CylinderGeometry(1, 1, 0.16, 24).scale(1.76, 1, 4.3).translate(0, 1.08, 0), '#f3e3ac', 0, 0));
  parts.push(tint(new THREE.CylinderGeometry(0.1, 0.16, top - 1, 10).translate(0, 1 + (top - 1) / 2, 0), '#c4773a', 0, 0), tint(new THREE.SphereGeometry(0.2, 10, 8).translate(0, top, 0), '#f6b21b', 0, 0));
  for (const [y, w] of [[top * 0.42, 1.9], [top * 0.72, 1.45]]) {
    parts.push(tint(bar(v(-w, y + 1.15, 0.1), v(w, y + 1.15, 0.1), 0.08, 6), '#c4773a', 0, 0));
    parts.push(tint(new THREE.CylinderGeometry(1, 1, w * 1.86, 14, 1, true, -0.8, 1.6).rotateZ(Math.PI / 2).scale(1, 1.6, 0.6).translate(0, y, -0.35), '#f7f4ea', 0, 0));
  }
  const g = new THREE.Group(); g.userData.geometry = merge(parts); return g;
}
