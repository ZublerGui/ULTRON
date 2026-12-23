const { contextBridge, ipcRenderer } = require('electron');

// Só o que o painel precisa. Toda chamada devolve { ok, data } ou { ok: false, error }.
const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('dash', {
  state: call('dash:state'),
  saveSettings: call('dash:save-settings'),
  searchCity: call('dash:search-city'),
  weather: call('dash:weather'),
  github: call('dash:github'),
  system: call('dash:system'),
  saveEvents: call('dash:save-events'),
  saveTasks: call('dash:save-tasks'),
  close: () => ipcRenderer.send('dash:close')
});

// Tema escolhido na barra (só leitura aqui): o salvo e as trocas ao vivo.
contextBridge.exposeInMainWorld('ultronTheme', {
  initial: ipcRenderer.sendSync('ultron:theme-get'),
  onChange: (cb) => ipcRenderer.on('ultron:theme', (_e, id) => cb(id))
});
