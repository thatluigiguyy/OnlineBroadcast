// Renders the OnlineBroadcast logo to PNG icons using Electron's Chromium.
// Usage: npx electron build/make-icons.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const svg = (bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="1024" height="1024">
  <defs>
    <linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdfdfe"/><stop offset=".5" stop-color="#e2e2e7"/><stop offset="1" stop-color="#b8b8bf"/></linearGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2a30"/><stop offset="1" stop-color="#0e0e11"/></linearGradient>
  </defs>
  ${bg ? '<rect width="32" height="32" fill="url(#bg)"/>' : ''}
  <g transform="${bg ? 'translate(5 5) scale(.6875)' : ''}">
    <rect x="2" y="2" width="28" height="28" rx="9" fill="url(#m)"/>
    <rect x="3" y="3" width="26" height="12" rx="8" fill="#fff" opacity=".35"/>
    <circle cx="16" cy="16" r="2.4" fill="#1c1c1e"/>
    <path d="M11.6 11.6a6.2 6.2 0 0 0 0 8.8 M20.4 11.6a6.2 6.2 0 0 1 0 8.8 M8.6 8.6a10.4 10.4 0 0 0 0 14.8 M23.4 8.6a10.4 10.4 0 0 1 0 14.8" fill="none" stroke="#1c1c1e" stroke-width="2" stroke-linecap="round"/>
  </g>
</svg>`;

async function render(win, markup, size) {
  return win.webContents.executeJavaScript(`new Promise((res) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = ${size};
      c.getContext('2d').drawImage(img, 0, 0, ${size}, ${size}); res(c.toDataURL('image/png').split(',')[1]); };
    img.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(markup).toString('base64'))};
  })`);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<html></html>');
  const out = (p, b64) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.from(b64, 'base64')); console.log('wrote', p); };
  const studio = path.join(__dirname);
  const mobile = path.join(__dirname, '..', '..', 'mobile', 'assets');
  out(path.join(studio, 'icon.png'), await render(win, svg(false), 512));
  out(path.join(mobile, 'icon.png'), await render(win, svg(true), 1024));
  out(path.join(mobile, 'android-icon-foreground.png'), await render(win, svg(false).replace('<g transform=""', '<g transform="translate(8 8) scale(.5)"'), 1024));
  out(path.join(mobile, 'favicon.png'), await render(win, svg(false), 48));
  app.exit(0);
});
