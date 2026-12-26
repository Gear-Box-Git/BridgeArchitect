import type { FrameShape, PieceKind } from './types.ts';
import type { Section } from './frame.ts';

/** Everything that decides how porcelain behaves lives here, so balancing touches one file. */
export const DT = 1 / 120;
export const G = 9.81;

const E = 2e7, Gs = 8e6;

export interface Material {
  sec: Section;
  /** section moduli: vertical bending, sideways bending, twisting */
  Sz: number; Sy: number; St: number;
  /** strength pulled and squeezed, kN/m² */
  ft: number; fc: number;
}

const mat = (A: number, Iz: number, Iy: number, J: number, cz: number, cy: number, ft: number, fc: number): Material => ({
  sec: { E, G: Gs, A, Iz, Iy, J },
  Sz: Iz / cz, Sy: Iy / cy, St: J / Math.max(cz, cy), ft, fc,
});

export const SLAB = mat(0.34, 0.65e-3, 1.6e-3, 3e-3, 0.075, 0.1, 2600, 16000);
export const ARCH = mat(0.60, 1.5e-3, 5e-3, 5e-3, 0.10, 0.15, 1500, 9000);
export const POST = mat(0.12, 0.6e-4, 8e-4, 8e-4, 0.05, 0.2, 2600, 9000);
export const PIER = mat(0.34, 1.6e-3, 3e-3, 4e-3, 0.16, 0.25, 2200, 6000);

export const THICK = { A: 1.45, I: 1.9, S: 1.6, mass: 1.5 };

/** river posts are cut to meet the arch once it has settled; this is the most they can be cut short, metres */
export const PIER_CUT = 0.012;

/** Cable and brace members */
export const CABLE = { EA: 5.2e4, strength: 95, pre: 14 };
export const BRACE = { EA: 2.5e4, tension: 28, squeeze: 28, flat: 0.8 };

/** End supports: x, y, z, rx, ry, rz stiffness */
export const SUPPORT = {
  deck: [3e5, 8e5, 8e5, 6e5, 8e4, 1.5e4],
  deckSpring: [1e3, 2e3, 3e3, 5e3, 1e4, 2e3],
  arch: [5e5, 1e6, 1e6, 6e5, 1e5, 2.5e4],
  archSpring: [6e3, 6e3, 6e3, 1e4, 2e4, 5e3],
};

/** What a spring foot can take before it jumps off its seat, kN: pushed sideways, and on top of its resting load.
 * `bare` is a deck foot in a gorge with no arch below to share the shove. */
export const SEAT = { deck: { side: 6, lift: 40 }, arch: { side: 12, lift: 70 }, bare: { side: 5, lift: 40 } };

/** Clay per piece in tonnes. */
export const MASS: Record<PieceKind | 'pier', number> = {
  slab: 1.3, arch: 1.5, post: 0.4, pier: 2.8, cable: 0.4, brace: 0.6, spring: 0.6,
};

export const DECK_Y = 0;
export const CROWN_GAP = 1.5;
export const RISE: Record<FrameShape, number> = { low: 4.6, tall: 7.4 };
export const WATER_Y = -10.5;
export const FLOOD_RISE = 2.6;
export const BED_Y = -13;
export const MAST_H = 9;
export const HALF_W = 1.35;

/** The pole: preload in kN and stiffness once it is against the bridge. */
export const POLE = { push: 16, k: 9000, side: 8000, speed: 9, steady: 0.75 };

/** The rumble's fast rattle sweeps between these pitches, Hz. */
export const RATTLE = { from: 5, to: 9 };

/** Post collars rock: how much of its full bending stiffness a post shows to the deck and arch. */
export const ROCK = 0.35;
