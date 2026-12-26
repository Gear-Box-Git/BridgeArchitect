import type { FrameShape, PieceKind, TrialKind } from '../sim/types.ts';

const s = (w: number, ht: number, body: string, sw = 5) =>
  `<svg viewBox="0 0 ${w} ${ht}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" focusable="false">${body}</svg>`;

export const PIECE_ICON: Record<PieceKind, string> = {
  slab: s(96, 56, '<rect x="6" y="20" width="84" height="16" rx="4"/>'),
  arch: s(96, 56, '<path d="M28 10h40l10 36H18z"/>'),
  post: s(96, 56, '<path d="M34 5h28v8h-6v30h6v8H34v-8h6V13h-6z" stroke-width="4.5"/>'),
  cable: s(96, 56, '<path d="M8 10c22 38 58 38 80 0"/>'),
  brace: s(96, 56, '<path d="M20 8l56 40M76 8L20 48" stroke-width="7"/>'),
  spring: s(96, 56, '<path d="M27 6h42M27 50h42" stroke-width="6"/><path d="M36 14l26 7-26 8 26 7-26 7" stroke-width="4.5"/>'),
};

export const TEST_ICON: Record<TrialKind, string> = {
  weight: s(48, 48, '<path d="M4 31h34l6-6"/><circle cx="13" cy="38" r="5"/><circle cx="30" cy="38" r="5"/><path d="M21 17L29.500 8.500A12 12 0 1 0 33 17z"/>', 4),
  band: s(48, 48, '<ellipse cx="24" cy="18" rx="17" ry="7"/><path d="M7 18v16c0 4 8 7 17 7s17-3 17-7V18M13 24l5 15M35 24l-5 15M30 14L42 4M18 14L6 4"/>', 4),
  wind: s(48, 48, '<path d="M4 18h26a6 6 0 1 0-6-6M4 26h34a6 6 0 1 1-6 6M4 34h16a5 5 0 1 1-5 5"/>', 4),
  flood: s(48, 48, '<path d="M4 30c5-5 9-5 13 0s9 5 14 0 9-5 13 0M4 41c5-5 9-5 13 0s9 5 14 0 9-5 13 0"/><rect x="9" y="9" width="30" height="11" rx="5.500"/><path d="M33 9.500c-3 3-3 7 0 10"/>', 4),
  frost: s(48, 48, '<path d="M24 4v40M7 14l34 20M41 14L7 34M18 7l6 6 6-6M18 41l6-6 6 6"/>', 4),
  quake: s(48, 48, '<path d="M4 18h15l4 8-6 7 5 10H4zM44 11H27l3 9-6 7 6 16h14z"/>', 4),
  festival: s(48, 48, '<path d="M16 12h16M16 38h16M24 5v7M24 38v6"/><path d="M16 12c-9 8-9 18 0 26M32 12c9 8 9 18 0 26M24 12v26"/>', 4),
};

export const SHAPE_ICON: Record<FrameShape, string> = {
  low: s(48, 32, '<path d="M4 27c8-16 32-16 40 0"/>', 4.5),
  tall: s(48, 32, '<path d="M7 28C9-4 39-4 41 28"/>', 4.5),
};

