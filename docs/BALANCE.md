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

| Test | Clay | Use | Score | Weakest | Answer |
|---|---|---|---|---|---|
| weight | 30.8 t | 0.38 | 0.23 | arch:5 | Two posts in the river hold up the middle, where the cart stops. |
| flood | 25.2 t | 0.08 | 0.05 | post:7 | Take the posts out of the river and the logs have nothing to hit. |
| band | 26.4 t | 0.22 | 0.13 | post:6 | One cross brace at each end lifts the sway well above the band’s beat. |
| wind | 27.6 t | 0.82 | 0.49 | slab:0 | Braces at both ends and firm feet keep the deck from twisting in the gale. |
| frost | 27.6 t | 0.63 | 0.38 | post:7 | Spring feet at all four corners let the bridge shrink without tearing. |
| quake | 27.6 t | 0.92 | 0.55 | post:7 | Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats. |
| festival | 27.6 t | 0.58 | 0.35 | slab:0 | Two braces at each end answer both the band and the wind. |
| light | 26.4 t | 0.72 | 0.43 | post:2 | A plain arch with one brace at each end is enough. |

### Whistling Narrows (9)

| Test | Clay | Use | Score | Weakest | Answer |
|---|---|---|---|---|---|
| wind | 30.8 t | 0.82 | 0.49 | slab:0 | Braces at both ends and firm feet keep the deck from twisting in the gale. |
| weight | 36.4 t | 0.93 | 0.56 | arch:3 | A heavy cart needs river posts under the middle and two braces at each end. |
| frost | 30.8 t | 0.85 | 0.51 | post:8 | Spring feet at all four corners let the bridge shrink without tearing. |
| band | 30.8 t | 0.32 | 0.19 | slab:8 | Two braces at each end lift the sway well above the band’s beat. |
| flood | 29.6 t | 0.23 | 0.14 | slab:8 | No posts in the river for the logs to hit; the braces only have the side wind to hold. |
| quake | 30.8 t | 0.93 | 0.56 | spring:deckL | Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats. |
| festival | 36.4 t | 0.94 | 0.57 | pier:3 | River posts for the cart and braces for the band; there are no logs tonight. |
| light | 33.3 t | 1.01 | 0.63 | arch:3 | Three braces at each end do the work of the river posts. |

### Weak Ledge (10)

| Test | Clay | Use | Score | Weakest | Answer |
|---|---|---|---|---|---|
| band | 35.6 t | 0.85 | 0.51 | ledge | Cables from the left mast take weight off the ledge, and braces lift the sway off the beat. |
| weight | 35.6 t | 0.77 | 0.46 | ledge | A tall arch pushes less on the ledge, and left-hand cables lift the middle. |
| quake | 34.0 t | 0.89 | 0.53 | post:9 | A tall arch rests lightly on the ledge while spring feet follow the cliff. |
| flood | 35.6 t | 0.77 | 0.46 | ledge | A low arch stays above the logs, and left-hand cables ease the ledge. |
| wind | 35.6 t | 0.91 | 0.55 | arch:9 | Braced ends stand firm in the gale while left-hand cables ease the ledge. |
| frost | 34.0 t | 0.85 | 0.51 | ledge | A tall arch rests lightly on the ledge while spring feet let it shrink. |
| festival | 35.6 t | 0.79 | 0.47 | arch:2 | A tall, braced arch with cables from the left mast keeps the ledge happy all evening. |
| light | 33.6 t | 0.91 | 0.55 | arch:3 | A tall, braced arch with one long cable; the posts beside the cliffs can be spared. |

### Icehouse Ford (9)

| Test | Clay | Use | Score | Weakest | Answer |
|---|---|---|---|---|---|
| frost | 30.8 t | 0.89 | 0.53 | post:7 | Spring feet at all four corners let the bridge shrink without tearing. |
| band | 30.8 t | 0.50 | 0.30 | slab:0 | Firm feet and braces keep the bridge off the beat. |
| weight | 35.2 t | 0.76 | 0.46 | post:1 | River posts carry the cart, and springs on the right let the frost pull. |
| quake | 30.8 t | 0.88 | 0.53 | post:8 | Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats. |
| wind | 30.8 t | 0.93 | 0.56 | slab:0 | Firm feet and braced ends hold still in the gale. |
| flood | 30.8 t | 0.14 | 0.08 | post:8 | Nothing stands in the river, and springs take care of the frost. |
| festival | 30.8 t | 0.82 | 0.49 | slab:8 | Firm feet and two braces at each end answer the band and the wind. |
| light | 30.8 t | 0.82 | 0.49 | slab:8 | Two braces at each end and nothing in the river. |

### Rumble Shelf (10)

