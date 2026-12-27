# Balance

Spoilers: this page describes bridges that work. The game never shows them.

## What is proven

`tests/proof.test.ts` runs every bridge below through every test of its gap and the festival, with the real rules and nobody on the
pole. Each gap has at least two different bridges that pass everything, and at least one under the light mark. A plain road of
slabs fails on every gap. Of seven stock schemes stretched to fit, none works on more than four of the ten gaps.

| Gap | Budget | Light mark | Bridges that pass everything |
|---|---|---|---|
| Potters’ Gap | 20 t | 11 t | arch 16.4 t, props 14.9 t, trussed 9.1 t, legs 8.5 t |
| Ferry Reach | 34 t | 19 t | bow 29.5 t, stayed 18.8 t |
| Goat Steps | 28 t | 16 t | arch 21.5 t, truss 13.3 t |
| Whistling Narrows | 26 t | 14 t | braced arch 22.3 t, truss 14.0 t, raking legs 10.2 t |
| Weak Ledge | 28 t | 17 t | stayed 13.4 t, bracket 21.4 t |
| Icehouse Ford | 40 t | 27 t | soft arch 23.1 t, trestle 28.3 t |
| Rumble Shelf | 34 t | 17 t | soft arch 26.5 t, hung 15.0 t |
| Bunting Street | 34 t | 20 t | flat arch 25.7 t, trussed 14.9 t |
| The Needle | 40 t | 27 t | left tower 20.2 t, stayed 28.6 t |
| The Long Drop | 44 t | 31 t | stayed 25.9 t, hammock 35.6 t |

The joints are in `src/sim/answers.ts`. `npx tsx scripts/table.ts` prints the strain in each test, and `scripts/search.ts` looks for
better versions. All one hundred daily gaps are won under the light mark by one of the seven stock schemes.

This shows the gaps can be beaten. It does not show how hard they feel: that needs people.

## The pole

`scripts/pilot.ts` takes one piece at a time out of the worked bridges and lets a simple player prop the worst piece. Of 455 failures it saved 21.
With the cart 40% and 80% too heavy instead, the same player saved 5 of 19. So the pole can buy a marginal bridge a pass under the cart, but it cannot
rescue a bad design, and it does next to nothing in a gale.
