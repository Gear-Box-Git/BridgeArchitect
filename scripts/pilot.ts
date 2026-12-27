/** Does the pole matter? Takes one piece at a time out of every worked bridge, then tests it with nobody helping and with a simple player who props the worst piece: npx tsx scripts/pilot.ts [gorge] */
import { ANSWERS } from '../src/sim/answers.ts';
import { erase, notReady } from '../src/sim/board.ts';
import { levelById } from '../src/sim/levels.ts';
import { parse } from '../src/sim/notation.ts';
import { runTrial, type Pilot, type Trial } from '../src/sim/trial.ts';
import { idOf } from '../src/sim/types.ts';
/** Looks a few times a second, needs a moment to move, and pushes under the worst crackle. */
export const player = (): Pilot => {
  let x = 0, up = false, at = 0;
  return (t: Trial) => {
    if (t.t > at) {
      at = t.t + 0.3; let worst = 0.55, where = 0;
      for (const p of t.model.pieces) if (!p.gone && p.crackle > worst && p.kind !== 'spring') { worst = p.crackle; where = (p.piece.a[0] + p.piece.b[0]) / 2; }
      if (worst > 0.55) { const far = Math.abs(where - x) > 1.6; if (far) up = false; x = where; if (!far || Math.abs(t.poles[0].x - x) < 0.3) up = true; } else up = false;
    }
    return { poles: [{ x, up }], shout: t.kind === 'band' && t.model.pieces.some((p) => !p.gone && p.crackle > 0.7) };
  };
};
if (process.argv[1]?.endsWith('scripts/pilot.ts')) {
  let fell = 0, saved = 0;
  for (const a of ANSWERS) {
    if (process.argv[2] && a.gorge !== process.argv[2]) continue;
    const l = levelById(a.gorge)!, d = parse(l, a.text); let f = 0, s = 0;
    for (const p of d.pieces.filter((q) => q.kind !== 'slab')) {
      const less = erase(d, [idOf(p)]); if (notReady(l, less)) continue;
      for (const k of l.tests) if (!runTrial(l, less, k).passed) { f++; if (runTrial(l, less, k, {}, player()).passed) s++; }
    }
    fell += f; saved += s; console.log(`${a.gorge} / ${a.name}: ${f} failures with a piece missing, the pole saves ${s}`);
  }
  console.log(`In all ${fell}, saved ${saved}`);
}
