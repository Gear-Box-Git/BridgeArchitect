import * as THREE from 'three';
import type { CreateWorld, WorldState } from '../contracts.ts';
import { WATER_Y } from '../sim/params.ts';
import { buildFall, buildFar, buildLanterns, buildSky } from './world/backdrop.ts';
import { BACK_Z, buildBank } from './world/cliffs.ts';
import { buildCrane } from './world/crane.ts';
import { DUSK, lookFor } from './world/look.ts';
import { buildCrowd } from './world/people.ts';
import { buildFlags, buildShip, buildStack } from './world/site.ts';
import { buildTown } from './world/town.ts';
import { clamp01, clayMaterial, hash, lerp, makeShared, tint } from './world/util.ts';
import { buildMist, buildRiver, foamSpots } from './world/water.ts';
import { buildWeather } from './world/weather.ts';

/**
 * Everything around the bridge. The world finds the scene it was added to on its first update and gives it
 * fog, because distance haze has to follow the time of day; dispose() takes the fog away again.
 */
export const createWorld: CreateWorld = (level, quality) => {
  const low = quality === 'low', look = lookFor(level), half = level.span / 2, [yL, yR] = level.banks, seed = hash(level.id || 'potters');
  const u = makeShared();
  u.uBend.value = look.bend;
  const root = new THREE.Group(), leftBank = new THREE.Group(), rightBank = new THREE.Group();
  root.name = 'world';
  rightBank.name = 'rightBank';
  root.add(leftBank, rightBank);
  leftBank.position.y = yL; rightBank.position.y = yR;
  const clay = clayMaterial(u);

  // ---- land
  const deep = !level.hasRiver;
  const left = buildBank({ half, side: -1, look, seed: seed ^ 0x51, low, deep });
  const right = buildBank({ half, side: 1, look, seed: seed ^ 0xa7, low, deep });
  const land = (g: THREE.BufferGeometry, to: THREE.Object3D): void => {
    const m = new THREE.Mesh(g, clay);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
  };
  land(left.geometry, leftBank);
  land(right.geometry, rightBank);

  const midX = (right.edgeAt(BACK_Z + 2) - left.edgeAt(BACK_Z + 2)) / 2;
  root.add(new THREE.Mesh(buildFar(look, low, midX, seed ^ 3), clay));

  for (const g of [buildStack(level, look), buildFlags(level)]) if (g) land(g, root);
  const ship = buildShip(level);
  if (ship) { land(ship.userData.geometry as THREE.BufferGeometry, ship); root.add(ship); }

  // ---- water or mist
  const iceU: THREE.IUniform<number> = { value: 0 };
  const river = level.hasRiver ? buildRiver(left, right, half, look, { ...u, uFrost: iceU }, low) : null;
  const mist = level.hasRiver ? null : buildMist(half, look.fog, u, low);
  const wet = new THREE.Group();
  wet.position.y = WATER_Y;
  root.add(wet);
  if (river) {
    wet.add(river.mesh);
    root.add(buildFall(u, midX, low));
    const spots = foamSpots(seed, midX, BACK_Z + 2.6, 15, low ? 9 : 15);
    const foam = new THREE.InstancedMesh(tint(new THREE.IcosahedronGeometry(1, low ? 1 : 2), '#f4fbfb', 0, 0), clay, spots.length);
    spots.forEach((m, i) => foam.setMatrixAt(i, m));
    wet.add(foam);
  }
  if (mist) root.add(mist.group);

  // ---- town, people, crane
  const townL = buildTown(half, -1, look, left, u, low, seed ^ 11, clay), townR = buildTown(half, 1, look, right, u, low, seed ^ 12, clay);
  leftBank.add(townL.object, buildCrowd(half, -1, look, u, low, seed ^ 21));
  rightBank.add(townR.object, buildCrowd(half, 1, look, u, low, seed ^ 22));
  const spinners = [...townL.spinners, ...townR.spinners];
  const crane = buildCrane(new THREE.Vector3(half + (look.id === 'ledge' ? 3.9 : 5.6), 0.1, -8), half, clay);
  rightBank.add(crane.object);

  // ---- sky and light
  const sky = buildSky(look, u);
  root.add(sky.mesh);
  const lanterns = buildLanterns(u, low, seed ^ 31);
  root.add(...lanterns);
  const sun = new THREE.DirectionalLight(look.sun, look.sunPower);
  sun.position.set(-17, 24, 26);
  sun.target.position.set(1, -3, -4);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
  const cam = sun.shadow.camera;
  cam.left = -half - 17; cam.right = half + 17; cam.top = 24; cam.bottom = -24; cam.near = 1; cam.far = 90;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 4;
  const fill = new THREE.HemisphereLight(look.fill, look.ground, look.fillPower);
  root.add(sun, sun.target, fill);
  const lamps: THREE.PointLight[] = [];
  if (!low) for (const [t, to] of [[townL, leftBank], [townR, rightBank]] as const) for (const at of t.doors) {
    const p = new THREE.PointLight('#ffa040', 0, 22, 1.6);
    p.position.copy(at);
    to.add(p); lamps.push(p);
  }

  const weather = buildWeather(u, low, seed ^ 41, half, clay);
  root.add(weather.group);

  // ---- colours of the hour
  const day = {
    top: new THREE.Color(look.skyTop), low: new THREE.Color(look.skyLow), mid: new THREE.Color(look.skyTop).lerp(new THREE.Color(look.skyLow), 0.55),
    fog: new THREE.Color(look.fog), sun: new THREE.Color(look.sun), fill: new THREE.Color(look.fill), ground: new THREE.Color(look.ground),
    deep: new THREE.Color(look.waterDeep), far: new THREE.Color(look.waterFar), bank: new THREE.Color(look.left[5]),
  };
  const winter = new THREE.Color('#d9ecf1'), duskBank = new THREE.Color('#24407a');
  const fog = new THREE.Fog(look.fog, 34, 205);
  let scene: THREE.Scene | null = null;

  const update = (dt: number, time: number, s: WorldState): void => {
    if (!scene) {
      let top: THREE.Object3D = root;
      while (top.parent) top = top.parent;
      if (top instanceof THREE.Scene) { scene = top; scene.fog = fog; }
    }
    const dusk = clamp01(s.dusk), frost = Math.max(look.minFrost, clamp01(s.frost)), wind = clamp01(s.wind), rise = Math.max(0, s.waterRise);
    // where it always snows the river still runs until a real frost arrives
    const ice = look.minFrost > 0 ? clamp01((s.frost - 0.1) / 0.9) : frost;
    u.uTime.value = time; u.uDusk.value = dusk; u.uFrost.value = frost; u.uWind.value = wind; u.uCheer.value = clamp01(s.cheer);
    u.uFlood.value = clamp01(rise / 2.2);
    iceU.value = ice;
    u.uFlow.value += dt * (1 - ice * 0.97) * (1 + 1.6 * u.uFlood.value);
    u.uGust.value += dt * (0.6 + wind);
    wet.position.y = WATER_Y + rise;
    rightBank.position.set(s.cliff[0], yR + s.cliff[1], s.cliff[2]);
    if (ship) { ship.position.set(1.2 + Math.sin(time * 0.13) * 1.6, wet.position.y, -13); ship.rotation.set(Math.sin(time * 0.9) * 0.02, 0.25 + Math.sin(time * 0.2) * 0.06, Math.sin(time * 0.7) * 0.03); }

    const cold = frost * (1 - dusk) * 0.6;
    sky.colours.uTop.value.lerpColors(day.top, DUSK.skyTop, dusk);
    sky.colours.uMid.value.lerpColors(day.mid, DUSK.skyMid, dusk);
    sky.colours.uLow.value.lerpColors(day.low, DUSK.skyLow, dusk);
    fog.color.lerpColors(day.fog, DUSK.fog, dusk).lerp(winter, cold);
    fog.near = lerp(34, 30, dusk); fog.far = lerp(lerp(205, 150, frost), 150, dusk);
    sun.color.lerpColors(day.sun, DUSK.sun, dusk);
    sun.intensity = look.sunPower * lerp(1, 0.62, dusk) * lerp(1, 0.9, frost);
    fill.color.lerpColors(day.fill, DUSK.fill, dusk);
    fill.groundColor.lerpColors(day.ground, DUSK.ground, dusk);
    fill.intensity = look.fillPower * lerp(1, 0.85, dusk);
    for (let i = 0; i < lamps.length; i++) lamps[i].intensity = dusk * (38 + 5 * Math.sin(time * 7 + i * 2) + 3 * Math.sin(time * 11.3 + i));
    if (river) {
      river.colours.uDeep.value.lerpColors(day.deep, DUSK.waterDeep, dusk);
      river.colours.uFar.value.lerpColors(day.far, DUSK.waterFar, dusk);
      river.colours.uSky.value.lerpColors(day.low, DUSK.fog, dusk);
      river.colours.uBank.value.lerpColors(day.bank, duskBank, dusk);
    }
    if (mist) mist.tint.value.lerpColors(day.fog, DUSK.fog, dusk);
    for (let i = 0; i < lanterns.length; i++) lanterns[i].visible = dusk > 0.1;
    const breeze = Math.min(1, look.bend * 0.5 + wind);
    for (let i = 0; i < spinners.length; i++) {
      const o = spinners[i];
      if (o.userData.pin) o.rotation.z -= dt * (1 + breeze * 9);
      else o.rotation.set(0, 0.12 * Math.sin(time * 1.9 + i), lerp(-1.1, 0, Math.min(1, breeze * 2)) + 0.07 * Math.sin(time * 5 + i));
    }
    crane.update(dt, time, wind, rightBank.position);
    weather.update(dt, wind, frost, clamp01(s.rubble), wet.position.y);
  };

  const dispose = (): void => {
    if (scene && scene.fog === fog) scene.fog = null;
    scene = null;
    root.removeFromParent();
    const bin = new Set<{ dispose(): void }>();
    root.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) bin.add(o);
      if (o instanceof THREE.Light) bin.add(o);
      if (o.customDepthMaterial) bin.add(o.customDepthMaterial);
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        bin.add(o.geometry as THREE.BufferGeometry);
        const m = o.material as THREE.Material | THREE.Material[];
        for (const k of Array.isArray(m) ? m : [m]) bin.add(k);
      }
    });
    bin.forEach((b) => b.dispose());
  };

  return { root, rightBank, sun, aimCrane: (at, carrying) => crane.aim(at, carrying), update, dispose };
};
