/** The cheese cart: cobalt bed, three giant cheeses, a goat in front and a pusher behind. */
import * as THREE from 'three';
import type { Cart } from '../../contracts.ts';
import { C, SKIN, Shape, mesh, shaded, type Kit, type V3 } from './kit.ts';
import { person } from './people.ts';

const WHEEL = 0.54;
const BED = 1.12;
const CHEESE = 0.66;
const HALF = 0.4;
/** distance of one full leg cycle */
const STRIDE = 1.15;

/** the slice is cut out around angle 0 (+x) */
function cheeseShape(k: Kit): THREE.BufferGeometry {
  const s = new Shape(), cut = 0.5, n = k.seg(56);
  const slice = (r: number, depth: number, bevel: number): THREE.BufferGeometry => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    for (let i = 0; i <= n; i++) { const a = cut + (i / n) * (Math.PI * 2 - cut * 2); sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3 });
    return g.translate(0, 0, -depth / 2 + bevel);
  };
  s.add(slice(CHEESE - 0.03, HALF * 2, 0.012), C.cheese);
  const edge: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) { const a = cut + (i / n) * (Math.PI * 2 - cut * 2); edge.push(new THREE.Vector2(Math.cos(a) * CHEESE, Math.sin(a) * CHEESE)); }
  for (let i = n; i >= 0; i--) { const a = cut + (i / n) * (Math.PI * 2 - cut * 2); edge.push(new THREE.Vector2(Math.cos(a) * (CHEESE - 0.045), Math.sin(a) * (CHEESE - 0.045))); }
  const wax = new THREE.ExtrudeGeometry(new THREE.Shape(edge), { depth: HALF * 2 - 0.03, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 3 });
  // wall quads shade per facet out of the extruder; a round rind needs round normals
  const pos = wax.getAttribute('position'), nor = wax.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), r = Math.hypot(x, y);
    if (Math.abs(nor.getZ(i)) < 0.2 && r > CHEESE - 0.01 && (nor.getX(i) * x + nor.getY(i) * y) / r > 0.9) nor.setXYZ(i, x / r, y / r, 0);
  }
  s.add(wax, C.red, { at: [0, 0, -HALF + 0.015] });
  // eyes in the paste: on the round faces and inside the cut
  const holes: [number, number, number][] = [[-0.3, 0.26, 0.07], [-0.12, -0.36, 0.055], [0.16, 0.4, 0.05], [-0.42, -0.12, 0.04]];
  for (const [x, y, r] of holes) for (const z of [-1, 1]) s.add(k.ball, C.cheeseDark, { at: [x, y, z * HALF], scale: [r, r, 0.006] });
  for (const side of [-1, 1]) for (const [d, z, r] of [[0.24, -0.16, 0.05], [0.42, 0.12, 0.065], [0.3, 0.24, 0.035]] as const) {
    const a = side * cut;
    s.add(k.ball, C.cheeseDark, { at: [Math.cos(a) * d, Math.sin(a) * d, z], rot: [0, 0, a], scale: [r, 0.008, r] });
  }
  return s.build();
}

function bedShape(k: Kit): THREE.BufferGeometry {
  const s = new Shape();
  const y = BED - 0.8;
  s.add(k.box, shaded(C.cobalt, -0.5, 0.2, 0.75), { at: [0, y - 0.14, 0], scale: [2.9, 0.26, 1.02] });
  // rounded top edges so the box reads as painted wood
  for (const z of [-1, 1]) s.add(k.worm([[-1.45, y - 0.02, z * 0.51], [1.45, y - 0.02, z * 0.51]], () => 0.035), C.cobalt);
  for (const x of [-1, 1]) s.add(k.worm([[x * 1.45, y - 0.02, -0.51], [x * 1.45, y - 0.02, 0.51]], () => 0.035), C.cobalt);
  s.add(k.box, C.wood, { at: [0, y - 0.32, 0], scale: [2.6, 0.12, 0.6] });
  for (const x of [-0.82, 0.82]) s.add(k.rod, C.woodDark, { at: [x, WHEEL - 0.8, 0], rot: [Math.PI / 2, 0, 0], scale: [0.06, 1.3, 0.06] });
  // chocks that keep the cheeses from rolling away
  for (const x of [-1.4, 1.4]) s.add(k.box, C.woodLight, { at: [x, y + 0.05, 0], scale: [0.09, 0.13, 0.94] });
  for (const z of [-0.45, 0.45]) {
    s.add(k.worm([[1.25, y - 0.22, z * 0.8], [2.2, y - 0.15, z], [3.45, y - 0.08, z]], () => 0.042), C.wood);
    s.add(k.worm([[-1.4, y - 0.12, z * 0.8], [-1.7, y + 0.02, z * 0.8], [-1.88, y + 0.1, z * 0.8]], () => 0.036), C.wood);
  }
  s.add(k.worm([[-1.88, y + 0.1, -0.46], [-1.88, y + 0.1, 0.46]], () => 0.045), C.woodLight);
  return s.build();
}

