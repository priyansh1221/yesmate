const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  close: () => ipcRenderer.invoke('window:close'),
  togglePrivate: () => ipcRenderer.invoke('window:togglePrivate'),
  transcribe: (payload) => ipcRenderer.invoke('transcribe', payload),
  suggest: (payload) => ipcRenderer.invoke('ai:suggest', payload),
  localAvailable: () => ipcRenderer.invoke('local:available'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  onAIDelta: (cb) => ipcRenderer.on('ai:delta', (_e, d) => cb(d)),
  onAIDone: (cb) => ipcRenderer.on('ai:done', (_e, d) => cb(d)),
  onAIError: (cb) => ipcRenderer.on('ai:error', (_e, d) => cb(d)),
});
