import { draw } from './board.ts';
import { PIECES, type Design, type Level, type PieceKind, type Pt } from './types.ts';

/**
 * Bridges as text, for tests and scripts: each line is a kind and a run of joints, `arch -8,-4 -4,-2 0,-1`.
 * `*` after the kind makes it thick, `/` starts a new run, `~` at the end of a line adds the mirror image.
 * Everything goes through the drawing board, so nothing illegal can be written down.
 */
export function parse(l: Level, text: string): Design {
  let d: Design = { pieces: [] };
  for (const line of text.split(/[\n;]/).map((s) => s.trim()).filter(Boolean)) {
    const flip = line.endsWith('~'), [head, ...rest] = line.replace('~', '').trim().split(/\s+/), thick = head.endsWith('*'), kind = head.replace('*', '') as PieceKind;
    if (!PIECES.includes(kind)) throw new Error(`Unknown piece ${head}`);
    for (const run of rest.join(' ').split('/')) {
      const pts = run.trim().split(' ').map((s) => s.split(',').map(Number) as unknown as Pt);
      for (const side of flip ? [1, -1] : [1]) {
        const at = pts.map(([x, y]) => [x * side || 0, y] as const);
        for (let i = kind === 'spring' ? 0 : 1; i < at.length; i++) {
          const e = draw(l, d, kind, at[Math.max(0, i - 1)], at[i], thick), e2 = kind === 'spring' ? draw(l, d, kind, at[i], at[i]) : e;
          if (e2.why === 'Already built') continue;
          if (!e2.design) throw new Error(`${l.id}: ${head} ${at[Math.max(0, i - 1)]} to ${at[i]}: ${e2.why}`);
          d = e2.design;
        }
      }
    }
  }
  return d;
}
/** The other way round, so a script can print what it found. */
export function format(d: Design): string {
  const by = new Map<string, string[]>(), at = (p: Pt) => `${p[0]},${p[1]}`;
  for (const k of [...PIECES.slice(0, 5), 'spring'] as PieceKind[]) for (const p of d.pieces) if (p.kind === k) {
    const key = k + (p.thick ? '*' : ''), runs = by.get(key) ?? [], last = runs.length - 1;
    if (k === 'spring') runs.push(at(p.a));
    else if (last >= 0 && k !== 'cable' && runs[last].endsWith(` ${at(p.a)}`)) runs[last] += ` ${at(p.b)}`;
    else runs.push(`${at(p.a)} ${at(p.b)}`);
    by.set(key, runs);
  }
  return [...by].map(([k, runs]) => `${k} ${runs.join('/')}`).join('; ');
}