function wheelShape(k: Kit): THREE.BufferGeometry {
  const s = new Shape(), flat: V3 = [Math.PI / 2, 0, 0];
  const w = 0.085;
  s.add(k.lathe([[0.36, -w], [WHEEL - 0.03, -w], [WHEEL, -w + 0.03], [WHEEL, w - 0.03], [WHEEL - 0.03, w], [0.36, w]], false), C.woodDark, { rot: flat });
  s.add(k.rod, C.woodLight, { rot: flat, scale: [WHEEL * 0.77, w * 1.7, WHEEL * 0.77] });
  for (const z of [-1, 1]) {
    // plank joints and pegs, so the turning shows
    for (const x of [-0.14, 0.14]) s.add(k.box, C.wood, { at: [x, 0, z * 0.072], scale: [0.016, 0.76, 0.006] });
    for (const a of [0.4, 2.5, 4.6]) s.add(k.ball, C.woodDark, { at: [Math.cos(a) * 0.29, Math.sin(a) * 0.29, z * 0.075], scale: [0.03, 0.03, 0.012] });
    s.add(k.ball, C.cobalt, { at: [0, 0, z * 0.085], scale: [0.115, 0.115, 0.085] });
  }
  return s.build();
}

function goatBody(k: Kit): THREE.BufferGeometry {
  const s = new Shape();
  const wool = shaded(C.goat, -1.1, 0.1, 0.72);
  s.add(k.face, wool, { at: [-0.05, 0, 0], scale: [0.7, 0.43, 0.38] });
  s.add(k.ball, wool, { at: [0.4, 0.03, 0], scale: [0.37, 0.41, 0.35] });
  s.add(k.worm([[0.45, 0.08, 0], [0.68, 0.38, 0], [0.84, 0.66, 0]], (t) => 0.27 - 0.12 * t), C.goat);
  s.add(k.ball, C.goat, { at: [-0.78, 0.2, 0], scale: [0.14, 0.13, 0.13] });
  // tufts
  for (const [x, y, r] of [[0.44, 0.36, 0.12]] as const) s.add(k.ball, C.goat, { at: [x, y, 0], scale: r });
  s.add(k.ring(0.4, 0.05), C.red, { at: [0.46, 0.06, 0], rot: [0, Math.PI / 2 - 0.0, 0], scale: [0.9, 1.04, 1.5] });
  s.add(k.ball, C.amber, { at: [0.62, -0.3, 0], scale: 0.09 });
  return s.build();
}

/** origin where the neck meets the skull, looking along +x */
function goatHead(k: Kit): THREE.BufferGeometry {
  const s = new Shape();
  s.add(k.ball, C.goat, { at: [0.06, 0.05, 0], scale: [0.23, 0.21, 0.19] });
  s.add(k.worm([[0.1, 0.02, 0], [0.26, -0.05, 0], [0.35, -0.08, 0]], (t) => 0.165 - 0.045 * t), C.goat);
  s.add(k.ball, C.ink, { at: [0.462, -0.045, 0], scale: [0.03, 0.035, 0.055] });
  s.add(k.worm([[0.3, -0.17, 0], [0.31, -0.3, 0], [0.27, -0.42, 0]], (t) => 0.065 - 0.035 * t), C.goat);
  s.add(k.worm([[0.36, -0.145, -0.075], [0.41, -0.15, 0], [0.36, -0.145, 0.075]], () => 0.009, 6), C.mouth);
  for (const z of [-1, 1]) {
    s.add(k.worm([[0.0, 0.2, z * 0.07], [-0.04, 0.4, z * 0.09], [-0.13, 0.57, z * 0.13], [-0.29, 0.6, z * 0.17]],
      (t) => (0.058 - 0.036 * t) * (1 + 0.09 * Math.sin(t * 60))), C.horn);
    s.add(k.ball, C.goat, { at: [-0.09, 0.05, z * 0.22], rot: [z * 0.5, z * 0.4, -0.3], scale: [0.06, 0.05, 0.13] });
    s.add(k.ball, 0xf0a894, { at: [-0.055, 0.045, z * 0.235], rot: [z * 0.5, z * 0.4, -0.3], scale: [0.035, 0.03, 0.095] });
    s.add(k.ball, 0xf4b9a6, { at: [0.24, -0.06, z * 0.135], rot: [0, -z * 0.3, 0], scale: [0.05, 0.035, 0.012] });
  }
  return s.build();
}

