// OnlineBroadcast Studio - main process
// Owns: window, screen-source listing, settings storage (stream keys encrypted
// with the OS keychain via safeStorage) and the FFmpeg encoder/multistream process.
const { app, BrowserWindow, ipcMain, desktopCapturer, dialog, safeStorage, shell, session, screen, globalShortcut, MessageChannelMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFile } = require('child_process');

let win;
let ffmpeg = null;
let streamStartedAt = 0;

app.setName('OnlineBroadcast Studio');
const dataFile = () => path.join(app.getPath('userData'), 'studio.json');

// Carry settings over from the app's previous name (keys stay readable: same OS user, same safeStorage).
function migrateOldProfile() {
  try {
    if (fs.existsSync(dataFile())) return;
    for (const old of ['glow-studio', 'onlinebroadcast-studio']) {
      const f = path.join(app.getPath('appData'), old, 'studio.json');
      if (fs.existsSync(f) && f !== dataFile()) {
        fs.mkdirSync(path.dirname(dataFile()), { recursive: true });
        fs.copyFileSync(f, dataFile());
        return;
      }
    }
  } catch {}
}

// ---------- FFmpeg discovery ----------
function findFfmpeg() {
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  candidates.push(path.join(__dirname, 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'));
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return 'ffmpeg'; // rely on PATH
}
const FFMPEG = findFfmpeg();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Keep Studio at full speed while a fullscreen game covers it. Without these, Chromium
// treats a fully covered window as hidden and slows its timers and drawing, which made
// the stream video choppy and starved application audio.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,IntensiveWakeUpThrottling');

function testEncoder(name) {
  return new Promise((resolve) => {
    execFile(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=black:s=256x256:d=0.1',
      '-frames:v', '2', '-c:v', name, '-f', 'null', '-'], { timeout: 8000, windowsHide: true },
      (err) => resolve(!err));
  });
}

let encoderCache = null;
async function detectEncoders() {
  if (encoderCache) return encoderCache;
  const list = [
    { id: 'h264_nvenc', label: 'NVIDIA NVENC (GPU)' },
    { id: 'h264_amf', label: 'AMD AMF (GPU)' },
    { id: 'h264_qsv', label: 'Intel Quick Sync (GPU)' },
    { id: 'libx264', label: 'x264 (CPU)' },
  ];
  const ok = [];
  for (const e of list) if (await testEncoder(e.id)) ok.push(e);
  encoderCache = { ffmpeg: FFMPEG, encoders: ok, found: ok.length > 0 };
  return encoderCache;
}

// ---------- storage ----------
function readData() {
  try {
    const raw = JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
    // decrypt stream keys
    for (const d of raw.destinations || []) {
      if (d.keyEnc && safeStorage.isEncryptionAvailable()) {
        try { d.key = safeStorage.decryptString(Buffer.from(d.keyEnc, 'base64')); } catch { d.key = ''; }
      }
      delete d.keyEnc;
    }
    // decrypt alert-connection secrets (any key ending in Secret)
    const ig = raw.settings && raw.settings.integrations;
    if (ig) for (const k of Object.keys(ig)) if (k.endsWith('SecretEnc')) {
      try { ig[k.slice(0, -3)] = safeStorage.decryptString(Buffer.from(ig[k], 'base64')); } catch { ig[k.slice(0, -3)] = ''; }
      delete ig[k];
    }
    // decrypt the OnlineBroadcast sign-in token
    if (raw.settings && raw.settings.hubTokenEnc) {
      try { raw.settings.hubToken = safeStorage.decryptString(Buffer.from(raw.settings.hubTokenEnc, 'base64')); } catch { raw.settings.hubToken = ''; }
      delete raw.settings.hubTokenEnc;
    }
    return raw;
  } catch { return null; }
}

function writeData(data) {
  const copy = JSON.parse(JSON.stringify(data));
  for (const d of copy.destinations || []) {
    if (d.key && safeStorage.isEncryptionAvailable()) {
      d.keyEnc = safeStorage.encryptString(d.key).toString('base64');
      delete d.key;
    }
  }
  const igc = copy.settings && copy.settings.integrations;
  if (igc) for (const k of Object.keys(igc)) if (k.endsWith('Secret')) {
    if (igc[k] && safeStorage.isEncryptionAvailable()) igc[k + 'Enc'] = safeStorage.encryptString(String(igc[k])).toString('base64');
    delete igc[k]; // never write secrets in plain text
  }
  if (copy.settings && copy.settings.hubToken) {
    if (safeStorage.isEncryptionAvailable()) copy.settings.hubTokenEnc = safeStorage.encryptString(copy.settings.hubToken).toString('base64');
    delete copy.settings.hubToken; // never write the token in plain text
  }
  fs.mkdirSync(path.dirname(dataFile()), { recursive: true });
  fs.writeFileSync(dataFile(), JSON.stringify(copy, null, 2));
  return true;
}

// ---------- streaming ----------
function teeEscape(s) {
  // escape characters that are special inside the tee muxer spec
  return s.replace(/\\/g, '/').replace(/([|\[\]])/g, '\\$1');
}

function buildOutputs(cfg) {
  const outs = [];
  for (const d of cfg.destinations) {
    let url = d.server.trim();
    if (!url) continue;
    if (d.key) url = url.replace(/\/+$/, '') + '/' + d.key.trim();
    outs.push({ name: d.name, spec: `[f=flv:onfail=ignore]${teeEscape(url)}` });
  }
  if (cfg.record && cfg.recordPath) {
    fs.mkdirSync(cfg.recordPath, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const file = path.join(cfg.recordPath, `broadcast-${stamp}.mkv`);
    outs.push({ name: 'Recording', spec: `[f=matroska:onfail=ignore]${teeEscape(file)}`, file });
  }
  return outs;
}

function encoderArgs(cfg) {
  const fps = cfg.fps;
  const kbps = cfg.bitrate;
  const gop = String(fps * 2); // 2 second keyframes (Twitch / TikTok / YouTube requirement)
  const common = ['-b:v', `${kbps}k`, '-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`, '-g', gop, '-keyint_min', gop];
  switch (cfg.encoder) {
    case 'h264_nvenc': return ['-c:v', 'h264_nvenc', '-preset', 'p5', '-tune', 'll', '-rc', 'cbr', '-bf', '2', ...common];
    case 'h264_amf': return ['-c:v', 'h264_amf', '-usage', 'lowlatency', '-quality', 'balanced', '-rc', 'cbr', ...common];
    case 'h264_qsv': return ['-c:v', 'h264_qsv', '-preset', 'veryfast', ...common];
    default: return ['-c:v', 'libx264', '-preset', cfg.x264Preset || 'veryfast', '-tune', 'zerolatency', '-x264-params', 'nal-hrd=cbr', ...common];
  }
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

ipcMain.handle('stream:start', async (_e, cfg) => {
  if (ffmpeg) return { ok: false, error: 'Already live' };
  const outputs = buildOutputs(cfg);
  if (!outputs.length) return { ok: false, error: 'No destinations enabled. Add a stream key or turn on recording.' };

  const args = [
    '-hide_banner', '-loglevel', 'warning', '-stats',
    '-fflags', '+genpts+nobuffer', '-analyzeduration', '1000000', '-probesize', '1000000',
    '-i', 'pipe:0',
    '-map', '0:v:0', '-map', '0:a:0?',
    ...encoderArgs(cfg),
    '-pix_fmt', /qsv|amf/.test(cfg.encoder) ? 'nv12' : 'yuv420p', '-r', String(cfg.fps), '-vf', `scale=${cfg.width}:${cfg.height}`,
    // Audio timeline = sample count. The recorder's audio timestamps wobble (especially
    // right after Go Live), and anything that "fixes" them fills the wobble with silence,
    // which was heard as play-stop-play-stop. The samples themselves are continuous, so
    // numbering them in order gives smooth, gap-free audio.
    '-af', 'asetpts=N/SR/TB',
    '-c:a', 'aac', '-b:a', `${cfg.audioBitrate || 160}k`, '-ar', '48000', '-ac', '2',
    '-flags', '+global_header',
    '-f', 'tee', outputs.map((o) => o.spec).join('|'),
  ];

  try {
    ffmpeg = spawn(FFMPEG, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  } catch (err) {
    return { ok: false, error: 'Could not start FFmpeg: ' + err.message };
  }
  streamStartedAt = Date.now();
  integ.setLive(true);
  const proc = ffmpeg;

  proc.stdin.on('error', () => {}); // EPIPE when ffmpeg exits first
  let buf = '';
  proc.stderr.on('data', (chunk) => {
    buf += chunk.toString();
    const parts = buf.split(/\r|\n/);
    buf = parts.pop();
    for (const line of parts) {
      if (!line.trim()) continue;
      const m = line.match(/fps=\s*([\d.]+).*?bitrate=\s*([\d.]+|N\/A).*?speed=\s*([\d.]+|N\/A)/);
      if (m) send('stream:stats', { fps: +m[1], bitrate: m[2] === 'N/A' ? 0 : +m[2], speed: m[3] === 'N/A' ? 0 : +m[3], uptime: Date.now() - streamStartedAt });
      else send('stream:log', line.trim());
    }
  });
  proc.on('error', (err) => { send('stream:log', 'FFmpeg error: ' + err.message); });
  proc.on('exit', (code) => {
    if (ffmpeg === proc) ffmpeg = null;
    integ.setLive(false);
    send('stream:ended', { code });
  });

  return { ok: true, outputs: outputs.map((o) => o.name), args: args.map((a) => a.replace(/\/[^/|\]]{12,}(?=$|\|)/g, '/••••')) };
});

ipcMain.on('stream:chunk', (_e, data) => {
  if (ffmpeg && ffmpeg.stdin.writable) ffmpeg.stdin.write(Buffer.from(data));
});

ipcMain.handle('stream:stop', async () => {
  if (!ffmpeg) return { ok: true };
  const proc = ffmpeg;
  try { proc.stdin.end(); } catch {}
  // give ffmpeg time to flush the recording, then force-kill
  setTimeout(() => { try { proc.kill('SIGKILL'); } catch {} }, 4000);
  return { ok: true };
});

// ---------- misc IPC ----------
ipcMain.handle('sources:list', async () => {
  const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 240, height: 135 } });
  return sources.map((s) => ({ id: s.id, name: s.name, thumb: s.thumbnail.toDataURL(), isScreen: s.id.startsWith('screen') }));
});
ipcMain.handle('encoders:detect', () => detectEncoders());
ipcMain.handle('data:load', () => readData());
ipcMain.handle('data:save', (_e, data) => writeData(data));
ipcMain.handle('dialog:image', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const file = r.filePaths[0];
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  return `data:${mime};base64,` + fs.readFileSync(file).toString('base64');
});
ipcMain.handle('dialog:folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('app:paths', () => ({ videos: path.join(app.getPath('videos'), 'OnlineBroadcast') }));
ipcMain.handle('shell:open', (_e, p) => {
  if (/^https?:\/\//.test(p)) return shell.openExternal(p);
  return shell.openPath(p);
});

// ---------- alert connections ----------
const { Integrations, twitchDeviceStart, twitchDevicePoll } = require('./integrations');
const integ = new Integrations();
integ.htmlFetcher = (url) => require('./page-fetch').readPage(url);
integ.on('event', (ev) => send('integration:event', ev));
integ.on('status', (st) => send('integration:status', st));
integ.on('tokens', (t) => send('integration:tokens', t));
integ.on('fund', (f) => send('integration:fund', f));
integ.on('fund-reset', () => send('integration:fund-reset', {}));
ipcMain.handle('integrations:funds', () => integ.funds);
ipcMain.handle('integrations:configure', (_e, cfg) => { integ.configure(cfg); return true; });
ipcMain.handle('integrations:statuses', () => integ.statuses);
ipcMain.handle('twitch:deviceStart', async (_e, clientId) => {
  try { const d = await twitchDeviceStart(String(clientId).trim()); shell.openExternal(d.verification_uri); return d; }
  catch (e) { return { error: e.message }; }
});
ipcMain.handle('twitch:devicePoll', async (_e, clientId, deviceCode) => {
  try { return await twitchDevicePoll(String(clientId).trim(), deviceCode); } catch (e) { return { error: e.message }; }
});
app.on('before-quit', () => { try { integ.configure({}); } catch {} for (const id of [...appAudio.keys()]) stopAppAudio(id); });

// ---------- application audio: one app's sound via native/ob-appaudio.exe ----------
const APPAUDIO_EXE = app.isPackaged
  ? path.join(process.resourcesPath, 'native', 'ob-appaudio.exe')
  : path.join(__dirname, 'native', 'ob-appaudio.exe');
const appAudio = new Map(); // id -> { proc, exe, stopped, restartTimer }
const HIDE_APPS = /^(OnlineBroadcast Studio|TextInputHost|ApplicationFrameHost|SystemSettings|ShellExperienceHost|SearchHost|StartMenuExperienceHost|LockApp|ob-appaudio)\.exe$/i;

ipcMain.handle('appaudio:list', () => new Promise((resolve) => {
  if (!fs.existsSync(APPAUDIO_EXE)) return resolve({ error: 'Application audio helper is missing' });
  execFile(APPAUDIO_EXE, ['--list'], { windowsHide: true, timeout: 15000, maxBuffer: 4 << 20 }, (err, out) => {
    if (err) return resolve({ error: err.message });
    try {
      const apps = JSON.parse(out).filter((a) => !HIDE_APPS.test(a.exe) && a.pid !== process.pid); // never list Studio itself
      apps.sort((a, b) => (b.active - a.active) || (b.hasAudio - a.hasAudio) || a.exe.localeCompare(b.exe));
      resolve({ apps });
    } catch (e) { resolve({ error: 'Could not read the app list' }); }
  });
}));

function startAppAudio(id, exe) {
  stopAppAudio(id);
  if (!/^[\w .()+-]+\.exe$/i.test(exe)) return { error: 'Not a program name' };
  if (!fs.existsSync(APPAUDIO_EXE)) return { error: 'Application audio helper is missing' };
  const entry = { exe, stopped: false, rest: null };
  appAudio.set(id, entry);
  // Direct channel to the audio player (AudioWorklet): sound never passes through the
  // page's main thread, so a busy Studio (drawing the stream, a heavy game) can't make it stutter.
  const { port1, port2 } = new MessageChannelMain();
  entry.port = port1; port1.start();
  if (win && !win.isDestroyed()) win.webContents.postMessage('appaudio:port', { id }, [port2]);
  const run = () => {
    if (entry.stopped) return;
    const proc = spawn(APPAUDIO_EXE, ['--capture', exe], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    entry.proc = proc; entry.rest = null;
    proc.stdout.on('data', (chunk) => {
      // only pass whole stereo frames (8 bytes) - a split sample would shift everything after it
      let buf = entry.rest ? Buffer.concat([entry.rest, chunk]) : chunk;
      const whole = buf.length - (buf.length % 8);
      entry.rest = whole < buf.length ? Buffer.from(buf.subarray(whole)) : null;
      if (whole && entry.port) entry.port.postMessage(new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + whole)));
    });
    let errBuf = '';
    proc.stderr.on('data', (d) => {
      errBuf += d.toString();
      let nl; while ((nl = errBuf.indexOf('\n')) >= 0) {
        const line = errBuf.slice(0, nl).trim(); errBuf = errBuf.slice(nl + 1);
        try { send('appaudio:status', { id, exe, ...JSON.parse(line) }); } catch {}
      }
    });
    proc.on('error', (e) => send('appaudio:status', { id, exe, state: 'error', detail: e.message }));
    proc.on('exit', () => {
      if (entry.proc === proc) entry.proc = null;
      if (!entry.stopped) entry.restartTimer = setTimeout(run, 2000); // keep it going if the helper ever stops
    });
  };
  run();
  return { ok: true };
}
function stopAppAudio(id) {
  const e = appAudio.get(id); if (!e) return;
  e.stopped = true; clearTimeout(e.restartTimer);
  if (e.port) { try { e.port.close(); } catch {} e.port = null; }
  if (e.proc) { try { e.proc.stdin.end(); } catch {} const p = e.proc; setTimeout(() => { try { p.kill(); } catch {} }, 1500); }
  appAudio.delete(id);
}
// ---------- in-game overlay: chat on top of your game that only YOU can see ----------
// A small see-through, click-through, always-on-top window. setContentProtection makes
// Windows leave it out of every screen capture (Studio's own included), so it never
// shows on stream. It appears when a fullscreen game (or an app you list) is in front.
const NOT_GAMES = /^(chrome|msedge|brave|firefox|opera|opera_gx|vivaldi|explorer|vlc|mpc-hc64|mpc-hc|wmplayer|Video\.UI|Microsoft\.Media\.Player|PotPlayerMini64|claude|discord|spotify|OnlineBroadcast Studio|electron|ApplicationFrameHost|SearchHost|ShellExperienceHost|StartMenuExperienceHost|LockApp|ScreenClippingHost|SnippingTool|Taskmgr)\.exe$/i;
let overlayWin = null, overlayCfg = { enabled: false }, overlayFg = null, overlayHidden = false, overlayWatch = null, overlayHotkey = null;

function overlayWanted() {
  const c = overlayCfg;
  if (!c.enabled || overlayHidden) return false;
  if (c.mode === 'always') return true;
  const f = overlayFg; if (!f || !f.pid || f.pid === process.pid) return false;
  const exe = String(f.exe || '').toLowerCase();
  const listed = String(c.apps || '').toLowerCase().split(/[\s,;]+/).filter(Boolean).map((a) => a.endsWith('.exe') ? a : a + '.exe');
  if (listed.includes(exe)) return true;
  if (c.mode === 'listed') return false;
  return !!f.full && !NOT_GAMES.test(f.exe || '');
}
function ensureOverlayWin() {
  if (overlayWin && !overlayWin.isDestroyed()) return overlayWin;
  overlayWin = new BrowserWindow({
    width: 420, height: 520, show: false, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false,
    focusable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'overlay-preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  overlayWin.setContentProtection(true);        // hidden from screen capture = not on stream
  overlayWin.setIgnoreMouseEvents(true);        // clicks go to the game
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  overlayWin.loadFile(path.join(__dirname, 'renderer', 'overlay.html'));
  overlayWin.webContents.on('did-finish-load', () => overlayWin && !overlayWin.isDestroyed() && overlayWin.webContents.send('overlay:config', overlayCfg));
  overlayWin.on('closed', () => { overlayWin = null; });
  return overlayWin;
}
function placeOverlay() {
  const want = overlayWanted();
  if (!want) { if (overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()) overlayWin.hide(); return; }
  const w = ensureOverlayWin();
  let area;
  if (overlayFg && overlayFg.mon) { const [x, y, mw, mh] = overlayFg.mon; area = screen.screenToDipRect(null, { x, y, width: mw, height: mh }); }
  else area = screen.getPrimaryDisplay().bounds;
  const ow = Math.round(Math.min(area.width * 0.6, Math.max(240, overlayCfg.width || 420)));
  const oh = Math.round(Math.min(area.height * 0.9, Math.max(160, overlayCfg.height || 520)));
  const m = 16, pos = overlayCfg.position || 'top-right';
  const x = pos.includes('right') ? area.x + area.width - ow - m : area.x + m;
  const y = pos.includes('bottom') ? area.y + area.height - oh - m : area.y + m;
  const b = w.getBounds();
  if (b.x !== x || b.y !== y || b.width !== ow || b.height !== oh) w.setBounds({ x, y, width: ow, height: oh });
  w.setAlwaysOnTop(true, 'screen-saver');
  if (!w.isVisible()) w.showInactive();
  w.moveTop();
}
function startOverlayWatch() {
  if (overlayWatch || !fs.existsSync(APPAUDIO_EXE)) return;
  const proc = spawn(APPAUDIO_EXE, ['--watch'], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  overlayWatch = proc; let buf = '';
  proc.stdout.on('data', (d) => {
    buf += d.toString(); let nl;
    while ((nl = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1); try { overlayFg = JSON.parse(line); placeOverlay(); } catch {} }
  });
  proc.on('exit', () => { if (overlayWatch === proc) overlayWatch = null; if (overlayCfg.enabled) setTimeout(startOverlayWatch, 2000); });
}
function stopOverlayWatch() { if (overlayWatch) { const p = overlayWatch; overlayWatch = null; try { p.stdin.end(); } catch {} setTimeout(() => { try { p.kill(); } catch {} }, 1000); } }
function setOverlayHotkey(key) {
  if (overlayHotkey) { try { globalShortcut.unregister(overlayHotkey); } catch {} overlayHotkey = null; }
  if (!overlayCfg.enabled || !key) return;
  try {
    if (globalShortcut.register(key, () => { overlayHidden = !overlayHidden; placeOverlay(); send('stream:log', `Game overlay ${overlayHidden ? 'hidden' : 'shown'} (${key})`); })) overlayHotkey = key;
    else send('stream:log', `Game overlay: the hotkey ${key} is already used by another app`);
  } catch { send('stream:log', `Game overlay: "${key}" is not a valid hotkey`); }
}
ipcMain.handle('overlay:configure', (_e, cfg) => {
  overlayCfg = { ...(cfg || {}) };
  if (overlayCfg.enabled) { startOverlayWatch(); if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('overlay:config', overlayCfg); }
  else { stopOverlayWatch(); overlayHidden = false; if (overlayWin && !overlayWin.isDestroyed()) overlayWin.destroy(); overlayWin = null; }
  setOverlayHotkey(overlayCfg.enabled ? (overlayCfg.hotkey || 'Ctrl+Shift+O') : null);
  placeOverlay();
  return { ok: true };
});
ipcMain.on('overlay:push', (_e, msg) => { if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('overlay:push', msg); });
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} stopOverlayWatch(); });

ipcMain.handle('app:title', (_e, exe) => new Promise((resolve) => {
  exe = String(exe || '');
  if (!/^[\w .()+-]+\.exe$/i.test(exe) || !fs.existsSync(APPAUDIO_EXE)) return resolve([]);
  execFile(APPAUDIO_EXE, ['--title', exe], { windowsHide: true, timeout: 8000 }, (err, out) => {
    if (err) return resolve([]);
    try { resolve(JSON.parse(out)); } catch { resolve([]); }
  });
}));
ipcMain.handle('appaudio:start', (_e, id, exe) => startAppAudio(String(id), String(exe)));
ipcMain.handle('appaudio:stop', (_e, id) => { stopAppAudio(String(id)); return true; });

// ---------- file pickers for element media ----------
const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac',
};
const PICK = {
  image: { name: 'Images & GIFs', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'], max: 25 },
  audio: { name: 'Sounds', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'], max: 15 },
  video: { name: 'Videos', extensions: ['mp4', 'webm', 'mov', 'mkv', 'm4v'] },
};
// image/audio come back as data URLs (saved inside the scene); videos as a file path (too big to embed)
ipcMain.handle('dialog:file', async (_e, kind, multi) => {
  const spec = PICK[kind];
  if (!spec) return null;
  const r = await dialog.showOpenDialog(win, { properties: multi ? ['openFile', 'multiSelections'] : ['openFile'], filters: [{ name: spec.name, extensions: spec.extensions }] });
  if (r.canceled || !r.filePaths.length) return null;
  const out = [];
  for (const file of r.filePaths) {
    const name = path.basename(file);
    if (kind === 'video') { out.push({ name, path: file, url: require('url').pathToFileURL(file).href }); continue; }
    const size = fs.statSync(file).size;
    if (size > spec.max * 1024 * 1024) { out.push({ name, error: `${name} is over ${spec.max} MB` }); continue; }
    const ext = path.extname(file).slice(1).toLowerCase();
    out.push({ name, dataUrl: `data:${MIME[ext] || 'application/octet-stream'};base64,` + fs.readFileSync(file).toString('base64') });
  }
  return multi ? out : out[0];
});

// ---------- QR codes ----------
ipcMain.handle('qr:make', async (_e, text, opts = {}) => {
  const QRCode = require('qrcode');
  return QRCode.toDataURL(String(text || ' ').slice(0, 1000), {
    margin: 1, width: 1024, errorCorrectionLevel: 'M',
    color: { dark: opts.dark || '#000000ff', light: opts.light || '#ffffffff' },
  });
});

// ---------- browser sources (off-screen web pages drawn into the canvas) ----------
const browsers = new Map(); // id -> { win, last }
ipcMain.handle('browser:open', (_e, id, opts) => {
  closeBrowser(id);
  let url = String(opts.url || '').trim();
  if (!/^https?:\/\//i.test(url)) return { error: 'Enter a web address starting with http:// or https://' };
  const w = Math.max(64, Math.min(1920, Math.round(opts.width || 800)));
  const h = Math.max(64, Math.min(1080, Math.round(opts.height || 600)));
  const fps = Math.max(1, Math.min(30, opts.fps || 30));
  const bw = new BrowserWindow({
    show: false, width: w, height: h, frame: false, transparent: true, backgroundColor: '#00000000',
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, partition: 'browser-sources' },
  });
  bw.webContents.setAudioMuted(!opts.audio);
  bw.webContents.setFrameRate(fps);
  bw.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const entry = { win: bw, last: 0, minGap: 1000 / fps };
  browsers.set(id, entry);
  bw.webContents.on('paint', (_ev, _dirty, image) => {
    const now = Date.now();
    if (now - entry.last < entry.minGap || !win || win.isDestroyed()) return;
    entry.last = now;
    const size = image.getSize();
    win.webContents.send('browser:frame', { id, w: size.width, h: size.height, data: image.toBitmap() });
  });
  bw.webContents.on('did-finish-load', () => { if (opts.css) bw.webContents.insertCSS(String(opts.css)).catch(() => {}); });
  bw.webContents.on('did-fail-load', (_ev, code, desc) => { if (code !== -3 && win && !win.isDestroyed()) win.webContents.send('browser:error', { id, error: desc }); });
  bw.loadURL(url).catch(() => {});
  return { ok: true };
});
function closeBrowser(id) {
  const b = browsers.get(id);
  if (b) { browsers.delete(id); try { b.win.destroy(); } catch {} }
}
ipcMain.handle('browser:close', (_e, id) => closeBrowser(id));
ipcMain.handle('browser:reload', (_e, id) => { const b = browsers.get(id); if (b) b.win.webContents.reloadIgnoringCache(); });

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 1100, minHeight: 700,
    backgroundColor: '#0e0e13', title: 'OnlineBroadcast Studio', autoHideMenuBar: true, show: !SELFTEST,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
      backgroundThrottling: false, // keep compositing at full fps while minimised
    },
  });
  // self-tests can run without touching the microphone or camera
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), process.env.OB_SELFTEST_NOMEDIA ? { query: { nomedia: '1' } } : undefined);
  win.on('close', (e) => {
    if (ffmpeg) {
      const choice = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Stop stream & quit', 'Cancel'], defaultId: 1, message: 'You are live. Quit anyway?' });
      if (choice === 1) e.preventDefault();
      else { try { ffmpeg.stdin.end(); ffmpeg.kill(); } catch {} }
    }
  });
  // the game overlay must close with Studio, or it would keep the app running
  win.on('closed', () => { stopOverlayWatch(); if (overlayWin && !overlayWin.isDestroyed()) overlayWin.destroy(); app.quit(); });
}

