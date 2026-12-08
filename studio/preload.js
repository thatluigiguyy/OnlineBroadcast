const { contextBridge, ipcRenderer } = require('electron');

// Application audio: the main process sends a direct MessagePort per app source.
// Ports can't cross contextBridge, so hand it to the page with window.postMessage.
ipcRenderer.on('appaudio:port', (e, msg) => {
  window.postMessage({ type: 'ob-appaudio-port', id: msg && msg.id }, '*', e.ports);
});

contextBridge.exposeInMainWorld('studioApi', {
  listSources: () => ipcRenderer.invoke('sources:list'),
  detectEncoders: () => ipcRenderer.invoke('encoders:detect'),
  load: () => ipcRenderer.invoke('data:load'),
  save: (data) => ipcRenderer.invoke('data:save', data),
  pickImage: () => ipcRenderer.invoke('dialog:image'),
  pickFile: (kind, multi) => ipcRenderer.invoke('dialog:file', kind, !!multi),
  pickFolder: () => ipcRenderer.invoke('dialog:folder'),
  paths: () => ipcRenderer.invoke('app:paths'),
  open: (p) => ipcRenderer.invoke('shell:open', p),
  makeQr: (text, opts) => ipcRenderer.invoke('qr:make', text, opts),
  integrationsConfigure: (cfg) => ipcRenderer.invoke('integrations:configure', cfg),
  integrationsStatuses: () => ipcRenderer.invoke('integrations:statuses'),
  integrationsFunds: () => ipcRenderer.invoke('integrations:funds'),
  twitchDeviceStart: (clientId) => ipcRenderer.invoke('twitch:deviceStart', clientId),
  twitchDevicePoll: (clientId, code) => ipcRenderer.invoke('twitch:devicePoll', clientId, code),
  browserOpen: (id, opts) => ipcRenderer.invoke('browser:open', id, opts),
  browserClose: (id) => ipcRenderer.invoke('browser:close', id),
  browserReload: (id) => ipcRenderer.invoke('browser:reload', id),
  appAudioList: () => ipcRenderer.invoke('appaudio:list'),
  appAudioStart: (id, exe) => ipcRenderer.invoke('appaudio:start', id, exe),
  appAudioStop: (id) => ipcRenderer.invoke('appaudio:stop', id),
  appTitle: (exe) => ipcRenderer.invoke('app:title', exe),
  overlayConfigure: (cfg) => ipcRenderer.invoke('overlay:configure', cfg),
  overlayPush: (msg) => ipcRenderer.send('overlay:push', msg),
  startStream: (cfg) => ipcRenderer.invoke('stream:start', cfg),
  stopStream: () => ipcRenderer.invoke('stream:stop'),
  sendChunk: (buf) => ipcRenderer.send('stream:chunk', buf),
  on: (channel, fn) => {
    const allowed = ['stream:stats', 'stream:log', 'stream:ended', 'browser:frame', 'browser:error', 'integration:event', 'integration:status', 'integration:tokens', 'integration:fund', 'integration:fund-reset', 'appaudio:data', 'appaudio:status'];
    if (!allowed.includes(channel)) return;
    ipcRenderer.on(channel, (_e, payload) => fn(payload));
  },
});
