# Bridge Architect

Build one porcelain bridge, then stand underneath while the town tests it. When it breaks, find the weak spot, rebuild it better and test it again.

![The marching band on a porcelain bridge](docs/title.png)

## Play it on Windows

1. Open [Releases](https://github.com/Gear-Box-Git/BridgeArchitect/releases).
2. Download `BridgeArchitect-…-windows.exe` and double-click it. Nothing is installed. Or download the `.zip`, unpack it and run `Bridge Architect.exe`.

The program is not code signed, so Windows SmartScreen may say it is unrecognised. Choose **More info**, then **Run anyway**.

If no release is listed yet, build both files yourself with `npm install` and `npm run dist:win`, see [From source](#from-source).

## Controls

| | |
|---|---|
| Build | click or drag over the glowing spaces, right-click a piece to take it away, `1`–`6` pick a piece, `X` remove, `T` thicker, `Ctrl+Z` undo |
| Look | drag the background, wheel to zoom, `R` to straighten the view |
| Test | the boat follows the mouse (or `A` `D`), hold the button or `Space` to push the pole up under the brightest crackle |
| | `B` shouts “Break step!” once, `F` speeds up, `Esc` pauses, `F11` full screen |
| Player two | arrow keys and `Enter` |

## From source

```
npm install
npm run dev        # play in a browser
npm test           # physics, proof and sound tests
node scripts/flows.cjs   # after npm run build: plays every gorge and mode in a browser (needs Playwright)
npm run dist:win   # the .exe and .zip, into release/
```

## How it works

- `src/sim` is a small 3D frame solver: every slab, block, post, cable and brace is a real structural member with its own strength. It knows nothing about drawing, so the tests replay whole campaigns.
- `src/game` is the calendar, the rules for editing and saving.
- `src/render`, `src/audio` and `src/ui` draw, sound and explain it. Everything is made in code; there are no art or sound files.
- [docs/BALANCE.md](docs/BALANCE.md) has the worked answer for every test in every gorge and the search for one bridge that beats everything.
- [docs/DECISIONS.md](docs/DECISIONS.md) lists what the concept left open and what was chosen.

Built from the concept pictures in `docs/concept`. Fonts: Caprasimo and Figtree (SIL Open Font License).
