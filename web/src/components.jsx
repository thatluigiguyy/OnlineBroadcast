import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Hls from 'hls.js';
import { uptime, fmtNum, timeAgo, media } from './api.js';
import { Icon } from './icons.jsx';

export function Avatar({ ch, size = 36 }) {
  const name = ch.displayName || ch.username || '?';
  return (
    <span className={'avatar' + (ch.live ? ' is-live' : '')} style={{ width: size, height: size, fontSize: size * 0.42, background: ch.color }}>
      {ch.avatar ? <img src={media(ch.avatar)} alt="" /> : name[0].toUpperCase()}
    </span>
  );
}

export function LiveBadge({ small }) {
  return <span className={'live-badge' + (small ? ' small' : '')}>LIVE</span>;
}

export function ChannelCard({ ch }) {
  return (
    <Link to={`/${ch.username}`} className="card">
      <div className="thumb">
        {ch.thumbnail ? <img src={media(ch.thumbnail)} alt="" loading="lazy" /> : <div className="thumb-fallback" style={{ background: `radial-gradient(circle at 30% 20%, ${ch.color}55, rgba(20,20,24,.9) 70%)` }}><Avatar ch={ch} size={56} /></div>}
        {ch.live ? <><LiveBadge small /><span className="viewers-pill"><Icon name="users" size={12} />{fmtNum(ch.viewers)}</span></> : <span className="viewers-pill">{ch.lastLive ? `Live ${timeAgo(ch.lastLive)}` : 'Offline'}</span>}
      </div>
      <div className="card-meta">
        <Avatar ch={ch} size={36} />
        <div className="card-text">
          <div className="card-title">{ch.title || `${ch.displayName}'s stream`}</div>
          <div className="muted">{ch.displayName}</div>
          <span className="tag">{ch.category}</span>
        </div>
      </div>
    </Link>
  );
}

export function Uptime({ since }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  return <span>{uptime(since)}</span>;
}

/** HLS player. Retries while the stream warms up, recovers from network/media errors. */
export function Player({ src, live, poster }) {
  const videoRef = useRef(null);
  const [state, setState] = useState('loading'); // loading | playing | offline | error
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const video = videoRef.current;
    if (!live) { setState('offline'); return; }
    setState('loading');
    let hls, retry, dead = false;

    const start = () => {
      if (dead) return;
      if (Hls.isSupported()) {
        hls = new Hls({ liveSyncDurationCount: 2, liveMaxLatencyDurationCount: 5, maxBufferLength: 10, backBufferLength: 30 });
        hls.loadSource(media(src));
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => { video.play().catch(() => {}); });
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) { hls.recoverMediaError(); return; }
          // manifest not there yet (stream just started) or network blip: rebuild in a bit
          hls.destroy(); hls = null;
          setState('loading');
          retry = setTimeout(start, 2500);
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = media(src); // Safari / iOS
        video.play().catch(() => {});
      } else setState('error');
    };
    const onPlaying = () => setState('playing');
    video.addEventListener('playing', onPlaying);
    start();
    return () => { dead = true; clearTimeout(retry); hls && hls.destroy(); video.removeEventListener('playing', onPlaying); video.removeAttribute('src'); video.load(); };
  }, [src, live]);

  const goLive = () => {
    const v = videoRef.current;
    if (v.seekable.length) v.currentTime = v.seekable.end(v.seekable.length - 1) - 1;
    v.play().catch(() => {});
  };

  return (
    <div className="player">
      <video ref={videoRef} muted={muted} playsInline controls={state === 'playing'} poster={media(poster) || undefined} />
      {state !== 'playing' && (
        <div className="player-overlay">
          {state === 'offline' && <><div className="big">Offline</div><div className="muted">This channel isn't live right now. Follow to know when they are.</div></>}
          {state === 'loading' && <><div className="spinner" /><div className="muted">Connecting to stream…</div></>}
          {state === 'error' && <div className="muted">Your browser can't play this stream.</div>}
        </div>
      )}
      {state === 'playing' && (
        <div className="player-bar">
          {muted && <button className="btn small primary" onClick={() => setMuted(false)}><Icon name="speaker" size={14} />Unmute</button>}
          <button className="btn small glass" onClick={goLive}><Icon name="forward" size={14} />Jump to live</button>
        </div>
      )}
    </div>
  );
}
