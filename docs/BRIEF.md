# Working brief

Concept pictures are in `docs/concept/` (hero, build, test, snap, rebuild, band, final, and six m_*.jpg). They set the look.
Palette: porcelain #f7f4ea, cobalt #1d3fb4 (dark edge #14235f), red #e33a28, amber #f6b21b, greens #a9dcb4 / #6fbfa0 / #2f8f7d / #1f6f66,
sky #8fd0d2 to #dff1ea, hills #c9e6d8, terracotta #e2603a, cream walls #f3e3ac, roofs #2338a8, water #1746b8.
Type: headings Caprasimo, text Figtree. Rounded toy-like shapes, matte clay with soft highlights, soft shadows.

Units are metres. x runs along the bridge, y up, z towards the viewer. Deck top is about y = 0.15, bridge half width 1.35.
A gorge spans `level.bays * level.bay` metres, centred on x = 0. Normal water is y = -10.5 and the river bed y = -13.
The river flows from a waterfall far behind the bridge (negative z) towards the camera. The camera sits at about (0, 1, 27) looking at (0, -3.5, 0), fov 45.

Code rules: TypeScript strict, no `any`, no new dependencies, three.js r188, import with `.ts` extensions, plain functions, comments only where they explain why.
Contracts live in `src/contracts.ts`; do not change them, report problems instead.
Do not run git. Only touch the files you own.
The machine has 4 shared CPU cores and no GPU: keep screenshot runs to a few frames.
