// Janela do painel. Não abre com o Windows: só nasce quando o botão da barra é
// clicado, e é destruída ao fechar (os dados ficam em cache no processo principal,
// então reabrir é instantâneo). Ocupa exatamente a área útil da tela, ou seja,
// tudo abaixo da barra (que o Windows já reserva como AppBar) e acima da barra
// de tarefas: as duas nunca se sobrepõem.
const { app, BrowserWindow, ipcMain, screen, shell } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const store = require('./store');
const weather = require('./weather');
const github = require('./github');

function firstName() {
  try { return os.userInfo().username.split(/[\s._-]+/)[0]; } catch { return ''; }
}

function setupDashboard({ icon, getStats, onState }) {
  let win = null;
  let lastBlur = 0;

  const workArea = () => screen.getPrimaryDisplay().workArea;

  function fit() {
    if (!win || win.isDestroyed()) return;
    const a = workArea();
    const b = win.getBounds();
    if (a.x !== b.x || a.y !== b.y || a.width !== b.width || a.height !== b.height) win.setBounds(a);
  }

  function create() {
    win = new BrowserWindow({
      ...workArea(),
      title: 'ULTRON · Painel',
      icon,
      frame: false,
      show: false,
      resizable: false,
      movable: false,
      maximizable: false,
      fullscreenable: false,
      roundedCorners: false,
      thickFrame: false,
      hasShadow: false,
      backgroundColor: '#0a0b0d',      // janela sólida: nada de transparência aqui
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false
      }
    });

    const wc = win.webContents;
    // Links (perfil e repositórios do GitHub) abrem no navegador, nunca no painel.
    wc.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://github.com/')) shell.openExternal(url);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (e) => e.preventDefault());

    win.on('blur', () => { lastBlur = Date.now(); });
    win.on('closed', () => { win = null; onState(false); });
    win.once('ready-to-show', () => { fit(); win.show(); win.focus(); });
    win.loadFile(path.join(__dirname, '..', 'renderer', 'dashboard', 'index.html'));
    onState(true);
  }

  function show() {
    if (!win) return create();
    if (win.isMinimized()) win.restore();
    fit();
    win.show();
    win.focus();
  }

  function close() {
    if (win && !win.isDestroyed()) win.close();
  }

  // Clicar na barra tira o foco do painel antes do clique chegar aqui; por isso
  // "estava na frente" = focado agora ou perdeu o foco há instantes.
  function toggle() {
    if (!win) return create();
    const inFront = win.isFocused() || Date.now() - lastBlur < 400;
    if (inFront && win.isVisible() && !win.isMinimized()) close();
    else show();
  }

  /* ---- IPC: só a janela do painel pode chamar ---- */
  const handle = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
    if (!win || e.sender !== win.webContents) return { ok: false, error: 'Origem não autorizada' };
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  });

  handle('dash:state', () => {
    const d = store.load();
    return { settings: store.publicSettings(), events: d.events, tasks: d.tasks, userName: firstName(), version: app.getVersion() };
  });

  handle('dash:save-settings', (input) => {
    const before = store.publicSettings();
    const after = store.saveSettings(input || {});
    if (before.githubUser !== after.githubUser || 'githubToken' in (input || {})) github.reset();
    return after;
  });

  handle('dash:search-city', (q) => weather.searchCity(String(q || '').slice(0, 80)));

  handle('dash:weather', (force) => {
    const { city } = store.load().settings;
    return city ? weather.getWeather(city, !!force) : null;
  });

  handle('dash:github', (force) => {
    const { githubUser } = store.load().settings;
    const token = store.getToken();
    if (!githubUser && !token) return null;
    return github.getStats(githubUser, token, !!force);
  });

  handle('dash:system', async () => {
    const { cpu, ram } = getStats();
    const total = os.totalmem();
    const cpus = os.cpus();
    let disk = null;
    try {
      const drive = (process.env.SystemDrive || 'C:') + '\\';
      const s = await fs.promises.statfs(drive);
      disk = { drive: drive.slice(0, 2), total: s.blocks * s.bsize, free: s.bavail * s.bsize };
    } catch { /* sem informação de disco */ }
    return {
      cpu,
      ram,
      memUsed: total - os.freemem(),
      memTotal: total,
      uptime: os.uptime(),
      cpuModel: (cpus[0]?.model || '').replace(/\s+/g, ' ').trim(),
      cores: cpus.length,
      disk
    };
  });

  handle('dash:save-events', (events) => store.saveEvents(events));
  handle('dash:save-tasks', (tasks) => store.saveTasks(tasks));

  ipcMain.on('dash:close', (e) => {
    if (win && e.sender === win.webContents) close();
  });

  return { toggle, show, close, fit };
}

module.exports = { setupDashboard };
