const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('studioApi', {
  listSources: () => ipcRenderer.invoke('sources:list'),
  detectEncoders: () => ipcRenderer.invoke('encoders:detect'),
  load: () => ipcRenderer.invoke('data:load'),
  save: (data) => ipcRenderer.invoke('data:save', data),
  pickImage: () => ipcRenderer.invoke('dialog:image'),
  pickFolder: () => ipcRenderer.invoke('dialog:folder'),
  paths: () => ipcRenderer.invoke('app:paths'),
  open: (p) => ipcRenderer.invoke('shell:open', p),
  startStream: (cfg) => ipcRenderer.invoke('stream:start', cfg),
  stopStream: () => ipcRenderer.invoke('stream:stop'),
  sendChunk: (buf) => ipcRenderer.send('stream:chunk', buf),
  on: (channel, fn) => {
    const allowed = ['stream:stats', 'stream:log', 'stream:ended'];
    if (!allowed.includes(channel)) return;
    ipcRenderer.on(channel, (_e, payload) => fn(payload));
  },
});
