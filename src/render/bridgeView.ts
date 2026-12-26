import * as THREE from 'three';
import { archY, has, jointX, span } from '../sim/bridge.ts';
import type { Model } from '../sim/bridge.ts';
import * as P from '../sim/params.ts';
import type { Design, Level, Piece, SlotId } from '../sim/types.ts';
import { ball, box, COBALT, join, paint, porcelain, rod, turned, WHITE, type Porcelain } from './porcelain.ts';

/** Bending is drawn far larger than it is, so people can see why something failed. The forces stay honest. */
export const SHOW = { x: 18, y: 34, z: 15, max: 1.15 };
const soft = (d: number, k: number) => { const v = d * k; return v / Math.pow(1 + Math.pow(Math.abs(v) / SHOW.max, 3), 1 / 3); };
export const shown = (d: readonly number[], out: THREE.Vector3) => out.set(soft(d[0], SHOW.x), soft(d[1], SHOW.y), soft(d[2], SHOW.z));

export interface Drawn {
  slot: SlotId; piece: Piece; group: THREE.Group; mesh: THREE.Mesh; skin: Porcelain; length: number;
  ends: [Joint, Joint]; geometryKey: string;
}
export interface Joint { kind: 'deck' | 'arch' | 'bed' | 'mast' | 'water'; i: number }

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const DECK_TOP = 0.16, ARCH_H = 1.0, AMBER = new THREE.Color('#ffe9a0');
export const slabTop = DECK_TOP;

export class BridgeView {
  readonly root = new THREE.Group();
  readonly drawn = new Map<SlotId, Drawn>();
  readonly ghosts = new Map<SlotId, THREE.Mesh>();
  private readonly geos = new Map<string, THREE.BufferGeometry>();
  private readonly ghostMat = new THREE.MeshStandardMaterial({ color: AMBER, transparent: true, opacity: 0.42, roughness: 0.5, depthWrite: false, emissive: '#c8a02a', emissiveIntensity: 0.25 });
  private readonly hotMat = new THREE.MeshStandardMaterial({ color: '#f6b21b', transparent: true, opacity: 0.88, roughness: 0.4, emissive: '#f6b21b', emissiveIntensity: 0.35 });
  private readonly badMat = new THREE.MeshStandardMaterial({ color: '#e33a28', transparent: true, opacity: 0.6, roughness: 0.4 });
  private readonly masts: Record<'L' | 'R', THREE.Mesh>;
  readonly frame = new THREE.Group();
  private frameShape = '';
  private readonly wood = new THREE.MeshStandardMaterial({ color: '#c4773a', roughness: 0.75 });
  /** drawn displacement of each joint */
  private readonly du: Record<'deck' | 'arch' | 'water', THREE.Vector3[]>;
  private readonly roll: number[] = [];
  /** the right cliff as drawn */
  readonly cliff = V(0, 0);

