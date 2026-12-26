# Balance

All numbers come from the same solver the game runs. *Use* is the highest share of strength any piece reached
(1 = nominal limit; damage builds above 0.9 and a piece snaps at once at 1.6). *Score* is `0.6 × use + 0.4 × damage`
for a design that stands, and `1 + use` for one where something would snap, so anything over 1 is a failure.
A score is always for bare hands-off play: no pole, no shout.

## What each part is for

| Part | Helps | Hurts | Why |
|---|---|---|---|
| River posts | cart | flood; also frost and rumble when the feet are firm | trimmed to meet the settled arch, so they share the load on top but not the arch's own weight; logs snap them |
| Cross braces | band, gale | rumble on spring feet; full bracing always fails there | a stiff bridge passes the cliff's twist straight to its feet and shoves them off their seats |
| Spring feet | frost, rumble, creep | gale, and often the band | they stretch freely lengthwise, but the seat only takes so much sideways push, and they bring slow bounces back near the beat |
| Left-hand cables | Weak Ledge | frost, rumble | they lift the deck off the right cliff but shrink and pull |

The gale needs firm feet, and frost needs soft ones. That single conflict is what stops one design from passing everything;
the other trade-offs decide which of the firm or soft designs is right for the day.

## Worked answers

Replayed by `tests/proof.test.ts` with breaking on. Where the cliff creeps (Rumble Shelf) both the test's own day and day 12
are replayed and the worse is shown; elsewhere the day changes nothing.

### Potters’ Gap (8 bays)

| Test | Clay | Use | Weakest | Answer |
|---|---|---|---|---|
| weight | 30.8 t | 0.68 | arch:4 | Two posts in the river hold up the middle, where the cart stops. |
| flood | 25.2 t | 0.05 | arch:7 | Take the posts out of the river and the logs have nothing to hit. |
| band | 26.4 t | 0.15 | slab:5 | One cross brace at each end lifts the sway well above the band’s beat. |
| wind | 27.6 t | 0.82 | slab:0 | Braces at both ends and firm feet keep the deck from twisting in the gale. |
| frost | 27.6 t | 0.31 | arch:3 | Spring feet at all four corners let the bridge shrink without tearing. |
| quake | 27.6 t | 0.59 | post:1 | Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats. |
| festival | 27.6 t | 0.71 | arch:3 | Two braces at each end answer both the band and the wind. |
| light | 26.4 t | 0.98 | arch:2 | A plain arch with one brace at each end is enough. |

### Whistling Narrows (9 bays)

| Test | Clay | Use | Weakest | Answer |
|---|---|---|---|---|
| wind | 30.8 t | 0.82 | slab:0 | Braces at both ends and firm feet keep the deck from twisting in the gale. |
| weight | 36.4 t | 0.93 | arch:3 | A heavy cart needs river posts under the middle and two braces at each end. |
| frost | 30.8 t | 0.79 | spring:deckL | Spring feet at all four corners let the bridge shrink without tearing. |
| band | 30.8 t | 0.34 | slab:8 | Two braces at each end lift the sway well above the band’s beat. |
| flood | 29.6 t | 0.23 | slab:8 | No posts in the river for the logs to hit; the braces only have the side wind to hold. |
| quake | 30.8 t | 0.93 | spring:deckL | Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats. |
| festival | 36.4 t | 0.95 | pier:3 | River posts for the cart and braces for the band; there are no logs tonight. |
| light | 33.3 t | 1.03 | arch:3 | Three braces at each end do the work of the river posts. |

### Weak Ledge (10 bays)

| Test | Clay | Use | Weakest | Answer |
|---|---|---|---|---|
| band | 35.6 t | 0.86 | ledge | Cables from the left mast take weight off the ledge, and braces lift the sway off the beat. |
| weight | 35.6 t | 0.77 | ledge | A tall arch pushes less on the ledge, and left-hand cables lift the middle. |
| quake | 34.0 t | 0.88 | ledge | A tall arch rests lightly on the ledge while spring feet follow the cliff. |
| flood | 35.6 t | 0.77 | ledge | A low arch stays above the logs, and left-hand cables ease the ledge. |
| wind | 35.6 t | 0.95 | arch:9 | Braced ends stand firm in the gale while left-hand cables ease the ledge. |
| frost | 34.0 t | 0.85 | ledge | A tall arch rests lightly on the ledge while spring feet let it shrink. |
| festival | 35.6 t | 0.86 | arch:3 | A tall, braced arch with cables from the left mast keeps the ledge happy all evening. |
| light | 33.6 t | 0.89 | ledge | A tall, braced arch with one long cable; the posts beside the cliffs can be spared. |

### Icehouse Ford (9 bays)

