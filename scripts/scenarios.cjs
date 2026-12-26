module.exports = async ({ pg, snap, skip, want }) => {
  const has = (n) => want.includes(n) || want.includes('all');
  const lay = (id, slots, shape = 'low') => pg.evaluate(([id, slots, shape]) => { game.act.startGorge(id, 'solo'); game.act.clearAll(); game.act.setShape(shape); game.place(slots); }, [id, slots, shape]);
  const sol = (id, test) => pg.evaluate(([id, test]) => { const s = game.solutions(id).find((x) => x.test === test); return { shape: s.design.shape, slots: s.design.pieces.map((p) => p.slot) }; }, [id, test]);
  // jump the calendar so that `test` is tomorrow
  const tomorrow = (test) => pg.evaluate((t) => { const v = game.state().build; const i = v.waiting.indexOf(t); if (i > 0) v.waiting.unshift(v.waiting.splice(i, 1)[0]); }, test);
  const go = async (test) => { if (test === 'festival') await pg.evaluate(() => game.act.startFestival()); else { await tomorrow(test); await pg.evaluate(() => game.act.startTest()); } };
  const plain = (n) => { const s = []; for (let i = 0; i < n; i++) s.push(`slab:${i}`, `arch:${i}`); for (let i = 1; i < n; i++) s.push(`post:${i}`); return s; };
  const untilFail = async () => { for (let i = 0; i < 90; i++) { await skip(0.4); if (await pg.evaluate(() => game.trial().failed || game.trial().phase === 'done')) break; } };
  if (has('title')) { await skip(14); await snap('title'); }
  if (has('build')) {
    await pg.evaluate(() => { game.act.startGorge('potters', 'solo'); }); await skip(2); await snap('build0');
    await pg.evaluate(() => { game.place(['arch:0', 'arch:1', 'arch:2', 'arch:3', 'arch:4', 'post:1', 'post:2', 'slab:0', 'slab:1']); }); await skip(2);
    await pg.mouse.move(770, 270); await snap('build1');
  }
  for (const w of want) {
    const m = w.match(/^(\w+)\/(\w+)(?:@([\d.]+))?(!)?$/); if (!m) continue; // gorge/test@seconds, ! = plain design until it fails
    const [, id, test, at = '12', bad] = m;
    if (bad) { await lay(id, plain(await pg.evaluate((id) => game.levels.find((l) => l.id === id).bays, id))); } else { const s = await sol(id, test); await lay(id, s.slots, s.shape); }
    await skip(1); await go(test);
    if (bad) { await untilFail(); await skip(0.8); } else await skip(Number(at) + 2.2);
    await snap(`${id}-${test}${bad ? '-bad' : ''}`);
  }
};
