// Preload for the in-game overlay window: it only receives data, it can't do anything else.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('overlayApi', {
  onConfig: (fn) => ipcRenderer.on('overlay:config', (_e, c) => fn(c)),
  onPush: (fn) => ipcRenderer.on('overlay:push', (_e, m) => fn(m)),
});
