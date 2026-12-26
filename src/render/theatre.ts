import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Architect, Cart, Cast, Quality, Walker, World, WorldState } from '../contracts.ts';
import { span } from '../sim/bridge.ts';
import * as P from '../sim/params.ts';
import type { Trial } from '../sim/trial.ts';
import type { Design, Level, PieceKind, SlotId } from '../sim/types.ts';
import { BridgeView } from './bridgeView.ts';
import { createCast } from './cast.ts';
import { Debris } from './debris.ts';
import { createWorld } from './world.ts';

export type Shot = 'title' | 'build' | 'test';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (k: number, dt: number) => 1 - Math.exp(-k * dt);

interface Hop { o: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number }
interface Pop { slot: SlotId; t: number }

/** Owns the canvas: puts the world, the bridge, the cast and the falling bits on one stage and follows a running trial. */
export class Theatre {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.5, 420);
  world!: World; view!: BridgeView; debris!: Debris;
  level!: Level;
  design: Design = { shape: 'low', pieces: [] };
  trial: Trial | null = null;
  shake = true;
  shot: Shot = 'title';
  /** player offsets */
  orbit = { yaw: 0, pitch: 0, zoom: 1 };
  time = 0;
  private cast!: Cast;
  private env: THREE.Texture;
  private boats: Architect[] = [];
  private cart: Cart | null = null;
  private band: Walker[] = [];
  private logs: THREE.Object3D[] = [];
  private notes: { o: THREE.Object3D; t: number; v: THREE.Vector3 }[] = [];
  private lamps: THREE.Object3D[] = [];
  private lanterns: { o: THREE.Object3D; x: number; z: number; s: number }[] = [];
  private hops: Hop[] = [];
  private pops: Pop[] = [];
  private frameFall = -1;
  private shakeAmount = 0;
  private cheer = 0;
  private lastCartX = 0;
  private marker: THREE.Mesh;
  private state: WorldState = { dusk: 0, frost: 0, wind: 0, waterRise: 0, cliff: [0, 0, 0], cheer: 0, rubble: 0 };
  private readonly look = V(0, -3.5, 0);
  private readonly camAt = V(0, 1, 30);
  private readonly tmp = V(); private readonly tip = V(); private readonly deck = { y: 0, z: 0, tilt: 0 };
  private cut = true;
  festivalNight = false;
  duskHold = 0;
  boatX: number[] = [0, 0];
  poleUp: boolean[] = [false, false];
  shoutUntil = 0;
  onSplash: (x: number, size: number) => void = () => {};

  constructor(host: HTMLElement, private quality: Quality) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.append(this.renderer.domElement);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 4), new THREE.MeshBasicMaterial({ color: '#f6b21b' }));
    this.scene.add(this.marker); this.marker.visible = false;
    this.cast = createCast(quality);
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize(): void {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.quality === 'high' ? 2 : 1));
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.cut = true;
  }
  setQuality(q: Quality): void { if (q === this.quality) return; this.quality = q; const old = this.cast; this.cast = createCast(q); const l = this.level; this.resize(); if (l) { this.level = undefined as unknown as Level; this.setLevel(l); } old.dispose(); }

  setLevel(l: Level): void {
    if (this.level?.id === l.id && this.level.bays === l.bays) { this.level = l; return; }
    this.endTrial();
    if (this.world) { this.scene.remove(this.world.root, this.view.root, this.debris.root, ...this.boats.map((b) => b.root), ...this.lanterns.map((x) => x.o)); this.world.dispose(); this.view.dispose(); this.debris.dispose(); }
    this.level = l;
    this.world = createWorld(l, this.quality); this.scene.add(this.world.root);
    this.view = new BridgeView(l, this.env); this.scene.add(this.view.root);
    this.debris = new Debris(l.hasRiver, this.quality === 'high'); this.debris.onSplash = (x, s) => this.onSplash(x, s); this.scene.add(this.debris.root);
    this.boats = [0, 1].map((v) => this.cast.architect(v as 0 | 1, !l.hasRiver));
    this.boats.forEach((b, i) => { b.root.visible = i === 0; this.scene.add(b.root); });
    this.lanterns = l.hasRiver ? Array.from({ length: 11 }, (_, i) => { const o = this.cast.riverLantern(); o.visible = false; this.scene.add(o); return { o, x: ((i * 37) % 22) - 11, z: ((i * 53) % 40) - 26, s: 0.7 + (i % 4) * 0.12 }; }) : [];
    this.design = { shape: 'low', pieces: [] }; this.cut = true;
  }
  setDesign(d: Design, pop = false): void {
    this.design = d;
    const added = this.view.setDesign(d);
    if (pop) for (const slot of added) this.pops.push({ slot, t: 0 });
  }
  setBoats(n: 1 | 2): void { this.boats.forEach((b, i) => { b.root.visible = i < n; }); this.boatX = n === 2 ? [-5, 5] : [0, 0]; }

  // ---------- trials ----------
  begin(t: Trial): void {
    this.endTrial(); this.debris.clear();
    this.trial = t; this.design = t.design; this.view.setDesign(t.design);
    // when the stage is rebuilt in the middle of a test, what has fallen stays fallen
    for (const p of t.model.pieces) if (p.gone) { const v = this.view.release(p.slot); if (v) this.view.root.remove(v.group); }
    this.frameFall = this.view.frame.children.length ? 0 : -1;
    if (t.kind === 'weight' || t.kind === 'festival') { this.cart = this.cast.cart(); this.cart.root.visible = false; this.scene.add(this.cart.root); this.lastCartX = -span(this.level) / 2 - 4; }
    this.band = t.band.map((_, i) => { const w = this.cast.bandMember(i); w.root.visible = false; this.scene.add(w.root); return w; });
    this.logs = t.logs.map(() => { const o = this.cast.log(); o.visible = false; this.scene.add(o); return o; });
    if (this.festivalNight) {
      const h = span(this.level) / 2;
      for (let i = 0; i < 6; i++) { const o = this.cast.deckLamp(); this.lamps.push(o); o.userData.x = (i / 5 * 2 - 1) * (h - 0.6); this.scene.add(o); }
    }
    this.cheer = 0;
  }
  endTrial(): void {
    if (this.cart) { this.scene.remove(this.cart.root); this.cart = null; }
    this.scene.remove(...this.band.map((b) => b.root), ...this.logs, ...this.notes.map((n) => n.o), ...this.lamps, ...this.hops.map((h) => h.o));
    this.band = []; this.logs = []; this.notes = []; this.lamps = []; this.hops = []; this.trial = null; this.frameFall = -1;
    this.debris?.clear();
  }
  breakPiece(slot: SlotId, snapped: boolean): THREE.Vector3 {
    const v = this.view.release(slot), at = V();
    if (!v) return at;
    v.group.getWorldPosition(at);
    v.skin.strain.value = 1; v.skin.warn.value = 0;
    const out = V((Math.random() - 0.5) * 1.6, snapped ? 0.6 : -0.3, (Math.random() - 0.3) * 1.2), k = slot.split(':')[0];
    if (snapped && (k === 'slab' || k === 'arch' || k === 'pier' || k === 'post')) {
      // halves, plus a burst of shards
      const wide = k === 'pier' ? V(1, v.length, 1) : k === 'post' ? V(0.4, v.length, 1.8) : V(v.length, 0.8, 2.4);
      this.debris.shards(at, wide, k === 'post' ? 8 : 16);
      for (const s of [-1, 1]) {
        const half = v.mesh.clone(); half.scale.x = 0.47; const g = new THREE.Group(); g.position.copy(v.group.position); g.quaternion.copy(v.group.quaternion);
        half.position.x = s * v.length * 0.25; g.add(half); this.view.root.add(g); g.updateMatrixWorld(true);
        // spin about the half's own middle
        const c = V(half.position.x, 0, 0).applyQuaternion(g.quaternion); g.position.add(c); half.position.x = 0;
        this.debris.drop(g, V(out.x + s * 0.7, out.y, out.z), V(Math.random() - 0.5, 0.3, s * (0.9 + Math.random())), k === 'post' ? 0.3 : 0.9);
      }
      this.view.root.remove(v.group);
    } else this.debris.drop(v.group, out, V((Math.random() - 0.5) * 1.2, (Math.random() - 0.5), (Math.random() - 0.5) * 1.6), k === 'cable' || k === 'brace' ? 0.1 : 0.9);
    if (snapped) this.kick(k === 'slab' || k === 'arch' || k === 'pier' ? 0.5 : 0.22);
    return at;
  }
  kick(a: number): void { if (this.shake) this.shakeAmount = Math.min(0.9, this.shakeAmount + a); }
  /** Nobody gets hurt: walkers leap for the nearer cliff and only the cheese goes in the river. */
  scatter(): void {
    const h = span(this.level) / 2, leap = (o: THREE.Object3D, i: number) => {
      const x = o.getWorldPosition(V()).x, s = x < 0 ? -1 : 1;
      if (Math.abs(x) > h + 0.3) return;
      this.scene.attach(o);
      this.hops.push({ o, from: o.position.clone(), to: V(s * (h + 1.2 + (i % 6) * 0.9), 0.1, -1.6 + (i % 3) * 1.3), t: -i * 0.04 });
    };
    this.band.forEach((b, i) => { if (b.root.visible) leap(b.root, i); });
    if (this.cart?.root.visible) {
      const c = this.cart; leap(c.goat, 1); leap(c.pusher, 3);
      if (Math.abs(c.root.position.x) < h) {
        this.debris.drop(c.body, V(0.6, 0.8, 0.5), V(0.4, 0.2, -1.1), 0.9);
        c.cheeses.forEach((q, i) => this.debris.drop(q, V(-1.4 + i * 1.5, 2.4 + i * 0.5, 0.8 + i * 0.5), V(0.6, 1.2, 2.2 - i * 1.7), 0.7));
      }
    }
  }
  celebrate(): void { this.cheer = 1; }

  // ---------- pointers ----------
  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(V(0, 0, 1), -1);
  worldX(px: number, py: number): number {
    this.ray.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), this.camera);
    return this.ray.ray.intersectPlane(this.plane, this.tmp)?.x ?? 0;
  }
  pickPiece(px: number, py: number): SlotId | null {
    this.ray.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), this.camera);
    const hit = this.ray.intersectObjects([...this.view.drawn.values()].map((v) => v.mesh), false)[0];
    if (hit) return hit.object.userData.slot as SlotId;
    // cables and braces are thin, so a near miss counts
    return this.nearest(px, py, [...this.view.drawn.keys()].filter((s) => /^(cable|brace)/.test(s)), 16);
  }
  pickGhost(px: number, py: number, slots: SlotId[]): SlotId | null { return this.nearest(px, py, slots, Math.max(64, innerHeight * 0.089)); }
  private nearest(px: number, py: number, slots: SlotId[], reach: number): SlotId | null {
    let best: SlotId | null = null, bd = reach;
    for (const s of slots) {
      for (const at of this.view.handles(s, this.design)) {
        const p = this.project(at), d = Math.hypot(p.x - px, p.y - py);
        if (d < bd) { bd = d; best = s; }
      }
    }
    return best;
  }
  project(p: THREE.Vector3): { x: number; y: number } {
    this.tip2.copy(p).project(this.camera);
    return { x: (this.tip2.x + 1) / 2 * innerWidth, y: (1 - this.tip2.y) / 2 * innerHeight };
  }
  private readonly tip2 = V();
  heldPoint(k: number): { x: number; y: number } | null {
    const p = this.trial?.poles[k]; if (!p?.slot) return null;
    this.view.underAt(p.slot, p.x, this.design, this.tmp); this.tmp.y -= 0.5; this.tmp.x += 0.5; return this.project(this.tmp);
  }
  crane(slot: SlotId | null, kind: PieceKind | null): void {
    if (!slot) { this.world.aimCrane(null, null); return; }
    this.view.anchor(slot, this.design, this.tmp); this.tmp.y += 2.1; this.world.aimCrane(this.tmp, kind);
  }

  // ---------- frame ----------
  private frameCamera(dt: number): void {
    const s = span(this.level), a = this.camera.aspect, t = Math.tan(this.camera.fov * Math.PI / 360);
    const fit = Math.max(23, (s / 2 + (this.shot === 'title' ? 7 : 4.2)) / (t * a) + 1.4, 11.2 / t);
    const boat = this.boatX[0], at = this.tmp, look = this.tip;
    if (this.shot === 'title') { at.set(1.5 + Math.sin(this.time * 0.08) * 2.5, 6.2, fit + 2); look.set(0, -2.8, 0); }
    else if (this.shot === 'build') { at.set(0, 1.6, fit); look.set(0, -3.4, 0); }
    else { at.set(boat * 0.1, -1.4, fit * 0.97); look.set(boat * 0.05, -3.5, 0); }
    if (this.shot !== 'title') {
      const d = at.clone().sub(look), r = d.length() * this.orbit.zoom, yaw = Math.atan2(d.x, d.z) + this.orbit.yaw, pitch = Math.asin(d.y / d.length()) + this.orbit.pitch;
      at.set(look.x + Math.sin(yaw) * Math.cos(pitch) * r, look.y + Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r);
      if (this.level.hasRiver) at.y = Math.max(P.WATER_Y + 4, at.y);
    }
    const k = this.cut ? 1 : ease(this.shot === 'title' ? 1.5 : 3.5, dt); this.cut = false;
    this.camAt.lerp(at, k); this.look.lerp(look, k);
    this.camera.position.copy(this.camAt); this.camera.lookAt(this.look);
    this.shakeAmount *= Math.exp(-dt * 3.2);
    if (this.shakeAmount > 0.003) { const q = this.shakeAmount * 0.35; this.camera.position.x += Math.sin(this.time * 61) * q; this.camera.position.y += Math.sin(this.time * 47 + 1) * q; }
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.trial, st = this.state, k = ease(2.5, dt), T = this.time;
    const cold = t && (t.kind === 'frost' || this.level.thaw > 0) ? t.cold : 0;
    st.frost += (cold - st.frost) * k;
    st.wind += (Math.max(t ? Math.min(1, t.wind * 1.1) : 0, this.level.windBase) - st.wind) * k;
    st.waterRise += ((t ? t.water * P.FLOOD_RISE : 0) - st.waterRise) * k;
    st.rubble += ((t?.kind === 'quake' && t.phase === 'load' && t.clock > 1 && t.clock < 17 ? 1 : 0) - st.rubble) * k;
    st.dusk += ((this.festivalNight ? 1 : this.duskHold) - st.dusk) * (this.cut ? 1 : ease(1.2, dt));
    st.cheer += (this.cheer - st.cheer) * k;
    const cliff = t ? t.cliff : [0, 0, 0];
    this.view.update(t ? t.model : null, this.design, cliff, T, dt);
    st.cliff[0] = this.view.cliff.x; st.cliff[1] = this.view.cliff.y; st.cliff[2] = this.view.cliff.z;
    if (t?.kind === 'quake' && t.phase === 'load' && this.shake) this.shakeAmount = Math.max(this.shakeAmount, 0.16 * st.rubble);
    this.world.update(dt, T, st);
    const water = P.WATER_Y + st.waterRise; this.debris.water = water; this.debris.update(dt);

    // the wooden frame drops away
    if (this.frameFall >= 0) { this.frameFall += dt; this.view.frame.position.y = -4.5 * this.frameFall ** 2; this.view.frame.rotation.x = this.frameFall * 0.25; if (this.frameFall > 2) { this.view.showFrame(false, this.design); this.frameFall = -1; } }
    for (const p of this.pops) {
      p.t += dt; const v = this.view.drawn.get(p.slot); if (!v) continue;
      const u = Math.min(1, p.t / 0.32), s = 1 + Math.sin(u * Math.PI) * 0.14 - (1 - u) ** 3 * 0.5; v.mesh.scale.setScalar(s); v.mesh.position.y = (1 - u) ** 2 * 0.8;
      if (u >= 1) { v.mesh.scale.setScalar(1); v.mesh.position.y = 0; }
    }
    this.pops = this.pops.filter((p) => p.t < 0.32);

    this.moveActors(dt, water);
    this.frameCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private moveActors(dt: number, water: number): void {
    const t = this.trial, T = this.time, h = span(this.level) / 2;
    this.marker.visible = false;
    this.boats.forEach((b, i) => {
      if (!b.root.visible) return;
      const pole = t?.poles[i], x = pole ? pole.x : this.boatX[i];
      if (pole) this.boatX[i] = pole.x;
      const want = x - 0.4;
      b.root.position.x += (want - b.root.position.x) * ease(16, dt); b.root.position.y = this.level.hasRiver ? water : P.WATER_Y + 1.5; b.root.position.z += ((this.shot === 'build' ? -7 : 2.2) - b.root.position.z) * (this.cut ? 1 : ease(3, dt));
      let tip: THREE.Vector3 | null = null;
      if (t && pole) {
        if (pole.slot) { tip = this.view.underAt(pole.slot, pole.x, this.design, this.tmp); tip.z = 0.85 + tip.z * 0.5; }
        else if (pole.up) tip = this.tmp.set(pole.x, water + 5.2, 1.2);
        else if (t.phase !== 'done' && !t.failed) {
          const above = t.pieceAbove(pole.x);
          if (above && i === 0 && this.shot === 'test') { this.view.underAt(above.slot, pole.x, this.design, this.marker.position); this.marker.position.y -= 0.55 + Math.sin(T * 5) * 0.08; this.marker.position.z = 1.3; this.marker.visible = true; }
        }
      }
      const mood = t?.failed ? 'dismay' : T < this.shoutUntil ? 'shout' : pole?.slot ? 'hold' : this.cheer > 0.5 ? 'cheer' : 'idle';
      b.pose(mood, tip, dt, T);
    });
    if (t && this.cart && !t.failed) {
      const c = this.cart, x = t.cartX;
      if (Number.isFinite(x)) {
        c.root.visible = true; this.view.deckAt(x, this.deck); const over = Math.abs(x) > h;
        c.root.position.set(x, over ? 0.14 : this.deck.y, over ? 0 : this.deck.z); c.root.rotation.z = over ? 0 : this.deck.tilt * 0.8;
        c.roll(x, Math.abs(x - this.lastCartX) > 1e-4, T); this.lastCartX = x;
      }
    }
    if (t && !t.failed) t.band.forEach((b, i) => {
      const w = this.band[i]; if (!w || !Number.isFinite(b.x)) return;
      w.root.visible = b.x > -h - 9 && b.x < h + 9;
      const over = Math.abs(b.x) > h; this.view.deckAt(b.x, this.deck);
      const phase = t.beats + (t.shouted ? b.phase + t.clock * (0.13 * ((i * 7) % 5) - 0.26) : 0);
      w.root.position.set(b.x, (over ? 0.12 : this.deck.y) + Math.abs(Math.sin(phase * Math.PI)) * 0.06, over ? 0 : this.deck.z); w.root.rotation.z = over ? 0 : this.deck.tilt * 0.5;
      w.step(phase, 1);
    });
    for (const p of this.hops) {
      p.t += dt / 0.95; const u = Math.min(1, Math.max(0, p.t));
      p.o.position.lerpVectors(p.from, p.to, u); p.o.position.y += Math.sin(u * Math.PI) * 2.6; p.o.rotation.z = u < 1 ? Math.sin(u * Math.PI * 2) * 0.35 : 0;
    }
    if (t) t.logs.forEach((g, i) => {
      const o = this.logs[i], r = this.level.hasRiver; o.visible = g.z > -58 && g.z < 26 && t.phase === 'load';
      const y = r ? water : 1.6 - Math.max(0, g.z) * 0.4 + Math.max(0, -g.z) * 0.12, stop = g.node >= 0 && g.done && t.clock - g.hitAt < 0.35;
      o.position.set(g.x + Math.sin(i * 3 + T * 0.4) * 0.3, y + Math.sin(T * 2 + i) * 0.08, stop ? -0.9 : g.z - 0.9); o.rotation.y = Math.sin(i * 2.3 + T * 0.3) * 0.3 + (i % 2) * 0.4;
      const foam = o.getObjectByName('foam'); if (foam) foam.visible = r;
    });
    for (const n of this.notes) { n.t += dt; n.o.position.addScaledVector(n.v, dt); n.o.position.x += Math.sin(n.t * 4) * dt * 0.5; n.o.rotation.z = Math.sin(n.t * 5) * 0.25; const s = Math.min(1, n.t * 4) * Math.min(1, Math.max(0, 2.6 - n.t) * 2); n.o.scale.setScalar(Math.max(0.01, s)); }
    const gone = this.notes.filter((n) => n.t > 2.6); if (gone.length) { this.scene.remove(...gone.map((n) => n.o)); this.notes = this.notes.filter((n) => n.t <= 2.6); }
    for (const o of this.lamps) { const x = o.userData.x as number; this.view.deckAt(x, this.deck); o.position.set(x, this.deck.y, -P.HALF_W + 0.2 + this.deck.z); o.visible = !t?.failed; }
    const night = this.state.dusk > 0.25;
    for (const l of this.lanterns) { l.o.visible = night; if (night) { l.z += dt * l.s; if (l.z > 16) l.z = -26; l.o.position.set(l.x + Math.sin(T * 0.3 + l.x) * 0.6, water, l.z); } }
  }
  note(): void {
    const live = this.band.filter((b) => b.root.visible); if (!live.length || this.notes.length > 9) return;
    const w = live[Math.floor(Math.random() * live.length)], o = this.cast.note(Math.random() < 0.5);
    o.position.copy(w.root.position); o.position.y += 2.3; this.scene.add(o); this.notes.push({ o, t: 0, v: V(-0.3, 1.1, 0.1) });
  }
}
