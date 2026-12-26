/**
 * The seams between the parts of the game. The simulation (src/sim) and the campaign (src/game) know
 * nothing about drawing, sound or the page. main.ts wires these interfaces together.
 */
import type * as THREE from 'three';
import type { Design, FrameShape, Level, PieceKind, SlotId, TestKind, TrialKind } from './sim/types.ts';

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
export interface GorgeCard { id: string; name: string; rule: string; unlocked: boolean; stamps: Stamps; lightest: number | null }
export interface TrayItem { kind: PieceKind; left: number; total: number; why: string }

export interface BuildView {
  gorge: string; day: number; days: number;
  title: 'Build' | 'Rebuild';
  tomorrow: TrialKind; tomorrowName: string; tomorrowHint: string;
  passed: TestKind[]; waiting: TestKind[];
  clay: number; clayMax: number; light: number;
  tray: TrayItem[];
  selected: PieceKind | null;
  tool: 'place' | 'remove' | 'thick';
  hasFrame: boolean; shape: FrameShape;
  /** band versus sway, shown when the band is due or when the player asks */
  sway: { hz: number; beat: number; closeness: number; verdict: string } | null;
  /** null when ready; otherwise what is missing */
  notReady: string | null;
  /** advice from yesterday's failure */
  advice: string | null;
  missing: number;           // pieces that broke yesterday and can be put back in one go
  canUndo: boolean; canRedo: boolean;
  tutorial: string | null;
  /** hovered slot tip */
  tip: { text: string; x: number; y: number; bad: boolean } | null;
  player: 0 | 1 | null;      // whose turn, in two-player modes
  goLabel: string | null;    // replaces the big button's words, for handing over in two-player modes
  canHandBack: boolean;      // two banks: player two may return the bridge to player one
}
export interface TestView {
  day: number; days: number; kind: TrialKind; name: string; status: string;
  clay: number; clayMax: number;
  progress: number;          // 0..1
  /** seconds left, festival only */
  holdFor: number | null;
  band: { band: number; sway: number; verdict: string } | null;
  canShout: boolean;
  /** label pinned to the held piece, screen pixels */
  holding: { text: string; x: number; y: number }[];
  worst: { name: string; use: number } | null;
  fast: boolean; paused: boolean;
  poles: 1 | 2;
  tutorial: string | null;
  failed: { first: string; why: string } | null;
}
export interface ResultView {
  day: number; days: number; kind: TestKind; name: string; passed: boolean;
  first: string | null; why: string | null; fix: string | null;
  peak: { name: string; use: number } | null;
  brokenCount: number; usedPole: boolean; next: string; daysLeft: number;
}
export interface FestivalView {
  gorge: string; stood: boolean; stamps: Stamps; clay: number; light: number;
  seconds: number; first: string | null; why: string | null; unpassed: string[];
  lastGorge: boolean; mode: Mode; best: number | null; share: string | null;
}
export interface UIState {
  screen: Screen; mode: Mode; settings: Settings;
  gorges: GorgeCard[];
  hasSave: boolean; saveLabel: string | null;
  dailyLabel: string; dailyBest: number | null;
  build: BuildView | null; test: TestView | null; result: ResultView | null; festival: FestivalView | null;
  handover: { title: string; text: string; button: string; player: 0 | 1 } | null;
  order: { gorge: string; picker: 0 | 1; order: TestKind[] } | null;
  customer: { title: string; lines: { name: string; passed: number; festival: boolean; clay: number }[] } | null;
  toast: string | null;
}
export interface UIActions {
  go(screen: Screen): void;
  startGorge(id: string, mode: Mode): void;
  startDaily(): void;
  resume(): void;
  setSettings(s: Partial<Settings>): void;
  select(kind: PieceKind | null): void;
  tool(t: BuildView['tool']): void;
  setShape(s: FrameShape): void;
  undo(): void; redo(): void;
  putBack(): void;           // replace everything that broke yesterday
  clearAll(): void;
  startTest(): void;         // take the frame away
  startFestival(): void;     // straight to the festival, for automated play
  handBack(): void;          // two banks: back to the left bank
  shout(): void;
  toggleFast(): void; togglePause(): void;
  next(): void;              // leave a result, festival or handover screen
  retryGorge(): void;
  retryNight(): void;        // rebuild the fallen bridge and hold the festival again
  quitToMap(): void;
  setOrder(o: TestKind[]): void; confirmOrder(): void;
  resetProgress(): void;
  quitApp(): void;
  copy(text: string): Promise<boolean>;
}
export interface UI { render(s: UIState): void }
export type CreateUI = (host: HTMLElement, act: UIActions, sound: (n: SoundName) => void) => UI;
