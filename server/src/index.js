// OnlineBroadcast server: REST API + HLS delivery + chat WebSocket + web app hosting.
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { q, hashPassword, verifyPassword, colorFor, newStreamKey } from './db.js';
import { live } from './live.js';
import { attachChat, viewerCount, broadcast } from './chat.js';
import { startMedia, hlsDir, thumbFile, ffmpegPath, kickPublisher } from './media.js';
import { HTTP_PORT, RTMP_PORT, WEB_DIST, PUBLIC_RTMP, DATA_DIR } from './config.js';
import { execFile } from 'node:child_process';

const AVATAR_DIR = path.join(DATA_DIR, 'avatars');
const avatarFile = (u) => path.join(AVATAR_DIR, `${u.id}.jpg`);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '32kb' }));

// CORS: the mobile app, studio and Vite dev server call the API cross-origin.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ---------- helpers ----------
const CATEGORIES = ['Just Chatting', 'Gaming', 'Music', 'Art', 'IRL', 'Coding', 'Sports', 'Education', 'Cooking', 'Fitness'];

function auth(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  return token ? q.sessionUser.get(token) || null : null;
}
const bearer = (req) => { const h = req.headers.authorization || ''; return h.startsWith('Bearer ') ? h.slice(7) : ''; };
function requireAuth(req, res, next) {
  const u = auth(req);
  if (!u) return res.status(401).json({ error: 'Not logged in' });
  req.user = u; next();
}

function publicChannel(u, viewer) {
  const l = live.get(u.id);
  const last = l ? null : q.lastBroadcast.get(u.id);
  return {
    username: u.username, displayName: u.display_name, title: u.title, category: u.category, bio: u.bio, color: u.color,
    avatar: u.avatar_version ? `/avatars/${u.username}.jpg?v=${u.avatar_version}` : null,
    followers: q.followerCount.get(u.id).n,
    live: !!l, startedAt: l ? l.startedAt : null, viewers: l ? viewerCount(u.username) : 0,
    lastLive: last ? last.ended_at : null,
    thumbnail: l && fs.existsSync(thumbFile(u)) ? `/thumbs/${u.username}.jpg?t=${Math.floor(Date.now() / 30000)}` : null,
    hls: `/hls/${u.username}/index.m3u8`,
    isFollowing: viewer ? !!q.isFollowing.get(viewer.id, u.id) : false,
  };
}
function privateUser(u) {
  return { ...publicChannel(u), streamKey: u.stream_key, createdAt: u.created_at };
}

// tiny in-memory rate limiter
const hits = new Map();
function limit(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(key, arr);
  return arr.length > max;
}
setInterval(() => hits.clear(), 10 * 60 * 1000).unref();

function newSession(user) {
  const token = crypto.randomBytes(32).toString('base64url');
  q.createSession.run(token, user.id, Date.now());
  return token;
}

