/** Shared vocabulary between the simulation, the campaign, the renderer and the interface. */
export type PieceKind = 'slab' | 'arch' | 'post' | 'cable' | 'brace' | 'spring';
export type FrameShape = 'low' | 'tall';
export type TestKind = 'weight' | 'band' | 'wind' | 'flood' | 'frost' | 'quake';
export type TrialKind = TestKind | 'festival';
export const PIECES: PieceKind[] = ['slab', 'arch', 'post', 'cable', 'brace', 'spring'];
export const TESTS: TestKind[] = ['weight', 'band', 'wind', 'flood', 'frost', 'quake'];

/**
 * Where a piece can sit. Joints run 0..bays (left cliff to right cliff), bays run 0..bays-1.
 *   slab:3        deck slab in bay 3
 *   arch:3        arch block in bay 3
 *   post:3        post standing on the arch under deck joint 3
 *   pier:3        post standing in the river under joint 3
 *   cable:3:L     cable from the left mast to deck joint 3
 *   brace:3       cross brace in bay 3
 *   spring:deckL | deckR | archL | archR
 */
export type SlotId = string;

export interface Piece { slot: SlotId; thick?: boolean }
export interface Design { shape: FrameShape; pieces: Piece[] }

export interface Level {
  id: string;
  name: string;
  /** one-line rule of the place, shown on the map */
  rule: string;
  /** a longer hint for the first morning */
  brief: string;
  bays: number;
  bay: number;
  hasFrame: boolean;
  hasRiver: boolean;
  /** joints with firm river bed under them, where a post can stand in the water */
  piers: number[];
  days: number;
  clay: number;
  light: number;
  stock: Record<PieceKind, number>;
  /** order in which the town brings its tests */
  order: TestKind[];
  /** how hard each test hits */
  cart: number;        // tonnes
  bandHz: number;      // steps per second
  band: number;        // tonnes of band
  gale: number;        // kN per metre of deck
  logs: number;        // kN peak per log
  frost: number;       // shrink strain
  quakeX: number;      // metres the far cliff moves away
  quakeY: number;      // metres the far cliff drops
  quakeZ: number;      // metres the far cliff slips sideways
  quakeRoll: number;   // radians the far cliff tips upstream
  quakeShake: number;  // metres of fast rattle, which stiff bridges feel most
  /** place rules */
  windBase: number;    // fraction of the gale that never stops
  ledge: number;       // kN the right cliff can hold, 0 = plenty
  thaw: number;        // fraction of frost that cycles in every test
  creep: number;       // metres the right cliff moves away per day
}

export const slotKind = (slot: SlotId): PieceKind => {
  const k = slot.split(':')[0];
  return k === 'pier' ? 'post' : (k as PieceKind);
};
export const slotIndex = (slot: SlotId): number => Number(slot.split(':')[1]);
