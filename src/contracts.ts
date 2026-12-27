/**
 * The seams between the parts of the game. The simulation (src/sim) and the campaign (src/game) know
 * nothing about drawing, sound or the page. main.ts wires these interfaces together.
 */
import type * as THREE from 'three';
import type { Level, PieceKind, TestKind, TrialKind } from './sim/types.ts';

// ---------------------------------------------------------------- world (src/render/world.ts)
export interface WorldState {
  /** 0 = bright day, 1 = festival dusk */
  dusk: number;
  /** 0..1 snow on the cliffs, icy water, icicle air */
  frost: number;
  /** 0..1 gale streaks, leaves, bending trees */
  wind: number;
  /** water level above normal, metres */
  waterRise: number;
  /** extra displacement of the right cliff group in metres, already exaggerated for display */
  cliff: [number, number, number];
  /** 0..1 crowd excitement (0 idle sway, 1 arms up and jumping) */
  cheer: number;
  /** 0..1 how strongly rocks tumble from the right cliff */
  rubble: number;
}
export interface World {
  readonly root: THREE.Group;
  /** things that must move with the right-hand cliff get parented here (masts, right abutment) */
  readonly rightBank: THREE.Group;
  /** key light, exposed so the stage can fit its shadow camera */
  readonly sun: THREE.DirectionalLight;
  /** the red crane on the right cliff: point its hook at a world position; null parks it */
  aimCrane(at: THREE.Vector3 | null, carrying: PieceKind | null): void;
  update(dt: number, time: number, s: WorldState): void;
  dispose(): void;
}
export type CreateWorld = (level: Level, quality: Quality) => World;
export type Quality = 'low' | 'high';

// ---------------------------------------------------------------- cast (src/render/cast.ts)
export type ArchitectMood = 'idle' | 'hold' | 'shout' | 'dismay' | 'cheer';
export interface Architect {
  /** boat (or hanging basket when the gorge has no river) with the architect in it; origin at the waterline centre */
  readonly root: THREE.Group;
  /** pole tip in world space, or null when the pole is stowed */
  pose(mood: ArchitectMood, tip: THREE.Vector3 | null, dt: number, time: number): void;
}
export interface Walker {
  readonly root: THREE.Group;
  /** phase in steps (1 = one footfall). lift 0..1 scales the march */
  step(phase: number, lift: number): void;
}
export interface Cart {
  /** origin on the deck under the cart's middle; the goat pulls towards +x and stands about 3.6 m ahead */
  readonly root: THREE.Group;
  /** the parts, so a collapse can throw them about */
  readonly cheeses: THREE.Object3D[];
  readonly body: THREE.Object3D;
  readonly goat: THREE.Object3D;
  readonly pusher: THREE.Object3D;
  roll(distance: number, walking: boolean, time: number): void;
}
export interface Cast {
  architect(variant: 0 | 1, basket: boolean): Architect;
  /** index 0 is the leader in red and white; others alternate trumpet, drum, bass drum */
  bandMember(index: number): Walker;
  cart(): Cart;
  log(): THREE.Object3D;
  /** floating paper lantern for the river */
  riverLantern(): THREE.Object3D;
  /** lamp on a stick for the deck parapet at dusk */
  deckLamp(): THREE.Object3D;
  /** a music note, red or blue, that the caller animates */
  note(red: boolean): THREE.Object3D;
  /** free the shared shapes, once nothing from this cast is on the stage */
  dispose(): void;
}

// ---------------------------------------------------------------- sound (src/audio/audio.ts)
export interface AudioBus {
  /** call from the first click or key press */
  unlock(): void;
  setVolumes(v: { master: number; music: number; effects: number }): void;
  /** a slow layered score: which mood plays */
  music(mood: 'title' | 'build' | 'test' | 'festival' | 'none'): void;
  /** continuous beds, each 0..1 */
  ambience(a: { river: number; wind: number; rain: number; frost: number; rumble: number; crowd: number }): void;
  /** the porcelain chime: strain 0..1 of the worst piece; pitch rises and pings come faster as it nears 1. pan -1..1 */
  strain(level: number, pan: number): void;
  /** one footfall of the band, in step or scattered; volume 0..1 */
  footfall(together: boolean, volume: number): void;
  /** the band's tune is locked to beats; beatHz steps per second. null stops it */
  bandTune(beatHz: number | null): void;
  play(name: SoundName, pan?: number): void;
}
export type SoundName =
  | 'click' | 'hover' | 'place' | 'remove' | 'deny' | 'frameDrop' | 'crack' | 'snap' | 'collapse' | 'splash'
  | 'poleOn' | 'poleOff' | 'shout' | 'bleat' | 'log' | 'pass' | 'fail' | 'stamp' | 'fanfare' | 'day';

// ---------------------------------------------------------------- interface (src/ui/ui.ts)
export type Mode = 'solo' | 'banks' | 'customer' | 'daily';
export type Screen = 'title' | 'map' | 'howto' | 'settings' | 'build' | 'test' | 'result' | 'festivalResult' | 'handover' | 'order' | 'customerResult';

