import * as THREE from 'three';
import * as P from '../sim/params.ts';
import { half, pointProblem } from '../sim/site.ts';
import type { Level, PieceKind, Pt } from '../sim/types.ts';

/** Drawings lie in the plane of the near face of the bridge, so a dot and the joint built on it line up on screen. */
export const BOARD_Z = 1.4;
const INK = '#14235f', AMBER = '#f6b21b', RED = '#d93220', WHITE = '#fffdf6';

/** What only the designer sees: the grid, the anchors, the space to keep clear and the line being drawn. */
export class BoardView {
  readonly root = new THREE.Group();
  private readonly bin: { dispose(): void }[] = [];
  private readonly line: THREE.Mesh; private readonly from: THREE.Mesh; private readonly to: THREE.Mesh;
  private readonly good: THREE.MeshBasicMaterial; private readonly bad: THREE.MeshBasicMaterial;

  constructor(l: Level) {
    const flat = (color: string, opacity = 1) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false, toneMapped: false }); this.bin.push(m); return m; };
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number, x = 0, y = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, 0); o.renderOrder = order; this.root.add(o); return o; };
    this.root.position.z = BOARD_Z;
    const dots: number[] = [], h = half(l), top = Math.max(...l.banks) + P.SKY;
    for (let x = -h - 9; x <= h + 9; x++) for (let y = P.BED_Y; y <= top; y++) {
      const p: Pt = [x, y];
      if (!pointProblem(l, p) && !l.zones.some((z) => x > z.x0 && x < z.x1 && y > z.y0 && y < z.y1)) dots.push(x, y, 0);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
    const pm = new THREE.PointsMaterial({ color: WHITE, size: 0.34, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, fog: false, map: disc(this.bin), alphaTest: 0.2 });
    const cloud = new THREE.Points(g, pm); cloud.renderOrder = 10; this.root.add(cloud); this.bin.push(g, pm);

    const ring = new THREE.CircleGeometry(0.36, 20), core = new THREE.CircleGeometry(0.25, 20), dot = new THREE.CircleGeometry(0.1, 12); this.bin.push(ring, core, dot);
    const ink = flat(INK), white = flat(WHITE), amber = flat(AMBER);
    for (const a of l.anchors) { add(ring, ink, 11, ...a.at); add(core, a.road ? amber : white, 12, ...a.at); add(dot, ink, 13, ...a.at); }

    for (const z of l.zones) {
      const x0 = Math.max(z.x0, -h - 9), x1 = Math.min(z.x1, h + 9), y0 = Math.max(z.y0, P.WATER_Y), y1 = Math.min(z.y1, top), w = x1 - x0, t = y1 - y0;
      const tex = hatch(); tex.repeat.set(w / 2, t / 2); this.bin.push(tex);
      const m = flat('#ffffff', 0.5); m.map = tex;
      const pg = new THREE.PlaneGeometry(w, t), eg = new THREE.EdgesGeometry(pg), em = new THREE.LineBasicMaterial({ color: RED, depthTest: false, fog: false }); this.bin.push(pg, eg, em);
      add(pg, m, 8, x0 + w / 2, y0 + t / 2);
      const edge = new THREE.LineSegments(eg, em); edge.position.set(x0 + w / 2, y0 + t / 2, 0); edge.renderOrder = 9; this.root.add(edge);
    }
    this.good = flat(AMBER, 0.92); this.bad = flat(RED, 0.85);
    const bar = new THREE.PlaneGeometry(1, 1), knob = new THREE.CircleGeometry(0.3, 20); this.bin.push(bar, knob);
    this.line = add(bar, this.good, 14); this.from = add(knob, this.good, 15); this.to = add(knob, this.good, 15);
    this.show(null, null, null, true);
  }
  /** The cursor's snap point, or a line being pulled out from `a` to `b`. */
  show(a: Pt | null, b: Pt | null, kind: PieceKind | null, ok: boolean): void {
    const m = ok ? this.good : this.bad;
    this.from.visible = !!a; this.to.visible = !!b; this.line.visible = !!a && !!b;
    this.from.material = this.to.material = this.line.material = m;
    if (a) this.from.position.set(a[0], a[1], 0);
    if (b) this.to.position.set(b[0], b[1], 0);
    if (a && b) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      this.line.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0); this.line.rotation.z = Math.atan2(dy, dx);
      this.line.scale.set(Math.max(0.01, Math.hypot(dx, dy)), kind === 'arch' ? 0.9 : kind === 'slab' ? 0.36 : kind === 'post' ? 0.3 : 0.14, 1);
    }
  }
  dispose(): void { this.bin.forEach((b) => b.dispose()); }
}
const canvas = (n: number, paint: (c: CanvasRenderingContext2D) => void) => { const e = document.createElement('canvas'); e.width = e.height = n; paint(e.getContext('2d')!); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return t; };
const disc = (bin: { dispose(): void }[]) => { const t = canvas(32, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(16, 16, 14, 0, 7); c.fill(); }); bin.push(t); return t; };
const hatch = () => { const t = canvas(64, (c) => { c.fillStyle = '#d9322030'; c.fillRect(0, 0, 64, 64); c.strokeStyle = '#d93220b0'; c.lineWidth = 7; for (const o of [-64, 0, 64]) { c.beginPath(); c.moveTo(o - 8, 72); c.lineTo(o + 72, -8); c.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
