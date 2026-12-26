import type { PieceKind, TestKind, TrialKind } from '../sim/types.ts';
import type { Mode } from '../contracts.ts';

export const PIECE_NAME: Record<PieceKind, string> = {
  slab: 'Slab', arch: 'Arch block', post: 'Post', cable: 'Cable', brace: 'Brace', spring: 'Spring foot',
};
export const PIECE_GOOD: Record<PieceKind, string> = {
  slab: 'Carrying feet and wheels', arch: 'Being squeezed by heavy loads', post: 'Holding the deck up',
  cable: 'Pulling the deck up from a mast', brace: 'Stopping sway and twist', spring: 'Letting the ends move in frost and quakes',
};
export const PIECE_BAD: Record<PieceKind, string> = {
  slab: 'Long gaps, and strong wind', arch: 'Being pulled or bent', post: 'In the river, logs can hit it',
  cable: 'Pushing. It only pulls', brace: 'Carrying weight. It is thin', spring: 'Keeping the bridge stiff',
};
export const TEST_NAME: Record<TrialKind, string> = {
  weight: 'Cheese cart', band: 'Marching band', wind: 'Gale', flood: 'Flood', frost: 'Hard frost', quake: 'Small quake', festival: 'Lantern Festival',
};
export const TEST_LINE: Record<TestKind, string> = {
  weight: 'A heavy cart stops halfway across.',
  band: 'Marching feet shake a bridge that sways to the same beat.',
  wind: 'It pushes sideways and twists the deck.',
  flood: 'High water brings logs that hit whatever is in the river.',
  frost: 'Cold shrinks every piece, so tight bridges crack.',
  quake: 'The far cliff shifts. Stiff bridges rattle the most.',
};
export const MODE_NAME: Record<Mode, string> = { solo: 'Solo', banks: 'Two banks', customer: 'Bad customer', daily: 'Daily gap' };
export const MODE_LINE: Record<Mode, string> = {
  solo: 'One bridge, six tests, one festival.',
  banks: 'Two builders share a bridge, with a pole each.',
  customer: 'One picks the order of the tests. The other builds.',
  daily: 'The same gap for everyone today.',
};
/** How close to breaking, in words, matching the crackle scale on the how to play screen */
export const strainWord = (use: number): string =>
  use >= 1 ? 'about to break' : use >= 0.8 ? 'close to breaking' : use >= 0.45 ? 'working hard' : 'comfortable';
