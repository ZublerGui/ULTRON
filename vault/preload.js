const { contextBridge, ipcRenderer } = require('electron');

// Só o que o cofre precisa. Toda chamada devolve { ok, data } ou { ok: false, error }.
const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('vault', {
  status: call('vault:status'),
  setup: call('vault:setup'),
  unlock: call('vault:unlock'),
  lock: call('vault:lock'),
  list: call('vault:list'),
  get: call('vault:get'),
  reveal: call('vault:reveal'),
  save: call('vault:save'),
  remove: call('vault:delete'),
  copy: call('vault:copy'),
  openUrl: call('vault:open-url'),
  activity: () => ipcRenderer.send('vault:activity'),
  close: () => ipcRenderer.send('vault:close'),
  onLocked: (cb) => ipcRenderer.on('vault:locked', () => cb())
});

// Tema escolhido na barra (só leitura aqui): o salvo e as trocas ao vivo.
contextBridge.exposeInMainWorld('ultronTheme', {
  initial: ipcRenderer.sendSync('ultron:theme-get'),
  onChange: (cb) => ipcRenderer.on('ultron:theme', (_e, id) => cb(id))
});
