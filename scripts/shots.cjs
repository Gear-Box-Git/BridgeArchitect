// Pictures of any gap: on the board, under test and the report. node scripts/shots.cjs <gorge>[:answer] [...]
const { open } = require('./stage.cjs');
(async () => {
  const s = await open(), { pg } = s;
  for (const arg of process.argv.slice(2)) {
    const [id, name = ''] = arg.split(':');
    if (id === 'title') { await s.skip(12); await s.snap('title'); await pg.evaluate(() => game.act.go('map')); await s.snap('map'); await pg.evaluate(() => game.act.go('howto')); await s.snap('howto'); await pg.click('text=Materials'); await s.snap('materials'); continue; }
    await pg.evaluate((id) => game.act.startGorge(id, 'solo'), id); await s.skip(2); await s.snap(`${id}-empty`);
    await pg.evaluate((t) => game.load(t), s.answers.find((a) => a.gorge === id && a.name.includes(name)).text); await s.skip(1); await s.snap(`${id}-board`);
    const kind = await pg.evaluate(() => { const k = game.state().build.tests[0].kind; game.act.test(k); return k; });
    await s.skip(13); await s.snap(`${id}-${kind}`); await s.skip(25); await s.snap(`${id}-report`);
  }
  console.log(s.errors.join('\n') || 'no errors'); await s.close();
})().catch((e) => { console.error(e); process.exit(1); });
