import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getToken, setToken } from './api.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setReady(true); return; }
    try { setUser(await api('/me')); }
    catch (e) { if (e.status === 401) setToken(null); setUser(null); }
    setReady(true);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const login = async (username, password, register) => {
    const r = await api(register ? '/auth/register' : '/auth/login', { method: 'POST', body: { username, password } });
    setToken(r.token); setUser(r.user);
    return r.user;
  };
  const logout = async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch {}
    setToken(null); setUser(null);
  };

  return <AuthCtx.Provider value={{ user, setUser, ready, login, logout, refresh }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
