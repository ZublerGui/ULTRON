const { contextBridge, ipcRenderer } = require('electron');

// Só o que a interface precisa. Nada de Node exposto no renderer.
contextBridge.exposeInMainWorld('ultron', {
  submit: (text) => ipcRenderer.invoke('ultron:submit', text),
  onStats: (cb) => ipcRenderer.on('ultron:stats', (_e, data) => cb(data)),
  onFocusInput: (cb) => ipcRenderer.on('ultron:focus-input', () => cb()),
  openWallpaper: () => ipcRenderer.invoke('ultron:wallpaper'),
  toggleDashboard: () => ipcRenderer.send('ultron:dashboard-toggle'),
  onDashboard: (cb) => ipcRenderer.on('ultron:dashboard', (_e, open) => cb(open)),
  toggleVault: () => ipcRenderer.send('ultron:vault-toggle'),
  onVault: (cb) => ipcRenderer.on('ultron:vault', (_e, open) => cb(open))
});
