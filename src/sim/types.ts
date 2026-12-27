/** Shared vocabulary between the simulation, the drawing board, the renderer and the interface. */
export type PieceKind = 'slab' | 'arch' | 'post' | 'cable' | 'brace' | 'spring';
export type TestKind = 'weight' | 'band' | 'wind' | 'flood' | 'frost' | 'quake';
export type TrialKind = TestKind | 'festival';
export const PIECES: PieceKind[] = ['slab', 'arch', 'post', 'cable', 'brace', 'spring'];
export const TESTS: TestKind[] = ['weight', 'band', 'wind', 'flood', 'frost', 'quake'];

/** A point on the drawing grid, whole metres. x runs along the bridge from the middle of the gap, y up from road level. */
export type Pt = readonly [number, number];
export const same = (a: Pt, b: Pt) => a[0] === b[0] && a[1] === b[1];
export const ptKey = (p: Pt) => `${p[0]},${p[1]}`;

/** A straight piece between two joints. A spring foot sits on one anchor, so both its ends are that anchor. */
export interface Piece { kind: PieceKind; a: Pt; b: Pt; thick?: boolean }
export interface Design { pieces: Piece[] }
/** `slab:-3,0>0,0`. Ends are kept in reading order (left to right, then bottom to top), so an id is unique. */
export type PieceId = string;
export const idOf = (p: Piece): PieceId => `${p.kind}:${ptKey(p.a)}>${ptKey(p.b)}`;
export const kindOf = (id: PieceId): PieceKind => id.split(':')[0] as PieceKind;
export const make = (kind: PieceKind, a: Pt, b: Pt, thick = false): Piece => {
  const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? [a, b] : [b, a];
  return thick ? { kind, a: p, b: q, thick } : { kind, a: p, b: q };
};
export const lengthOf = (p: { a: Pt; b: Pt }) => Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);

/** Somewhere the ground will hold a bridge. `road` marks the two ends of the road. */
export interface Anchor { at: Pt; side: 'L' | 'R' | 'bed' | 'rock'; road?: true }
/** Space the client needs kept clear. */
export interface Zone { x0: number; x1: number; y0: number; y1: number; why: string; kind: 'boats' | 'flags' }
/** A stack of rock standing in the gap; its flat top is at `top`. */
export interface Stack { x: number; half: number; top: number }
export type LookId = 'potters' | 'narrows' | 'ledge' | 'icehouse' | 'shelf' | 'drop';

export interface Level {
  id: string;
  name: string;
  look: LookId;
  /** what makes the site awkward, one line, shown on the map */
  rule: string;
  /** the client's letter: what they need, never how to do it */
  brief: string;
  span: number;
  /** road height at each bank */
  banks: readonly [number, number];
  hasRiver: boolean;
  anchors: Anchor[];
  zones: Zone[];
  stack: Stack | null;
  /** most clay the client pays for, and the mark for the Light stamp */
  clay: number;
  light: number;
  /** pieces in short supply; anything not listed is unlimited, 0 means the client will not have it */
  stock: Partial<Record<PieceKind, number>>;
  /** what one finished bridge has to stand up to */
  tests: TestKind[];
  /** how hard each test hits */
  cart: number;        // tonnes
  bandHz: number;      // steps per second
  band: number;        // tonnes of band
  gale: number;        // kN per metre of deck
  logs: number;        // kN peak per log
  flood: number;       // metres the water rises
  frost: number;       // shrink strain
  quakeX: number;      // metres the right cliff moves away
  quakeY: number;      // metres it drops
  quakeZ: number;      // metres it slips sideways
  quakeRoll: number;   // radians it tips upstream
  quakeShake: number;  // metres of fast rattle, which stiff bridges feel most
  /** place rules */
  windBase: number;    // fraction of the gale that never stops
  ledge: number;       // kN the right cliff can hold, 0 = plenty
  thaw: number;        // fraction of the frost that comes and goes in every test
}
