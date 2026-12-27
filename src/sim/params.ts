import type { PieceKind } from './types.ts';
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
export const THICK = { A: 1.45, I: 1.9, S: 1.6, mass: 1.5 };

/** What each kind bears when pulled along its length, kN. Blocks are only stacked, so they come apart. */
export const PULL = { slab: 130, arch: 35, post: 35 };

/** Cable and brace members */
export const CABLE = { EA: 1.1e5, strength: 95, pre: 3 };
export const BRACE = { EA: 4e4, tension: 28, squeeze: 28, flat: 0.8 };

/** End supports: x, y, z, rx, ry, rz stiffness */
export const SUPPORT = {
  deck: [3e5, 8e5, 8e5, 6e5, 8e4, 1.5e4],
  deckSpring: [1e3, 2e3, 3e3, 5e3, 1e4, 2e3],
  arch: [5e5, 1e6, 1e6, 6e5, 1e5, 2.5e4],
  archSpring: [6e3, 6e3, 6e3, 1e4, 2e4, 5e3],
};

/** What a spring foot can take before it jumps off its seat, kN: pushed sideways, and on top of its resting load. */
export const SEAT = { road: { side: 6, lift: 40 }, rock: { side: 12, lift: 70 } };

/** Clay in tonnes per metre of piece; a spring foot costs the same everywhere. */
export const MASS: Record<PieceKind, number> = { slab: 0.43, arch: 0.5, post: 0.13, cable: 0.05, brace: 0.12, spring: 0.6 };
/** The longest single piece the kilns can fire, metres. */
export const REACH: Record<PieceKind, number> = { slab: 4.5, arch: 4.5, post: 6, cable: 26, brace: 6.5, spring: 0 };
/** Steepest road a goat will pull a cart up. */
export const STEEP = 1 / 3;

export const WATER_Y = -10.5;
export const BED_Y = -13;
/** how high anyone may build, metres above the road */
export const SKY = 11;
export const HALF_W = 1.35;

/** The pole: preload in kN and stiffness once it is against the bridge. */
export const POLE = { push: 16, k: 9000, side: 8000, speed: 9, steady: 0.75 };

/** The rumble's fast rattle sweeps between these pitches, Hz. */
export const RATTLE = { from: 5, to: 9 };

/**
 * Joints are bedded, not welded: how much of its bending stiffness a piece shows its neighbours in the plane of
 * the bridge. Without this give, porcelain cracks at the first millimetre of settlement whatever the design.
 */
export const GIVE = { slab: 0.3, arch: 0.35, post: 0.04 };
