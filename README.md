# Bridge Architect

Ten awkward gaps, a pile of porcelain and a clay budget. Draw whatever bridge you think will work, read the strains, then stand underneath while the town tests it.

![The marching band on a porcelain bridge](docs/title.png)

![Drawing a cable bridge that leaves room for tall ships](docs/board.jpg)

## Play it on Windows

1. Open [Releases](https://github.com/Gear-Box-Git/BridgeArchitect/releases).
2. Download `BridgeArchitect-…-windows.exe` and double-click it. Nothing is installed. Or download the `.zip`, unpack it and run `Bridge Architect.exe`.

The program is not code signed, so Windows SmartScreen may say it is unrecognised. Choose **More info**, then **Run anyway**.

If no release is listed yet, build both files yourself with `npm install` and `npm run dist:win`, see [From source](#from-source).

## How to play

1. Pick any gap. The client tells you what they need, never how to do it.
2. Drag from joint to joint to draw. Rings in the rock are anchors. The road has to reach from one yellow ring to the other.
3. Run the client's tests in any order. The report says what broke first, how, and how hard every piece worked.
4. When one bridge has passed every test, open it for the Lantern Festival. Change a piece and the results no longer count, until you undo.

## Controls

| | |
|---|---|
| Draw | drag, or click twice. `1`–`6` pick a piece, `M` mirrors, right-click takes a piece away, `Ctrl+Z` undoes |
| Edit | `V` move a joint, `X` erase, `T` thicken, `D` back to drawing. `A` `B` `C` on screen are three separate drawings |
| Read | hover over a piece for its numbers, `L` switches between strains at rest and in each test |
| Look | right-drag to turn, wheel to zoom, wheel-drag or arrow keys to slide, `R` to straighten |
| Test | the boat follows the mouse (or `A` `D`), hold the button or `Space` to prop the bridge with the pole |
| | `B` shouts “Break step!” once, `F` speeds up, `Esc` pauses, `F11` full screen |
| Player two | arrow keys and `Enter` |

## From source

```
npm install
npm run dev        # play in a browser
npm test           # physics, drawing board, proof and sound tests
node scripts/flows.cjs   # after npm run build: plays every gap and mode in a browser (needs Playwright)
npm run dist:win   # the .exe and .zip, into release/
```

To release a new version, raise `version` in `package.json` and merge to main. GitHub Actions tests it, builds it and publishes it on the Releases page.

## How it works

- `src/sim` is a small 3D frame solver: every slab, block, post, cable and brace is a real structural member with its own strength. It knows nothing about drawing, so the tests can prove every gap.
- `src/game` keeps the drawings, the test results and the save.
- `src/render`, `src/audio` and `src/ui` draw, sound and explain it. Everything is made in code; there are no art or sound files.
- [docs/BALANCE.md](docs/BALANCE.md) has the worked bridges behind every gap. It spoils the puzzles.
- [docs/DECISIONS.md](docs/DECISIONS.md) lists what the concept left open and what was chosen.

Built from the concept pictures in `docs/concept`. Fonts: Caprasimo and Figtree (SIL Open Font License).