// ---------- auth ----------
app.post('/api/auth/register', (req, res) => {
  if (limit('reg:' + req.ip, 10, 3600_000)) return res.status(429).json({ error: 'Too many sign-ups, try later' });
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: 'Username: 3–20 letters, numbers or _' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (q.userByName.get(username)) return res.status(409).json({ error: 'That username is taken' });
  const { lastInsertRowid } = q.createUser.run(username, username, hashPassword(password), newStreamKey(), colorFor(username), Date.now());
  const user = q.userById.get(Number(lastInsertRowid));
  res.json({ token: newSession(user), user: privateUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  if (limit('login:' + req.ip, 20, 900_000)) return res.status(429).json({ error: 'Too many attempts, try again in a few minutes' });
  const user = q.userByName.get(String(req.body.username || '').trim());
  if (!user || !verifyPassword(String(req.body.password || ''), user.password_hash)) return res.status(401).json({ error: 'Wrong username or password' });
  res.json({ token: newSession(user), user: privateUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) q.deleteSession.run(h.slice(7));
  res.json({ ok: true });
});

// ---------- me ----------
app.get('/api/me', requireAuth, (req, res) => res.json(privateUser(req.user)));

app.patch('/api/me', requireAuth, (req, res) => {
  const u = req.user;
  const displayName = req.body.displayName != null ? String(req.body.displayName).trim().slice(0, 30) : u.display_name;
  const title = req.body.title != null ? String(req.body.title).trim().slice(0, 140) : u.title;
  const category = req.body.category != null ? String(req.body.category).trim().slice(0, 40) : u.category;
  const bio = req.body.bio != null ? String(req.body.bio).trim().slice(0, 500) : u.bio;
  if (displayName.toLowerCase() !== u.username.toLowerCase()) return res.status(400).json({ error: 'Display name can only change capitalisation of your username' });
  q.updateProfile.run(displayName, title, category || 'Just Chatting', bio, u.id);
  const updated = q.userById.get(u.id);
  if (live.get(u.id)) broadcast(u.username, { type: 'live', live: true, title: updated.title });
  res.json(privateUser(updated));
});

app.post('/api/me/stream-key', requireAuth, (req, res) => {
  q.setKey.run(newStreamKey(), req.user.id);
  res.json(privateUser(q.userById.get(req.user.id)));
});

// ---------- account settings ----------
app.post('/api/me/password', requireAuth, (req, res) => {
  if (limit('pw:' + req.user.id, 10, 900_000)) return res.status(429).json({ error: 'Too many attempts, try again later' });
  const current = String(req.body.current || ''), next = String(req.body.next || '');
  if (!verifyPassword(current, req.user.password_hash)) return res.status(401).json({ error: 'Current password is wrong' });
  if (next.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  q.setPassword.run(hashPassword(next), req.user.id);
  q.deleteOtherSessions.run(req.user.id, bearer(req)); // sign out everywhere else
  res.json({ ok: true });
});

app.get('/api/me/sessions', requireAuth, (req, res) => res.json({ count: q.countSessions.get(req.user.id).n }));

app.post('/api/auth/logout-others', requireAuth, (req, res) => {
  const before = q.countSessions.get(req.user.id).n;
  q.deleteOtherSessions.run(req.user.id, bearer(req));
  res.json({ ok: true, signedOut: before - 1 });
});

app.delete('/api/me', requireAuth, (req, res) => {
  if (limit('del:' + req.user.id, 5, 900_000)) return res.status(429).json({ error: 'Too many attempts, try again later' });
  if (!verifyPassword(String(req.body.password || ''), req.user.password_hash)) return res.status(401).json({ error: 'Password is wrong' });
  const u = req.user;
  kickPublisher(u.id);
  q.deleteUserSessions.run(u.id);
  q.deleteUser.run(u.id); // follows + broadcasts cascade
  fs.rm(avatarFile(u), { force: true }, () => {});
  fs.rm(thumbFile(u), { force: true }, () => {});
  res.json({ ok: true });
});

// avatar upload: raw image body (png/jpeg/webp/gif, max 4 MB) -> 256x256 jpeg
app.post('/api/me/avatar', requireAuth, express.raw({ type: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'], limit: '4mb' }), (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Send a PNG, JPEG, WebP or GIF image' });
  if (limit('av:' + req.user.id, 20, 3600_000)) return res.status(429).json({ error: 'Too many uploads, try later' });
  fs.mkdirSync(AVATAR_DIR, { recursive: true });
  const tmpIn = path.join(AVATAR_DIR, `${req.user.id}.upload`);
  const tmpOut = path.join(AVATAR_DIR, `${req.user.id}.tmp.jpg`);
  fs.writeFileSync(tmpIn, req.body);
  execFile(ffmpegPath, ['-y', '-loglevel', 'error', '-i', tmpIn, '-frames:v', '1',
    '-vf', 'scale=256:256:force_original_aspect_ratio=increase,crop=256:256', '-q:v', '3', tmpOut],
  { timeout: 15000, windowsHide: true }, (err) => {
    fs.rm(tmpIn, { force: true }, () => {});
    if (err) return res.status(400).json({ error: "That file couldn't be read as an image" });
    fs.renameSync(tmpOut, avatarFile(req.user));
    q.setAvatarVersion.run(Date.now(), req.user.id);
    res.json(privateUser(q.userById.get(req.user.id)));
  });
});

app.delete('/api/me/avatar', requireAuth, (req, res) => {
  fs.rm(avatarFile(req.user), { force: true }, () => {});
  q.setAvatarVersion.run(0, req.user.id);
  res.json(privateUser(q.userById.get(req.user.id)));
});

app.get('/avatars/:file', (req, res) => {
  const m = req.params.file.match(/^(\w+)\.jpg$/);
  const u = m && q.userByName.get(m[1]);
  if (!u || !u.avatar_version || !fs.existsSync(avatarFile(u))) return res.sendStatus(404);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(avatarFile(u));
});

app.get('/api/me/following', requireAuth, (req, res) => {
  const list = q.following.all(req.user.id).map((u) => publicChannel(u, req.user));
  list.sort((a, b) => (b.live - a.live) || (b.viewers - a.viewers));
  res.json(list);
});

// ---------- channels ----------
app.get('/api/config', (req, res) => {
  const host = (req.headers.host || 'localhost').split(':')[0];
  res.json({ rtmpUrl: PUBLIC_RTMP || `rtmp://${host}:${RTMP_PORT}/live`, categories: CATEGORIES });
});

app.get('/api/channels', (req, res) => {
  const viewer = auth(req);
  let list;
  if (req.query.q) {
    const like = `%${String(req.query.q).slice(0, 50)}%`;
    list = q.search.all(like, like, like, like);
  } else if (req.query.live !== undefined) {
    list = live.all().map(([id]) => q.userById.get(id)).filter(Boolean);
  } else list = q.allUsers.all();
  let out = list.map((u) => publicChannel(u, viewer));
  if (req.query.category) out = out.filter((c) => c.category.toLowerCase() === String(req.query.category).toLowerCase());
  out.sort((a, b) => (b.live - a.live) || (b.viewers - a.viewers) || (b.followers - a.followers));
  res.json(out);
});

app.get('/api/categories', (req, res) => {
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, { name: c, live: 0, viewers: 0 }]));
  for (const [id] of live.all()) {
    const u = q.userById.get(id); if (!u) continue;
    const c = counts[u.category] || (counts[u.category] = { name: u.category, live: 0, viewers: 0 });
    c.live++; c.viewers += viewerCount(u.username);
  }
  res.json(Object.values(counts).sort((a, b) => b.viewers - a.viewers || b.live - a.live));
});

