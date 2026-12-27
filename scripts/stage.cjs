// Opens the built game in a headless browser with its clock stopped, for playtests and pictures.
const { chromium } = require(process.env.PW || 'playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../dist'), out = path.join(__dirname, '../shots');
const type = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff' };
exports.open = async (view = { width: 1280, height: 720 }) => {
  fs.mkdirSync(out, { recursive: true });
  const srv = http.createServer((q, r) => { const n = q.url.split('?')[0], f = path.join(root, n === '/' ? 'index.html' : n); if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise((r) => srv.listen(0, r));
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await b.newPage({ viewport: view }), errors = [];
  pg.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  pg.on('pageerror', (e) => errors.push(`${e.message} ${e.stack?.slice(0, 300)}`));
  await pg.goto(`http://localhost:${srv.address().port}/?probe`); await pg.waitForFunction(() => window.game); await pg.evaluate(() => game.stop());
  const { ANSWERS } = await import('../src/sim/answers.ts');
  return {
    pg, errors, answers: ANSWERS,
    /** run the clock without drawing */
    skip: (s) => pg.evaluate((s) => { const g = game.stage.renderer, r = g.render; g.render = () => {}; for (let i = 0; i < s * 20; i++) game.tick(0.05); g.render = r; }, s),
    draw: (n = 2) => pg.evaluate((n) => { for (let i = 0; i < n; i++) game.tick(0.03); }, n),
    snap: async (n) => { await pg.evaluate(() => { for (let i = 0; i < 2; i++) game.tick(0.03); }); await pg.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 85 }); },
    close: async () => { await b.close(); srv.close(); },
  };
};
