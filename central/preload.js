const { contextBridge, ipcRenderer } = require('electron');

// Só o que a Central precisa. Chamadas devolvem { ok, data } ou { ok: false, error }.
const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('central', {
  // a janela nasce escondida e aparece no primeiro quadro pronto: a animação de abertura
  // só começa depois disso
  shown: call('central:when-shown'),
  status: call('central:status'),
  setKey: call('central:set-key'),
  reset: call('central:reset'),
  abort: call('central:abort'),
  ask: call('central:ask'),
  onDelta: (cb) => ipcRenderer.on('central:delta', (_e, data) => cb(data)),
  // quadro Computador: armazenamento, RAM, CPU, GPU e internet a cada 2 s
  onSystem: (cb) => ipcRenderer.on('central:system', (_e, data) => cb(data)),
  // estado da voz (idle, listening, voice, transcribing, thinking, speaking) para a barra
  voice: (state) => ipcRenderer.send('central:voice', String(state)),
  // a abertura acabou e o HUD está montado
  settled: () => ipcRenderer.send('central:settled'),
  close: () => ipcRenderer.send('central:close')
});

// Tema escolhido na barra (só leitura aqui): o salvo e as trocas ao vivo.
contextBridge.exposeInMainWorld('ultronTheme', {
  initial: ipcRenderer.sendSync('ultron:theme-get'),
  onChange: (cb) => ipcRenderer.on('ultron:theme', (_e, id) => cb(id))
});