// ---------- self-test (OB_SELFTEST=<folder>) ----------
// Starts hidden with a throwaway profile, records 6s of program output to <folder>, reports, quits.
const SELFTEST = process.env.OB_SELFTEST;
if (SELFTEST) app.setPath('userData', path.join(SELFTEST, 'profile'));

async function runSelfTest() {
  const logs = [];
  win.webContents.on('console-message', (e) => logs.push(`[console] ${e.message}`));
  ipcMain.on('selftest:log', (_e, l) => logs.push(l));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await new Promise((r) => win.webContents.once('did-finish-load', r));
  await wait(4000);
  const js = (code) => win.webContents.executeJavaScript(code);
  const out = path.join(SELFTEST, 'rec');
  fs.writeFileSync(path.join(SELFTEST, 'screenshot0.png'), (await win.webContents.capturePage()).toPNG());
  // optional connections test: OB_SELFTEST_ALERTS=1 - fake platform events + goal money through the real engine
  if (process.env.OB_SELFTEST_ALERTS) {
    await js(`(() => {
      const S = window.__studio, mk = S.makeElement;
      S.data.scenes.push({ id: 'altest', name: 'Alerts test', elements: [
        mk('color', 0, 0, 1920, 1080),
        mk('alerts', 460, 120, 1000, 220, { duration: 30 }),
        mk('goal', 460, 420, 1000, 90, { title: 'Server PC fund', track: 'all', target: 1500 }),
        mk('follower', 460, 560, 520, 100),
      ] });
      S.syncMounts(); S.switchScene('altest');
    })()`);
    await wait(1500);
    integ.fund('webhook', 'custom', { total: 250 });
    integ.fund('page:test', 'pages', { total: 125.5 });
    integ.push({ id: 'test-don', kind: 'donation', platform: 'streamlabs', user: 'Sam', amount: 5, currency: 'USD', display: '$5.00', message: 'For the server PC!' });
    integ.push({ id: 'test-fol', kind: 'follow', platform: 'twitch', user: 'NewFriend' });
    await wait(2500);
    const shot = await js(`document.getElementById('program').toDataURL('image/png')`);
    fs.writeFileSync(path.join(SELFTEST, 'alerts-output.png'), Buffer.from(shot.split(',')[1], 'base64'));
    await js(`document.getElementById('btnSettings').click()`);
    await wait(2500);
    await js(`document.getElementById('alertsHead').scrollIntoView()`);
    await wait(400);
    fs.writeFileSync(path.join(SELFTEST, 'settings-alerts.png'), (await win.webContents.capturePage()).toPNG());
    const scrollTo = (id, extra = 0) => js(`(() => { const el = document.getElementById('${id}'), card = el.closest('.modal-card');
      card.scrollTop += el.getBoundingClientRect().top - card.getBoundingClientRect().top - 10 + ${extra}; return card.scrollTop; })()`);
    logs.push('funds scroll: ' + await scrollTo('fundsHead'));
    await wait(500);
    fs.writeFileSync(path.join(SELFTEST, 'settings-funds.png'), (await win.webContents.capturePage()).toPNG());
    await scrollTo('fundsHead', 700);
    await wait(500);
    fs.writeFileSync(path.join(SELFTEST, 'settings-funds2.png'), (await win.webContents.capturePage()).toPNG());
    await js(`document.getElementById('modal').classList.add('hidden')`);
    await js(`(() => { const S = window.__studio; S.switchScene(S.data.scenes[0].id); S.data.scenes = S.data.scenes.filter(s => s.id !== 'altest'); S.syncMounts(); })()`);
    logs.push('alerts test done');
  }
  // optional element-pack test: OB_SELFTEST_ALLTYPES=1 - draw every element type in grids, screenshot each, collect errors
  if (process.env.OB_SELFTEST_ALLTYPES) {
    const keys = await js(`Object.keys(window.ElementTypes)`);
    logs.push('element types: ' + keys.length);
    const per = 12;
    for (let b = 0; b * per < keys.length; b++) {
      const batch = keys.slice(b * per, b * per + per);
      await js(`(() => { const S = window.__studio, T = window.ElementTypes, batch = ${JSON.stringify(batch)};
        const els = [S.makeElement('color', 0, 0, 1920, 1080, { c1: '#3a3a44', c2: '#55555f', animate: false })];
        batch.forEach((k, i) => { const t = T[k], cw = 480, ch = 360, cx = (i % 4) * cw, cy = Math.floor(i / 4) * ch;
          const s = Math.min((cw - 30) / t.size[0], (ch - 50) / t.size[1]), w = Math.round(t.size[0] * s), h = Math.round(t.size[1] * s);
          els.push(S.makeElement(k, cx + (cw - w) / 2, cy + 40 + (ch - 50 - h) / 2, w, h));
          els.push(S.makeElement('text', cx + 8, cy + 4, cw - 16, 34, { text: k, size: 22, padding: 0, shadow: false })); });
        S.data.scenes.push({ id: 'pack${b}', name: 'pack ${b}', elements: els }); S.syncMounts(); S.switchScene('pack${b}'); })()`);
      await wait(1800);
      const shot = await js(`document.getElementById('program').toDataURL('image/png')`);
      fs.writeFileSync(path.join(SELFTEST, `pack-${String(b).padStart(2, '0')}.png`), Buffer.from(shot.split(',')[1], 'base64'));
      const errs = await js(`(() => { const S = window.__studio, sc = S.data.scenes.find(s => s.id === 'pack${b}'); return sc.elements.filter(e => (S.rts.get(e.id) || {}).drawErr || (S.rts.get(e.id) || {}).error).map(e => e.type + ': ' + ((S.rts.get(e.id) || {}).error || 'draw error')); })()`);
      if (errs.length) logs.push(`batch ${b} errors: ${errs.join(' | ')}`);
      await js(`(() => { const S = window.__studio; S.switchScene(S.data.scenes[0].id); S.data.scenes = S.data.scenes.filter(s => s.id !== 'pack${b}'); S.syncMounts(); })()`);
    }
    const errLines = await js(`[...document.querySelectorAll('#log .err')].map(d => d.textContent)`);
    logs.push('error log lines: ' + JSON.stringify(errLines));
    // add-element browser: search works
    await js(`document.getElementById('addElement').click()`); await wait(400);
    const total = await js(`document.querySelector('.add-count').textContent`);
    await js(`(() => { const i = document.querySelector('.add-top input'); i.value = 'clock'; i.dispatchEvent(new Event('input')); })()`); await wait(1200);
    const clocks = await js(`document.querySelector('.add-count').textContent`);
    fs.writeFileSync(path.join(SELFTEST, 'add-menu.png'), (await win.webContents.capturePage()).toPNG());
    await js(`document.getElementById('modal').classList.add('hidden')`);
    logs.push(`add menu: ${total} total, search "clock" -> ${clocks}`);
  }
  // optional application-audio test: OB_SELFTEST_APPAUDIO=<exe playing sound> - capture it through the real mixer
  if (process.env.OB_SELFTEST_APPAUDIO) {
    await js(`window.Studio.audioCtx.resume()`);
    const id = await js(`window.__studio.addAppAudio(${JSON.stringify(process.env.OB_SELFTEST_APPAUDIO)})`);
    await wait(3500);
    const peak = await js(`(() => { const ch = window.__studio.channels['app:${id}']; const b = new Float32Array(512); let pk = 0; for (let n = 0; n < 20; n++) { ch.analyser.getFloatTimeDomainData(b); for (const v of b) pk = Math.max(pk, Math.abs(v)); } return pk; })()`);
    const ctxState = await js(`window.Studio.audioCtx.state`);
    fs.writeFileSync(path.join(SELFTEST, 'mixer-appaudio.png'), (await win.webContents.capturePage()).toPNG());
    await js(`document.querySelector('.add-app').click()`); await wait(2500);
    fs.writeFileSync(path.join(SELFTEST, 'appaudio-picker.png'), (await win.webContents.capturePage()).toPNG());
    const cards = await js(`[...document.querySelectorAll('.app-card b')].map(b => b.textContent).slice(0, 8)`);
    await js(`document.getElementById('modal').classList.add('hidden')`);
    logs.push(`appaudio: audio context ${ctxState}, mixer peak ${peak.toFixed(4)}, picker shows ${JSON.stringify(cards)}`);
  }
  // optional Ko-fi goal test: OB_SELFTEST_KOFI=1 - a percent-only source must show "37% of $1,200"
  if (process.env.OB_SELFTEST_KOFI) {
    await js(`(() => { const S = window.__studio, mk = S.makeElement;
      S.data.scenes.push({ id: 'kftest', name: 'Ko-fi test', elements: [ mk('color', 0, 0, 1920, 1080),
        mk('goal', 460, 300, 1000, 90, { title: 'New PC', track: 'kofi', target: 500 }),
        mk('goal', 460, 460, 1000, 90, { title: 'All money', track: 'all', target: 1200 }) ] });
      S.syncMounts(); S.switchScene('kftest'); })()`);
    integ.fund('page:kofi-test', 'kofi', { total: 444, target: 1200, percent: 37, approx: true, label: 'ko-fi.com' });
    await wait(3000);
    const shot = await js(`document.getElementById('program').toDataURL('image/png')`);
    fs.writeFileSync(path.join(SELFTEST, 'kofi-goal.png'), Buffer.from(shot.split(',')[1], 'base64'));
    logs.push('kofi fund: ' + JSON.stringify(await js(`window.Studio.fundTotal('kofi')`)));
    await js(`(() => { const S = window.__studio; S.switchScene(S.data.scenes[0].id); S.data.scenes = S.data.scenes.filter(s => s.id !== 'kftest'); S.syncMounts(); })()`);
  }
  // optional auto-save test: OB_SELFTEST_AUTOSAVE=1 - type a Ko-fi link, click outside, Cancel, link must stay
  if (process.env.OB_SELFTEST_AUTOSAVE) {
    await js(`document.getElementById('btnSettings').click()`);
    await wait(2500);
    await js(`(() => { const i = document.querySelector('input[placeholder="https://ko-fi.com/yourname"]');
      i.value = 'https://ko-fi.com/autosavetest'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await wait(300);
    await js(`document.getElementById('modal').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
    const stillOpen = await js(`!document.getElementById('modal').classList.contains('hidden')`);
    await wait(2000);
    await js(`[...document.querySelectorAll('.modal-actions .btn')].find(b => b.textContent === 'Cancel').click()`);
    await wait(1000);
    const kept = await js(`window.__studio.data.settings.integrations.kofiUrl`);
    logs.push(`autosave: stayed open after outside click=${stillOpen}, kofiUrl after Cancel=${kept}`);
  }
  // optional element test: OB_SELFTEST_ELEMENTS=<folder with alert.gif, ding.wav, clip.mp4, s1.png, s2.png>
  if (process.env.OB_SELFTEST_ELEMENTS) {
    const a = process.env.OB_SELFTEST_ELEMENTS;
    const du = (f, mime) => `data:${mime};base64,` + fs.readFileSync(path.join(a, f)).toString('base64');
    const assets = {
      gif: du('alert.gif', 'image/gif'), wav: du('ding.wav', 'audio/wav'),
      mp4: require('url').pathToFileURL(path.join(a, 'clip.mp4')).href,
      s1: du('s1.png', 'image/png'), s2: du('s2.png', 'image/png'),
    };
    await js(`(() => {
      const S = window.__studio, A = ${JSON.stringify(assets)}, mk = S.makeElement;
      const els = [
        mk('video', 0, 0, 640, 360, { src: A.mp4, name: 'clip.mp4' }),
        mk('slideshow', 640, 0, 640, 360, { images: [{ name: 's1', dataUrl: A.s1 }, { name: 's2', dataUrl: A.s2 }], interval: 2 }),
        mk('browser', 1280, 0, 640, 360, { url: 'http://localhost:8080/', fps: 10 }),
        mk('lowerthird', 40, 390, 820, 130, { mode: 'always', title: 'ThatLuigiGuyy', subtitle: 'Live every weekday' }),
        mk('social', 900, 390, 620, 90),
        mk('rotating', 900, 490, 680, 80, { size: 40 }),
        mk('qr', 1620, 390, 260, 310),
        mk('alerts', 40, 540, 820, 140, { media: A.gif, mediaName: 'alert.gif', customSound: A.wav, soundName: 'ding.wav', duration: 30 }),
        mk('follower', 900, 590, 520, 100, { last: 'TestViewer' }),
        mk('poll', 40, 700, 620, 340, { source: 'demo' }),
        mk('hype', 700, 710, 560, 90, { source: 'demo', full: 4 }),
        mk('visualizer', 700, 830, 560, 200),
        mk('reactions', 1300, 710, 300, 360, { source: 'demo', speed: 220 }),
      ];
      S.data.scenes.push({ id: 'eltest', name: 'Element test', elements: els });
      S.syncMounts(); S.switchScene('eltest');
    })()`);
    await wait(2500);
    await js(`(() => { const S = window.__studio; for (const e of S.data.scenes.find(s => s.id === 'eltest').elements) {
      const rt = S.rts.get(e.id); if (!rt) continue;
      if (e.type === 'poll') { rt.votes = new Map(); rt.running = true; rt.started = performance.now(); }
      if (e.type === 'alerts') rt.enqueue({ user: 'TestViewer' });
      if (e.type === 'reactions') for (let i = 0; i < 8; i++) rt.spawn({ color: ['#fdba74', '#7dd3fc', '#bef264', '#f9a8d4'][i % 4] });
    } })()`);
    await wait(7000);
    const shot = await js(`document.getElementById('program').toDataURL('image/png')`);
    fs.writeFileSync(path.join(SELFTEST, 'elements-output.png'), Buffer.from(shot.split(',')[1], 'base64'));
    logs.push('elements: ' + JSON.stringify(await js(`(() => { const S = window.__studio; return S.data.scenes.find(s => s.id === 'eltest').elements.map(e => {
      const rt = S.rts.get(e.id) || {}; return { type: e.type, error: rt.error || null, ready: !!(rt.ready || rt.video?.videoWidth || rt.img?.naturalWidth || (rt.imgs && rt.imgs.length) || rt.parts || rt.votes || rt.times || e.type) };
    }); })()`)));
    // leave the test scene out of the saved profile
    await js(`(() => { const S = window.__studio; S.switchScene(S.data.scenes[0].id); S.data.scenes = S.data.scenes.filter(s => s.id !== 'eltest'); S.syncMounts(); })()`);
  }
  // optional sign-in test: OB_SELFTEST_LOGIN="http://server|username|password"
  if (process.env.OB_SELFTEST_LOGIN) {
    const [srv, user, pass] = process.env.OB_SELFTEST_LOGIN.split('|');
    await js(`document.getElementById('btnSettings').click()`);
    await wait(2500);
    await js(`(() => { const box = document.getElementById('accountHead').nextElementSibling; const ins = box.querySelectorAll('input');
      const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input')); };
      set(ins[0], ${JSON.stringify(srv)}); ins[1].value = ${JSON.stringify(user)}; ins[2].value = ${JSON.stringify(pass)};
      [...box.querySelectorAll('button')].find(b => b.textContent === 'Sign in').click(); })()`);
    await wait(2500);
    fs.writeFileSync(path.join(SELFTEST, 'screenshot-signin.png'), (await win.webContents.capturePage()).toPNG());
    await js(`[...document.querySelectorAll('.modal-actions button')].find(b => b.textContent === 'Save').click()`);
    await wait(800);
    logs.push('signin: ' + JSON.stringify(await js(`(() => { const d = window.__studio.data; const hub = d.destinations.find(x => x.platform === 'hub');
      return { channel: d.settings.hubChannel, hasToken: !!d.settings.hubToken, hubServer: hub && hub.server, hubKeyPrefix: hub && hub.key && hub.key.slice(0, 5), hubEnabled: hub && hub.enabled }; })()`)));
    const saved = fs.readFileSync(path.join(app.getPath('userData'), 'studio.json'), 'utf8');
    logs.push('token stored in plain text: ' + saved.includes('"hubToken"'));
  }
  // countdown test: 3-second timer on scene 1, mic muted → expect switch to Live + mic unmuted after going live
  await js(`(() => { const d = window.__studio.data; d.settings.micMuted = true; const t = d.scenes[0].elements.find(e => e.type === 'timer'); t.props.minutes = 0.05; })()`);
  await js(`(() => { const s = window.__studio.data.settings; s.record = true; s.recordPath = ${JSON.stringify(out)}; s.encoder = 'libx264'; window.__studio.data.destinations.forEach(d => d.enabled = false); document.getElementById('btnGoLive').click(); })()`);
  await wait(7000);
  const state = await js(`({ activeScene: window.__studio.data.scenes.find(s => s.id === window.__studio.data.activeSceneId).name, micMuted: window.__studio.data.settings.micMuted, badge: document.getElementById('liveBadge').textContent, fps: document.getElementById('statFps').textContent, kbps: document.getElementById('statKbps').textContent, scenes: window.__studio.data.scenes.length, log: document.getElementById('log').innerText })`);
  await js(`document.getElementById('btnGoLive').click()`);
  await wait(5000);
  const files = fs.existsSync(out) ? fs.readdirSync(out).map((f) => ({ f, size: fs.statSync(path.join(out, f)).size })) : [];
  fs.writeFileSync(path.join(SELFTEST, 'screenshot.png'), (await win.webContents.capturePage()).toPNG());
  // editor check: switch to scene 2, select the alerts element, fire a test alert
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }))`);
  await wait(800);
  await js(`document.getElementById('addElement').click()`);
  await wait(400);
  fs.writeFileSync(path.join(SELFTEST, 'screenshot-add.png'), (await win.webContents.capturePage()).toPNG());
  await js(`document.getElementById('modal').classList.add('hidden')`);
  await js(`(() => { const items = [...document.querySelectorAll('#layers li')]; const a = items.find(li => li.textContent.includes('Alerts')); a && a.click(); const b = [...document.querySelectorAll('#props button')].find(b => b.textContent.includes('test alert')); b && b.click(); })()`);
  await wait(1500);
  fs.writeFileSync(path.join(SELFTEST, 'screenshot2.png'), (await win.webContents.capturePage()).toPNG());
  fs.writeFileSync(path.join(SELFTEST, 'report.json'), JSON.stringify({ state, files, logs }, null, 2));
  app.exit(0);
}

app.whenReady().then(() => {
  // Allow camera / microphone / screen capture for our own window only.
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    cb(['media', 'display-capture', 'clipboard-sanitized-write'].includes(permission));
  });
  if (!SELFTEST) migrateOldProfile();
  createWindow();
  if (SELFTEST) runSelfTest().catch((e) => { console.error(e); app.exit(1); });
});
app.on('window-all-closed', () => app.quit());
