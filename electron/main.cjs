// Windows app shell: Śrī Rādhe lives only in this window. Closing the window quits the app — nothing runs in the background.
const { app, BrowserWindow, session, shell } = require('electron');
const path = require('path');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // she may speak first without a click
let win = null;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

function create() {
  win = new BrowserWindow({
    width: 1100, height: 780, minWidth: 380, minHeight: 560, title: 'श्री राधे',
    icon: path.join(__dirname, '..', 'dist', 'icon-512.png'), autoHideMenuBar: true, backgroundColor: '#FFEEF7',
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }, // keeps talking while minimised
  });
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html')).catch((e) => console.error('load failed', e));
  // email and other outside links open in their own app, never inside this window
  const outside = (u) => /^(mailto:|https?:|upi:)/i.test(u);
  win.webContents.on('will-navigate', (e, u) => { if (outside(u)) { e.preventDefault(); shell.openExternal(u).catch((err) => console.error('open link failed', u, err)); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (outside(url)) shell.openExternal(url).catch((err) => console.error('open link failed', url, err)); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  // earlier versions started with Windows; you decide when she is open, so that is switched off
  try { if (app.getLoginItemSettings().openAtLogin) app.setLoginItemSettings({ openAtLogin: false }); } catch (e) { console.error('login item off failed', e); }
  const allow = new Set(['media', 'microphone', 'notifications', 'audioCapture']);
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allow.has(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allow.has(perm));
  create();
});
app.on('window-all-closed', () => app.quit());
