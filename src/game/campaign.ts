import { canThicken, clay, countKind, has, slotProblem } from '../sim/bridge.ts';
import { PIECES, slotIndex, slotKind, type Design, type Level, type PieceKind, type SlotId, type TestKind, type TrialKind } from '../sim/types.ts';
import type { Mode, Stamps } from '../contracts.ts';

/** The calendar of one gorge: which test comes tomorrow, what has been passed and what broke. Plain data, so it can be saved. */
export interface Run {
  levelId: string;
  mode: Mode;
  day: number;
  /** tests still to pass, tomorrow's first */
  queue: TestKind[];
  passed: TestKind[];
  design: Design;
  /** pieces lost in yesterday's test, ready to be put back */
  lost: { slot: SlotId; thick?: boolean }[];
  advice: string | null;
  tried: number;
  /** which architect builds next in two-player modes */
  turn: 0 | 1;
  daily?: string;
}

export const emptyDesign = (): Design => ({ shape: 'low', pieces: [] });
export const newRun = (l: Level, mode: Mode, order: TestKind[] = l.order): Run => ({
  levelId: l.id, mode, day: 1, queue: [...order], passed: [], design: emptyDesign(), lost: [], advice: null, tried: 0, turn: 0,
});

/** The last day is always the festival, whatever is still unpassed. */
export const tomorrow = (l: Level, r: Run): TrialKind => (r.day >= l.days || !r.queue.length ? 'festival' : r.queue[0]);

export function finishTest(l: Level, r: Run, passed: boolean, lost: Run['lost'], advice: string | null): void {
  const kind = r.queue[0];
  r.tried++;
  if (passed) { r.queue.shift(); r.passed.push(kind); }
  // a failed test comes back the very next day
  r.lost = lost;
  r.design = { ...r.design, pieces: r.design.pieces.filter((p) => !lost.some((q) => q.slot === p.slot)) };
  r.advice = advice;
  r.day = Math.min(l.days, r.day + 1);
  r.turn = r.turn ? 0 : 1;
}

export const stampsFor = (l: Level, d: Design, stood: boolean, usedPole: boolean): Stamps => ({
  stood, light: stood && clay(d) < l.light, handsOff: stood && !usedPole,
});

// ---------- editing ----------
export const left = (l: Level, d: Design, k: PieceKind) => l.stock[k] - countKind(d, k);

/** Why this piece cannot go here, or null. */
export function placeProblem(l: Level, d: Design, slot: SlotId, extra = 0): string | null {
  const p = slotProblem(l, d, slot);
  if (p) return p;
  if (left(l, d, slotKind(slot)) <= 0) return 'None of these left';
  if (clay({ ...d, pieces: [...d.pieces, { slot }] }) + extra > l.clay + 1e-9) return 'Not enough clay';
  return null;
}
export function place(d: Design, slot: SlotId, thick = false): Design {
  return { ...d, pieces: [...d.pieces, thick ? { slot, thick } : { slot }] };
}
/** Taking an arch block away also takes the posts that stood on it. */
export function remove(l: Level, d: Design, slot: SlotId): Design {
  let next: Design = { ...d, pieces: d.pieces.filter((p) => p.slot !== slot) };
  next = { ...next, pieces: next.pieces.filter((p) => slotProblem(l, { ...next, pieces: next.pieces.filter((q) => q !== p) }, p.slot) === null) };
  return next;
}
export function toggleThick(l: Level, d: Design, slot: SlotId): Design | null {
  if (!canThicken(slot)) return null;
  const next = { ...d, pieces: d.pieces.map((p) => (p.slot === slot ? (p.thick ? { slot } : { slot, thick: true }) : p)) };
  return clay(next) > l.clay + 1e-9 ? null : next;
}
export function notReady(l: Level, d: Design): string | null {
  let gaps = 0;
  for (let i = 0; i < l.bays; i++) if (!has(d, `slab:${i}`)) gaps++;
  if (gaps) return gaps === 1 ? 'One gap in the deck' : `${gaps} gaps in the deck`;
  if (!PIECES.every((k) => countKind(d, k) <= l.stock[k])) return 'Too many pieces';
  return null;
}
/** A warning that does not stop the test. */
export function warning(l: Level, d: Design): string | null {
  if (!l.hasFrame) return null;
  const n = countKind(d, 'arch');
  if (n && n < l.bays) return 'The arch is not closed yet';
  return null;
}
/** Which bank a slot belongs to in the two-player mode. The middle piece belongs to both. */
export function bankOf(l: Level, slot: SlotId): 0 | 1 | null {
  const k = slot.split(':')[0];
  if (k === 'spring') return slot.endsWith('L') ? 0 : 1;
  const i = slotIndex(slot), mid = k === 'slab' || k === 'arch' || k === 'brace' ? (l.bays - 1) / 2 : l.bays / 2;
  return i < mid ? 0 : i > mid ? 1 : null;
}

