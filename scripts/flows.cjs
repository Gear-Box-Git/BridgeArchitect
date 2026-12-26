// Plays the built game from first launch to the end of every mode and checks what is saved: node scripts/flows.cjs [part ...]
const { chromium } = require(process.env.PW || 'playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../dist'), type = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff' };
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(root, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
let bad = 0; const ok = (c, t, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', t, c ? '' : x); };
const helpers = () => {
  const g = window.game, r = g.stage.renderer; g.stop(); r.render = () => {};
  const w = (window.t = {
    s: () => g.state(), save: () => JSON.parse(localStorage.getItem('bridge-architect')),
    run: (n) => { for (let i = 0; i < n * 20; i++) g.tick(0.05); },
    lay: (test) => { const id = g.state().build.gorge, l = g.levels.find((x) => x.name === id), s = g.solutions(l.id).find((x) => x.test === test); g.act.clearAll(); g.act.setShape(s.design.shape); g.place(s.design.pieces.map((p) => p.slot)); for (const p of s.design.pieces) if (p.thick) w.thick(p.slot); },
    thick: (slot) => g.thicken(slot),
    plain: (n) => { const a = []; for (let i = 0; i < n; i++) a.push(`slab:${i}`, `arch:${i}`); for (let i = 1; i < n; i++) a.push(`post:${i}`); g.place(a); },
    test: () => { g.act.startTest(); for (let i = 0; i < 200 && g.state().screen === 'test'; i++) w.run(1); return g.state().screen; },
  });
};
const parts = {
  async campaigns(pg) {
    for (const [i, id] of ['potters', 'narrows', 'ledge', 'icehouse', 'shelf', 'drop'].entries()) {
      const r = await pg.evaluate((id) => {
        const log = []; game.act.startGorge(id, 'solo');
        for (let n = 0; n < 14 && t.s().screen === 'build'; n++) { const k = t.s().build.tomorrow; t.lay(k); const end = t.test(); log.push(`${k}:${end === 'result' ? t.s().result.passed : t.s().festival?.stood}`); if (end === 'festivalResult') break; game.act.next(); }
        const f = t.s().festival, inSave = t.save().run; game.act.next(); return { log, stood: f?.stood, inSave, after: t.save().run, left: Object.keys(t.save().runs), screen: t.s().screen, open: t.save().open };
      }, id);
      ok(r.stood && r.log.length === 7 && r.log.every((x) => x.endsWith('true')), `${id}: six tests and the festival`, JSON.stringify(r.log));
      ok(!r.inSave && !r.after && !r.left.length && r.screen === 'map' && r.open === Math.min(6, i + 2), `${id}: finished run is cleared and the next gorge opens`, JSON.stringify(r));
    }
  },
  async saves(pg) {
    const r = await pg.evaluate(() => {
      const o = {}; game.act.startGorge('potters', 'solo'); t.lay('weight'); t.test(); game.act.next(); const day = t.s().build.day;
      game.act.clearAll(); game.act.quitToMap(); game.act.startGorge('potters', 'solo'); o.cleared = t.s().build.day === day && t.s().build.passed.length === 1;
      t.plain(8); game.act.quitToMap(); game.act.startGorge('narrows', 'solo'); game.act.quitToMap(); game.act.startGorge('potters', 'solo'); o.kept = t.s().build.day === day && t.s().build.clay > 5;
      // a lost festival keeps the broken pieces broken
      const before = t.s().build.clay; game.act.startFestival(); t.run(90); o.fell = t.s().festival?.stood === false; game.act.next(); const s = t.save().run; o.lost = s.lost.length > 0 && s.day === 12;
      game.act.resume(); o.less = t.s().build.clay < before; o.missing = t.s().build.missing > 0; game.act.putBack(); o.back = Math.abs(t.s().build.clay - before) < 0.01;
      // leaving a falling bridge still costs the day
      game.act.startGorge('narrows', 'solo'); t.plain(9); const d = t.s().build.day; game.act.startTest(); for (let i = 0; i < 1500 && !game.trial().failed; i++) game.tick(0.05); game.act.quitToMap(); o.noDodge = t.s().screen === 'result' && !t.s().result.passed; game.act.next(); o.dayLost = t.s().build.day === d + 1;
      // erase everything in the middle of a test
      game.act.putBack(); game.act.startTest(); t.run(1); game.act.togglePause(); game.act.go('settings'); game.act.resetProgress(); t.run(1); o.reset = t.s().screen === 'title' && !t.s().hasSave && !document.querySelector('.hud:not([hidden])');
      return o;
    });
    for (const [k, v] of Object.entries(r)) ok(v, `saves: ${k}`);
  },
  async banks(pg) {
    const r = await pg.evaluate(() => {
      const o = {}; game.act.startGorge('potters', 'banks'); game.act.startTest(); o.leftMustBeWhole = t.s().screen === 'build';
      t.plain(8); game.act.startTest(); o.pass = t.s().screen === 'handover'; game.act.next(); o.noUndo = !t.s().build.canUndo && t.s().build.canHandBack;
      game.act.handBack(); game.act.next(); o.handBack = t.s().build.player === 0; game.act.startTest(); game.act.next();
      o.result = ['result', 'festivalResult'].includes(t.test()); return o;
    });
    for (const [k, v] of Object.entries(r)) ok(v, `two banks: ${k}`);
  },
  async customer(pg) {
    const r = await pg.evaluate(() => {
      game.act.startGorge('potters', 'customer'); let n = 0; const seen = new Set();
      while (t.s().screen !== 'customerResult' && n++ < 120) { const s = t.s().screen; seen.add(s); if (s === 'order') game.act.confirmOrder(); else if (s === 'build') { t.lay(t.s().build.tomorrow); t.test(); } else game.act.next(); }
      return { end: t.s().screen, lines: t.s().customer?.lines, seen: [...seen] };
    });
    ok(r.end === 'customerResult' && r.lines.every((x) => x.festival && x.passed === 6), 'bad customer: whole match', JSON.stringify(r));
  },
  async daily(pg) {
    const r = await pg.evaluate(() => { game.act.startDaily(); t.run(0.1); const waiting = t.s().build.waiting.length, shown = [...document.querySelectorAll('.badges li')].filter((x) => !x.hidden).length; return { waiting, shown }; });
    ok(r.waiting === 2 && r.shown === 2, 'daily gap: two tests, two badges', JSON.stringify(r));
  },
  async stage(pg) {
    const r = await pg.evaluate(() => {
      const o = {}, kids = [], sc = game.stage.scene; game.act.startGorge('narrows', 'solo');
      for (let i = 0; i < 4; i++) { game.act.clearAll(); game.place([...Array(9).keys()].map((k) => `slab:${k}`)); game.act.startTest(); t.run(40); if (t.s().screen === 'result') game.act.next(); kids.push(sc.children.length); }
      o.noStrays = new Set(kids.slice(1)).size === 1 || kids.join();
      return o;
    });
    ok(r.noStrays === true, 'stage: nobody is left standing after a collapse', r.noStrays);
  },
};
(async () => {
  await new Promise((r) => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), want = process.argv.slice(2);
  for (const [name, f] of Object.entries(parts)) {
    if (want.length && !want.includes(name)) continue;
    const cx = await b.newContext({ viewport: { width: 640, height: 360 } }), pg = await cx.newPage(); pg.on('pageerror', (e) => ok(false, 'exception', e.stack.slice(0, 300)));
    await pg.goto(`http://localhost:${srv.address().port}/?probe`); await pg.waitForFunction(() => window.game); await pg.evaluate(helpers);
    try { await f(pg); } catch (e) { ok(false, name, e.message.slice(0, 400)); } await cx.close();
  }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
