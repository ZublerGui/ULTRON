const { contextBridge, ipcRenderer } = require('electron');

// Só o que a interface precisa. Nada de Node exposto no renderer.
contextBridge.exposeInMainWorld('jarvis', {
  submit: (text) => ipcRenderer.invoke('jarvis:submit', text),
  onStats: (cb) => ipcRenderer.on('jarvis:stats', (_e, data) => cb(data)),
  onFocusInput: (cb) => ipcRenderer.on('jarvis:focus-input', () => cb())
});
