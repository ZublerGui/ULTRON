// Janela do cofre de senhas. Mesmo esquema do painel: nasce quando o botão da
// barra é clicado, ocupa a área útil da tela e é destruída ao fechar.
//
// Segurança do lado do processo principal:
// - fechar a janela, bloquear o Windows, suspender ou ficar AUTO_LOCK_MS sem
//   mexer no cofre zera a chave da memória (bloqueia);
// - a interface só recebe as senhas quando pede uma específica (mostrar/editar);
//   copiar acontece aqui, e a área de transferência é limpa em CLIP_MS;
// - tentativas erradas de senha mestra ganham espera crescente.
const { BrowserWindow, ipcMain, screen, shell, clipboard, powerMonitor } = require('electron');
const path = require('path');
const store = require('./store');

const AUTO_LOCK_MS = 5 * 60 * 1000;
const CLIP_MS = 30 * 1000;

function setupVault({ icon, onState }) {
  let win = null;
  let lastBlur = 0;
  let idleTimer = null;
  let clip = null;          // { value, timer } do último texto copiado
  let fails = 0;
  let blockedUntil = 0;

  const workArea = () => screen.getPrimaryDisplay().workArea;

  function fit() {
    if (!win || win.isDestroyed()) return;
    const a = workArea();
    const b = win.getBounds();
    if (a.x !== b.x || a.y !== b.y || a.width !== b.width || a.height !== b.height) win.setBounds(a);
  }

  // notify: avisa a interface (bloqueio automático); o botão Bloquear não precisa.
  function lock(notify = true) {
    clearTimeout(idleTimer);
    idleTimer = null;
    const was = store.isUnlocked();
    store.lock();
    if (notify && was && win && !win.isDestroyed()) win.webContents.send('vault:locked');
  }

  function touch() {
    clearTimeout(idleTimer);
    idleTimer = store.isUnlocked() ? setTimeout(() => lock(), AUTO_LOCK_MS) : null;
  }

  function clearClip() {
    if (!clip) return;
    clearTimeout(clip.timer);
    // Só limpa se ainda for o que o cofre copiou (não apaga algo que o usuário copiou depois).
    if (clipboard.readText() === clip.value) clipboard.clear();
    clip = null;
  }

  function copy(value) {
    clearClip();
    clipboard.writeText(value);
    clip = { value, timer: setTimeout(clearClip, CLIP_MS) };
    return CLIP_MS / 1000;
  }

  function create() {
    win = new BrowserWindow({
      ...workArea(),
      title: 'ULTRON · Cofre',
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
      backgroundColor: '#0a0b0d',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false
      }
    });

    const wc = win.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());

    win.on('blur', () => { lastBlur = Date.now(); });
    // Fechar o cofre = bloquear.
    win.on('closed', () => { win = null; lock(); onState(false); });
    win.once('ready-to-show', () => { fit(); win.show(); win.focus(); });
    win.loadFile(path.join(__dirname, '..', 'renderer', 'vault', 'index.html'));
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

  function toggle() {
    if (!win) return create();
    const inFront = win.isFocused() || Date.now() - lastBlur < 400;
    if (inFront && win.isVisible() && !win.isMinimized()) close();
    else show();
  }

  powerMonitor.on('lock-screen', () => lock());
  powerMonitor.on('suspend', () => lock());

  /* ---- IPC: só a janela do cofre pode chamar ---- */
  const handle = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
    if (!win || e.sender !== win.webContents) return { ok: false, error: 'Origem não autorizada' };
    try {
      const data = await fn(...args);
      touch();
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  });

  handle('vault:status', () => ({ exists: store.exists(), unlocked: store.isUnlocked(), autoLockMin: AUTO_LOCK_MS / 60000 }));

  handle('vault:setup', (password) => store.create(password));

  handle('vault:unlock', async (password) => {
    const wait = blockedUntil - Date.now();
    if (wait > 0) throw new Error(`Muitas tentativas. Aguarde ${Math.ceil(wait / 1000)} s`);
    try {
      await store.unlock(password);
      fails = 0;
    } catch (err) {
      fails++;
      if (fails >= 3) blockedUntil = Date.now() + Math.min(2 ** (fails - 3) * 5000, 5 * 60 * 1000);
      throw err;
    }
  });

  handle('vault:lock', () => lock(false));
  handle('vault:list', () => store.list());
  handle('vault:get', (id) => store.get(String(id)));
  handle('vault:reveal', (id, fieldId) => store.field(String(id), String(fieldId)).value);
  handle('vault:save', (entry) => store.save(entry));
  handle('vault:delete', (id) => store.remove(String(id)));
  handle('vault:copy', (id, fieldId) => {
    const f = store.field(String(id), String(fieldId));
    if (!f.value) throw new Error('Campo vazio');
    return copy(f.value);
  });
  handle('vault:open-url', (id, fieldId) => {
    const raw = store.field(String(id), String(fieldId)).value.trim();
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Só endereços http ou https');
    return shell.openExternal(url.href);
  });

  ipcMain.on('vault:activity', (e) => { if (win && e.sender === win.webContents) touch(); });
  ipcMain.on('vault:close', (e) => { if (win && e.sender === win.webContents) close(); });

  return { toggle, show, close, fit, lock, clearClip };
}

module.exports = { setupVault };