export interface Stamps { stood: boolean; light: boolean; handsOff: boolean }
export interface Settings {
  master: number; music: number; effects: number;
  quality: Quality; shake: boolean; captions: boolean; bigText: boolean;
}
export interface GorgeCard { id: string; name: string; rule: string; span: number; tests: TestKind[]; stamps: Stamps; lightest: number | null }
export interface TrayItem { kind: PieceKind; /** null = as many as you like */ left: number | null; spec: string }
export type Tool = 'draw' | 'move' | 'erase' | 'thick';
/** Which strains the bridge on the board is wearing: at rest, or the worst moment of a test it has been through. */
export type Lens = 'rest' | TrialKind;

export interface BuildView {
  gorge: string; brief: string;
  /** what the finished bridge has to pass, and how this exact bridge has done so far */
  tests: { kind: TestKind; load: string; state: 'new' | 'passed' | 'failed' }[];
  clay: number; clayMax: number; light: number;
  tray: TrayItem[];
  selected: PieceKind; tool: Tool; mirror: boolean; canMirror: boolean;
  sheet: number; sheets: boolean[];
  lens: Lens; lenses: Lens[];
  /** pieces working hardest under the chosen lens */
  worst: { name: string; how: string; use: number }[];
  sway: number | null;
  /** null when a test can be run; otherwise what is missing */
  notReady: string | null;
  /** all tests passed by this very bridge, so the festival can be held */
  canOpen: boolean;
  runs: number; runsLeft: number | null;
  canUndo: boolean; canRedo: boolean;
  /** a line is being pulled out, so cards should get out of the way */
  drawing: boolean;
  hint: string | null;
  tip: { text: string; x: number; y: number; bad: boolean } | null;
  player: 0 | 1 | null;
  /** two banks, first builder: hand over instead of testing */
  handOver: string | null;
  canHandBack: boolean;
  /** bad customer: stop testing and be judged on what stands */
  canSubmit: boolean;
}
export interface TestView {
  kind: TrialKind; name: string; gorge: string; status: string;
  progress: number;          // 0..1
  /** seconds left, festival only */
  holdFor: number | null;
  band: { band: number; sway: number } | null;
  /** the crumbling cliff: share of what it can hold */
  ledge: { now: number; max: number } | null;
  canShout: boolean;
  holding: { text: string; x: number; y: number }[];
  worst: { name: string; use: number } | null;
  fast: boolean; paused: boolean;
  poles: 1 | 2;
  hint: string | null;
  failed: { first: string; how: string } | null;
}
export interface ResultView {
  kind: TestKind; name: string; gorge: string; passed: boolean;
  /** what the instruments say: where, how and when. Never what to do about it */
  first: { name: string; how: string; at: string } | null;
  table: { name: string; how: string; use: number }[];
  usedPole: boolean; left: string[]; canOpen: boolean; runsLeft: number | null;
}
export interface FestivalView {
  gorge: string; stood: boolean; stamps: Stamps; clay: number; light: number;
  seconds: number; first: string | null; how: string | null; runs: number;
  allDone: boolean; mode: Mode; best: number | null; share: string | null;
}
export interface UIState {
  screen: Screen; mode: Mode; settings: Settings;
  gorges: GorgeCard[];
  hasSave: boolean; saveLabel: string | null;
  dailyLabel: string; dailyBest: number | null;
  build: BuildView | null; test: TestView | null; result: ResultView | null; festival: FestivalView | null;
  handover: { title: string; text: string; button: string; player: 0 | 1 } | null;
  order: { gorge: string; picker: 0 | 1; chosen: TestKind[]; need: number } | null;
  customer: { title: string; lines: { name: string; passed: number; of: number; festival: boolean; clay: number }[] } | null;
  toast: string | null;
}
export interface UIActions {
  go(screen: Screen): void;
  startGorge(id: string, mode: Mode): void;
  startDaily(): void;
  resume(): void;
  setSettings(s: Partial<Settings>): void;
  select(kind: PieceKind): void;
  tool(t: Tool): void;
  toggleMirror(): void;
  sheet(n: number): void;
  lens(l: Lens): void;
  undo(): void; redo(): void;
  clearAll(): void;
  test(kind: TestKind): void;
  openBridge(): void;        // the festival, once every test is passed
  submit(): void;
  handOver(): void; handBack(): void;
  shout(): void;
  toggleFast(): void; togglePause(): void;
  next(): void;              // leave a result, festival or handover screen
  again(): void;             // run the same test, or the same match, once more
  quitToMap(): void;
  toggleOrder(k: TestKind): void; confirmOrder(): void;
  resetProgress(): void;
  quitApp(): void;
  copy(text: string): Promise<boolean>;
}
export interface UI { render(s: UIState): void }
export type CreateUI = (host: HTMLElement, act: UIActions, sound: (n: SoundName) => void) => UI;
