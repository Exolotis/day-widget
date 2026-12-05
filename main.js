// Day, the desktop widget for Windows and Mac.
// One frameless, see-through window that shows the Day card on your desktop.
// It sits behind your other windows (unless you pin it on top), remembers where you put it,
// and starts when you log in. A small icon near the clock has the options.
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

if (!app.requestSingleInstanceLock()) app.quit();   // only one Day at a time

const SETTINGS = path.join(app.getPath('userData'), 'settings.json');
const load = () => { try { return JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch (e) { return {}; } };
const save = s => { try { fs.writeFileSync(SETTINGS, JSON.stringify(s)); } catch (e) {} };
let settings = Object.assign({ onTop: false, firstRun: true }, load());

let win, tray;
const WIDTH = 428;

function makeWindow() {
  const area = screen.getPrimaryDisplay().workArea;
  const x = settings.x ?? area.x + area.width - WIDTH - 24, y = settings.y ?? area.y + 24;   // top right the first time
  win = new BrowserWindow({
    x, y, width: WIDTH, height: 720,
    frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, hasShadow: false, alwaysOnTop: settings.onTop, show: false,
    type: process.platform === 'darwin' ? 'desktop' : undefined,   // on a Mac, a true desktop-level window
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  if (process.platform === 'darwin' && settings.onTop) win.setAlwaysOnTop(true, 'floating');
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());
  if (process.env.DAY_SNAP) setTimeout(async () => {   // for testing: report what the page shows, then close
    const info = await win.webContents.executeJavaScript("({ desk: document.documentElement.classList.contains('desk'), sky: document.documentElement.dataset.sky, card: Math.round(document.querySelector('.card').getBoundingClientRect().height), time: document.getElementById('time').textContent, wx: document.getElementById('wx').innerText.replace(/\\n/g, ' ') })");
    fs.writeFileSync(process.env.DAY_SNAP, JSON.stringify({ ...info, window: win.getBounds() }));
    if (process.env.DAY_PNG) fs.writeFileSync(process.env.DAY_PNG, (await win.webContents.capturePage()).toPNG());
    app.quit();
  }, 3000);
  const remember = () => { const [bx, by] = win.getPosition(); settings.x = bx; settings.y = by; save(settings); };
  win.on('moved', remember);
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });   // links open in the browser
  win.webContents.on('will-navigate', e => e.preventDefault());
}

// the page asks for its height whenever the card grows or shrinks
ipcMain.on('resize', (e, h) => { if (!win || !Number.isFinite(h)) return; win.setResizable(true); win.setSize(WIDTH, Math.max(300, Math.min(1200, Math.round(h)))); win.setResizable(false); });   // Windows only resizes a window that allows it

function menu() {
  const login = app.getLoginItemSettings().openAtLogin;
  return Menu.buildFromTemplate([
    { label: 'Show Day', click: () => { win.showInactive(); win.moveTop(); } },
    { label: 'Keep on top of other windows', type: 'checkbox', checked: settings.onTop, click: i => { settings.onTop = i.checked; save(settings); win.setAlwaysOnTop(i.checked, process.platform === 'darwin' ? 'floating' : 'normal'); } },
    { label: 'Start when I log in', type: 'checkbox', checked: login, click: i => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { label: 'Move back to the corner', click: () => { const a = screen.getPrimaryDisplay().workArea; win.setPosition(a.x + a.width - WIDTH - 24, a.y + 24); } },
    { type: 'separator' },
    { label: 'Made by Prasanna, prasanna.lol', click: () => shell.openExternal('https://prasanna.lol') },
    { label: 'Quit Day', click: () => app.quit() }
  ]);
}

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) app.dock.hide();   // a widget, not a dock app
  if (settings.firstRun) { app.setLoginItemSettings({ openAtLogin: true }); settings.firstRun = false; save(settings); }   // starts at login by default
  makeWindow();
  const icon = nativeImage.createFromPath(path.join(__dirname, 'app', process.platform === 'darwin' ? 'tray.png' : 'tray@2x.png')).resize({ width: process.platform === 'darwin' ? 18 : 16 });
  tray = new Tray(icon); tray.setToolTip('Day');
  tray.on('click', () => { win.showInactive(); win.moveTop(); });
  tray.on('right-click', () => tray.popUpContextMenu(menu()));
  tray.setContextMenu(process.platform === 'darwin' ? menu() : null);
  if (process.platform !== 'darwin') tray.on('click', () => {});
});
app.on('second-instance', () => { if (win) { win.showInactive(); win.moveTop(); } });
app.on('window-all-closed', () => app.quit());