app.get('/api/channels/:name', (req, res) => {
  const u = q.userByName.get(req.params.name);
  if (!u) return res.status(404).json({ error: 'Channel not found' });
  res.json(publicChannel(u, auth(req)));
});

app.post('/api/channels/:name/follow', requireAuth, (req, res) => {
  const u = q.userByName.get(req.params.name);
  if (!u) return res.status(404).json({ error: 'Channel not found' });
  if (u.id === req.user.id) return res.status(400).json({ error: "You can't follow yourself" });
  const r = q.follow.run(req.user.id, u.id, Date.now());
  if (r.changes) broadcast(u.username, { type: 'follow', user: req.user.display_name });
  res.json(publicChannel(u, req.user));
});

app.delete('/api/channels/:name/follow', requireAuth, (req, res) => {
  const u = q.userByName.get(req.params.name);
  if (!u) return res.status(404).json({ error: 'Channel not found' });
  q.unfollow.run(req.user.id, u.id);
  res.json(publicChannel(u, req.user));
});

// ---------- media ----------
app.get('/hls/:name/:file', (req, res) => {
  const { name, file } = req.params;
  if (!/^[\w-]+\.(m3u8|ts|m4s|mp4)$/.test(file)) return res.sendStatus(400);
  const u = q.userByName.get(name);
  if (!u || !live.get(u.id)) return res.sendStatus(404);
  const fp = path.join(hlsDir(u), file);
  if (!fs.existsSync(fp)) return res.sendStatus(404);
  const isPlaylist = file.endsWith('.m3u8');
  res.setHeader('Content-Type', isPlaylist ? 'application/vnd.apple.mpegurl' : 'video/mp2t');
  res.setHeader('Cache-Control', isPlaylist ? 'no-cache, no-store' : 'public, max-age=60');
  fs.createReadStream(fp).on('error', () => res.sendStatus(404)).pipe(res);
});

app.get('/thumbs/:file', (req, res) => {
  const m = req.params.file.match(/^(\w+)\.jpg$/);
  const u = m && q.userByName.get(m[1]);
  if (!u || !fs.existsSync(thumbFile(u))) return res.sendStatus(404);
  res.setHeader('Cache-Control', 'public, max-age=30');
  res.sendFile(thumbFile(u));
});

app.get('/api/health', (req, res) => res.json({ ok: true, live: live.all().length }));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ---------- web app ----------
if (fs.existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
  app.get('*', (req, res) => res.sendFile(path.join(WEB_DIST, 'index.html')));
} else {
  app.get('/', (req, res) => res.type('text').send('OnlineBroadcast API is running. Build the web app (cd web && npm run build) to serve the site here.'));
}

// ---------- boot ----------
const server = http.createServer(app);
attachChat(server);
startMedia();
server.listen(HTTP_PORT, () => {
  console.log(`OnlineBroadcast server  → http://localhost:${HTTP_PORT}`);
  console.log(`RTMP ingest  → rtmp://localhost:${RTMP_PORT}/live/<stream key>`);
});