// ---------- words about failures ----------
export function pieceName(l: Level, slot: SlotId | null): string {
  if (!slot) return 'Nothing';
  if (slot === 'ledge') return 'The right ledge';
  const [k, a] = slot.split(':'), i = Number(a), t = k === 'slab' || k === 'arch' || k === 'brace' ? (i + 0.5) / l.bays : i / l.bays;
  const where = t < 0.2 ? 'Left' : t < 0.42 ? 'Left-hand' : t <= 0.58 ? 'Middle' : t <= 0.8 ? 'Right-hand' : 'Right';
  switch (k) {
    case 'slab': return `${where} slab`;
    case 'arch': return Math.abs(t - 0.5) < 0.09 ? 'Top block' : t < 0.12 || t > 0.88 ? `${where} foot of the arch` : `${where} arch block`;
    case 'post': return `${where} post`;
    case 'pier': return `${where} river post`;
    case 'cable': return `${slot.endsWith('L') ? 'Left' : 'Right'} mast cable`;
    case 'brace': return `${where} brace`;
    default: return 'Spring foot';
  }
}
/** One sentence on why it went, and one on what to try. */
export function explain(l: Level, kind: TrialKind, d: Design, first: SlotId | null): { why: string; fix: string } {
  const k = first?.split(':')[0], springs = countKind(d, 'spring'), braces = countKind(d, 'brace');
  const archOpen = l.hasFrame && countKind(d, 'arch') < l.bays;
  if (first === 'ledge') return { why: 'The ledge crumbled under the weight', fix: 'Move weight to the left: cables from the left mast, a taller arch, or fewer heavy pieces on the right.' };
  if (archOpen && k !== 'pier') return { why: 'The arch was never closed', fix: 'An arch only works when every block is in, from cliff to cliff.' };
  const why: Record<string, string> = {
    slab: 'It bent until it cracked from below', arch: 'It was bent, not squeezed', post: 'It was pushed sideways',
    pier: kind === 'flood' ? 'A log hit it' : 'It was pushed sideways', cable: 'It was pulled too hard', brace: 'It was stretched too far',
  };
  const fix: Record<TrialKind, string> = {
    weight: l.piers.length ? 'Posts in the river share the load, and braces stiffen the arch.' : 'Leave no long gap between cables, and thicken the slabs.',
    band: springs ? 'Spring feet let the rhythm in. Take them out, or brace both ends.' : 'Brace both ends to move the sway away from the beat.',
    wind: springs ? 'Spring feet slip in the gale. Use firm feet and brace both ends.' : 'Brace both ends to stop the twist.',
    flood: k === 'pier' ? 'Take the posts out of the river before the flood.' : l.hasRiver ? 'Keep everything low out of the water. A low arch sits higher at the feet.' : 'Thicken the slabs and brace both ends.',
    frost: springs < 2 ? 'Spring feet give the bridge room to shrink.' : 'Take out what holds it stiff: river posts and spare braces.',
    quake: braces ? 'Braces make it stiff. Take them out and add spring feet.' : springs < 2 ? 'Spring feet let the ends follow the cliff.' : 'Take out what holds it stiff.',
    festival: 'Firm feet and braces answer the band and the wind. River posts help with the cart.',
  };
  return { why: k ? why[k] ?? 'It could not take the strain' : 'It could not take the strain', fix: fix[kind] };
}