export const ICON = {
  place: s(24, 24, '<path d="M12 4v16M4 12h16"/>', 3),
  remove: s(24, 24, '<path d="M5 7h14M9.500 7V4h5v3M7 7l1 13h8l1-13"/>', 2.6),
  thick: s(24, 24, '<path d="M4 6h16" stroke-width="2.200"/><path d="M5.500 15.500h13" stroke-width="8"/>', 3),
  undo: s(24, 24, '<path d="M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/>', 2.8),
  redo: s(24, 24, '<path d="M15 5l5 5-5 5M20 10H10a5 5 0 0 0 0 10h3"/>', 2.8),
  menu: s(24, 24, '<path d="M5 7h14M5 12h14M5 17h14"/>', 3),
  pause: s(24, 24, '<path d="M8.500 6v12M15.500 6v12"/>', 4),
  play: s(24, 24, '<path d="M8 5.500v13l10-6.500z"/>', 3),
  fast: s(24, 24, '<path d="M4 6v12l8-6zM13 6v12l8-6z"/>', 2.6),
  back: s(24, 24, '<path d="M14.500 5l-7 7 7 7"/>', 3.2),
  up: s(24, 24, '<path d="M5 15l7-7 7 7"/>', 3.2),
  down: s(24, 24, '<path d="M5 9l7 7 7-7"/>', 3.2),
  grip: s(24, 24, '<path d="M6 9h12M6 15h12"/>', 3),
  lock: s(24, 24, '<rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 2.8),
  check: s(24, 24, '<path d="M5 12.500l5 5L19.500 7"/>', 4),
  shout: s(24, 24, '<path d="M4 10v4h4l7 4.500v-13L8 10zM19 9.500c1 1.500 1 3.500 0 5"/>', 2.6),
  solo: s(48, 48, '<path d="M4 20h40M9 20v18M39 20v18M9 38c4-17 26-17 30 0"/>', 4),
  banks: s(48, 48, '<path d="M4 20h15M29 20h15M9 20v20M39 20v20M9 40c1-7 4-11 9-13M39 40c-1-7-4-11-9-13"/>', 4),
  customer: s(48, 48, '<rect x="9" y="6" width="30" height="37" rx="5"/><path d="M16 17l2.500 2.500 4-4.500M28 17h4M16 27h16M16 35h10"/>', 4),
  daily: s(48, 48, '<rect x="6" y="9" width="36" height="33" rx="5"/><path d="M6 19h36M15 5v8M33 5v8M14 35c3-9 17-9 20 0"/>', 4),
};

/** Maker's marks, as if painted under the glaze: broken double lines, a little off true. */
const mark = (frame: string, body: string) =>
  `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" focusable="false">${frame}<g stroke-width="5">${body}</g></svg>`;

export const MARK = {
  stood: mark(
    '<circle cx="50" cy="50" r="44" stroke-width="5" stroke-dasharray="118 5 90 4 56 6" transform="rotate(-70 50 50)"/><circle cx="50.500" cy="49.500" r="36.500" stroke-width="1.800" stroke-dasharray="70 3 120 4"/>',
    '<path d="M22 43c18-1.500 38-1.500 56 0" stroke-width="6"/><path d="M27 66c5-22 41-22 46 0"/><path d="M34 44v9M50 43v6M66 44v9" stroke-width="4"/><path d="M36 76c4-3 7-3 10 0s7 3 10 0 5-2 8-1" stroke-width="3"/><path d="M50 24v9M44 28.500h12" stroke-width="3.500"/>'),
  light: mark(
    '<path d="M12 9.500C37 7 64 7.500 89 10c2 26 1.500 54-1 79.500-25 2.500-51 2-77 .5C9 64 9.500 36 12 9.500z" stroke-width="5" stroke-dasharray="140 5 96 4 200 0"/><path d="M19 17c21-1.500 42-1.500 63 .5 1 22 1 43-.5 65-21 1.500-42 1-63.500 0C17 60 17 39 19 17z" stroke-width="1.800"/>',
    '<path d="M27 75C36 61 48 47 65 34"/><path d="M37 62c-6-18 8-34 37-37 1 24-11 40-32 39" stroke-width="4"/><path d="M47 50l-1-13M55 43l0-11M50 54l13-1M58 46l11-2" stroke-width="3"/>'),
  handsOff: mark(
    '<path d="M50 5c14 7 27 9 39 9 3 38-9 66-39 82C20 80 8 52 11 14c12 0 25-2 39-9z" stroke-width="5" stroke-dasharray="104 5 150 5"/><path d="M50 14c11 5 21 7 31 7 1 30-9 52-31 65-22-13-32-35-31-65 10 0 20-2 31-7z" stroke-width="1.800"/>',
    '<path d="M38 52V34c0-5 7-5 7 0v-5c0-5 7-5 7 0v3c0-5 7-5 7 0v6c0-4 6-4 6 0v16c0 12-6 18-14 18-7 0-11-4-14-10l-7-12c-2-4 3-7 6-3z" stroke-width="4"/><path d="M45 34v13M52 32v15M59 38v9" stroke-width="3"/>'),
};

/** Four looks of the same block, from clean glaze to broken. */
const block = (cracks: string, sw: number, body = '<rect x="4" y="4" width="112" height="68" rx="9" fill="#f7f4ea" stroke="#c9c9d6" stroke-width="2"/>') =>
  `<svg viewBox="0 0 120 76" fill="none" focusable="false">${body}<path d="M22 61h76" stroke="#1d3fb4" stroke-width="5" stroke-linecap="round"/><path d="${cracks}" stroke="#1d3fb4" stroke-width="${sw}" stroke-linejoin="round"/></svg>`;
export const CRACKLE = [
  block('', 0),
  block('M44 5l5 14-9 13 7 17M49 19l19 5 12-10 3-9M68 24l3 16 18 8M71 40L47 49', 1.8),
  block('M5 24l16 4 9-12-2-12M21 28l3 17-19 8M24 45l16 6 9-13-19-22M49 38l-3-19 15-14M46 19l-16-3M49 38l19 5 5-19-12-19M73 24l19 1 6-20M92 25l5 16 19-6M97 41l-15 11-14-9M40 51l4 21M82 52l3 20M82 52l-18 8-4 12M97 41l8 14 11 3', 3.4),
  block('M10 20l14 8 10-10M24 28l2 20M80 50l14-9 14 4M94 41l-4-19', 3.4,
    '<path d="M12 6h38l-7 18 9 15-12 32H12a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8zM66 10l44-4c4 0 6 4 6 8l-3 50c0 5-4 8-8 8H62l10-24-11-18z" fill="#f7f4ea" stroke="#c9c9d6" stroke-width="2"/>'),
];

export const MOUSE = (which: 'left' | 'right' | 'wheel' | 'drag') => s(48, 48,
  `<rect x="13" y="5" width="22" height="38" rx="11"/><path d="M13 20h22M24 5v15"/>${
    which === 'left' ? '<path d="M13 20v-4A11 11 0 0 1 24 5v15z" fill="#f6b21b"/>'
    : which === 'right' ? '<path d="M35 20v-4A11 11 0 0 0 24 5v15z" fill="#f6b21b"/>'
    : which === 'wheel' ? '<rect x="21" y="9" width="6" height="11" rx="3" fill="#f6b21b"/>'
    : '<path d="M7 20l-4 4 4 4M41 20l4 4-4 4"/>'}`, 3);
