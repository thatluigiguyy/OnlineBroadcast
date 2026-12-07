// OnlineBroadcast API client for the mobile app. Server URL + session token live in SecureStore.
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

const DEFAULT_SERVER = Constants.expoConfig?.extra?.hubServer || 'http://192.168.1.10:8080';

const store = {
  get: (k) => (Platform.OS === 'web' ? Promise.resolve(localStorage.getItem(k)) : SecureStore.getItemAsync(k)),
  set: (k, v) => (Platform.OS === 'web' ? Promise.resolve(localStorage.setItem(k, v)) : SecureStore.setItemAsync(k, v)),
  del: (k) => (Platform.OS === 'web' ? Promise.resolve(localStorage.removeItem(k)) : SecureStore.deleteItemAsync(k)),
};

let server = DEFAULT_SERVER;
let token = null;

export const getServer = () => server;
export const abs = (p) => (p && p.startsWith('/') ? server + p : p);

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  let res;
  try { res = await fetch(`${server}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal }); }
  catch { throw new Error(`Can't reach the OnlineBroadcast server at ${server}`); }
  finally { clearTimeout(t); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.status = res.status; throw e; }
  return data;
}

export const wsUrl = () => server.replace(/^http/, 'ws') + '/ws';
export const getToken = () => token;

export const fmtNum = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n));
export function uptime(startedAt) {
  const s = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(sec)}` : `${m}:${p(sec)}`;
}

// ---------- session context ----------
const Ctx = createContext(null);

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [serverUrl, setServerUrl] = useState(server);

  const refreshMe = useCallback(async () => {
    if (!token) return setUser(null);
    try { setUser(await api('/me')); }
    catch (e) { if (e.status === 401) { token = null; await store.del('ob.token'); setUser(null); } }
  }, []);

  useEffect(() => {
    (async () => {
      server = (await store.get('ob.server')) || DEFAULT_SERVER;
      token = await store.get('ob.token');
      setServerUrl(server);
      await refreshMe();
      setReady(true);
    })();
  }, [refreshMe]);

  const changeServer = async (url) => {
    server = url.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(server)) server = 'http://' + server;
    await store.set('ob.server', server);
    token = null; await store.del('ob.token'); setUser(null);
    setServerUrl(server);
  };
  const login = async (username, password, register) => {
    const r = await api(register ? '/auth/register' : '/auth/login', { method: 'POST', body: { username, password } });
    token = r.token; await store.set('ob.token', r.token); setUser(r.user);
  };
  const logout = async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch {}
    token = null; await store.del('ob.token'); setUser(null);
  };

  return <Ctx.Provider value={{ user, ready, serverUrl, changeServer, login, logout, refreshMe }}>{children}</Ctx.Provider>;
}
export const useSession = () => useContext(Ctx);
