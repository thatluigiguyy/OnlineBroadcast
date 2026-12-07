import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getToken, wsUrl } from './api.js';
import { useAuth } from './auth.jsx';
import { Icon } from './icons.jsx';

const QUICK = ['GG', 'W', 'LOL', 'HYPE', 'o7', 'Clip it'];

/** Live chat for a channel. Also relays realtime events (viewers, live, follow) via onEvent. */
export default function Chat({ channel, isOwner, onEvent }) {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('connecting');
  const [notice, setNotice] = useState('');
  const wsRef = useRef(null);
  const listRef = useRef(null);
  const stick = useRef(true);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    let ws, retry, closed = false;
    const connect = () => {
      ws = new WebSocket(wsUrl());
      wsRef.current = ws;
      ws.onopen = () => { setStatus('open'); ws.send(JSON.stringify({ type: 'join', channel, token: getToken() })); };
      ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.type === 'history') setMsgs(m.messages);
        else if (m.type === 'chat') setMsgs((x) => [...x.slice(-199), m]);
        else if (m.type === 'delete') setMsgs((x) => x.filter((y) => y.id !== m.id));
        else if (m.type === 'follow') setMsgs((x) => [...x, { id: 'f' + Date.now(), system: true, text: `${m.user} just followed!` }]);
        else if (m.type === 'error') { setNotice(m.message); setTimeout(() => setNotice(''), 3000); }
        onEventRef.current && onEventRef.current(m);
      };
      ws.onclose = () => { if (closed) return; setStatus('reconnecting'); retry = setTimeout(connect, 2500); };
    };
    setMsgs([]);
    connect();
    return () => { closed = true; clearTimeout(retry); ws && ws.close(); };
  }, [channel, user?.username]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  const send = (e) => {
    e && e.preventDefault();
    const t = text.trim();
    if (!t || !wsRef.current || wsRef.current.readyState !== 1) return;
    wsRef.current.send(JSON.stringify({ type: 'chat', text: t }));
    setText('');
  };
  const del = (id) => wsRef.current?.send(JSON.stringify({ type: 'delete', id }));

  return (
    <aside className="chat">
      <div className="chat-head"><Icon name="chat" size={15} />Stream chat {status !== 'open' && <span className="muted small">· {status}…</span>}</div>
      <div className="chat-list" ref={listRef} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
        {msgs.length === 0 && <div className="muted chat-empty">Welcome to the chat. Say hi and be kind.</div>}
        {msgs.map((m) => m.system ? (
          <div key={m.id} className="chat-msg system"><Icon name="heart" size={14} filled />{m.text}</div>
        ) : (
          <div key={m.id} className="chat-msg">
            {m.badge === 'streamer' && <span className="badge" title="Streamer"><Icon name="broadcast" size={11} /></span>}
            <b style={{ color: m.color }}>{m.user}</b>: <span>{m.text}</span>
            {isOwner && <button className="chat-del" title="Delete message" onClick={() => del(m.id)}><Icon name="close" size={12} /></button>}
          </div>
        ))}
      </div>
      {notice && <div className="chat-notice">{notice}</div>}
      {user ? (
        <form className="chat-input" onSubmit={send}>
          <div className="emotes">{QUICK.map((em) => <button type="button" key={em} onClick={() => setText((t) => (t ? t + ' ' : '') + em)}>{em}</button>)}</div>
          <div className="row">
            <input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Send a message" />
            <button className="btn primary icon-btn-sq" disabled={!text.trim()} title="Send"><Icon name="send" size={16} /></button>
          </div>
        </form>
      ) : (
        <div className="chat-input muted center"><Link to="/login">Log in</Link> or <Link to="/signup">sign up</Link> to chat</div>
      )}
    </aside>
  );
}
