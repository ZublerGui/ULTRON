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

// Tema: o salvo chega antes de a página desenhar (evita piscar o tema errado).
contextBridge.exposeInMainWorld('ultronTheme', {
  initial: ipcRenderer.sendSync('ultron:theme-get'),
  set: (id) => ipcRenderer.send('ultron:theme-set', String(id)),
  onChange: (cb) => ipcRenderer.on('ultron:theme', (_e, id) => cb(id))
});
