import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth.jsx';
import { api, fmtNum, loadConfig } from './api.js';
import { Avatar } from './components.jsx';
import { Icon, LogoMark } from './icons.jsx';
import { Home, Channel, Category, Search, Auth, Dashboard, NotFound } from './pages.jsx';
import Settings from './Settings.jsx';
import './styles.css';

function TopBar({ onMenu }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  return (
    <header className="topbar">
      <button className="icon-btn menu-btn" onClick={onMenu} aria-label="Menu"><Icon name="menu" size={20} /></button>
      <Link to="/" className="brand"><LogoMark />OnlineBroadcast</Link>
      <NavLink to="/" end className="nav-link">Browse</NavLink>
      <form className="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`); }}>
        <Icon name="search" size={16} className="search-ico" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search channels, titles, categories" />
      </form>
      <div className="spacer" />
      {user ? (
        <div className="user-menu">
          <button className="user-btn" onClick={() => setOpen(!open)}><Avatar ch={user} size={32} /></button>
          {open && (
            <div className="dropdown" onMouseLeave={() => setOpen(false)}>
              <div className="dropdown-head"><b>{user.displayName}</b><span className="muted small">{fmtNum(user.followers)} followers</span></div>
              <Link to={`/${user.username}`} onClick={() => setOpen(false)}><Icon name="user" size={15} />My channel</Link>
              <Link to="/dashboard" onClick={() => setOpen(false)}><Icon name="dashboard" size={15} />Creator dashboard</Link>
              <Link to="/settings" onClick={() => setOpen(false)}><Icon name="sliders" size={15} />Account settings</Link>
              <button onClick={() => { setOpen(false); logout(); nav('/'); }}><Icon name="logout" size={15} />Log out</button>
            </div>
          )}
        </div>
      ) : (
        <>
          <Link className="btn ghost" to="/login">Log in</Link>
          <Link className="btn primary" to="/signup">Sign up</Link>
        </>
      )}
    </header>
  );
}

function SideBar({ open, onClose }) {
  const { user } = useAuth();
  const [following, setFollowing] = useState([]);
  const [live, setLive] = useState([]);
  const loc = useLocation();
  useEffect(() => { onClose(); /* close drawer on navigation */ }, [loc.pathname]); // eslint-disable-line
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const l = await api('/channels?live');
        const f = user ? await api('/me/following') : [];
        if (alive) { setLive(l.filter((c) => !f.find((x) => x.username === c.username)).slice(0, 10)); setFollowing(f); }
      } catch {}
    };
    load(); const t = setInterval(load, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [user?.username]);

  const Row = ({ c }) => (
    <Link to={`/${c.username}`} className={'side-row' + (c.live ? '' : ' off')}>
      <Avatar ch={c} size={30} />
      <div className="side-text"><div className="side-name">{c.displayName}</div><div className="muted small ellipsis">{c.live ? c.category : 'Offline'}</div></div>
      {c.live && <span className="side-viewers"><i className="dot" />{fmtNum(c.viewers)}</span>}
    </Link>
  );
  return (
    <nav className={'sidebar' + (open ? ' open' : '')}>
      {user && <><h4>Followed channels</h4>{following.length ? following.map((c) => <Row key={c.username} c={c} />) : <p className="muted small pad">Follow channels to see them here.</p>}</>}
      <h4>{user ? 'Recommended' : 'Live channels'}</h4>
      {live.length ? live.map((c) => <Row key={c.username} c={c} />) : <p className="muted small pad">No one else is live.</p>}
    </nav>
  );
}

function App() {
  const [menu, setMenu] = useState(false);
  return (
    <>
      <TopBar onMenu={() => setMenu(!menu)} />
      <div className="shell">
        <SideBar open={menu} onClose={() => setMenu(false)} />
        {menu && <div className="scrim" onClick={() => setMenu(false)} />}
        <main className="content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Auth mode="login" />} />
            <Route path="/signup" element={<Auth mode="signup" />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/search" element={<Search />} />
            <Route path="/category/:name" element={<Category />} />
            <Route path="/:name" element={<Channel />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
      </div>
    </>
  );
}

await loadConfig();
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <AuthProvider><App /></AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
