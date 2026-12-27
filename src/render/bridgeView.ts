import * as THREE from 'three';
import type { Model } from '../sim/bridge.ts';
import * as P from '../sim/params.ts';
import { anchorAt, roadOf } from '../sim/site.ts';
import { idOf, kindOf, lengthOf, ptKey, type Design, type Level, type Piece, type PieceId, type PieceKind, type Pt } from '../sim/types.ts';
import { ball, box, COBALT, join, paint, porcelain, rod, turned, WHITE, type Porcelain } from './porcelain.ts';

/** Bending is drawn far larger than it is, so people can see why something failed. The forces stay honest. */
export const SHOW = { x: 12, y: 15, z: 12, max: 1.15 };
const soft = (d: number, k: number) => { const v = d * k; return v / Math.pow(1 + Math.pow(Math.abs(v) / SHOW.max, 3), 1 / 3); };
export const shown = (d: readonly number[], out: THREE.Vector3) => out.set(soft(d[0], SHOW.x), soft(d[1], SHOW.y), soft(d[2], SHOW.z));

export interface Drawn { id: PieceId; piece: Piece; group: THREE.Group; mesh: THREE.Mesh; skin: Porcelain; length: number; key: string }
interface Joint { at: Pt; mesh: THREE.Mesh; big: boolean; /** drawn displacement */ du: THREE.Vector3; roll: number; ids: PieceId[] }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DECK_TOP = 0.16, ARCH_H = 1.0;
export const slabTop = DECK_TOP;

export class BridgeView {
  readonly root = new THREE.Group();
  readonly drawn = new Map<PieceId, Drawn>();
  private readonly geos = new Map<string, THREE.BufferGeometry>();
  private readonly joints = new Map<string, Joint>();
  private readonly pin: THREE.BufferGeometry;
  private readonly drum: THREE.BufferGeometry;
  private readonly plain: THREE.MeshPhysicalMaterial;
  private road: Piece[] = [];
  /** the right cliff as drawn */
  readonly cliff = V();

  constructor(readonly level: Level, private readonly env: THREE.Texture | null) {
    this.plain = porcelain(env, 0.3).material;
    this.pin = join([1.18, -1.18].flatMap((z) => [ball(0.17, COBALT, 0, 0, z)]));
    const drum = turned([[0, -1.2], [0.44, -1.2], [0.52, -1.12], [0.52, 1.12], [0.44, 1.2], [0, 1.2]], WHITE, 0, 0, 0, 22), face = [1.19, -1.19].map((z) => turned([[0, z - 0.03], [0.2, z - 0.03], [0.2, z + 0.03], [0, z + 0.03]], COBALT, 0, 0, 0, 16));
    this.drum = join([drum, ...face]); this.drum.rotateX(Math.PI / 2);
  }

