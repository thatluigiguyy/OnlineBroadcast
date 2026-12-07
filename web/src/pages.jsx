import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, fmtNum, timeAgo } from './api.js';
import { useAuth } from './auth.jsx';
import { Avatar, ChannelCard, LiveBadge, Player, Uptime } from './components.jsx';
import Chat from './Chat.jsx';
import { Icon } from './icons.jsx';

function usePoll(fn, ms, deps = []) {
  useEffect(() => {
    let alive = true;
    const run = () => fn().catch(() => {}).finally(() => {});
    run();
    const t = setInterval(() => alive && run(), ms);
    return () => { alive = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

function Grid({ list, empty }) {
  if (!list) return <div className="grid">{Array.from({ length: 4 }, (_, i) => <div key={i} className="card skeleton" />)}</div>;
  if (!list.length) return <div className="empty-state">{empty}</div>;
  return <div className="grid">{list.map((c) => <ChannelCard key={c.username} ch={c} />)}</div>;
}

// ---------------- Home ----------------
export function Home() {
  const { user } = useAuth();
  const [liveNow, setLive] = useState(null);
  const [cats, setCats] = useState([]);
  const [following, setFollowing] = useState(null);
  const [everyone, setEveryone] = useState(null);
  const [offline, setOffline] = useState(false);

  usePoll(async () => {
    try {
      const [l, c, all] = await Promise.all([api('/channels?live'), api('/categories'), api('/channels')]);
      setLive(l); setCats(c); setEveryone(all.filter((x) => !x.live).slice(0, 8)); setOffline(false);
      if (user) setFollowing((await api('/me/following')).filter((x) => x.live));
    } catch (e) { if (e.offline) { setOffline(true); setLive([]); } }
  }, 20000, [user?.username]);

  const hero = liveNow && liveNow[0];
  if (offline) return (
    <div className="page">
      <section className="hero empty-hero">
        <div>
          <h1><span className="silver-text">OnlineBroadcast</span> is offline</h1>
          <p className="muted">The broadcast server isn't reachable right now. Streams, chat and accounts will come back as soon as it is. This page retries automatically.</p>
        </div>
      </section>
    </div>
  );
  return (
    <div className="page">
      {hero ? (
        <section className="hero">
          <div className="hero-player"><Player src={hero.hls} live poster={hero.thumbnail} /></div>
          <div className="hero-info">
            <LiveBadge />
            <Link to={`/${hero.username}`} className="hero-name"><Avatar ch={hero} size={44} /> {hero.displayName}</Link>
            <h2>{hero.title || `${hero.displayName} is live`}</h2>
            <span className="tag">{hero.category}</span>
            <p className="muted">{fmtNum(hero.viewers)} watching · live for <Uptime since={hero.startedAt} /></p>
            <Link className="btn primary" to={`/${hero.username}`}>Watch with chat →</Link>
          </div>
        </section>
      ) : liveNow && (
        <section className="hero empty-hero">
          <div>
            <h1>Go live on <span className="silver-text">OnlineBroadcast</span></h1>
            <p className="muted">Nobody is streaming right now. Be the first: grab OnlineBroadcast Studio, paste your stream key and hit Go Live.</p>
            <Link className="btn primary" to={user ? '/dashboard' : '/signup'}>{user ? 'Get your stream key' : 'Create an account'}</Link>
          </div>
        </section>
      )}

      {user && following && following.length > 0 && <><h3 className="section">Live channels you follow</h3><Grid list={following} /></>}

      <h3 className="section">Live now</h3>
      <Grid list={liveNow} empty="No one is live yet." />

      <h3 className="section">Browse categories</h3>
      <div className="cats">
        {cats.map((c) => (
          <Link key={c.name} to={`/category/${encodeURIComponent(c.name)}`} className="cat">
            <div className="cat-name">{c.name}</div>
            <div className="muted small">{c.live ? `${c.live} live · ${fmtNum(c.viewers)} viewers` : 'No one live'}</div>
          </Link>
        ))}
      </div>

      {everyone && everyone.length > 0 && <><h3 className="section">Channels to check out</h3><Grid list={everyone} /></>}
    </div>
  );
}

// ---------------- Category / Search ----------------
export function Category() {
  const { name } = useParams();
  const [list, setList] = useState(null);
  usePoll(async () => setList(await api(`/channels?category=${encodeURIComponent(name)}`)), 20000, [name]);
  return <div className="page"><h1>{name}</h1><Grid list={list} empty={`No ${name} channels yet.`} /></div>;
}

export function Search() {
  const [params] = useSearchParams();
  const qs = params.get('q') || '';
  const [list, setList] = useState(null);
  useEffect(() => { setList(null); api(`/channels?q=${encodeURIComponent(qs)}`).then(setList).catch(() => setList([])); }, [qs]);
  return <div className="page"><h1>Results for “{qs}”</h1><Grid list={list} empty="No channels match that search." /></div>;
}

// ---------------- Channel ----------------
export function Channel() {
  const { name } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [ch, setCh] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api(`/channels/${name}`).then(setCh).catch((e) => setErr(e.message)), [name]);
  useEffect(() => { setCh(null); setErr(''); load(); }, [load, user?.username]);

  const onEvent = (m) => {
    if (m.type === 'viewers') setCh((c) => c && { ...c, viewers: m.count });
    if (m.type === 'live') setTimeout(load, m.live ? 1500 : 0);
    if (m.type === 'follow') setCh((c) => c && { ...c, followers: c.followers + 1 });
  };

  const toggleFollow = async () => {
    if (!user) return nav('/login');
    setBusy(true);
    try { setCh(await api(`/channels/${name}/follow`, { method: ch.isFollowing ? 'DELETE' : 'POST' })); } catch (e) { alert(e.message); }
    setBusy(false);
  };

  if (err) return <div className="page"><div className="empty-state"><h2>Channel not found</h2><p className="muted">{err}</p><Link to="/">Back home</Link></div></div>;
  if (!ch) return <div className="page"><div className="spinner" /></div>;
  const isOwner = user && user.username.toLowerCase() === ch.username.toLowerCase();

  return (
    <div className="channel">
      <div className="channel-main">
        <Player src={ch.hls} live={ch.live} poster={ch.thumbnail} />
        <div className="channel-info">
          <Avatar ch={ch} size={64} />
          <div className="grow">
            <h1>{ch.displayName}</h1>
            <div className="title">{ch.title || (ch.live ? 'Live now' : 'Offline')}</div>
            <div className="meta">
              <span className="tag">{ch.category}</span>
              {ch.live && <span className="live-text">● {fmtNum(ch.viewers)} watching · <Uptime since={ch.startedAt} /></span>}
              {!ch.live && ch.lastLive && <span className="muted">Last live {timeAgo(ch.lastLive)}</span>}
            </div>
          </div>
          <div className="actions">
            <div className="muted small right">{fmtNum(ch.followers)} followers</div>
            {isOwner
              ? <Link className="btn ghost" to="/dashboard"><Icon name="sliders" size={15} />Dashboard</Link>
              : <button className={'btn follow ' + (ch.isFollowing ? 'ghost following' : 'primary')} disabled={busy} onClick={toggleFollow}><Icon name="heart" size={15} filled={ch.isFollowing} />{ch.isFollowing ? 'Following' : 'Follow'}</button>}
          </div>
        </div>
        {ch.bio && <div className="about"><h3>About {ch.displayName}</h3><p>{ch.bio}</p></div>}
      </div>
      <Chat channel={ch.username} isOwner={isOwner} onEvent={onEvent} />
    </div>
  );
}

// ---------------- Auth ----------------
export function Auth({ mode }) {
  const { login } = useAuth();
  const nav = useNavigate();
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { const u = await login(username, password, signup); nav(signup ? '/dashboard' : `/`); void u; }
    catch (err) { setError(err.message); }
    setBusy(false);
  };

  return (
    <div className="page auth-page">
      <form className="auth-card" onSubmit={submit}>
        <h1>{signup ? 'Join OnlineBroadcast' : 'Welcome back'}</h1>
        <p className="muted">{signup ? 'Watch, chat, follow, and stream to your own channel.' : 'Log in to chat and follow channels.'}</p>
        <label>Username<input autoFocus value={username} onChange={(e) => setU(e.target.value)} autoComplete="username" required /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setP(e.target.value)} autoComplete={signup ? 'new-password' : 'current-password'} required minLength={signup ? 8 : 1} /></label>
        {signup && <p className="muted small">3–20 letters, numbers or _. Password at least 8 characters.</p>}
        {error && <div className="error">{error}</div>}
        <button className="btn primary full" disabled={busy}>{busy ? '…' : signup ? 'Create account' : 'Log in'}</button>
        <p className="muted center">{signup ? <>Have an account? <Link to="/login">Log in</Link></> : <>New here? <Link to="/signup">Sign up</Link></>}</p>
      </form>
    </div>
  );
}

// ---------------- Dashboard ----------------
export function Dashboard() {
  const { user, setUser, ready } = useAuth();
  const nav = useNavigate();
  const [cfg, setCfg] = useState(null);
  const [form, setForm] = useState(null);
  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => { if (ready && !user) nav('/login'); }, [ready, user, nav]);
  useEffect(() => { api('/config').then(setCfg); }, []);
  useEffect(() => { if (user && !form) setForm({ title: user.title, category: user.category, bio: user.bio, displayName: user.displayName }); }, [user, form]);
  usePoll(async () => { if (user) setUser(await api('/me')); }, 10000, [!!user]);

  if (!user || !form || !cfg) return <div className="page"><div className="spinner" /></div>;

  const copy = (text, what) => { navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 1500); };
  const save = async (e) => {
    e.preventDefault();
    try { setUser(await api('/me', { method: 'PATCH', body: form })); setSaved('Saved'); }
    catch (err) { setSaved(err.message); }
    setTimeout(() => setSaved(''), 2500);
  };
  const rotate = async () => {
    if (!confirm('Generate a new stream key? Your old key stops working immediately.')) return;
    setUser(await api('/me/stream-key', { method: 'POST' })); setShowKey(true);
  };

  return (
    <div className="page dash">
      <h1>Creator dashboard</h1>
      <div className="dash-grid">
        <section className="panel">
          <h3>Status</h3>
          {user.live
            ? <div className="status live"><LiveBadge /> You're live · {user.viewers} watching · <Uptime since={user.startedAt} /></div>
            : <div className="status"><i className="dot off" />Offline. Start streaming from OnlineBroadcast Studio or OBS.</div>}
          <div className="stats-row">
            <div><b>{fmtNum(user.followers)}</b><span className="muted">followers</span></div>
            <div><b>{user.viewers}</b><span className="muted">viewers now</span></div>
          </div>
          <Link className="btn ghost" to={`/${user.username}`}>View my channel →</Link>
        </section>

        <section className="panel">
          <h3>Stream setup</h3>
          <label>Server<div className="copy-row"><input readOnly value={cfg.rtmpUrl} /><button type="button" className="btn" title="Copy" onClick={() => copy(cfg.rtmpUrl, 'server')}><Icon name={copied === 'server' ? 'check' : 'copy'} size={15} /></button></div></label>
          <label>Stream key<div className="copy-row">
            <input readOnly type={showKey ? 'text' : 'password'} value={user.streamKey} />
            <button type="button" className="btn" title={showKey ? 'Hide' : 'Show'} onClick={() => setShowKey(!showKey)}><Icon name={showKey ? 'eyeOff' : 'eye'} size={15} /></button>
            <button type="button" className="btn" title="Copy" onClick={() => copy(user.streamKey, 'key')}><Icon name={copied === 'key' ? 'check' : 'copy'} size={15} /></button>
          </div></label>
          <p className="muted small">Never share your stream key. Anyone with it can stream to your channel.</p>
          <button type="button" className="btn danger" onClick={rotate}>Reset stream key</button>
          <details className="howto">
            <summary>How to go live</summary>
            <ol>
              <li><b>OnlineBroadcast Studio:</b> Settings → Destinations → enable <i>OnlineBroadcast</i>, paste the server and key. Set your OnlineBroadcast username under <i>OnlineBroadcast account</i> to get chat and follow alerts on your overlay.</li>
              <li><b>OBS:</b> Settings → Stream → Service <i>Custom</i>, paste the server and key.</li>
              <li>Recommended: H.264, 2-second keyframes, 3000–6000 kbps.</li>
            </ol>
          </details>
        </section>

        <form className="panel" onSubmit={save}>
          <h3>Stream info</h3>
          <label>Title<input value={form.title} maxLength={140} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="What are you streaming today?" /></label>
          <label>Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {[...new Set([...cfg.categories, form.category])].map((c) => <option key={c}>{c}</option>)}
          </select></label>
          <label>Display name<input value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /><span className="muted small">Change the capitalisation of your username.</span></label>
          <label>About<textarea value={form.bio} maxLength={500} rows={4} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Tell viewers about yourself" /></label>
          <div className="row"><button className="btn primary">Save</button><span className="muted">{saved}</span></div>
        </form>
      </div>
    </div>
  );
}

export function NotFound() {
  return <div className="page"><div className="empty-state"><h2>Page not found</h2><Link to="/">Go home</Link></div></div>;
}
