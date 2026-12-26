# Decisions

What the concept left open, what was chosen, and why.

- **Engine.** TypeScript, three.js and a purpose-built solver, wrapped in Electron for Windows. A general rigid-body engine gives jitter, not strain; a frame solver gives honest bending, squeeze and sway for every piece, runs a 26 second test in well under a tenth of a second, and is repeatable, so whole campaigns can be proved in tests.
- **Honest forces, exaggerated bending.** Movement is drawn 15 to 34 times larger than solved. The crackle shows the solved share of strength.
- **Time to react.** Strain above 90% of strength builds damage over a second or so instead of snapping at once. That gap is where the pole matters.
- **The collapse is staged.** The solver decides whether, when and where the bridge breaks. After that the bays around the break fall and the stubs by the cliffs stay, as in the concept picture. It keeps the cause readable and the rebuild short.
- **The pole** pushes on the arch block above the boat, or on the slab when that is the one in trouble. It also steadies sideways, which is why holding the middle helps in a gale. The held piece is also steadied: damage counts as if its strain were a quarter lower. Playtests showed the pole rarely changed a result without this. Hold and move away, and the pole lets go, follows and pushes again.
- **Losing a day is final.** Once the bridge has failed, leaving or closing the game still costs the day. Leaving before anything fails costs nothing.
- **Saves.** Each gorge keeps its own unfinished solo bridge. The other modes are meant for one sitting and are not kept.
- **Clay** counts the bridge as it stands, not everything ever used. Otherwise one collapse would end the level.
- **Pieces mend overnight.** Surviving pieces are re-fired; broken ones go back with one click if there is clay.
- **A failed test comes back the next day.** Eleven test days, six tests, so five failures are affordable. When all six are passed the festival can be brought forward.
- **Low or tall arch.** A low arch keeps its feet dry but pushes harder on the cliffs. A tall one is gentler but its feet stand in flood water.
- **Thicker pieces.** Half as heavy again and about 60% stronger, so clay is a real choice.
- **River posts** only stand where the bed is firm, two places per gorge.
- **Spring feet can be knocked off their seat** by sideways force. That is what makes them wrong for a gale.
- **The festival** has the cart, a smaller band, half a gale and high water without logs. No frost or rumble, as the concept says.
- **If the festival fails** you may rebuild and hold it again. Losing 25 minutes to one crack would be mean.
- **The Long Drop** has no river, so its flood is storm water throwing logs over the upper cliff at the deck.
- **Bad customer** gives each player 8 days instead of 12, since two full bridges take an evening.
- **Two banks** is played on one computer: each player builds a side, then both hold poles. The left deck must be whole before the handover, player two can hand the bridge back, and nobody can undo the other's work.
- **Daily gap** is one of 108 checked variants chosen by the date, so everyone gets the same one without a server.