| Test | Clay | Use | Score | Weakest | Answer |
|---|---|---|---|---|---|
| quake | 34.0 t | 0.93 | 0.56 | post:9 | Spring feet follow the moving cliff; leave the braces out, because a stiff bridge shoves its feet off their seats. |
| wind | 34.0 t | 1.02 | 0.64 | slab:0 | Braced ends and firm feet hold still in the gale. |
| weight | 35.2 t | 0.76 | 0.46 | arch:5 | Springs under the deck give way to the creeping cliff, and braces stiffen the arch for the cart. |
| frost | 34.0 t | 0.87 | 0.52 | post:2 | Spring feet at all four corners let the bridge shrink without tearing. |
| flood | 34.0 t | 0.19 | 0.11 | post:2 | A low arch and nothing in the river give the logs no target. |
| band | 34.0 t | 0.60 | 0.36 | slab:7 | Two braces at each end lift the sway well above the band’s beat. |
| festival | 34.0 t | 0.91 | 0.55 | slab:4 | Two braces at each end on firm feet. |
| light | 33.2 t | 1.03 | 0.75 | slab:0 | Two braces at each end; the posts beside the cliffs can be spared. |

### The Long Drop (13)

| Test | Clay | Use | Score | Weakest | Answer |
|---|---|---|---|---|---|
| weight | 29.3 t | 0.79 | 0.47 | slab:11 | Cables shared between both masts and thick slabs carry the cart. |
| frost | 22.1 t | 0.64 | 0.38 | slab:0 | Springs under both ends of the deck let it shrink. |
| wind | 31.7 t | 1.00 | 0.64 | slab:12 | Thick slabs, braced ends and firm feet stand up to the gale. |
| band | 29.3 t | 0.62 | 0.37 | slab:11 | Firm ends and thick slabs barely bounce under the band. |
| quake | 22.1 t | 0.89 | 0.53 | slab:1 | Springs under both ends of the deck follow the moving cliff. |
| flood | 31.7 t | 0.99 | 0.61 | slab:0 | Thick slabs and braced, firm ends shrug off the logs that come over the falls. |
| festival | 31.7 t | 0.92 | 0.55 | slab:12 | Thick slabs, firm ends and two braces at each end. |
| light | 31.7 t | 0.92 | 0.55 | slab:12 | The same bridge is already light: there is no arch to pay for. |

`light` is a festival design under 34 t: it stands hands-off, so all three stamps can be earned together.

## Can one design pass everything?

`scripts/adversary.ts` anneals over every legal design (any slot, thickness and frame shape within clay and stock), starting from
the stored answers, crossings of two answers and earlier near misses. Two kinds of run, 40 to 50 s each:

- *all six*: minimise the worst score over the six tests;
- *gale + frost*: only the two tests that conflict most. If no design passes these two, none passes six.

Each test ran on the day it would come if nothing ever failed, which is the kindest case for the player.

| Gorge | All six: runs / designs tried | Best worst score | Gale + frost: runs / designs tried | Best worst score |
|---|---|---|---|---|
| Potters’ Gap | 3 / 837 | 2.43 | 4 / 2753 | 2.253 |
| Whistling Narrows | 3 / 854 | 2.88 | 4 / 2427 | 2.273 |
| Weak Ledge | 3 / 837 | 2.38 | 4 / 2658 | 2.172 |
| Icehouse Ford | 3 / 915 | 2.33 | 4 / 2322 | 2.204 |
| Rumble Shelf | 3 / 836 | 2.28 | 4 / 2678 | 2.269 |
| The Long Drop | 3 / 797 | 2.46 | 4 / 2583 | 2.322 |

That is 20497 designs in all. The best score anywhere was 2.172: about 17% over nominal strength in its worst piece, long enough to snap it.
Every gorge levelled off between 2.17 and 2.33 on the pair, and repeat runs from the best earlier design barely moved it.

**This is search evidence, not a proof.** The space has far more designs than could be tried, a few thousand per gorge is a small
sample, and annealing can miss a narrow pocket. The support for it is the physical conflict above and the levelling-off.
The claim is also only about hands-off play: a skilled player with the pole may carry one design further.
An exploratory round before the last tuning did find single winning designs, and those gorges were changed until it no longer did.
The nearest misses are kept as `NEAREST` in `src/sim/solutions.ts` and replayed by the proof test.

## Daily gorges

`dailyLevel(date)` picks one of 108 fixed mixes (3 lengths × 3 moods × 12 ordered test pairs). All are replayed with their answers
in the proof test, so every date can be won. Each pair has one test for firm feet and one for soft feet.
That no single design wins a daily gorge was not searched for.

## Known weak spots

- Within a gorge the answers fall into two or three families (firm and braced, soft and bare, sometimes river posts), so six tests do not need six bridges.
- The flood is easy once the river is clear. Its job is to undo river posts.
- River posts are only the best cart answer in the Narrows and the Icehouse; elsewhere braces alone also carry the cart.
- On firm feet, braces do not make the rumble much worse, and in the Narrows they help a little; both designs fail there anyway.
- Spring feet do not hurt with the band everywhere: it depends on whether the bounce lands near that gorge's beat.
- Several answers have thin margins (use near 1.0): the gale and flood in the Long Drop, the gale on day 12 at Rumble Shelf, and the light designs in the Narrows and Rumble Shelf.

## Repeat it

```
npx tsx scripts/lab.ts potters gale=1.4 only=wind     # familiar designs in every test, with trial changes
npx tsx scripts/check.ts                              # stored answers against every test
npx tsx scripts/adversary.ts ledge wind,frost 50 0    # one attack; prints a JSON line
npx tsx scripts/collect.ts . results.jsonl            # rescore attacks and store the nearest misses
```
Annealing stops on time, so the number of designs tried depends on the machine.
