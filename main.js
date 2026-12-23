const {
  app, BrowserWindow, Tray, Menu, nativeImage,
  screen, globalShortcut, ipcMain, nativeTheme
} = require('electron');
const { openWallpaperEngine } = require('./wallpaper');
const { openDesktopFolder, openWhatsApp } = require('./launchers');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { HIDDEN } = require('./hidden');     // --ultron-hidden: os testes rodam sem aparecer na tela
const { attachAppBar } = require('./appbar');
const { setupDashboard } = require('./dashboard');
const { setupVault } = require('./vault');
const { setupCentral, registerScheme } = require('./central');

const APP_NAME = 'ULTRON';
const BAR_HEIGHT = 36;                 // a barra de tarefas do Windows 11 tem 48
const SHORTCUT = 'Control+Alt+U';      // abre/fecha a Central ULTRON de qualquer lugar
const ICON = path.join(__dirname, 'assets', 'icon.png');

app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.ultron.bar');
// protocolo ultron:// da Central (precisa ser registrado antes do app ficar pronto)
registerScheme();

let win = null;
let tray = null;
let appBar = null;
let dashboard = null;
let vault = null;
let central = null;

function createWindow() {
  nativeTheme.themeSource = 'dark';

  // Janela realmente transparente: o vidro é todo desenhado no CSS.
  // Não usamos o backgroundMaterial 'acrylic' do Windows: ele vira cinza
  // sólido sempre que a janela perde o foco (ou seja, quase sempre numa
  // barra) e, sem moldura, ainda pinta uma faixa extra embaixo.
  win = new BrowserWindow({
    ...screen.getPrimaryDisplay().bounds,
    height: BAR_HEIGHT,
    title: APP_NAME,
    frame: false,
    show: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    roundedCorners: false,
    thickFrame: false,           // sem borda de redimensionar: a janela tem só a altura da barra
    alwaysOnTop: true,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: true,
      spellcheck: false
    }
  });

  win.setAlwaysOnTop(true, 'screen-saver');

  // Reserva o topo da tela só para a barra (como a barra de tarefas faz embaixo).
  appBar = attachAppBar(win, BAR_HEIGHT, {
    reserve: !HIDDEN,
    // Jogo ou vídeo em tela cheia: a barra sai da frente e volta depois.
    onFullscreen: (full) => full ? win.setAlwaysOnTop(false) : win.setAlwaysOnTop(true, 'screen-saver')
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());

  const refresh = () => appBar.refresh();
  // Mudança só da área útil é consequência da própria reserva: ignorar evita laço.
  screen.on('display-metrics-changed', (_e, _d, changed) => {
    if (changed.some((m) => m !== 'workArea')) refresh();
  });
  screen.on('display-added', refresh);
  screen.on('display-removed', refresh);
  // O painel acompanha qualquer mudança da área útil (barra, barra de tarefas, resolução).
  screen.on('display-metrics-changed', () => dashboard && dashboard.fit());
}

function showBar() {
  if (!win) return;
  if (!win.isVisible()) appBar.refresh();
  win.showInactive();
}

// Ocultar a barra também devolve o espaço do topo para as outras janelas.
function toggleBar() {
  if (!win) return;
  if (win.isVisible()) {
    win.hide();
    appBar.remove();
  } else {
    appBar.refresh();
    win.showInactive();
  }
}

/* ---- iniciar com o Windows ----
   Só no app instalado. A cada início regrava a entrada no registro apontando
   para o executável atual (assim uma reinstalação nunca deixa a versão antiga
   no boot). Se o usuário desligar pela bandeja, a escolha fica salva. */
const prefsFile = () => path.join(app.getPath('userData'), 'prefs.json');

function readPrefs() {
  try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); } catch { return {}; }
}

function writePrefs(patch) {
  fs.writeFileSync(prefsFile(), JSON.stringify({ ...readPrefs(), ...patch }));
}

function setAutostart(enabled) {
  if (!app.isPackaged) return;
  // A versão portable roda de uma pasta temporária: o boot precisa apontar para o .exe original.
  const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  app.setLoginItemSettings({ openAtLogin: enabled, name: APP_NAME, path: exe });
  writePrefs({ autostart: enabled });
}

function setupAutostart() {
  if (!app.isPackaged) return;
  setAutostart(readPrefs().autostart !== false);
}

