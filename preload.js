const { contextBridge, ipcRenderer } = require('electron');

// Só o que a interface precisa. Nada de Node exposto no renderer.
contextBridge.exposeInMainWorld('ultron', {
  toggleCentral: () => ipcRenderer.send('ultron:central-toggle'),
  onCentral: (cb) => ipcRenderer.on('ultron:central', (_e, open) => cb(open)),
  onVoice: (cb) => ipcRenderer.on('ultron:voice', (_e, state) => cb(state)),
  openWallpaper: () => ipcRenderer.invoke('ultron:wallpaper'),
  openDesktop: () => ipcRenderer.invoke('ultron:open-desktop'),
  openWhatsApp: () => ipcRenderer.invoke('ultron:whatsapp'),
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