| Test | Clay | Use | Weakest | Answer |
|---|---|---|---|---|
| frost | 30.8 t | 0.32 | arch:3 | Spring feet at all four corners let the bridge shrink without tearing. |
| band | 30.8 t | 0.51 | slab:6 | Firm feet and braces keep the bridge off the beat. |
| weight | 35.2 t | 0.95 | arch:7 | River posts carry the cart, and springs on the right let the frost pull. |
| quake | 30.8 t | 0.61 | post:8 | Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats. |
| wind | 30.8 t | 0.93 | slab:0 | Firm feet and braced ends hold still in the gale. |
| flood | 30.8 t | 0.07 | post:8 | Nothing stands in the river, and springs take care of the frost. |
| festival | 30.8 t | 0.84 | slab:8 | Firm feet and two braces at each end answer the band and the wind. |
| light | 30.8 t | 0.84 | slab:8 | Two braces at each end and nothing in the river. |

### Rumble Shelf (10 bays)

| Test | Clay | Use | Weakest | Answer |
|---|---|---|---|---|
| quake | 34.0 t | 0.72 | spring:deckR | Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats. |
| wind | 34.0 t | 1.01 | slab:0 | Braced ends and firm feet hold still in the gale. |
| weight | 35.2 t | 0.84 | arch:5 | Springs under the deck give way to the creeping cliff, and braces stiffen the arch for the cart. |
| frost | 34.0 t | 0.29 | post:2 | Spring feet at all four corners let the bridge shrink without tearing. |
| flood | 34.0 t | 0.08 | arch:0 | A low arch and nothing in the river give the logs no target. |
| band | 34.0 t | 0.62 | slab:7 | Two braces at each end lift the sway well above the band’s beat. |
| festival | 34.0 t | 0.96 | slab:4 | Two braces at each end on firm feet. |
| light | 33.2 t | 1.05 | slab:0 | Two braces at each end; the posts beside the cliffs can be spared. |

### The Long Drop (13 bays)

| Test | Clay | Use | Weakest | Answer |
|---|---|---|---|---|
| weight | 29.3 t | 0.79 | slab:11 | Cables shared between both masts and thick slabs carry the cart. |
| frost | 22.1 t | 0.64 | slab:0 | Springs under both ends of the deck let it shrink. |
| wind | 31.7 t | 1.00 | slab:12 | Thick slabs, braced ends and firm feet stand up to the gale. |
| band | 29.3 t | 0.62 | slab:11 | Firm ends and thick slabs barely bounce under the band. |
| quake | 22.1 t | 0.89 | slab:1 | Springs under both ends of the deck follow the moving cliff. |
| flood | 31.7 t | 0.99 | slab:0 | Thick slabs and braced, firm ends shrug off the logs that come over the falls. |
| festival | 31.7 t | 0.92 | slab:12 | Thick slabs, firm ends and two braces at each end. |
| light | 31.7 t | 0.92 | slab:12 | The same bridge is already light: there is no arch to pay for. |

`light` is a festival design under 34 t: it stands hands-off, so all three stamps can be earned together.

## Can one design pass everything?

`scripts/adversary.ts` anneals over every legal design (any slot, thickness and frame shape within clay and stock), starting from
the stored answers, crossings of two answers and earlier near misses. Two kinds of run, 40 to 50 s each:

- *all six*: minimise the worst score over the six tests;
- *gale + frost*: only the two tests that conflict most. If no design passes these two, none passes six.

Each test ran on the day it would come if nothing ever failed, which is the kindest case for the player.

| Gorge | Best worst score over all six | All six: runs / designs | Gale + frost: runs / designs | Best on gale + frost alone |
|---|---|---|---|---|
| Potters’ Gap | 2.6 | 1 / 280 | 1 / 539 | 2.258 |
| Whistling Narrows | 2.92 | 1 / 312 | 1 / 415 | 2.924 |
| Weak Ledge | 2.42 | 1 / 335 | 3 / 1830 | 2.049 |
| Icehouse Ford | 2.39 | 1 / 269 | 1 / 544 | 2.428 |
| Rumble Shelf | 2.4 | 1 / 284 | 2 / 999 | 0.955 |
| The Long Drop | 2.6 | 1 / 240 | 1 / 440 | 2.363 |

Two later Rumble Shelf runs (689 more designs) ended at 2.34 and 2.32, still failing.

That is 6487 designs in the table on the current numbers, on top of about 20,000 on the tuning before the post collars and the pole
were changed. This is strong search evidence, not a mathematical proof. On Rumble Shelf one design does pass both the gale and
the frost; it breaks in the cart test and the rumble. The nearest misses are stored in `NEAREST` in `src/sim/solutions.ts`
and `tests/proof.test.ts` checks that each still fails.

## The pole

`scripts/pilot.ts` plays marginal bridges with no help and with a simple player who props the brightest piece.
On day one a plain arch breaks under the cart alone and stands when the player keeps the pole under the brightest crackle.
Just following the cart, or holding one spot, mostly fails: the arch cracks away from the load. In a gale the
place to hold is the middle of the bridge.

A simple player (looks three times a second, props the worst piece) saved 13 of 109 failing cases across six ordinary designs in
the five arch gorges, and spoiled 1. Before held pieces were steadied it saved 7 and spoiled 2. The stored answers and near misses
were also replayed with this player: no design passed more than five of the six tests.
