// Drive the built game headlessly and save screenshots: node scripts/shots.cjs <scenario> [...]
const { chromium } = require(process.env.PW || "playwright"); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../dist'), out = path.join(__dirname, '../shots'); fs.mkdirSync(out, { recursive: true });
const type = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const run = async () => {
  await new Promise((r) => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/?probe`;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  pg.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log('console', m.text().slice(0, 400)); }); pg.on('pageerror', (e) => console.log('PAGEERROR', e.message, e.stack?.slice(0, 400)));
  await pg.goto(url); await pg.waitForFunction(() => window.game); await pg.evaluate(() => game.stop());
  const snap = async (n) => { await pg.evaluate(() => { for (let i = 0; i < 3; i++) game.tick(0.05); }); await pg.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  // skip ahead without drawing every step
  const skip = (s) => pg.evaluate((s) => { const g = game.stage.renderer, r = g.render; g.render = () => {}; for (let i = 0; i < s * 20; i++) game.tick(0.05); g.render = r; }, s);
  await require('./scenarios.cjs')({ pg, snap, skip, want: process.argv.slice(2) });
  await b.close(); srv.close();
};
run().catch((e) => { console.error(e); process.exit(1); });