function createTray() {
  const icon = nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip(`${APP_NAME} v${app.getVersion()}`);
  tray.on('click', toggleBar);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Mostrar ou ocultar a barra', click: toggleBar },
    { label: 'Abrir Central ULTRON', click: () => central && central.show() },
    { label: 'Abrir painel', click: () => dashboard && dashboard.show() },
    { label: 'Abrir cofre de senhas', click: () => vault && vault.show() },
    {
      label: 'Iniciar com o Windows',
      type: 'checkbox',
      checked: app.isPackaged && readPrefs().autostart !== false,
      enabled: app.isPackaged,
      click: (item) => setAutostart(item.checked)
    },
    { type: 'separator' },
    { label: `Versão ${app.getVersion()}`, enabled: false },
    { label: `Sair do ${APP_NAME}`, click: () => app.quit() }
  ]));
}

/* ---- tema ----
   As janelas leem o tema salvo no preload (síncrono, antes de desenhar). Só a
   barra troca; a troca vai para prefs.json e para todas as janelas abertas.
   Quais temas existem é coisa do renderer (renderer/themes/themes.js): aqui só
   se guarda o id, e um id desconhecido cai no tema padrão. */
function setupTheme() {
  ipcMain.on('ultron:theme-get', (e) => { e.returnValue = String(readPrefs().theme || ''); });
  ipcMain.on('ultron:theme-set', (e, id) => {
    if (!win || e.sender !== win.webContents) return;
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id)) return;
    try { writePrefs({ theme: id }); } catch {}
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) w.webContents.send('ultron:theme', id);
    }
  });
}

// CPU e RAM para o Painel (a barra não mostra mais)
function cpuTimes() {
  return os.cpus().reduce((acc, c) => {
    const t = c.times;
    acc.idle += t.idle;
    acc.total += t.user + t.nice + t.sys + t.idle + t.irq;
    return acc;
  }, { idle: 0, total: 0 });
}

// Mede só quando o Painel pede (a cada 2 s, aberto): a média desde a leitura anterior.
// Pedidos seguidos (botão Atualizar) repetem o último valor: poucos ms não dão uma média.
let lastCpu = null;
let lastStats = null;
function readStats() {
  if (lastStats && Date.now() - lastStats.at < 1000) return lastStats;
  const cur = cpuTimes();
  const total = lastCpu ? cur.total - lastCpu.total : 0;
  const cpu = total > 0 ? Math.round(100 * (1 - (cur.idle - lastCpu.idle) / total)) : 0;
  lastCpu = cur;
  lastStats = { cpu, ram: Math.round(100 * (1 - os.freemem() / os.totalmem())), at: Date.now() };
  return lastStats;
}

function main() {
  app.on('second-instance', showBar);

  app.whenReady().then(() => {
    setupTheme();
    createWindow();
    dashboard = setupDashboard({
      icon: ICON,
      getStats: readStats,
      onState: (open) => { lastCpu = open ? cpuTimes() : null; lastStats = null; if (win && !win.isDestroyed()) win.webContents.send('ultron:dashboard', open); }
    });
    const fromBar = (e) => !!win && e.sender === win.webContents;
    ipcMain.handle('ultron:wallpaper', (e) => fromBar(e) ? openWallpaperEngine() : false);
    ipcMain.handle('ultron:open-desktop', (e) => fromBar(e) ? openDesktopFolder() : false);
    ipcMain.handle('ultron:whatsapp', (e) => fromBar(e) ? openWhatsApp() : false);
    ipcMain.on('ultron:dashboard-toggle', (e) => { if (win && e.sender === win.webContents) dashboard.toggle(); });
    vault = setupVault({
      icon: ICON,
      onState: (open) => { if (win && !win.isDestroyed()) win.webContents.send('ultron:vault', open); }
    });
    ipcMain.on('ultron:vault-toggle', (e) => { if (win && e.sender === win.webContents) vault.toggle(); });
    const toBar = (channel, value) => { if (win && !win.isDestroyed()) win.webContents.send(channel, value); };
    central = setupCentral({
      icon: ICON,
      onState: (open) => toBar('ultron:central', open),
      onVoice: (state) => toBar('ultron:voice', state)   // Ouvindo/Pensando/Falando no status da barra
    });
    ipcMain.on('ultron:central-toggle', (e) => { if (win && e.sender === win.webContents) central.toggle(); });
    if (HIDDEN) return;            // daqui para baixo tudo aparece ou mexe no Windows
    createTray();
    setupAutostart();
    globalShortcut.register(SHORTCUT, () => central.toggle());
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (appBar) appBar.remove();   // devolve o espaço do topo ao sair
    if (vault) { vault.clearClip(); vault.lock(); }   // não deixa senha copiada nem chave na memória
  });
  // A barra vive na bandeja: fechar a janela não encerra o app.
  app.on('window-all-closed', (e) => e.preventDefault());
}

if (app.requestSingleInstanceLock()) {
  main();
} else {
  app.quit();
}
