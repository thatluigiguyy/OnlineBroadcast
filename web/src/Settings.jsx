import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, apiBase, getToken, setToken } from './api.js';
import { useAuth } from './auth.jsx';
import { Avatar } from './components.jsx';

function Notice({ msg }) {
  if (!msg) return null;
  return <div className={msg.ok ? 'notice-ok' : 'error'}>{msg.text}</div>;
}

export default function Settings() {
  const { user, setUser, ready, logout } = useAuth();
  const nav = useNavigate();
  const fileRef = useRef(null);
  const [avatarMsg, setAvatarMsg] = useState(null);
  const [busy, setBusy] = useState('');
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState(null);
  const [sessions, setSessions] = useState(null);
  const [sessMsg, setSessMsg] = useState(null);
  const [del, setDel] = useState({ name: '', password: '' });
  const [delMsg, setDelMsg] = useState(null);

  useEffect(() => { if (ready && !user) nav('/login'); }, [ready, user, nav]);
  useEffect(() => { if (user) api('/me/sessions').then((r) => setSessions(r.count)).catch(() => {}); }, [user?.username]);
  if (!user) return <div className="page"><div className="spinner" /></div>;

  const uploadAvatar = async (file) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) return setAvatarMsg({ text: 'Image must be under 4 MB' });
    setBusy('avatar'); setAvatarMsg(null);
    try {
      const res = await fetch(`${apiBase()}/api/me/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': file.type }, body: file });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setUser(data); setAvatarMsg({ ok: true, text: 'Profile picture updated' });
    } catch (e) { setAvatarMsg({ text: e.message }); }
    setBusy(''); if (fileRef.current) fileRef.current.value = '';
  };
  const removeAvatar = async () => {
    setBusy('avatar');
    try { setUser(await api('/me/avatar', { method: 'DELETE' })); setAvatarMsg({ ok: true, text: 'Profile picture removed' }); }
    catch (e) { setAvatarMsg({ text: e.message }); }
    setBusy('');
  };

  const changePassword = async (e) => {
    e.preventDefault(); setPwMsg(null);
    if (pw.next !== pw.confirm) return setPwMsg({ text: "New passwords don't match" });
    setBusy('pw');
    try {
      await api('/me/password', { method: 'POST', body: { current: pw.current, next: pw.next } });
      setPw({ current: '', next: '', confirm: '' }); setSessions(1);
      setPwMsg({ ok: true, text: 'Password changed. Other devices were signed out.' });
    } catch (err) { setPwMsg({ text: err.message }); }
    setBusy('');
  };

  const logoutOthers = async () => {
    setBusy('sess');
    try { const r = await api('/auth/logout-others', { method: 'POST' }); setSessions(1); setSessMsg({ ok: true, text: r.signedOut ? `Signed out of ${r.signedOut} other device${r.signedOut === 1 ? '' : 's'}` : 'No other devices were signed in' }); }
    catch (err) { setSessMsg({ text: err.message }); }
    setBusy('');
  };

  const deleteAccount = async (e) => {
    e.preventDefault(); setDelMsg(null);
    if (del.name.toLowerCase() !== user.username.toLowerCase()) return setDelMsg({ text: 'Type your username exactly to confirm' });
    setBusy('del');
    try {
      await api('/me', { method: 'DELETE', body: { password: del.password } });
      setToken(null); await logout().catch(() => {}); nav('/');
    } catch (err) { setDelMsg({ text: err.message }); setBusy(''); }
  };

  return (
    <div className="page settings">
      <h1>Account settings</h1>
      <div className="dash-grid">
        <section className="panel">
          <h3>Profile picture</h3>
          <div className="row" style={{ gap: 18 }}>
            <Avatar ch={user} size={84} />
            <div className="col-gap">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => uploadAvatar(e.target.files[0])} />
              <button className="btn primary" disabled={busy === 'avatar'} onClick={() => fileRef.current.click()}>{busy === 'avatar' ? 'Uploading…' : user.avatar ? 'Change picture' : 'Upload picture'}</button>
              {user.avatar && <button className="btn ghost" disabled={busy === 'avatar'} onClick={removeAvatar}>Remove</button>}
              <span className="muted small">PNG, JPEG, WebP or GIF, up to 4 MB. Cropped to a square.</span>
            </div>
          </div>
          <Notice msg={avatarMsg} />
          <p className="muted small">Your channel name, title and bio are in the <Link to="/dashboard">Creator dashboard</Link>.</p>
        </section>

        <form className="panel" onSubmit={changePassword}>
          <h3>Change password</h3>
          <label>Current password<input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required /></label>
          <label>New password<input type="password" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required /></label>
          <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required /></label>
          <Notice msg={pwMsg} />
          <div className="row"><button className="btn primary" disabled={busy === 'pw'}>{busy === 'pw' ? 'Saving…' : 'Change password'}</button></div>
        </form>

        <section className="panel">
          <h3>Signed-in devices</h3>
          <p className="muted">You're signed in on <b style={{ color: 'var(--text)' }}>{sessions ?? '…'}</b> device{sessions === 1 ? '' : 's'}, including this one (browsers, OnlineBroadcast Studio, the mobile app).</p>
          <Notice msg={sessMsg} />
          <div className="row"><button className="btn" disabled={busy === 'sess'} onClick={logoutOthers}>Sign out of all other devices</button></div>
        </section>

        <form className="panel danger-zone" onSubmit={deleteAccount}>
          <h3>Delete account</h3>
          <p className="muted">Permanently deletes your channel, followers, follows and profile picture. This can't be undone.</p>
          <label><span>Type your username (<b>{user.username}</b>) to confirm</span><input value={del.name} onChange={(e) => setDel({ ...del, name: e.target.value })} autoComplete="off" required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} required /></label>
          <Notice msg={delMsg} />
          <div className="row"><button className="btn danger" disabled={busy === 'del'}>{busy === 'del' ? 'Deleting…' : 'Delete my account'}</button></div>
        </form>
      </div>
    </div>
  );
}
