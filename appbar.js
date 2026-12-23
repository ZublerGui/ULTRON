// Registra a janela como AppBar do Windows (o mesmo mecanismo da barra de tarefas).
// O Windows passa a reservar a faixa do topo só para o ULTRON: janelas maximizadas
// e os ícones da área de trabalho (a lixeira, por exemplo) ficam abaixo da barra.
const { screen } = require('electron');

const isWin = process.platform === 'win32';

const ABM_NEW = 0, ABM_REMOVE = 1, ABM_QUERYPOS = 2, ABM_SETPOS = 3;
const ABN_POSCHANGED = 1, ABN_FULLSCREENAPP = 2;
const ABE_TOP = 1;

let api = null;
function load() {
  if (api || !isWin) return api;
  const koffi = require('koffi');
  const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
  const APPBARDATA = koffi.struct('APPBARDATA', {
    cbSize: 'uint32',
    hWnd: 'uintptr_t',
    uCallbackMessage: 'uint32',
    uEdge: 'uint32',
    rc: RECT,
    lParam: 'intptr_t'
  });
  const shell32 = koffi.load('shell32.dll');
  const user32 = koffi.load('user32.dll');
  api = {
    size: koffi.sizeof(APPBARDATA),
    send: shell32.func('uintptr_t __stdcall SHAppBarMessage(uint32 msg, _Inout_ APPBARDATA *data)'),
    registerMessage: user32.func('uint32 __stdcall RegisterWindowMessageW(str16 name)')
  };
  return api;
}

function readFlag(buf) {
  return buf && buf.length ? buf.readUInt32LE(0) : 0;
}

// Devolve { refresh, remove }. onFullscreen(true|false) avisa quando um app
// em tela cheia (jogo, vídeo) entra ou sai, para a barra sair da frente.
// reserve: false só encaixa a janela no topo, sem reservar a faixa no Windows.
function attachAppBar(win, heightDip, { onFullscreen, reserve = true } = {}) {
  if (!load()) return { refresh() {}, remove() {} };

  const hWnd = win.getNativeWindowHandle().readBigUInt64LE(0);
  const callbackMsg = api.registerMessage('ULTRON_APPBAR');
  const taskbarCreated = api.registerMessage('TaskbarCreated');
  let registered = false;
  let retries = 0;
  let retryTimer = null;
  let target = null;   // onde a barra deve ficar (DIP)

  const data = (extra = {}) => ({
    cbSize: api.size,
    hWnd,
    uCallbackMessage: callbackMsg,
    uEdge: ABE_TOP,
    rc: { left: 0, top: 0, right: 0, bottom: 0 },
    lParam: 0,
    ...extra
  });

  function register() {
    if (registered) return;
    // ABM_NEW devolve 0 se a janela já estava registrada; nos dois casos seguimos.
    api.send(ABM_NEW, data());
    registered = true;
  }

  // Pede a faixa do topo ao Windows (em pixels físicos) e encaixa a janela nela.
  function refresh() {
    if (win.isDestroyed()) return;
    const display = screen.getPrimaryDisplay();
    if (!reserve) {
      target = { ...display.bounds, height: heightDip };
      return pin();
    }
    register();
    const px = screen.dipToScreenRect(null, display.bounds);
    const h = Math.round(heightDip * display.scaleFactor);

    const abd = data({ rc: { left: px.x, top: px.y, right: px.x + px.width, bottom: px.y + h } });
    api.send(ABM_QUERYPOS, abd);
    abd.rc.bottom = abd.rc.top + h;
    api.send(ABM_SETPOS, abd);

    const { left, top, right, bottom } = abd.rc;
    target = screen.screenToDipRect(null, { x: left, y: top, width: right - left, height: bottom - top });
    pin();

    // Fomos empurrados para baixo: em geral é o registro de uma barra que
    // fechou sem avisar (travou ou foi encerrada). O Explorer limpa esse
    // registro morto em instantes; tentamos de novo até colar no topo.
    clearTimeout(retryTimer);
    if (top > px.y && retries < 10) {
      retries++;
      retryTimer = setTimeout(() => { remove(); refresh(); }, 1500);
    } else {
      retries = 0;
    }
  }

  // Quando a área de trabalho muda, o Windows/Chromium "ajeita" a janela para
  // dentro da área útil, ou seja, logo abaixo da faixa que acabamos de reservar.
  // Sempre que isso acontece, devolvemos a barra para a faixa dela.
  function pin() {
    if (!target || win.isDestroyed()) return;
    const b = win.getBounds();
    if (b.x !== target.x || b.y !== target.y || b.width !== target.width || b.height !== target.height) {
      win.setBounds(target);
    }
    // O Windows impõe uma altura mínima maior que a barra a janelas comuns.
    // Recortamos a janela na altura certa: abaixo dela os cliques passam direto.
    win.setShape([{ x: 0, y: 0, width: target.width, height: target.height }]);
  }

  function remove() {
    clearTimeout(retryTimer);
    target = null;
    if (!registered) return;
    registered = false;
    api.send(ABM_REMOVE, data());
  }

  win.hookWindowMessage(callbackMsg, (wParam, lParam) => {
    const code = readFlag(wParam);
    if (code === ABN_POSCHANGED) refresh();
    else if (code === ABN_FULLSCREENAPP && onFullscreen) onFullscreen(readFlag(lParam) !== 0);
  });

  // O Explorer reiniciou: o registro anterior se perdeu, registra de novo.
  win.hookWindowMessage(taskbarCreated, () => {
    registered = false;
    refresh();
  });

  const repin = () => setImmediate(pin);
  win.on('move', repin);
  win.on('resize', repin);
  win.on('show', repin);
  win.on('closed', remove);
  refresh();
  return { refresh, remove };
}

module.exports = { attachAppBar };
