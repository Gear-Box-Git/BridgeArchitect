/** Everyone and everything that moves on the bridge and in the river. */
import type { Cast, Quality } from '../contracts.ts';
import { architect } from './cast/architect.ts';
import { createCart } from './cast/cart.ts';
import { createKit } from './cast/kit.ts';
import { bandMember } from './cast/people.ts';
import { deckLamp, log, note, riverLantern } from './cast/props.ts';

export function createCast(quality: Quality): Cast {
  const kit = createKit(quality);
  return {
    architect: (variant, basket) => architect(kit, variant, basket),
    bandMember: (index) => bandMember(kit, index),
    cart: () => createCart(kit),
    log: () => log(kit),
    riverLantern: () => riverLantern(kit),
    deckLamp: () => deckLamp(kit),
    note: (red) => note(kit, red),
    dispose: () => kit.dispose(),
  };
}
