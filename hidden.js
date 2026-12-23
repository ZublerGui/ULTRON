// Modo invisível (--ultron-hidden), usado pelos testes: o app inteiro roda de verdade
// (janelas, GPU, ritmo do monitor), mas nada aparece na tela nem atrapalha quem está
// usando o PC. As janelas ficam 100% transparentes, fora da barra de tarefas e do
// Alt+Tab, não recebem mouse nem foco e não fazem som, e a área de transferência é só do
// teste. main.js ainda deixa de fora o que mexeria no Windows: reserva do topo da tela, ícone
// da bandeja, atalho e início automático.
const { app, clipboard } = require('electron');

const HIDDEN = app.commandLine.hasSwitch('ultron-hidden');

const GWL_EXSTYLE = -20;
const WS_EX_TRANSPARENT = 0x20, WS_EX_TOOLWINDOW = 0x80, WS_EX_LAYERED = 0x80000, WS_EX_NOACTIVATE = 0x8000000;

let user32 = null;
function ghost(win) {
  if (process.platform !== 'win32') return;
  if (!user32) {
    const lib = require('koffi').load('user32.dll');
    user32 = {
      get: lib.func('intptr_t __stdcall GetWindowLongPtrW(uintptr_t hWnd, int index)'),
      set: lib.func('intptr_t __stdcall SetWindowLongPtrW(uintptr_t hWnd, int index, intptr_t value)')
    };
  }
  const hWnd = win.getNativeWindowHandle().readBigUInt64LE(0);
  const style = Number(user32.get(hWnd, GWL_EXSTYLE));
  user32.set(hWnd, GWL_EXSTYLE, style | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_LAYERED | WS_EX_NOACTIVATE);
}

function hideEverything() {
  // Sem isto o Chromium para de desenhar as janelas que estão atrás de outras.
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

  // área de transferência só na memória: o teste do Cofre copia senhas e não pode apagar o que
  // a pessoa tinha copiado
  let clip = '';
  clipboard.readText = () => clip;
  clipboard.writeText = (text) => { clip = String(text); };
  clipboard.clear = () => { clip = ''; };

  let focused = null;                    // o foco é só de mentira, para a lógica de abrir e fechar
  app.on('browser-window-created', (_e, win) => {
    const vanish = () => {
      win.setIgnoreMouseEvents(true);
      win.setSkipTaskbar(true);
      ghost(win);
      win.setOpacity(0);
    };
    vanish();
    win.webContents.setAudioMuted(true);
    // a voz do ULTRON sai direto do Windows, não do áudio da página: aqui ela só finge que falou
    win.webContents.on('dom-ready', () => win.webContents.executeJavaScript(`
      if (window.SpeechSynthesis) SpeechSynthesis.prototype.speak = (u) => {
        setTimeout(() => { if (u.onstart) u.onstart(); if (u.onend) u.onend(); });
      }; 0`).catch(() => {}));
    const showInactive = win.showInactive.bind(win);
    win.showInactive = () => { vanish(); showInactive(); vanish(); };
    win.show = () => win.showInactive();
    win.focus = () => { focused = win; };
    win.isFocused = () => focused === win;
    win.on('closed', () => { if (focused === win) focused = null; });
  });
}

if (HIDDEN) hideEverything();

module.exports = { HIDDEN };