export function createCart(k: Kit): Cart {
  const root = new THREE.Group();
  root.name = 'cheese-cart';
  // each part pivots near its own middle, so it can be thrown and spun
  const body = new THREE.Group(), load = new THREE.Group();
  body.position.y = 0.8;
  load.add(mesh(k.once('bed', () => bedShape(k)), k.clay));
  body.add(load);
  const wheels = [-0.82, 0.82].flatMap((x) => [-0.6, 0.6].map((z) => {
    const w = mesh(k.once('wheel', () => wheelShape(k)), k.clay);
    w.position.set(x, WHEEL - 0.8, z);
    body.add(w);
    return w;
  }));

  const lay: [number, number, number][] = [[-CHEESE - 0.015, BED + CHEESE, -2.72], [CHEESE + 0.015, BED + CHEESE, -0.98], [0, BED + CHEESE * 2.74, -1.95]];
  const cheeses = lay.map(([x, y, turn], i) => {
    const c = mesh(k.once('cheese', () => cheeseShape(k)), k.clay);
    c.position.set(x, y, 0);
    c.rotation.z = turn;
    c.name = `cheese-${i}`;
    return c;
  });

  const goat = new THREE.Group(), goatInner = new THREE.Group(), head = new THREE.Group();
  goat.position.set(3.6, 0.98, 0);
  goat.add(goatInner);
  goatInner.add(mesh(k.once('goat', () => goatBody(k)), k.clay), head);
  head.position.set(0.87, 0.72, 0);
  head.add(mesh(k.once('goat-head', () => goatHead(k)), k.clay));
  head.add(mesh(k.once('goat-eyes', () => {
    const s = new Shape();
    for (const z of [-1, 1]) {
      s.add(k.ball, C.ink, { at: [0.15, 0.09, z * 0.166], rot: [0, -z * 0.35, 0], scale: [0.04, 0.048, 0.022] });
      s.add(k.ball, 0xffffff, { at: [0.163, 0.108, z * 0.187], scale: 0.012 });
    }
    return s.build();
  }), k.gloss, false));
  const legGeo = k.once('goat-leg', () => new Shape()
    .add(k.worm([[0, 0.08, 0], [0, -0.25, 0], [0, -0.58, 0]], (t) => 0.13 - 0.05 * t), C.goat)
    .add(k.lathe([[0, -0.68], [0.1, -0.68], [0.105, -0.66], [0.088, -0.57], [0, -0.55]], false), C.ink)
    .build());
  const legs = [[0.42, 0.19, 0], [0.42, -0.19, 0.5], [-0.46, 0.19, 0.5], [-0.46, -0.19, 0]].map(([x, z, phase]) => {
    const l = mesh(legGeo, k.clay);
    l.position.set(x!, -0.3, z!);
    goat.add(l);
    return { l, phase: phase! };
  });

  const pusher = new THREE.Group(), lean = new THREE.Group();
  const p = person(k, { skin: SKIN[1], coat: C.teal, trim: C.teal, hat: 'cap', hatColor: C.cobalt, hold: 'none', open: false });
  const size = 1.62;
  pusher.position.set(-2.62, 0.8, 0);
  lean.position.y = -0.8;
  lean.rotation.y = Math.PI / 2;
  p.root.scale.setScalar(size);
  lean.add(p.root);
  pusher.add(lean);
  const trunk = p.head.parent!;

  root.add(body, ...cheeses, goat, pusher);

  let last = 0, walk = 0;
  const roll = (distance: number, walking: boolean, time: number): void => {
    const dt = Math.min(0.1, Math.max(0, time - last));
    last = time;
    walk += ((walking ? 1 : 0) - walk) * (1 - Math.exp(-dt * 8));
    for (const w of wheels) w.rotation.z = -distance / WHEEL;
    const u = distance / STRIDE, wave = Math.PI * 2;
    load.rotation.z = Math.sin(u * wave * 1.3) * 0.006 * walk;
    for (const { l, phase } of legs) {
      const a = (u + phase) * wave;
      l.rotation.z = Math.sin(a) * 0.42 * walk;
      l.position.y = -0.3 + Math.max(0, Math.cos(a)) * 0.07 * walk;
    }
    goatInner.position.y = Math.abs(Math.sin(u * wave)) * 0.035 * walk;
    goatInner.rotation.z = Math.sin(u * wave * 2) * 0.018 * walk;
    head.rotation.z = Math.sin(u * wave * 2 + 0.8) * 0.09 * walk + Math.sin(time * 1.3) * 0.035 * (1 - walk);
    head.rotation.y = -0.2 + Math.sin(time * 0.6) * 0.12 * (1 - walk);
    p.gait(u * 2, walk, 0.22, 0.09);
    p.head.rotation.y = -0.3;
    trunk.rotation.x = 0.16;
    p.reach(0, -0.2, 0.63, 0.41);
    p.reach(1, 0.2, 0.63, 0.41);
  };
  roll(0, false, 0);
  return { root, cheeses, body, goat, pusher, roll };
}
