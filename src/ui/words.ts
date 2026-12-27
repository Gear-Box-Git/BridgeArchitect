import type { How, Stress } from '../sim/bridge.ts';
import * as P from '../sim/params.ts';
import { kindOf, type Level, type Piece, type PieceId, type PieceKind, type Pt, type TestKind, type TrialKind } from '../sim/types.ts';
import type { Mode } from '../contracts.ts';

export const PIECE_NAME: Record<PieceKind, string> = { slab: 'Slab', arch: 'Arch block', post: 'Post', cable: 'Cable', brace: 'Brace', spring: 'Spring foot' };
export const TEST_NAME: Record<TrialKind, string> = {
  weight: 'Cheese cart', band: 'Marching band', wind: 'Gale', flood: 'Flood', frost: 'Hard frost', quake: 'Small quake', festival: 'Lantern Festival',
};
export const MODE_NAME: Record<Mode, string> = { solo: 'Solo', banks: 'Two banks', customer: 'Bad customer', daily: 'Daily gap' };
export const MODE_LINE: Record<Mode, string> = {
  solo: 'Ten gaps. Your drawings, your problem.',
  banks: 'Two designers, half a bridge each, and a pole each.',
  customer: 'You pick the tests. The other one has to pass them.',
  daily: 'The same gap for everyone today.',
};
const mm = (m: number) => `${Math.round(m * 1000)} mm`;
const dec = (n: number) => String(Math.round(n * 10) / 10);
/** The size of a test in numbers. */
export const LOAD: Record<TestKind, (l: Level) => string> = {
  weight: (l) => `${dec(l.cart)} t, stops midway`,
  band: (l) => `${dec(l.band)} t at ${dec(l.bandHz)} Hz`,
  wind: (l) => `${dec(l.gale)} kN per metre, sideways`,
  flood: (l) => (l.hasRiver ? `+${dec(l.flood)} m, ${l.logs} kN logs` : `${l.logs} kN rocks`),
  frost: (l) => `shrinks ${dec(l.frost * 1000)} mm per metre`,
  quake: (l) => `right cliff moves ${mm(l.quakeX)}`,
};
/** The longest piece the kilns fire; the handbook has the rest. */
export const spec = (k: PieceKind): string => (k === 'spring' ? `${dec(P.MASS.spring)} t` : `to ${P.REACH[k]} m`);

/** Where along the gap, measured the way a surveyor would: metres from the left edge. */
export function placeName(l: Level, a: Pt, b: Pt): string {
  const x = (a[0] + b[0]) / 2 + l.span / 2;
  return x < 0 ? 'on the left bank' : x > l.span ? 'on the right bank' : `at ${dec(x)} m`;
}
export function pieceName(l: Level, id: PieceId | 'ledge', p?: Piece): string {
  if (id === 'ledge') return 'The right cliff';
  const n = PIECE_NAME[kindOf(id)];
  return p ? `${n} ${placeName(l, p.a, p.b)}` : n;
}
const HOW: Record<How, string> = { bent: 'bending', pulled: 'pulling', squeezed: 'squeezing', buckled: 'buckling', shoved: 'being shoved off its seat', folded: 'folding up' };
export const howWord = (s: Pick<Stress, 'how' | 'force'>): string => {
  if (s.how === 'shoved' || s.how === 'folded') return HOW[s.how];
  const force = `${Math.round(Math.abs(s.force))} kN ${s.force >= 0 ? 'pull' : 'squeeze'}`;
  return s.how === 'pulled' || s.how === 'squeezed' ? force : `${HOW[s.how]}, ${force}`;
};
const BROKE: Record<How, string> = { bent: 'Bent until it cracked', pulled: 'Pulled apart', squeezed: 'Crushed', buckled: 'Buckled sideways', shoved: 'Shoved off its seat', folded: 'The frame folded up around it' };
export const brokeWord = (id: PieceId | 'ledge', how: How, force: number): string =>
  id === 'ledge' ? `Pushed past what it can hold, at ${Math.round(Math.abs(force))} kN` : how === 'folded' || how === 'shoved' || Math.abs(force) < 1 ? BROKE[how] : `${BROKE[how]}, with ${Math.round(Math.abs(force))} kN of ${force >= 0 ? 'pull' : 'squeeze'} in it`;