  constructor(readonly level: Level, private readonly env: THREE.Texture | null) {
    const n = level.bays + 1, mk = () => Array.from({ length: n }, () => V(0, 0));
    this.du = { deck: mk(), arch: mk(), water: mk() };
    const m = porcelain(env, 0.3).material;
    const g = join([turned([[0, 0], [0.62, 0], [0.62, 0.25], [0.4, 0.4], [0.26, 0.9], [0.2, P.MAST_H - 0.3], [0.3, P.MAST_H - 0.2], [0.3, P.MAST_H], [0, P.MAST_H]], WHITE),
      turned([[0.27, 1.9], [0.27, 2.1]], COBALT), turned([[0.24, 5.4], [0.24, 5.6]], COBALT), ball(0.42, COBALT, 0, P.MAST_H + 0.35, 0)]);
    const mast = (x: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, 0.05, 0); o.castShadow = o.receiveShadow = true; o.visible = false; this.root.add(o); return o; };
    const h = span(level) / 2 + 2.4;
    this.masts = { L: mast(-h), R: mast(h) };
    this.root.add(this.frame);
  }

  // ---------- rest positions ----------
  private rest(j: Joint, d: Design): THREE.Vector3 {
    const x = jointX(this.level, j.i);
    switch (j.kind) {
      case 'deck': return V(x, 0);
      case 'arch': return V(x, archY(this.level, d.shape, j.i));
      case 'water': return V(x, P.WATER_Y);
      case 'bed': return V(x, P.BED_Y);
      case 'mast': return V((j.i ? 1 : -1) * (span(this.level) / 2 + 2.4), P.MAST_H);
    }
  }
  private endsOf(slot: SlotId, d: Design): [Joint, Joint] {
    const [k, a, s] = slot.split(':'), i = Number(a), n = this.level.bays;
    switch (k) {
      case 'slab': return [{ kind: 'deck', i }, { kind: 'deck', i: i + 1 }];
      case 'arch': return [{ kind: 'arch', i }, { kind: 'arch', i: i + 1 }];
      case 'post': return [{ kind: 'arch', i }, { kind: 'deck', i }];
      case 'pier': return [{ kind: 'bed', i }, { kind: has(d, `arch:${i - 1}`) || has(d, `arch:${i}`) || this.level.hasFrame && !has(d, slot) ? 'arch' : 'deck', i }];
      case 'cable': return [{ kind: 'mast', i: s === 'L' ? 0 : 1 }, { kind: 'deck', i }];
      case 'brace': return [{ kind: 'deck', i }, { kind: 'deck', i: i + 1 }];
      default: { const right = a.endsWith('R'), kind = a.startsWith('deck') ? 'deck' as const : 'arch' as const; return [{ kind, i: right ? n : 0 }, { kind, i: right ? n - 1 : 1 }]; }
    }
  }
  private panel(slot: SlotId, d: Design): boolean {
    const i = Number(slot.split(':')[1]);
    return has(d, `arch:${i}`) || (this.level.hasFrame && !has(d, slot));
  }

  /** Local geometry: x runs from the first end to the second, origin at the middle. */
  private geometry(slot: SlotId, d: Design, thick: boolean): { key: string; geo: THREE.BufferGeometry; length: number } {
    const [k, a] = slot.split(':'), i = Number(a), [e0, e1] = this.endsOf(slot, d);
    const p0 = this.rest(e0, d), p1 = this.rest(e1, d), L = p0.distanceTo(p1), lv = this.level;
    let key = `${k}|${L.toFixed(3)}|${thick}`;
    if (k === 'brace') key += `|${this.panel(slot, d)}|${d.shape}|${i}`;
    if (k === 'arch') key += `|${i}`;
    if (k === 'pier') key += `|${e1.kind}`;
    if (k === 'spring') key = `spring|${a}|${d.shape}`;
    let geo = this.geos.get(key);
    if (!geo) { geo = this.make(k, slot, d, L, thick, p0, p1); this.geos.set(key, geo); }
    void lv;
    return { key, geo, length: L };
  }
  private make(k: string, slot: SlotId, d: Design, L: number, thick: boolean, p0: THREE.Vector3, p1: THREE.Vector3): THREE.BufferGeometry {
    const W = P.HALF_W, i = Number(slot.split(':')[1]);
    switch (k) {
      case 'slab': {
        const h = thick ? 0.52 : 0.34, w = L - 0.07, parts = [box(w, h, 2 * W + 0.1, 0.06, WHITE, 0, DECK_TOP - h / 2)];
        for (const z of [1, -1]) {
          parts.push(box(w - 0.12, 0.085, 0.05, 0.02, COBALT, 0, DECK_TOP - h * 0.62, z * (W + 0.05)));
          parts.push(turned([[0, 0], [0.09, 0], [0.075, 0.1], [0.065, 0.72], [0, 0.72]], WHITE, z * 0.45, DECK_TOP, z * (W - 0.14), 10), ball(0.125, COBALT, z * 0.45, DECK_TOP + 0.8, z * (W - 0.14)));
        }
        return join(parts);
      }
      case 'arch': {
        const h = thick ? ARCH_H * 1.32 : ARCH_H, dep = 2.3, w = L - 0.1;
        const slope = (j: number) => (archY(this.level, d.shape, j + 1) - archY(this.level, d.shape, j)) / this.level.bay;
        const bend = Math.abs(Math.atan(slope(0)) - Math.atan(slope(1))) / 2;
        const g = join([box(w, h, dep, 0.07, WHITE), box(w - 0.5, 0.1, 0.05, 0.02, COBALT, 0, -h * 0.32, dep / 2 + 0.005), box(w - 0.5, 0.1, 0.05, 0.02, COBALT, 0, -h * 0.32, -dep / 2 - 0.005)]);
        // wedge the block so neighbours meet along the curve
        const pos = g.getAttribute('position');
        for (let q = 0; q < pos.count; q++) { const x = pos.getX(q); pos.setX(q, x * (1 + pos.getY(q) * Math.tan(bend) * 2 / w)); }
        void i;
        return g;
      }
      case 'post': {
        const r = thick ? 0.24 : 0.17, h = L - DECK_TOP + 0.05, y0 = 0.42, parts: THREE.BufferGeometry[] = [], len = Math.max(0.3, h - y0 - 0.12);
        for (const z of [0.92, -0.92]) {
          parts.push(turned([[0, 0], [r * 1.7, 0], [r * 1.7, 0.1], [r, 0.2], [r * 0.94, len - 0.2], [r * 1.6, len - 0.08], [r * 1.6, len], [0, len]], WHITE, 0, y0, z, 14));
          for (const t of len > 2.4 ? [0.33, 0.66] : [0.5]) parts.push(turned([[r * 1.06, -0.045], [r * 1.06, 0.045]], COBALT, 0, y0 + len * t, z, 14));
        }
        const g = join(parts); g.translate(0, -L / 2, 0); g.rotateZ(-Math.PI / 2); return g;
      }
      case 'pier': {
        const r = thick ? 0.72 : 0.56, h = L - 0.35, foot = P.WATER_Y - P.BED_Y;
        const g = join([turned([[0, 0], [r * 1.75, 0], [r * 1.75, foot + 0.28], [r * 1.6, foot + 0.42], [r * 1.02, foot + 0.85], [r, foot + 1.2], [r * 0.93, h - 1.0], [r * 1.35, h - 0.45], [r * 1.42, h - 0.2], [r * 1.42, h], [0, h]], WHITE, 0, 0, 0, 24),
          turned([[r * 1.0, -0.09], [r * 1.0, 0.09]], COBALT, 0, foot + (h - foot) * 0.52, 0, 24)]);
        g.translate(0, -L / 2, 0); g.rotateZ(-Math.PI / 2); return g;
      }
      case 'cable': {
        const parts = [W - 0.05, -W + 0.05].map((z) => rod(V(-L / 2, 0, z * 0.12), V(L / 2, 0.1, z), 0.045, COBALT));
        for (const z of [W - 0.05, -W + 0.05]) parts.push(ball(0.11, WHITE, L / 2 - 0.1, 0.1, z));
        return join(parts);
      }
      case 'brace': {
        const parts: THREE.BufferGeometry[] = [], b = this.level.bay / 2;
        if (this.panel(slot, d)) {
          const y0 = archY(this.level, d.shape, i) + 0.45, y1 = archY(this.level, d.shape, i + 1) + 0.45, top = -0.2;
          for (const z of [1.08, -1.08]) {
            parts.push(rod(V(-b, top, z), V(b, y1, z), 0.062, COBALT), rod(V(b, top, z), V(-b, y0, z), 0.062, COBALT));
            parts.push(ball(0.12, WHITE, -b, top, z), ball(0.12, WHITE, b, top, z), ball(0.12, WHITE, b, y1, z), ball(0.12, WHITE, -b, y0, z));
          }
        } else {
          for (const [z0, z1] of [[1, -1], [-1, 1]]) parts.push(rod(V(-b, -0.55, z0 * W), V(b, -0.55, z1 * W), 0.062, COBALT));
          for (const z of [W, -W]) { parts.push(rod(V(-b, -0.55, z), V(b, -0.55, z), 0.055, COBALT)); for (const x of [-b + 0.1, b - 0.1]) parts.push(rod(V(x, -0.55, z), V(x, -0.15, z), 0.05, WHITE)); }
        }
        return join(parts);
      }
      default: {
        const arch = slot.includes('arch'), right = slot.endsWith('R'), sgn = right ? 1 : -1;
        const R = arch ? 0.62 : 0.24, len = arch ? 0.95 : 0.8, pts: THREE.Vector3[] = [];
        const make = (z: number) => {
          pts.length = 0;
          for (let t = 0; t <= 60; t++) pts.push(V((t / 60 - 0.5) * len, Math.cos((t / 60) * 4 * 2 * Math.PI) * R, Math.sin((t / 60) * 4 * 2 * Math.PI) * R));
          const coil = paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...pts]), 90, 0.07, 7), COBALT);
          const g = join([coil, box(0.12, R * 2.6, R * 2.6, 0.04, WHITE, -len / 2), box(0.12, R * 2.6, R * 2.6, 0.04, WHITE, len / 2)]);
          g.translate(0, 0, z); return g;
        };
        const g = join(arch ? [make(0.7), make(-0.7)] : [make(0.85), make(-0.85)]);
        if (!arch) { g.rotateZ(Math.PI / 2); g.translate(sgn * -0.55, -0.62, 0); return join([g, box(1.5, 0.2, 2.3, 0.05, WHITE, sgn * -0.15, -1.1), box(0.9, 0.34, 1.9, 0.08, WHITE, sgn * 0.15, -1.34)]); }
        else { const dir = p0.clone().sub(p1).normalize(); g.rotateZ(Math.atan2(dir.y, dir.x)); g.translate(-dir.x * 0.1 * 0 + dir.x * 0.25, dir.y * 0.25, 0); }
        return g;
      }
    }
  }

  // ---------- building ----------
  private mesh(slot: SlotId, d: Design, mat: THREE.Material, thick: boolean): { mesh: THREE.Mesh; length: number; key: string } {
    const { geo, length, key } = this.geometry(slot, d, thick);
    const mesh = new THREE.Mesh(geo, mat);
    return { mesh, length, key };
  }
  private rough(slot: SlotId): number { let h = 0; for (const c of slot) h = (h * 31 + c.charCodeAt(0)) % 997; return h / 997; }

  setDesign(d: Design): SlotId[] {
    const added: SlotId[] = [];
    for (const [slot, v] of this.drawn) {
      const p = d.pieces.find((q) => q.slot === slot);
      if (p && this.geometry(slot, d, !!p.thick).key === v.geometryKey) { v.piece = p; v.group.visible = true; v.ends = this.endsOf(slot, d); continue; }
      this.root.remove(v.group); v.skin.material.dispose(); this.drawn.delete(slot);
      if (p) added.push(slot);
    }
    for (const p of d.pieces) {
      if (this.drawn.has(p.slot)) continue;
      const skin = porcelain(this.env, this.rough(p.slot)), { mesh, length, key } = this.mesh(p.slot, d, skin.material, !!p.thick);
      mesh.castShadow = mesh.receiveShadow = true; mesh.userData.slot = p.slot;
      const group = new THREE.Group(); group.add(mesh); this.root.add(group);
      this.drawn.set(p.slot, { slot: p.slot, piece: p, group, mesh, skin, length, ends: this.endsOf(p.slot, d), geometryKey: key });
      if (!added.includes(p.slot)) added.push(p.slot);
    }
    this.masts.L.visible = d.pieces.some((p) => p.slot.startsWith('cable') && p.slot.endsWith('L'));
    this.masts.R.visible = d.pieces.some((p) => p.slot.startsWith('cable') && p.slot.endsWith('R'));
    return added;
  }

  /** Hand a broken piece over so it can fall on its own. */
  release(slot: SlotId): Drawn | null {
    const v = this.drawn.get(slot);
    if (!v) return null;
    this.drawn.delete(slot);
    return v;
  }

  setGhosts(slots: SlotId[], d: Design): void {
    for (const [s, g] of this.ghosts) if (!slots.includes(s)) { this.root.remove(g); this.ghosts.delete(s); }
    for (const s of slots) {
      const old = this.ghosts.get(s), geo = this.geometry(s, d, false).geo;
      if (old && old.geometry === geo) continue;
      if (old) this.root.remove(old);
      const g = new THREE.Mesh(geo, this.ghostMat);
      this.settle(g, this.endsOf(s, d), d, s);
      g.renderOrder = 2; this.root.add(g); this.ghosts.set(s, g);
    }
  }
  hover(slot: SlotId | null, bad: boolean): void {
    for (const [s, g] of this.ghosts) g.material = s === slot ? (bad ? this.badMat : this.hotMat) : this.ghostMat;
  }
  private readonly a = V(0, 0); private readonly b = V(0, 0); private readonly dir = V(0, 0); private readonly X = V(1, 0);
  private readonly q = new THREE.Quaternion();
  private settle(o: THREE.Object3D, ends: [Joint, Joint], d: Design, slot: SlotId): void {
    const a = this.a.copy(this.rest(ends[0], d)).add(this.moved(ends[0])), b = this.b.copy(this.rest(ends[1], d)).add(this.moved(ends[1]));
    if (slot.startsWith('spring')) { o.position.copy(a); o.quaternion.identity(); return; }
    o.position.addVectors(a, b).multiplyScalar(0.5);
    this.dir.subVectors(b, a).normalize();
    o.quaternion.setFromUnitVectors(this.X, this.dir);
  }
  private readonly zero = V(0, 0);
  private moved(j: Joint): THREE.Vector3 {
    if (j.kind === 'bed') return this.zero;
    if (j.kind === 'mast') return j.i ? this.cliff : this.zero;
    return this.du[j.kind][j.i];
  }

  /** Where the pointer should aim for a slot, in world space. */
  anchor(slot: SlotId, d: Design, out: THREE.Vector3): THREE.Vector3 {
    const [e0, e1] = this.endsOf(slot, d), a = this.rest(e0, d), b = this.rest(e1, d), k = slot.split(':')[0];
    if (k === 'cable') return out.copy(b).lerp(a, 0.3);
    if (k === 'pier') return out.copy(b).lerp(a, 0.45);
    if (k === 'spring') return out.copy(a);
    out.addVectors(a, b).multiplyScalar(0.5);
    if (k === 'brace' && this.panel(slot, d)) { const i = Number(slot.split(':')[1]); out.y = (archY(this.level, d.shape, i) + archY(this.level, d.shape, i + 1)) / 4 - 0.1; }
    return out;
  }

  /** Where a pointer can take hold of a piece: its middle, or anywhere along a cable. */
  handles(slot: SlotId, d: Design): THREE.Vector3[] {
    if (!slot.startsWith('cable')) return [this.anchor(slot, d, new THREE.Vector3())];
    const [e0, e1] = this.endsOf(slot, d), a = this.rest(e0, d).clone(), b = this.rest(e1, d);
    return [0, 0.15, 0.3, 0.45, 0.6].map((t) => b.clone().lerp(a, t));
  }

  // ---------- each frame ----------
  /** Follow the running simulation, or settle back to rest when there is none. */
  update(m: Model | null, d: Design, cliff: readonly number[], time: number, dt: number): void {
    shown(cliff, this.cliff);
    const n = this.level.bays;
    for (let i = 0; i <= n; i++) {
      const read = (node: number, out: THREE.Vector3) => {
        if (!m || node < 0) { out.multiplyScalar(Math.exp(-dt * 6)); return; }
        const e = m.frame.eq[node], u = m.frame.u;
        shown([u[e], u[e + 1], u[e + 2]], out);
      };
      read(m ? m.deck[i] : -1, this.du.deck[i]); read(m ? m.arch[i] : -1, this.du.arch[i]);
      this.roll[i] = m ? m.frame.u[m.frame.eq[m.deck[i]] + 3] * 12 : (this.roll[i] ?? 0) * 0.9;
    }
    this.masts.R.position.set(span(this.level) / 2 + 2.4 + this.cliff.x, 0.05 + this.cliff.y, this.cliff.z);
    for (const v of this.drawn.values()) {
      if (!v.group.visible) continue;
      this.settle(v.group, v.ends, d, v.slot);
      if (v.slot.startsWith('slab')) { const i = v.ends[0].i; this.q.setFromAxisAngle(this.X, Math.max(-0.5, Math.min(0.5, (this.roll[i] + this.roll[i + 1]) / 2))); v.group.quaternion.multiply(this.q); }
      const s = m ? m.bySlot.get(v.slot) : undefined;
      if (s) {
        v.skin.strain.value = s.crackle;
        v.skin.warn.value = s.crackle > 0.84 ? (0.5 + 0.5 * Math.sin(time * 14)) * Math.min(1, (s.crackle - 0.84) / 0.1) : 0;
      }
    }
  }
  setRestingStrain(u: Map<SlotId, number> | null): void {
    for (const v of this.drawn.values()) { v.skin.strain.value = Math.min(1, (u?.get(v.slot) ?? 0) * 0.86); v.skin.warn.value = 0; }
  }
  /** Drawn deck height, sideways push and slope at x. */
  deckAt(x: number, out: { y: number; z: number; tilt: number }): void {
    const l = this.level, r = Math.max(0, Math.min(l.bays - 1e-6, (x + span(l) / 2) / l.bay)), i = Math.floor(r), t = r - i, a = this.du.deck[i], b = this.du.deck[i + 1];
    out.y = DECK_TOP + a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t; out.tilt = Math.atan2(b.y - a.y, l.bay);
  }
  /** Underside of the piece the pole touches at x. */
  underAt(slot: SlotId, x: number, d: Design, out: THREE.Vector3): THREE.Vector3 {
    const l = this.level, k = slot.split(':')[0] as 'arch' | 'slab', i = Number(slot.split(':')[1]), t = Math.max(0, Math.min(1, (x - jointX(l, i)) / l.bay));
    const kind = k === 'arch' ? 'arch' as const : 'deck' as const;
    const a = this.rest({ kind, i }, d).add(this.du[kind][i]), b = this.rest({ kind, i: i + 1 }, d).add(this.du[kind][i + 1]);
    out.copy(a).lerp(b, t);
    const slope = Math.atan2(b.y - a.y, b.x - a.x);
    out.y -= (k === 'arch' ? ARCH_H / 2 : 0.2) / Math.cos(slope);
    return out;
  }

  // ---------- the wooden frame ----------
  showFrame(on: boolean, d: Design): void {
    const want = on && this.level.hasFrame ? d.shape : '';
    if (want === this.frameShape) return;
    this.frameShape = want;
    this.frame.children.slice().forEach((c) => { (c as THREE.Mesh).geometry.dispose(); this.frame.remove(c); });
    if (!want) return;
    this.frame.position.set(0, 0, 0); this.frame.rotation.set(0, 0, 0);
    const l = this.level, h = span(l) / 2, y = (x: number) => { const t = x / h; return P.DECK_Y - P.CROWN_GAP - P.RISE[d.shape] * t * t - ARCH_H / 2 - 0.1; };
    const parts: THREE.BufferGeometry[] = [], curve = (off: number, r: number, z: number, reach: number) => {
      const pts: THREE.Vector3[] = []; for (let i = 0; i <= 24; i++) { const x = (i / 12 - 1) * h * reach; pts.push(V(x, y(x) - off, z)); }
      parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 6), WHITE));
    };
    const floor = l.hasRiver ? P.WATER_Y - 0.6 : P.WATER_Y;
    for (const z of [0.9, -0.9]) {
      curve(0, 0.1, z, 0.97); curve(1.9, 0.06, z, 0.72);
      for (let i = 0; i <= l.bays * 1.5; i++) { const x = (i / (l.bays * 1.5) * 2 - 1) * h * 0.93; if (y(x) > floor + 0.5) parts.push(rod(V(x, y(x), z), V(x, floor, z), 0.075, WHITE, 6)); }
    }
    const f = new THREE.Mesh(join(parts), this.wood); f.castShadow = true; this.frame.add(f);
  }

  dispose(): void {
    for (const g of this.geos.values()) g.dispose();
    for (const v of this.drawn.values()) v.skin.material.dispose();
    this.frame.children.forEach((c) => (c as THREE.Mesh).geometry.dispose());
    this.masts.L.geometry.dispose(); (this.masts.L.material as THREE.Material).dispose();
    for (const m of [this.ghostMat, this.hotMat, this.badMat, this.wood]) m.dispose();
  }
}
