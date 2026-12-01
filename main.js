const {
  app, BrowserWindow, Tray, Menu, nativeImage,
  screen, globalShortcut, ipcMain, nativeTheme
} = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { ask } = require('./brain');

const BAR_HEIGHT = 36;                 // a barra de tarefas do Windows 11 tem 48
const SHORTCUT = 'Control+Alt+J';      // foca o campo de comando de qualquer lugar
const ICON = path.join(__dirname, 'assets', 'icon.png');

let win = null;
let tray = null;

// Blur real do que está atrás da janela: só no Windows 11 22H2+ (build 22621).
// Em versões antigas, ou com JARVIS_FALLBACK=1, usa o vidro simulado em CSS.
function supportsAcrylic() {
  if (process.platform !== 'win32') return false;
  if (process.env.JARVIS_FALLBACK === '1') return false;
  const build = parseInt(os.release().split('.')[2], 10);
  return build >= 22621;
}

function placeBar() {
  if (!win) return;
  const { x, y, width } = screen.getPrimaryDisplay().bounds;
  win.setBounds({ x, y, width, height: BAR_HEIGHT });
}

function createWindow() {
  const acrylic = supportsAcrylic();
  nativeTheme.themeSource = 'dark';

  win = new BrowserWindow({
    ...screen.getPrimaryDisplay().bounds,
    height: BAR_HEIGHT,
    frame: false,
    show: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    transparent: !acrylic,
    backgroundColor: '#00000000',
    ...(acrylic ? { backgroundMaterial: 'acrylic' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  placeBar();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), {
    query: { mode: acrylic ? 'acrylic' : 'fallback' }
  });
  win.once('ready-to-show', () => win.show());

  screen.on('display-metrics-changed', placeBar);
  screen.on('display-added', placeBar);
  screen.on('display-removed', placeBar);
}

function showAndFocus() {
  if (!win) return;
  win.show();
  win.focus();
  win.webContents.send('jarvis:focus-input');
}

function toggleBar() {
  if (!win) return;
  win.isVisible() ? win.hide() : win.show();
}

// Liga o início com o Windows uma única vez (primeira execução do app instalado).
// Depois disso, quem manda é o checkbox da bandeja.
function setupAutostart() {
  if (!app.isPackaged) return;
  const flag = path.join(app.getPath('userData'), 'autostart-configured');
  if (!fs.existsSync(flag)) {
    app.setLoginItemSettings({ openAtLogin: true });
    fs.writeFileSync(flag, '1');
  }
}

function createTray() {
  const icon = nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('Jarvis');
  tray.on('click', toggleBar);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Mostrar ou ocultar a barra', click: toggleBar },
    {
      label: 'Iniciar com o Windows',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      enabled: app.isPackaged,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked })
    },
    { type: 'separator' },
    { label: 'Sair do Jarvis', click: () => app.quit() }
  ]));
}

// CPU e RAM para o canto direito da barra
function cpuTimes() {
  return os.cpus().reduce((acc, c) => {
    const t = c.times;
    acc.idle += t.idle;
    acc.total += t.user + t.nice + t.sys + t.idle + t.irq;
    return acc;
  }, { idle: 0, total: 0 });
}

function startStats() {
  let prev = cpuTimes();
  setInterval(() => {
    const cur = cpuTimes();
    const idle = cur.idle - prev.idle;
    const total = cur.total - prev.total;
    prev = cur;
    const cpu = total > 0 ? Math.round(100 * (1 - idle / total)) : 0;
    const ram = Math.round(100 * (1 - os.freemem() / os.totalmem()));
    if (win && !win.isDestroyed()) win.webContents.send('jarvis:stats', { cpu, ram });
  }, 2000);
}

function main() {
  app.on('second-instance', showAndFocus);

  app.whenReady().then(() => {
    ipcMain.handle('jarvis:submit', (_e, text) => ask(String(text || '')));
    createWindow();
    createTray();
    startStats();
    setupAutostart();
    globalShortcut.register(SHORTCUT, showAndFocus);
  });

  app.on('will-quit', () => globalShortcut.unregisterAll());
  // A barra vive na bandeja: fechar a janela não encerra o app.
  app.on('window-all-closed', (e) => e.preventDefault());
}

if (app.requestSingleInstanceLock()) {
  main();
} else {
  app.quit();
}
