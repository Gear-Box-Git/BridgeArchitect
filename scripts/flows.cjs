// Plays the built game with a real mouse and keyboard and checks every mode: node scripts/flows.cjs [part ...]
const { open } = require('./stage.cjs');
let bad = 0; const ok = (c, t, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', t, c ? '' : JSON.stringify(x)); };
const tools = (s) => {
  const { pg } = s, state = () => pg.evaluate(() => game.state()), at = (p) => pg.evaluate((p) => game.at(p), p);
  const t = {
    state, at,
    answer: (id, name = '') => s.answers.find((a) => a.gorge === id && a.name.includes(name)).text,
    start: async (id, mode = 'solo') => { await pg.evaluate(([i, m]) => game.act.startGorge(i, m), [id, mode]); await s.skip(2); await s.draw(); },
    load: async (text) => { await pg.evaluate((x) => game.load(x), text); await s.draw(1); },
    drag: async (a, b, button = 'left') => { const p = await at(a), q = await at(b); await pg.mouse.move(p.x, p.y); await pg.mouse.down({ button }); await pg.mouse.move((p.x + q.x) / 2, (p.y + q.y) / 2); await pg.mouse.move(q.x, q.y); await pg.mouse.up({ button }); await s.draw(1); },
    click: async (sel) => { await pg.click(`${sel} >> visible=true`, { timeout: 5000 }); await s.draw(1); },
    /** run whatever is under test to its end */
    finish: async () => { for (let i = 0; i < 12 && (await state()).screen === 'test'; i++) await s.skip(10); await s.draw(1); return state(); },
  };
  return t;
};
const parts = {
  async drawing(s, t) {
    const { pg } = s; await t.start('potters');
    await t.drag([-8, 0], [8, 0]); let v = await t.state(); ok(v.build.notReady === null && v.build.clay > 6, 'a road drawn with one drag', v.build);
    ok(v.build.worst.length > 0 && v.build.sway > 0, 'strains and sway are measured as soon as the road is whole');
    await t.click('.run'); v = await t.finish(); ok(v.screen === 'result' && !v.result.passed && /slab/i.test(v.result.first.name) && v.result.first.how, 'a plain road breaks and the report says where', v.result);
    await t.click('text=Back to the drawing'); v = await t.state(); ok(v.build.tests[0].state === 'failed' && v.build.lens === 'weight', 'the drawing survives, wearing the strains of the test', v.build);
    await pg.keyboard.press('m'); await pg.keyboard.press('3'); await t.drag([-8, -4], [-4, 0]); v = await t.state(); ok(v.build.selected === 'post' && v.build.tests[0].state === 'new' && Math.abs(v.build.clay - 8.35) < 0.1, 'mirror draws both sides, and the old result no longer counts', v.build.clay);
    const p = await t.at([-6, -2]); await pg.mouse.move(p.x, p.y); await s.draw(1); v = await t.state(); ok(/Post/.test(v.build.tip?.text), 'hovering gives the numbers', v.build.tip);
    await pg.keyboard.press('v'); await t.drag([0, 0], [0, 1]); v = await t.state(); ok(v.build.clay > 8.4, 'a joint can be dragged', v.build.clay);
    await t.click('.run'); v = await t.finish(); ok(v.result.passed && v.result.canOpen, 'two legs and a little camber carry the cart', v.result);
    await t.click('text=Open the bridge'); v = await t.finish(); ok(v.festival.stood && v.festival.stamps.light && v.festival.stamps.handsOff, 'the festival gives all three stamps', v.festival);
    await t.click('text=Improve it'); await pg.mouse.click((await t.at([-6, -2])).x, (await t.at([-6, -2])).y, { button: 'right' }); await s.draw(1); v = await t.state(); ok(!v.build.canOpen && v.build.clay < 8, 'right click takes the leg and its mirror away', v.build.clay);
    await pg.keyboard.press('Control+z'); await s.draw(1); v = await t.state(); ok(v.build.canOpen, 'undo brings the bridge and its results back');
    await pg.keyboard.press('1'); await t.drag([-2, 4], [-1, 7]); v = await t.state(); ok(/steep/i.test(v.toast ?? ''), 'a refused line says why', v.toast);
    await pg.click('[aria-label="Drawing B"]'); await s.draw(1); v = await t.state(); ok(v.build.clay === 0 && v.build.sheets[0], 'a second drawing starts empty');
    const a = await t.at([-8, 0]), b = await t.at([-4, 0]); await pg.mouse.click(a.x, a.y); await s.draw(1); await pg.mouse.click(b.x, b.y); await s.draw(1); v = await t.state(); ok(v.build.clay > 1, 'click, then click, also draws', v.build.clay);
    await pg.evaluate(() => game.act.quitToMap()); await pg.reload(); await pg.waitForFunction(() => window.game); await pg.evaluate(() => { game.stop(); game.act.resume(); }); await s.draw(); v = await t.state();
    ok(v.build?.sheet === 1 && v.build.sheets[0] && v.gorges[0].stamps.light && v.gorges[0].lightest < 9, 'drawings, sheets and stamps survive a restart', v.build);
  },
  async gaps(s, t) {
    for (const id of ['ferry', 'steps', 'narrows', 'ledge', 'icehouse', 'shelf', 'bunting', 'needle', 'drop']) await campaign(s, t, id);
  },
  async banks(s, t) {
    await t.start('potters', 'banks'); let v = await t.state(); ok(v.build.handOver && v.build.notReady, 'two banks: the left half must reach the middle first');
    await t.drag([-8, 0], [4, 0]); v = await t.state(); ok(v.build.clay === 0 && /other designer/.test(v.toast), 'two banks: no drawing on the other side', v.toast);
    await t.drag([-8, 0], [-4, 0]); await t.drag([-4, 0], [0, 1]); await s.pg.keyboard.press('3'); await t.drag([-8, -4], [-4, 0]); await t.click('text=Pass to the right bank'); v = await t.state(); ok(v.screen === 'handover', 'two banks: handover');
    await t.click('text=Start drawing'); v = await t.state(); ok(v.build.player === 1 && !v.build.canUndo && v.build.canHandBack, 'two banks: player two cannot undo player one'); await s.skip(1);
    await s.pg.keyboard.press('1'); await t.drag([0, 1], [4, 0]); await t.drag([4, 0], [8, 0]); await s.pg.keyboard.press('3'); await t.drag([8, -4], [4, 0]);
    await t.click('.run'); v = await t.state(); ok(v.test.poles === 2, 'two banks: two poles'); v = await t.finish(); ok(v.result?.passed, 'two banks: the shared bridge stands', v.result);
    await t.click('text=Open the bridge'); v = await t.finish(); ok(v.festival?.stood, 'two banks: festival', v.festival);
  },
  async customer(s, t) {
    await s.pg.evaluate(() => game.act.startGorge('potters', 'customer')); await s.draw();
    for (const p of [1, 0]) { await t.click('text=Pick the tests'); for (const k of ['Cheese cart', 'Gale', 'Hard frost']) await t.click(`.pick:has-text("${k}")`); await t.click('text=That is what I want'); }
    let v = await t.state(); ok(v.screen === 'handover', 'bad customer: both have picked', v.screen);
    await t.click('text=Start designing'); await t.load(t.answer('potters', 'legs'));
    for (let i = 0; i < 3; i++) { await s.pg.evaluate((i) => game.act.test(game.state().build.tests[i].kind), i); v = await t.finish(); if (i < 2) await t.click('text=Back to the drawing'); }
    ok(v.result.runsLeft === 5, 'bad customer: test runs are counted', v.result);
    if (v.result.canOpen) await t.click('text=Open the bridge'); else { await t.click('text=Back to the drawing'); await t.click('text=Hand it over as it is'); }
    v = await t.finish(); ok(v.screen === 'festivalResult', 'bad customer: judged', v.screen); await t.click('text=Carry on'); await t.click('text=Start designing');
    await t.click('text=Hand it over as it is'); v = await t.state(); ok(v.screen === 'customerResult' && v.customer.lines[0].festival && !v.customer.lines[1].festival, 'bad customer: an unfinished bridge loses', v.customer);
  },
  async daily(s, t) {
    await s.pg.evaluate(() => game.act.startDaily()); await s.draw(); const v = await t.state(); ok(v.build.tests.length === 2, 'daily gap: two tests', v.build.tests);
    const { dailyAnswers } = await import('../src/sim/answers.ts'), { dailyLevel } = await import('../src/sim/levels.ts'), d = new Date();
    const l = dailyLevel(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); let w = null;
    for (const text of dailyAnswers(l)) {
      try { await s.pg.evaluate((x) => { game.act.clearAll(); game.load(x); }, text); } catch { continue; }
      for (const k of l.tests) { await s.pg.evaluate((k) => game.act.test(k), k); w = await t.finish(); await s.pg.evaluate(() => game.act.next()); }
      if ((await t.state()).build.canOpen) { await s.pg.evaluate(() => game.act.openBridge()); w = await t.finish(); if (w.festival.stood) break; await s.pg.evaluate(() => game.act.again()); }
    }
    ok(w.festival?.stood && w.festival.share.includes('stood'), 'daily gap: won and ready to share', w.festival);
  },
  async leaving(s, t) {
    await t.start('potters'); await t.load('slab -8,0 8,0'); const kids = [];
    for (let i = 0; i < 3; i++) { await s.pg.evaluate(() => game.act.test('weight')); await t.finish(); await s.pg.evaluate(() => game.act.next()); kids.push(await s.pg.evaluate(() => game.stage.scene.children.length)); }
    ok(new Set(kids).size === 1, 'nobody is left standing on the stage after a collapse', kids);
    await s.pg.evaluate(() => { game.act.test('weight'); for (let i = 0; i < 900 && !game.trial().failed; i++) game.tick(0.05); game.act.quitToMap(); }); let v = await t.state(); ok(v.screen === 'result' && !v.result.passed, 'leaving a falling bridge still counts', v.screen);
    await s.pg.evaluate(() => { game.act.next(); game.act.test('weight'); game.tick(0.05); game.act.togglePause(); game.act.go('settings'); game.act.resetProgress(); }); await s.draw(); v = await t.state(); ok(v.screen === 'title' && !v.hasSave, 'erasing everything in the middle of a test', v.screen);
  },
};
async function campaign(s, t, id) {
  await t.start(id); await t.load(t.answer(id)); let v = await t.state(); const kinds = v.build.tests.map((x) => x.kind), seen = [];
  for (const k of kinds) { await s.pg.evaluate((k) => game.act.test(k), k); v = await t.finish(); seen.push(`${k}:${v.result?.passed}`); await s.pg.evaluate(() => game.act.next()); }
  await s.pg.evaluate(() => game.act.openBridge()); v = await t.finish(); ok(v.festival?.stood && seen.every((x) => x.endsWith('true')), `${id}: every test and the festival`, seen);
  await s.pg.evaluate(() => game.act.next());
}
(async () => {
  const want = process.argv.slice(2), run = Object.entries(parts).filter(([n]) => !want.length || want.includes(n));
  await Promise.all(run.map(async ([name, f]) => { const s = await open(); try { await f(s, tools(s)); } catch (e) { ok(false, name, e.message.slice(0, 500)); } ok(!s.errors.length, `${name}: no errors in the page`, s.errors); await s.close(); }));
  process.exit(bad ? 1 : 0);
})();
