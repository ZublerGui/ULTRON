// Central ULTRON: a janela do HUD holográfico (voz, linha de áudio e conversa com o Claude).
//
// Mesmo esquema do Painel e do Cofre: só nasce quando o símbolo da barra é
// clicado (ou Ctrl+Alt+U), ocupa a área útil da tela e é destruída ao fechar
// (o microfone desliga junto).
//
// Diferenças:
// - a página vem do protocolo próprio ultron://app/ (não file://). Com uma origem
//   de verdade e os cabeçalhos COOP/COEP a página fica "isolada", o que libera
//   o Whisper (transcrição local da fala) a rodar em várias threads e a guardar o
//   modelo baixado em cache;
// - sessão própria (persist:central): o microfone só é liberado para esta janela.
const { app, BrowserWindow, ipcMain, screen, session, safeStorage, protocol } = require('electron');
const fs = require('fs');
const path = require('path');
const { createBrain } = require('../brain');
const { createSystemMonitor } = require('./system');
const os = require('os');

const SCHEME = 'ultron';
const PARTITION = 'persist:central';
const ROOT = path.join(__dirname, '..', 'renderer');

// Precisa rodar antes do app ficar pronto (main.js chama no topo).
function registerScheme() {
  protocol.registerSchemesAsPrivileged([{
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true }
  }]);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.png': 'image/png'
};

// Também vale para os workers (o CSP de um worker vem da resposta do próprio script).
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self'",
  "img-src 'self' data:",
  "media-src 'self' blob: mediastream:",
  // modelo do Whisper (baixado uma vez do Hugging Face e guardado em cache)
  "connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co"
].join('; ');

/* ---- chave da Anthropic: criptografada pelo Windows (DPAPI), nunca volta para a interface ---- */
const keyFile = () => path.join(app.getPath('userData'), 'claude.json');

function readKeyFile() {
  try { return JSON.parse(fs.readFileSync(keyFile(), 'utf8')); } catch { return {}; }
}

function getApiKey() {
  const enc = readKeyFile().key;
  if (!enc) return null;
  try { return safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch { return null; }
}

function saveApiKey(key) {
  if (key === null) {
    fs.rmSync(keyFile(), { force: true });
    return;
  }
  key = String(key || '').trim();
  if (!/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key)) throw new Error('A chave deve começar com sk-ant-');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Criptografia do Windows indisponível: a chave não foi salva');
  const tmp = keyFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ key: safeStorage.encryptString(key).toString('base64') }));
  fs.renameSync(tmp, keyFile());
}

function credentialSource() {
  if (getApiKey()) return 'chave salva';
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return 'variável de ambiente';
  return 'nenhuma';
}

function setupCentral({ icon, onState, onVoice }) {
  let win = null;
  let lastBlur = 0;
  const brain = createBrain({ getApiKey });
  // quadro "Computador": só mede com a Central aberta
  const monitor = createSystemMonitor((data) => {
    if (win && !win.isDestroyed()) win.webContents.send('central:system', data);
  });
  const ses = session.fromPartition(PARTITION);

  // Serve a pasta renderer/ em ultron://app/... (só ela; nada de sair da pasta).
  ses.protocol.handle(SCHEME, async (req) => {
    const url = new URL(req.url);
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.normalize(path.join(ROOT, rel));
    if (url.host !== 'app' || !file.startsWith(ROOT + path.sep)) return new Response('Proibido', { status: 403 });
    try {
      const body = await fs.promises.readFile(file);
      return new Response(body, {
        headers: {
          'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Content-Security-Policy': CSP,
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'require-corp',
          'Cross-Origin-Resource-Policy': 'same-origin'
        }
      });
    } catch {
      return new Response('Não encontrado', { status: 404 });
    }
  });

  // Microfone: só áudio, só para a janela da Central.
  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    const ok = permission === 'media' && win && wc === win.webContents &&
      (details.mediaTypes || []).every((t) => t === 'audio');
    cb(!!ok);
  });
  ses.setPermissionCheckHandler((wc, permission) => permission === 'media' && !!win && wc === win.webContents);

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
      title: 'ULTRON · Central',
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
      transparent: true,                // holograma: o fundo é um véu escuro, a área de trabalho aparece de leve
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        partition: PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false     // durante a abertura (ver central:settled)
      }
    });

    const wc = win.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());

    win.on('blur', () => { lastBlur = Date.now(); });
    win.on('closed', () => {
      win = null;
      monitor.stop();
      brain.abort();
      onState(false);
      onVoice('idle');
    });
    win.once('ready-to-show', () => { fit(); win.show(); win.focus(); });
    win.loadURL(`${SCHEME}://app/central/index.html`);
    monitor.start();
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

  /* ---- IPC: só a janela da Central pode chamar ---- */
  const mine = (e) => win && e.sender === win.webContents;
  const handle = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
    if (!mine(e)) return { ok: false, error: 'Origem não autorizada' };
    try {
      return { ok: true, data: await fn(e, ...args) };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  });

  // nome do usuário do Windows (só para mostrar no quadro Claude; não vai para a API)
  const userName = () => { try { return os.userInfo().username; } catch { return process.env.USERNAME || ''; } };
  const status = () => ({ model: brain.model, credential: credentialSource(), hasKey: !!getApiKey(), usage: brain.usage(), user: userName(), version: app.getVersion() });

  // A abertura espera a janela aparecer. A página pergunta (em vez de esperar um aviso do
  // 'ready-to-show'): esse evento não vem se a janela já estiver visível no primeiro
  // quadro (dois cliques rápidos no símbolo) nem depois de recarregar.
  handle('central:when-shown', () => win.isVisible() || new Promise((resolve) => win.once('show', () => resolve(true))));
  handle('central:status', () => status());
  handle('central:set-key', (_e, key) => { saveApiKey(key); return status(); });
  handle('central:reset', () => { brain.reset(); return status(); });
  handle('central:abort', () => { brain.abort(); return true; });

  // Texto chega aos pedaços em 'central:delta'; o resultado final volta aqui.
  handle('central:ask', async (e, text, id) => {
    const sender = e.sender;
    const res = await brain.ask(String(text || ''), (delta) => {
      if (!sender.isDestroyed()) sender.send('central:delta', { id, delta });
    });
    return res;
  });

  ipcMain.on('central:voice', (e, state) => {
    if (mine(e) && typeof state === 'string' && state.length < 20) onVoice(state);
  });
  // Abertura terminada: daqui em diante, totalmente coberta por outra janela ou minimizada, a
  // Central para de desenhar (ninguém vê). O microfone, a transcrição e a conversa seguem.
  ipcMain.on('central:settled', (e) => { if (mine(e)) win.webContents.setBackgroundThrottling(true); });
  ipcMain.on('central:close', (e) => { if (mine(e)) close(); });

  return { toggle, show, close, fit };
}

module.exports = { setupCentral, registerScheme };
