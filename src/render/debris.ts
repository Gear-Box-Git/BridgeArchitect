import * as THREE from 'three';
import * as P from '../sim/params.ts';
import { box, COBALT, WHITE } from './porcelain.ts';

interface Bit { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; r: number; life: number; wet: boolean; keep: boolean; g: number }
interface Ring { m: THREE.Mesh; t: number; size: number }

/** Everything that falls: shards, whole pieces, cheese. Simple ballistics with a splash at the end. */
export class Debris {
  readonly root = new THREE.Group();
  private bits: Bit[] = [];
  private rings: Ring[] = [];
  private pool: THREE.Mesh[] = [];
  private readonly shardGeo = [new THREE.IcosahedronGeometry(0.5, 0), new THREE.DodecahedronGeometry(0.42, 0), new THREE.TetrahedronGeometry(0.6, 0), box(0.8, 0.5, 0.6, 0.05, WHITE)];
  private readonly shardMat = new THREE.MeshStandardMaterial({ color: '#f4f0e4', roughness: 0.35, flatShading: true });
  private readonly blueMat = new THREE.MeshStandardMaterial({ color: COBALT, roughness: 0.4, flatShading: true });
  private readonly foam = new THREE.MeshBasicMaterial({ color: '#eefaff', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  private readonly ringGeo = new THREE.RingGeometry(0.86, 1, 28);
  private readonly spikeGeo = new THREE.ConeGeometry(0.16, 1, 6);
  water = P.WATER_Y;
  onSplash: (x: number, size: number) => void = () => {};
  constructor(private readonly hasRiver: boolean, private readonly rich: boolean) { this.ringGeo.rotateX(-Math.PI / 2); this.spikeGeo.translate(0, 0.5, 0); }

  private r(a: number, b: number) { return a + Math.random() * (b - a); }
  shards(at: THREE.Vector3, size: THREE.Vector3, count: number): void {
    for (let i = 0; i < (this.rich ? count : count / 2); i++) {
      const m = this.pool.pop() ?? new THREE.Mesh();
      m.geometry = this.shardGeo[i % this.shardGeo.length]; m.material = i % 5 === 4 ? this.blueMat : this.shardMat; m.castShadow = true; m.visible = true;
      const s = this.r(0.12, 0.6) * (i < 4 ? 1.5 : 0.8); m.scale.set(s, s * this.r(0.5, 1), s);
      m.position.set(at.x + this.r(-0.5, 0.5) * size.x, at.y + this.r(-0.5, 0.5) * size.y, at.z + this.r(-0.5, 0.5) * size.z);
      this.add(m, new THREE.Vector3(this.r(-2.4, 2.4), this.r(-1, 3.4), this.r(-1.5, 3)), new THREE.Vector3(this.r(-6, 6), this.r(-6, 6), this.r(-6, 6)), s * 0.4, false);
    }
  }
  /** Let go of an object that is already in the scene. */
  drop(o: THREE.Object3D, v: THREE.Vector3, w: THREE.Vector3, r: number): void { this.root.attach(o); this.add(o, v, w, r, true); }
  private add(o: THREE.Object3D, v: THREE.Vector3, w: THREE.Vector3, r: number, keep: boolean) { this.root.add(o); this.bits.push({ o, v, w, r, life: 9, wet: false, keep, g: 11 }); }

  splash(x: number, z: number, size: number): void {
    if (!this.hasRiver) return;
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(this.ringGeo, this.foam); m.position.set(x, this.water + 0.05, z); this.root.add(m); this.rings.push({ m, t: -i * 0.18, size: size * (1.6 + i) }); }
    for (let i = 0; i < Math.min(9, 3 + size * 5); i++) {
      const m = new THREE.Mesh(this.spikeGeo, this.foam), a = i * 2.4; m.position.set(x + Math.cos(a) * size * 0.5, this.water, z + Math.sin(a) * size * 0.4);
      m.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); this.root.add(m); this.rings.push({ m, t: 0, size: -size * this.r(1.2, 2.6) });
    }
    this.onSplash(x, size);
  }
  update(dt: number): void {
    for (const b of this.bits) {
      if (b.wet) { b.v.multiplyScalar(Math.exp(-dt * 3)); b.v.y = -0.9; b.w.multiplyScalar(Math.exp(-dt * 2)); }
      else b.v.y -= b.g * dt;
      b.o.position.addScaledVector(b.v, dt);
      b.o.rotation.x += b.w.x * dt; b.o.rotation.y += b.w.y * dt; b.o.rotation.z += b.w.z * dt;
      if (!b.wet && b.o.position.y < this.water) {
        if (this.hasRiver) { b.wet = true; b.life = 2.6; if (b.r > 0.12) this.splash(b.o.position.x, b.o.position.z, Math.min(1.5, b.r * 1.3)); }
        else if (b.o.position.y < this.water - 26) b.life = 0;
      }
      b.life -= dt;
    }
    for (const b of this.bits) if (b.life <= 0) { this.root.remove(b.o); if (!b.keep) this.pool.push(b.o as THREE.Mesh); }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const r of this.rings) {
      r.t += dt; const t = Math.max(0, r.t);
      if (r.size > 0) { const s = r.size * (0.3 + 1.3 * Math.min(1, t / 1.3)); r.m.scale.set(s, 1, s * 0.8); r.m.visible = r.t > 0 && t < 1.3; }
      else { const h = -r.size * Math.max(0, Math.sin(Math.min(1, t / 0.8) * Math.PI)); r.m.scale.set(1, Math.max(0.01, h), 1); }
    }
    const done = (r: Ring) => r.t > (r.size > 0 ? 1.3 : 0.8);
    for (const r of this.rings) if (done(r)) this.root.remove(r.m);
    this.rings = this.rings.filter((r) => !done(r));
  }
  clear(): void { for (const b of this.bits) this.root.remove(b.o); for (const r of this.rings) this.root.remove(r.m); this.bits = []; this.rings = []; }
  dispose(): void { this.clear(); this.shardGeo.forEach((g) => g.dispose()); this.ringGeo.dispose(); this.spikeGeo.dispose(); this.shardMat.dispose(); this.blueMat.dispose(); this.foam.dispose(); }
}
