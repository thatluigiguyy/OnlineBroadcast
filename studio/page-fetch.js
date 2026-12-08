// Reads a web page through a hidden Chromium window, for fundraiser sites whose
// bot protection refuses plain HTTP requests. The window never has a preload,
// node access or audio, and is destroyed after each read.
const { BrowserWindow } = require('electron');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let queue = Promise.resolve();

function readPage(url, { timeoutMs = 45000 } = {}) {
  // One hidden window at a time.
  const job = queue.then(() => readOnce(url, timeoutMs));
  queue = job.catch(() => {});
  return job;
}

async function readOnce(url, timeoutMs) {
  if (!/^https:\/\//i.test(url)) throw new Error('only https pages can be checked');
  const w = new BrowserWindow({
    show: false, width: 1280, height: 900,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'persist:page-watch', backgroundThrottling: false },
  });
  w.webContents.setAudioMuted(true);
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  const timer = setTimeout(() => { if (!w.isDestroyed()) w.destroy(); }, timeoutMs);
  try {
    w.webContents.setUserAgent(`Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`);
    await w.loadURL(url).catch((e) => { if (!/ERR_ABORTED/.test(String(e))) throw e; });
    const js = (code) => w.webContents.executeJavaScript(code, true);
    // Wait out a "checking your browser" page if one shows.
    for (let i = 0; i < 40; i++) {
      const title = await js('document.title');
      if (!/just a moment|attention required|checking your browser|please wait/i.test(title)) break;
      await wait(500);
    }
    await wait(1500); // let the goal widget finish rendering
    const html = await js('document.documentElement.outerHTML');
    if (/just a moment|cf-challenge|challenge-platform/i.test(html.slice(0, 4000)) && html.length < 20000) throw new Error('the site is still showing its bot check');
    return html;
  } catch (e) {
    if (w.isDestroyed()) throw new Error('the page took too long to load');
    throw e;
  } finally {
    clearTimeout(timer);
    if (!w.isDestroyed()) w.destroy();
  }
}

module.exports = { readPage };
