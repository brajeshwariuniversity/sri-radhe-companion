// Windows app shell. Normally Śrī Rādhe lives only in this window and closing it quits the app.
// With the phone remote helper switched on (Settings), the app starts hidden with Windows and waits — silent, no microphone —
// until your phone asks it to open; closing the window then hides it again (everything stops). Quit from the tray icon ends it.
const { app, BrowserWindow, session, shell, ipcMain, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // she may speak first without a click
let win = null, tray = null, quitting = false;
const cfgFile = () => path.join(app.getPath('userData'), 'helper.json');
const helperOn = () => { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')).on === true; } catch { return false; } };
const startedHidden = process.argv.includes('--sr-hidden');
const page = path.join(__dirname, '..', 'dist', 'index.html');

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => showWin());

function create(hidden) {
  win = new BrowserWindow({
    width: 1100, height: 780, minWidth: 380, minHeight: 560, title: 'श्री राधे', show: !hidden,
    icon: path.join(__dirname, '..', 'dist', 'icon-512.png'), autoHideMenuBar: true, backgroundColor: '#FFEEF7',
    webPreferences: {
      contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, // keeps talking while minimised
      preload: path.join(__dirname, 'preload.cjs'), additionalArguments: hidden ? ['--sr-hidden'] : [],
    },
  });
  win.loadFile(page).catch((e) => console.error('load failed', e));
  // email and other outside links open in their own app, never inside this window
  const outside = (u) => /^(mailto:|https?:|upi:)/i.test(u);
  win.webContents.on('will-navigate', (e, u) => { if (outside(u)) { e.preventDefault(); shell.openExternal(u).catch((err) => console.error('open link failed', u, err)); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (outside(url)) shell.openExternal(url).catch((err) => console.error('open link failed', url, err)); return { action: 'deny' }; });
  win.on('close', (e) => {
    if (quitting || !helperOn()) return; // helper off: closing quits, as before
    e.preventDefault(); // helper on: hide and start again silent, waiting for the phone
    const old = win; win = null; old.hide(); old.destroy(); create(true);
  });
}
function showWin() {
  if (win && !win.isDestroyed() && win.isVisible()) { if (win.isMinimized()) win.restore(); win.focus(); return; }
  const old = win; win = null; if (old && !old.isDestroyed()) old.destroy(); // the hidden helper page is replaced by the full app
  create(false); win.focus();
}
function setLogin(on) {
  try { app.setLoginItemSettings({ openAtLogin: on, args: on ? ['--sr-hidden'] : [] }); } catch (e) { console.error('login item failed', e); }
}
function makeTray() {
  if (tray) return;
  try {
    tray = new Tray(path.join(__dirname, '..', 'dist', 'icon-512.png'));
    tray.setToolTip('श्री राधे — फ़ोन रिमोट चालू');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'श्री राधे खोलो (Open)', click: () => showWin() },
      { label: 'पूरी तरह बन्द करो (Quit)', click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on('click', () => showWin());
  } catch (e) { console.error('tray failed', e); }
}

ipcMain.on('sr-show', () => showWin());
// closed from the phone: hide and keep waiting silently, so the phone can open it again (tray icon shows it is there)
ipcMain.on('sr-wait', () => {
  makeTray();
  const old = win; win = null; if (old && !old.isDestroyed()) { old.hide(); old.destroy(); }
  create(true);
});
ipcMain.handle('sr-helper-get', () => helperOn());
ipcMain.on('sr-helper', (_e, on) => {
  try { fs.writeFileSync(cfgFile(), JSON.stringify({ on: !!on })); } catch (e) { console.error('helper save failed', e); }
  setLogin(!!on);
  if (on) makeTray(); else if (tray) { tray.destroy(); tray = null; }
});

app.whenReady().then(() => {
  const on = helperOn();
  setLogin(on); // starts with Windows only when the phone remote helper is on
  if (on) makeTray();
  const allow = new Set(['media', 'microphone', 'notifications', 'audioCapture']);
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allow.has(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allow.has(perm));
  create(startedHidden && on);
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (quitting || (!helperOn() && !tray)) app.quit(); });
