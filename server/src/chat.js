// Live chat + realtime channel events over WebSocket (/ws).
// Protocol (JSON):
//   client → { type:'join', channel, token?, role?:'studio' }   read-only without token
//   client → { type:'chat', text }                               needs token
//   client → { type:'delete', id }                               channel owner only
//   server → history | chat | delete | viewers | follow | live | error
import { WebSocketServer } from 'ws';
import crypto from 'node:crypto';
import { q } from './db.js';
import { live } from './live.js';

const rooms = new Map();   // channel(lowercase) -> Set<ws>
const history = new Map(); // channel -> last 50 messages
const MAX_LEN = 300;

function room(name) {
  let r = rooms.get(name);
  if (!r) rooms.set(name, (r = new Set()));
  return r;
}

export function viewerCount(channel) {
  const r = rooms.get(channel.toLowerCase());
  if (!r) return 0;
  let n = 0;
  for (const ws of r) if (ws.role !== 'studio') n++;
  return n;
}

export function broadcast(channel, msg) {
  const r = rooms.get(channel.toLowerCase());
  if (!r) return;
  const data = JSON.stringify(msg);
  for (const ws of r) if (ws.readyState === 1) ws.send(data);
}

function pushViewers(channel) {
  const count = viewerCount(channel);
  live.trackViewers(channel, count);
  broadcast(channel, { type: 'viewers', count });
}

export function attachChat(server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.lastMsg = 0;

    ws.on('message', (raw) => {
      let m;
      try { m = JSON.parse(raw); } catch { return; }

      if (m.type === 'join' && typeof m.channel === 'string') {
        const channelUser = q.userByName.get(m.channel);
        if (!channelUser) return ws.send(JSON.stringify({ type: 'error', message: 'Channel not found' }));
        if (ws.channel) { rooms.get(ws.channel)?.delete(ws); pushViewers(ws.channel); }
        ws.channel = channelUser.username.toLowerCase();
        ws.channelOwnerId = channelUser.id;
        ws.role = m.role === 'studio' ? 'studio' : 'viewer';
        ws.user = m.token ? q.sessionUser.get(String(m.token)) : null;
        room(ws.channel).add(ws);
        ws.send(JSON.stringify({ type: 'history', messages: history.get(ws.channel) || [], me: ws.user ? ws.user.username : null }));
        pushViewers(ws.channel);
        return;
      }

      if (m.type === 'chat' && ws.channel) {
        if (!ws.user) return ws.send(JSON.stringify({ type: 'error', message: 'Log in to chat' }));
        const now = Date.now();
        if (now - ws.lastMsg < 800) return ws.send(JSON.stringify({ type: 'error', message: 'Slow down a little' }));
        const text = String(m.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_LEN);
        if (!text) return;
        ws.lastMsg = now;
        const msg = {
          type: 'chat', id: crypto.randomUUID(), user: ws.user.display_name, username: ws.user.username,
          color: ws.user.color, text, ts: now, badge: ws.user.id === ws.channelOwnerId ? 'streamer' : null,
        };
        const h = history.get(ws.channel) || [];
        h.push(msg); if (h.length > 50) h.shift();
        history.set(ws.channel, h);
        broadcast(ws.channel, msg);
        return;
      }

      if (m.type === 'delete' && ws.channel && ws.user && ws.user.id === ws.channelOwnerId) {
        const h = history.get(ws.channel) || [];
        history.set(ws.channel, h.filter((x) => x.id !== m.id));
        broadcast(ws.channel, { type: 'delete', id: m.id });
      }
    });

    ws.on('close', () => {
      if (ws.channel) { rooms.get(ws.channel)?.delete(ws); pushViewers(ws.channel); }
    });
  });

  // drop dead connections
  setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false; ws.ping();
    }
  }, 30000).unref();

  return wss;
}
