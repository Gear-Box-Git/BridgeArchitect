/** Does the pole matter? Runs marginal bridges with no help, and with a simple player who props the worst piece. */
import { LEVELS } from '../src/sim/levels.ts';
import { build } from '../src/sim/solutions.ts';
import { runTrial, type Pilot, type Trial } from '../src/sim/trial.ts';
import { jointX } from '../src/sim/bridge.ts';
import { TESTS } from '../src/sim/types.ts';
/** Looks a few times a second, needs a moment to move, and pushes under the worst crackle. */
export const player = (): Pilot => {
  let x = 0, up = false, at = 0;
  return (t: Trial) => {
    if (t.t > at) {
      at = t.t + 0.3; let worst = 0.55, node = -1;
      for (const p of t.model.pieces) if (!p.gone && p.crackle > worst && p.kind !== 'spring') { worst = p.crackle; node = p.nodes.reduce((s, n) => s + t.model.frame.pos[n][0], 0) / p.nodes.length; }
      if (worst > 0.55) { const far = Math.abs(node - x) > 1.6; if (far) up = false; x = node; if (!far || Math.abs(t.poles[0].x - x) < 0.3) up = true; } else up = false;
    }
    return { poles: [{ x, up }], shout: t.kind === 'band' && t.model.pieces.some((p) => !p.gone && p.crackle > 0.7) };
  };
};
if (process.argv[1]?.endsWith('scripts/pilot.ts')) for (const l of LEVELS) {
  const ds = l.hasFrame ? { plain: build(l), 'one brace each end': build(l, { braces: [0, l.bays - 1] }), 'two springs': build(l, { springs: ['deckR', 'archR'] }) } : { cables: build(l, { cables: ['3:L', '5:L', '7:L', '6:R', '8:R', '10:R'] }), fan: build(l, { cables: ['2:L', '3:L', '4:L', '5:L', '6:L', '7:R', '8:R', '9:R', '10:R', '11:R'] }) };
  for (const [n, d] of Object.entries(ds)) console.log(l.id.padEnd(9), n.padEnd(19), TESTS.map((k) => { const a = runTrial(l, d, k, { day: 4 }), b = runTrial(l, d, k, { day: 4 }, player()); return `${k} ${a.passed ? 'ok' : '--'}>${b.passed ? 'ok' : '--'}`; }).join('  '));
}
