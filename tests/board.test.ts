import { describe, expect, it } from 'vitest';
import * as C from '../src/game/campaign.ts';
import { read } from '../src/game/save.ts';
import { ANSWERS } from '../src/sim/answers.ts';
import { draw, erase, moveJoint, notReady, printOf, setThick } from '../src/sim/board.ts';
import { clay } from '../src/sim/bridge.ts';
import { LEVELS, levelById } from '../src/sim/levels.ts';
import { format, parse } from '../src/sim/notation.ts';
import { idOf, type Design } from '../src/sim/types.ts';

const l = levelById('potters')!, none: Design = { pieces: [] };
const ids = (d: Design) => d.pieces.map(idOf).sort();

describe('drawing board', () => {
  it('divides a long line into pieces the kilns can fire', () => {
    const e = draw(l, none, 'slab', [-8, 0], [8, 0]);
    expect(e.design!.pieces).toHaveLength(4); expect(notReady(l, e.design!)).toBeNull();
  });
  it('joins a piece that is crossed at a joint', () => {
    const road = draw(l, none, 'slab', [-8, 0], [-4, 0]).design!, e = draw(l, road, 'post', [-6, 0], [-6, -3]).design!;
    expect(ids(e)).toEqual(['post:-6,-3>-6,0', 'slab:-6,0>-4,0', 'slab:-8,0>-6,0'].sort());
  });
  it('drawing over a piece replaces it, whichever way the line was drawn', () => {
    const a = draw(l, none, 'post', [0, 0], [0, -3]).design!, b = draw(l, a, 'brace', [0, -3], [0, 0]).design!;
    expect(b.pieces).toHaveLength(1); expect(b.pieces[0].kind).toBe('brace');
  });
  it('says why a line cannot be drawn', () => {
    const ferry = levelById('ferry')!, drop = levelById('drop')!, bunting = levelById('bunting')!;
    expect(draw(l, none, 'slab', [0, 0], [2, 2]).why).toMatch(/steep/);
    expect(draw(l, none, 'slab', [0, 0], [0, 4]).design).toBeNull();
    expect(draw(l, none, 'cable', [-20, 0], [8, 0]).why).toBeTruthy();
    expect(draw(l, none, 'post', [-9, -3], [-6, 0]).why).toBeTruthy();
    expect(draw(ferry, none, 'post', [0, 0], [0, -6]).why).toMatch(/ships/);
    expect(draw(bunting, none, 'post', [0, 0], [0, 4]).why).toMatch(/flag/);
    expect(draw(l, none, 'spring', [0, 0], [0, 0]).why).toMatch(/anchor/);
    let d = none, why: string | null = null;
    for (let y = -2; y < 9 && !why; y++) { const e = draw(drop, d, 'arch', [y, 3], [y, 6]); if (e.design) d = e.design; why = e.why; }
    expect(why).toMatch(/Only 8/);
  });
  it('keeps to the clay budget', () => {
    const tight = { ...l, clay: 3 }; expect(draw(tight, none, 'slab', [-8, 0], [8, 0]).why).toMatch(/budget/);
    const d = draw(tight, none, 'slab', [-8, 0], [-2, 0]).design!, two = setThick(tight, d, idOf(d.pieces[0]), true);
    expect(two.why).toMatch(/budget/);
  });
  it('moves a joint with everything on it, and refuses to stretch a piece too far', () => {
    const d = parse(l, 'slab -8,0 -4,0 0,0; post -4,0 -4,-3'), e = moveJoint(l, d, [-4, 0], [-4, -1]);
    expect(e.design!.pieces.filter((p) => idOf(p).includes('-4,-1'))).toHaveLength(3);
    expect(moveJoint(l, d, [-4, 0], [-1, 0]).why).toMatch(/Too long/);
  });
  it('takes the spring foot along with the last piece on its anchor', () => {
    const d = parse(l, 'post -8,-4 -4,0; spring -8,-4'); expect(erase(d, [idOf(d.pieces[0])]).pieces).toHaveLength(0);
  });
  it('will not test a road with a gap, or pieces fixed to nothing', () => {
    expect(notReady(l, parse(l, 'slab -8,0 -4,0'))).toMatch(/gap/);
    expect(notReady(l, parse(l, 'slab -8,0 8,0; post 2,4 2,7'))).toMatch(/nothing/);
  });
  it('writes every worked bridge down and reads the same one back', () => {
    for (const a of ANSWERS) { const here = LEVELS.find((x) => x.id === a.gorge)!, d = parse(here, a.text), again = parse(here, format(d)); expect(printOf(again), `${a.gorge} ${a.name}`).toBe(printOf(d)); expect(clay(again)).toBeCloseTo(clay(d)); }
  });
});

describe('a job on the desk', () => {
  const road = parse(l, 'slab -8,0 8,0'), more = parse(l, 'slab -8,0 8,0; post -8,-4 -4,0');
  it('a result counts only for the exact bridge that earned it', () => {
    const j = C.newJob(l, 'solo'); C.setDesign(j, road); C.record(j, 'weight', true, false);
    expect(C.passedAll(l, j)).toBe(true);
    C.setDesign(j, more); expect(C.stateOf(j, 'weight')).toBe('new'); expect(C.passedAll(l, j)).toBe(false);
    C.setDesign(j, { pieces: [...road.pieces].reverse() }); expect(C.passedAll(l, j)).toBe(true);
    C.record(j, 'weight', false, false); expect(C.stateOf(j, 'weight')).toBe('failed');
  });
  it('the hands-off stamp needs every pass without the pole, not only the festival', () => {
    const j = C.newJob(l, 'solo'); C.setDesign(j, road); C.record(j, 'weight', true, true);
    expect(C.stampsFor(l, j, true, false).handsOff).toBe(false);
    C.record(j, 'weight', true, false); expect(C.stampsFor(l, j, true, false)).toEqual({ stood: true, light: true, handsOff: true });
    expect(C.stampsFor(l, j, false, false)).toEqual({ stood: false, light: false, handsOff: false });
  });
  it('a save from the first version keeps its settings and nothing else, and rubbish is ignored', () => {
    const s = read(JSON.stringify({ version: 1, settings: { music: 0.1 }, stamps: { potters: { stood: true } }, runs: { potters: {} } }));
    expect(s.settings.music).toBe(0.1); expect(s.settings.master).toBe(0.8); expect(s.stamps).toEqual({}); expect(s.jobs).toEqual({});
    expect(read('{oops').version).toBe(2); expect(read(null).jobs).toEqual({});
  });
});
