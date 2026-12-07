// OnlineBroadcast icon set (same hand-drawn 24×24 stroke icons as OnlineBroadcast Studio).
const P = {
  heart: 'M12 20s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z',
  speaker: 'M4 9.5h3.5l5-4v13l-5-4H4a.5.5 0 0 1-.5-.5v-4a.5.5 0 0 1 .5-.5z M16 9a4 4 0 0 1 0 6 M18.5 6.5a7.5 7.5 0 0 1 0 11',
  forward: 'M4.5 6.5l7 5.5-7 5.5z M12.5 6.5l7 5.5-7 5.5z',
  camera: 'M4 6.5h9.5a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 16V8A1.5 1.5 0 0 1 4 6.5z M15 10.5l5.2-3a.5.5 0 0 1 .8.4v8.2a.5.5 0 0 1-.8.4l-5.2-3',
  close: 'M6.5 6.5l11 11 M17.5 6.5l-11 11',
  sliders: 'M4 6.5h9 M17 6.5h3 M4 12h3 M11 12h9 M4 17.5h11 M19 17.5h1 M15 4.5v4 M9 10v4 M17 15.5v4',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  copy: 'M9 8.5h10a.5.5 0 0 1 .5.5v10a.5.5 0 0 1-.5.5H9a.5.5 0 0 1-.5-.5V9a.5.5 0 0 1 .5-.5z M15.5 8.5v-3a.5.5 0 0 0-.5-.5H5a.5.5 0 0 0-.5.5v10a.5.5 0 0 0 .5.5h3.5',
  eye: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z M14.75 12a2.75 2.75 0 1 1-5.5 0a2.75 2.75 0 1 1 5.5 0',
  eyeOff: 'M3.5 3.5l17 17 M9.8 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.6 M6.3 7.3C3.9 9 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9 9 0 0 0 4.4-1.1 M10 10.1a2.75 2.75 0 0 0 3.9 3.9',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3 M19.5 4.5v4h-4',
  search: 'M17.5 10.5a7 7 0 1 1-14 0a7 7 0 1 1 14 0 M15.5 15.5l5 5',
  user: 'M16 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0 M4.5 20.5a7.5 7.5 0 0 1 15 0',
  logout: 'M14.5 4.5h4a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-4 M10 16.5L5.5 12 10 7.5 M5.5 12h10',
  dashboard: 'M4.5 4.5h6v6h-6z M13.5 4.5h6v9h-6z M4.5 13.5h6v6h-6z M13.5 16.5h6v3h-6z',
  send: 'M4 12l16-7.5-5 16-3-6.5z M12 14l8-9.5',
  users: 'M14 8a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0 M3.5 20a7 7 0 0 1 14 0 M16.5 4.8a3.5 3.5 0 0 1 0 6.4 M18.5 14.2a7 7 0 0 1 2 5.8',
  broadcast: 'M13.25 12a1.25 1.25 0 1 1-2.5 0a1.25 1.25 0 1 1 2.5 0 M8.6 8.6a4.8 4.8 0 0 0 0 6.8 M15.4 8.6a4.8 4.8 0 0 1 0 6.8 M5.8 5.8a8.8 8.8 0 0 0 0 12.4 M18.2 5.8a8.8 8.8 0 0 1 0 12.4',
  key: 'M15.5 3.5a5 5 0 1 1-4.2 7.7L4 18.5v2h3v-2h2v-2h2l1.3-1.3A5 5 0 0 1 15.5 3.5z',
  chat: 'M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-8l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5z',
};

export function Icon({ name, size = 16, filled = false, className = '', style }) {
  return (
    <svg className={'ico ' + className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={style}>
      <path d={P[name]} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LogoMark({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo-mark">
      <defs>
        <linearGradient id="ob-mark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fdfdfe" /><stop offset=".5" stopColor="#e2e2e7" /><stop offset="1" stopColor="#b8b8bf" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="9" fill="url(#ob-mark)" />
      <rect x="3" y="3" width="26" height="12" rx="8" fill="#fff" opacity=".35" />
      <circle cx="16" cy="16" r="2.4" fill="#1c1c1e" />
      <path d="M11.6 11.6a6.2 6.2 0 0 0 0 8.8 M20.4 11.6a6.2 6.2 0 0 1 0 8.8 M8.6 8.6a10.4 10.4 0 0 0 0 14.8 M23.4 8.6a10.4 10.4 0 0 1 0 14.8" fill="none" stroke="#1c1c1e" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
