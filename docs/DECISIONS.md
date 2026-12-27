# Decisions

What the concept left open, what was chosen, and why.

- **Engine.** TypeScript, three.js and a purpose-built solver, wrapped in Electron for Windows. A general rigid-body engine gives jitter, not strain; a frame solver gives honest bending, squeeze and sway for every piece, runs a 26 second test in well under a tenth of a second, and is repeatable, so every gap can be proved in tests.
- **Honest forces, exaggerated bending.** Movement is drawn 15 to 34 times larger than solved. The crackle shows the solved share of strength.
- **Time to react.** Strain above 90% of strength builds damage over a second or so instead of snapping at once. That gap is where the pole matters.
- **Thicker pieces.** Half as heavy again and about 60% stronger, so clay is a real choice.
- **Spring feet can be knocked off their seat** by sideways force. That is what makes them wrong for a gale.
- **The festival** has the cart, a smaller band, half a gale and high water without logs. No frost or rumble, as the concept says.
- **The Long Drop** has no river, so its flood is storm water throwing logs over the upper cliff at the deck.
- **The collapse is staged.** The solver decides whether, when and where the bridge breaks. The road around the break then falls in a ripple, and the solver decides what happens to the rest.
- **The pole** pushes on the piece above the boat and steadies it, so its damage builds more slowly. Using it is allowed, but it costs the Hands off stamp.

## Version 2: you are the designer

Version 1 told players which piece to place, where, and how to fix what broke. Version 2 gives them a site and a client.

- **Free drawing.** Joints snap to a one metre grid and any piece may join any two of them, within its reach. There are no slots, no wooden frame and no suggested piece.
- **The client says what, never how.** So do the reports: what went first, how, when, and the numbers. No advice.
- **No calendar.** Tests run in any order, as often as you like, and a collapse costs nothing. Fear of losing a day made people play safe.
- **A result belongs to one exact bridge.** One bridge has to pass everything, so fixing one test can cost another. Undo brings results back.
- **All gaps are open from the start.** Six reworked, four new. Each has its own problem: ships under the middle, uneven banks, constant wind, a weak cliff, frost, a moving cliff, no room above or below, one off-centre rock, and a span with only eight arch blocks.
- **Two or three tests per gap** instead of all six everywhere, chosen to pull against the site.
- **Joints are bedded, not welded.** With fully stiff joints almost any drawing cracked by bending, which punished ideas instead of testing them.
- **Cables are tightened to carry the road at rest,** as real builders would do, so players choose where cables go and not how tight they are.
- **Two banks.** Each player draws only their side and shares the middle joint. Player two can hand back, and nobody can undo the other's work.
- **Bad customer.** Each player picks three tests for the other, who has eight runs before handing over.
- **Daily gap.** One of a hundred checked variants, chosen by the date.
- **Old saves** keep their settings. Old stamps belonged to different gaps and are dropped.
