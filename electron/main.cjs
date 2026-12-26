const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

// The game is one local page: no server, no network, no Node inside the page.
if (!app.requestSingleInstanceLock()) app.quit();
let win = null;
function open() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1440, height: 860, minWidth: 960, minHeight: 560, show: false, backgroundColor: '#8fd0d2', title: 'Bridge Architect',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: true },
  });
  win.once('ready-to-show', () => win.show());
  const probe = process.argv.includes('--probe');
  win.loadFile(path.join(__dirname, '../dist/index.html'), probe ? { search: 'probe' } : undefined);
  win.webContents.on('before-input-event', (e, k) => {
    if (k.type === 'keyDown' && (k.key === 'F11' || (k.alt && k.key === 'Enter'))) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  if (process.argv.includes('--smoke')) {
    // used by the packaging check: prove the page starts, then leave
    win.webContents.on('console-message', (e) => console.log('page:', e.message));
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      const ok = await win.webContents.executeJavaScript(`!!document.querySelector('#stage canvas') && document.querySelector('#ui').innerText.includes('Bridge Architect')`);
      const shot = process.argv.find((a) => a.startsWith('--shot='));
      if (shot) require('fs').writeFileSync(shot.slice(7), (await win.webContents.capturePage()).toPNG());
      console.log(ok ? 'SMOKE OK' : 'SMOKE FAILED'); app.exit(ok ? 0 : 1);
    }, 6000));
  }
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(open);
app.on('window-all-closed', () => app.quit());
