// Tiny API client for the OnlineBroadcast server.
const TOKEN_KEY = 'ob.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

// Where the OnlineBroadcast server lives. Empty = same origin (server hosts the site).
// On GitHub Pages, public/config.json sets it, e.g. { "apiUrl": "https://api.example.com" }.
let API = '';
export const apiBase = () => API;
export async function loadConfig() {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-store' });
    if (r.ok) API = String((await r.json()).apiUrl || '').replace(/\/+$/, '');
  } catch {}
}
/** Prefix server-relative media paths (/hls/…, /thumbs/…) with the API origin. */
export const media = (p) => (p && p.startsWith('/') ? API + p : p);

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try { res = await fetch(`${API}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
  catch { const e = new Error('Cannot reach the OnlineBroadcast server right now.'); e.offline = true; throw e; }
  // a non-JSON reply means we reached a static host (e.g. GitHub Pages), not the server
  if (!(res.headers.get('content-type') || '').includes('json')) {
    const e = new Error('Cannot reach the OnlineBroadcast server right now.'); e.offline = true; throw e;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function wsUrl() {
  if (API) return API.replace(/^http/, 'ws') + '/ws';
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

export function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60); if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24); return `${d}d ago`;
}

export function uptime(startedAt) {
  const s = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(sec)}` : `${m}:${p(sec)}`;
}

export const fmtNum = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n));