  // ---------- shapes ----------
  /** Local geometry: x runs from the first end to the second, origin at the middle. */
  private geometry(p: Piece): { key: string; geo: THREE.BufferGeometry; length: number } {
    const L = lengthOf(p), thick = !!p.thick, a = p.kind === 'spring' ? anchorAt(this.level, p.a) : undefined;
    const key = a ? `spring|${a.road ? 'road' : a.side === 'bed' || a.side === 'rock' || Math.abs(a.at[0]) > this.level.span / 2 ? 'up' : 'face'}|${a.side}` : `${p.kind}|${L.toFixed(3)}|${thick}`;
    let geo = this.geos.get(key);
    if (!geo) { geo = a ? this.spring(key.split('|')[1], a.side === 'R' ? 1 : -1) : this.make(p.kind, L, thick); this.geos.set(key, geo); }
    return { key, geo, length: L };
  }
  private make(k: PieceKind, L: number, thick: boolean): THREE.BufferGeometry {
    const W = P.HALF_W;
    if (k === 'slab') {
      const h = thick ? 0.52 : 0.34, w = L - 0.07, parts = [box(w, h, 2 * W + 0.1, 0.06, WHITE, 0, DECK_TOP - h / 2)], posts = Math.max(1, Math.round(L / 1.6));
      for (const z of [1, -1]) {
        parts.push(box(w - 0.12, 0.085, 0.05, 0.02, COBALT, 0, DECK_TOP - h * 0.62, z * (W + 0.05)));
        for (let i = 0; i < posts; i++) {
          const x = ((i + 0.5) / posts - 0.5) * L;
          parts.push(turned([[0, 0], [0.09, 0], [0.075, 0.1], [0.065, 0.72], [0, 0.72]], WHITE, x, DECK_TOP, z * (W - 0.14), 10), ball(0.125, COBALT, x, DECK_TOP + 0.8, z * (W - 0.14)));
        }
      }
      return join(parts);
    }
    if (k === 'arch') {
      const h = thick ? ARCH_H * 1.32 : ARCH_H, w = Math.max(0.3, L - 0.5), line = Math.max(0.15, w - 0.4);
      return join([box(w, h, 2.3, 0.07, WHITE), ...[1, -1].map((z) => box(line, 0.1, 0.05, 0.02, COBALT, 0, -h * 0.32, z * 1.155))]);
    }
    if (k === 'post') {
      const r = thick ? 0.24 : 0.17, len = Math.max(0.3, L - 0.24), parts: THREE.BufferGeometry[] = [];
      for (const z of [0.92, -0.92]) {
        parts.push(turned([[0, 0], [r * 1.7, 0], [r * 1.7, 0.1], [r, 0.2], [r * 0.94, len - 0.2], [r * 1.6, len - 0.08], [r * 1.6, len], [0, len]], WHITE, 0, 0.12, z, 14));
        for (const t of len > 2.4 ? [0.33, 0.66] : [0.5]) parts.push(turned([[r * 1.06, -0.045], [r * 1.06, 0.045]], COBALT, 0, 0.12 + len * t, z, 14));
      }
      const g = join(parts); g.translate(0, -L / 2, 0); g.rotateZ(-Math.PI / 2); return g;
    }
    const e = L / 2, r = (k === 'cable' ? 0.05 : 0.068) * (thick ? 1.55 : 1), z = W - 0.15, parts: THREE.BufferGeometry[] = [];
    for (const s of [z, -z]) parts.push(rod(V(-e, 0, s), V(e, 0, s), r, COBALT));
    if (k === 'brace') { parts.push(rod(V(-e, 0, z), V(e, 0, -z), r * 0.8, COBALT), rod(V(-e, 0, -z), V(e, 0, z), r * 0.8, COBALT)); for (const s of [z, -z]) for (const x of [-e + 0.3, e - 0.3]) parts.push(ball(r * 1.9, WHITE, x, 0, s)); }
    else for (const s of [z, -z]) for (const x of [-e + 0.25, e - 0.25]) parts.push(ball(r * 2, WHITE, x, 0, s));
    return join(parts);
  }
  private spring(how: string, sgn: number): THREE.BufferGeometry {
    const R = how === 'road' ? 0.24 : 0.5, len = 0.85;
    const coil = (z: number) => {
      const pts = Array.from({ length: 61 }, (_, t) => V((t / 60 - 0.5) * len, Math.cos((t / 60) * 8 * Math.PI) * R, Math.sin((t / 60) * 8 * Math.PI) * R));
      const g = join([paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.07, 7), COBALT), box(0.12, R * 2.6, R * 2.4, 0.04, WHITE, -len / 2), box(0.12, R * 2.6, R * 2.4, 0.04, WHITE, len / 2)]);
      g.translate(0, 0, z); return g;
    };
    const g = join([coil(0.7), coil(-0.7)]);
    if (how === 'road') { g.rotateZ(Math.PI / 2); g.translate(sgn * -0.45, -0.62, 0); return join([g, box(1.3, 0.2, 2.3, 0.05, WHITE, sgn * -0.1, -1.1)]); }
    if (how === 'up') { g.rotateZ(Math.PI / 2); g.translate(0, 0.35, 0); } else g.translate(sgn * -0.3, 0, 0);
    return g;
  }
  private rough(id: PieceId): number { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997; return h / 997; }

  // ---------- building ----------
  /** Returns the pieces that are new. */
  setDesign(d: Design): PieceId[] {
    const added: PieceId[] = [], want = new Map(d.pieces.map((p) => [idOf(p), p]));
    for (const [id, v] of this.drawn) {
      const p = want.get(id);
      if (p && this.geometry(p).key === v.key) { v.piece = p; continue; }
      this.root.remove(v.group); v.skin.material.dispose(); this.drawn.delete(id);
    }
    for (const [id, piece] of want) {
      if (this.drawn.has(id)) continue;
      const skin = porcelain(this.env, this.rough(id)), { geo, length, key } = this.geometry(piece), mesh = new THREE.Mesh(geo, skin.material), group = new THREE.Group();
      mesh.castShadow = mesh.receiveShadow = true; mesh.userData.id = id; group.add(mesh); this.root.add(group);
      this.drawn.set(id, { id, piece, group, mesh, skin, length, key }); added.push(id);
    }
    const seen = new Map<string, { at: Pt; ids: PieceId[]; big: boolean }>();
    for (const [id, p] of want) for (const at of p.kind === 'spring' ? [p.a] : [p.a, p.b]) {
      const k = ptKey(at), j = seen.get(k) ?? { at, ids: [], big: false };
      if (p.kind !== 'spring') j.ids.push(id);
      j.big ||= p.kind === 'arch'; seen.set(k, j);
    }
    for (const [k, j] of this.joints) if (seen.get(k)?.big !== j.big) { this.root.remove(j.mesh); this.joints.delete(k); }
    for (const [k, s] of seen) {
      const old = this.joints.get(k);
      if (old) { old.ids = s.ids; continue; }
      const mesh = new THREE.Mesh(s.big ? this.drum : this.pin, this.plain); mesh.castShadow = true; mesh.position.set(s.at[0], s.at[1], 0);
      this.root.add(mesh); this.joints.set(k, { at: s.at, mesh, big: s.big, du: V(), roll: 0, ids: s.ids });
    }
    this.road = roadOf(this.level, d) ?? [];
    return added;
  }
  /** Hand a broken piece over so it can fall on its own. */
  release(id: PieceId): Drawn | null {
    const v = this.drawn.get(id);
    if (!v) return null;
    this.drawn.delete(id);
    for (const j of this.joints.values()) if (j.ids.includes(id)) { j.ids = j.ids.filter((x) => x !== id); if (!j.ids.length) j.mesh.visible = false; }
    return v;
  }

  // ---------- each frame ----------
  private readonly a = V(); private readonly b = V(); private readonly dir = V(); private readonly X = V(1);
  private readonly q = new THREE.Quaternion();
  private place(p: Pt, out: THREE.Vector3): THREE.Vector3 { out.set(p[0], p[1], 0); const j = this.joints.get(ptKey(p)); return j ? out.add(j.du) : out; }

  /** Follow the running simulation, or settle back to rest when there is none. */
  update(m: Model | null, cliff: readonly number[], time: number, dt: number): void {
    shown(cliff, this.cliff);
    for (const [k, j] of this.joints) {
      const node = m?.nodeAt.get(k);
      if (m && node !== undefined) { const e = m.frame.eq[node], u = m.frame.u; shown([u[e], u[e + 1], u[e + 2]], j.du); j.roll = u[e + 3] * 8; }
      else { j.du.multiplyScalar(Math.exp(-dt * 6)); j.roll *= 0.9; }
      j.mesh.position.set(j.at[0], j.at[1], 0).add(j.du);
    }
    for (const v of this.drawn.values()) {
      const p = v.piece, a = this.place(p.a, this.a), b = this.place(p.b, this.b);
      if (p.kind === 'spring') v.group.position.copy(a);
      else {
        v.group.position.addVectors(a, b).multiplyScalar(0.5);
        v.group.quaternion.setFromUnitVectors(this.X, this.dir.subVectors(b, a).normalize());
      }
      if (p.kind === 'slab') { const r = (this.joints.get(ptKey(p.a))!.roll + this.joints.get(ptKey(p.b))!.roll) / 2; v.group.quaternion.multiply(this.q.setFromAxisAngle(this.X, Math.max(-0.5, Math.min(0.5, r)))); }
      const s = m?.byId.get(v.id);
      if (s) {
        v.skin.strain.value = s.crackle;
        v.skin.warn.value = s.crackle > 0.84 ? (0.5 + 0.5 * Math.sin(time * 14)) * Math.min(1, (s.crackle - 0.84) / 0.1) : 0;
      }
    }
  }
  /** Show a set of strains on a bridge that is standing still. */
  setStrain(u: Map<PieceId, number> | null): void {
    for (const v of this.drawn.values()) { const x = u?.get(v.id) ?? 0; v.skin.strain.value = Math.min(1, x * 0.86); v.skin.warn.value = x >= 1 ? 0.8 : 0; }
  }
  /** Drawn road height, sideways push and slope at x. */
  deckAt(x: number, out: { y: number; z: number; tilt: number }): void {
    const { road, level: l } = this, h = l.span / 2, p = road.find((q) => x >= q.a[0] && x <= q.b[0]);
    if (!p) { out.y = l.banks[x < 0 ? 0 : 1] + (Math.abs(x) > h ? 0.12 : DECK_TOP); out.z = 0; out.tilt = 0; return; }
    const a = this.place(p.a, this.a), b = this.place(p.b, this.b), t = (x - p.a[0]) / (p.b[0] - p.a[0]);
    out.y = DECK_TOP + a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t; out.tilt = Math.atan2(b.y - a.y, b.x - a.x);
  }
  /** Underside of the piece the pole touches at x. */
  underAt(id: PieceId, x: number, out: THREE.Vector3): THREE.Vector3 {
    const p = this.drawn.get(id)?.piece;
    if (!p) return out.set(x, 0, 0);
    const a = this.place(p.a, this.a), b = this.place(p.b, this.b), t = Math.max(0, Math.min(1, (x - p.a[0]) / Math.max(0.1, p.b[0] - p.a[0])));
    out.copy(a).lerp(b, t);
    out.y -= (kindOf(id) === 'arch' ? ARCH_H / 2 : 0.2) / Math.max(0.4, Math.cos(Math.atan2(b.y - a.y, b.x - a.x)));
    return out;
  }
  dispose(): void {
    for (const g of [...this.geos.values(), this.pin, this.drum]) g.dispose();
    for (const v of this.drawn.values()) v.skin.material.dispose();
    this.plain.dispose();
  }
}
