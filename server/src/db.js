// SQLite storage using Node's built-in node:sqlite (no native build step).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR } from './config.js';

fs.mkdirSync(DATA_DIR, { recursive: true });
export const db = new DatabaseSync(path.join(DATA_DIR, 'onlinebroadcast.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    stream_key TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Just Chatting',
    bio TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS follows (
    follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (follower_id, channel_id)
  );
  CREATE TABLE IF NOT EXISTS broadcasts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT, category TEXT,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    peak_viewers INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_follows_channel ON follows(channel_id);
`);

// muted "metal" tones that sit well on the silver glass UI
const COLORS = ['#8e8e93', '#6e7b8b', '#7d8a7a', '#8b7f72', '#6f6f8a', '#8a6f78', '#5f8085', '#9a8f7a', '#74808f', '#83788f'];
export const colorFor = (name) => COLORS[[...name.toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];
export const newStreamKey = () => 'live_' + crypto.randomBytes(18).toString('base64url');

// ---- passwords ----
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  const [saltHex, hashHex] = stored.split(':');
  const hash = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 64);
  return crypto.timingSafeEqual(hash, Buffer.from(hashHex, 'hex'));
}

// ---- migrations ----
const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
if (!userCols.includes('avatar_version')) db.exec('ALTER TABLE users ADD COLUMN avatar_version INTEGER NOT NULL DEFAULT 0');

// ---- prepared statements ----
export const q = {
  setPassword: db.prepare('UPDATE users SET password_hash = ? WHERE id = ?'),
  setAvatarVersion: db.prepare('UPDATE users SET avatar_version = ? WHERE id = ?'),
  deleteUser: db.prepare('DELETE FROM users WHERE id = ?'),
  deleteUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
  deleteOtherSessions: db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?'),
  countSessions: db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?'),
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  userByKey: db.prepare('SELECT * FROM users WHERE stream_key = ?'),
  createUser: db.prepare('INSERT INTO users (username, display_name, password_hash, stream_key, color, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
  updateProfile: db.prepare('UPDATE users SET display_name = ?, title = ?, category = ?, bio = ? WHERE id = ?'),
  setKey: db.prepare('UPDATE users SET stream_key = ? WHERE id = ?'),
  createSession: db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)'),
  sessionUser: db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?'),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  follow: db.prepare('INSERT OR IGNORE INTO follows (follower_id, channel_id, created_at) VALUES (?, ?, ?)'),
  unfollow: db.prepare('DELETE FROM follows WHERE follower_id = ? AND channel_id = ?'),
  isFollowing: db.prepare('SELECT 1 AS x FROM follows WHERE follower_id = ? AND channel_id = ?'),
  followerCount: db.prepare('SELECT COUNT(*) AS n FROM follows WHERE channel_id = ?'),
  following: db.prepare('SELECT u.* FROM follows f JOIN users u ON u.id = f.channel_id WHERE f.follower_id = ? ORDER BY f.created_at DESC'),
  allUsers: db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 200'),
  search: db.prepare("SELECT * FROM users WHERE username LIKE ? OR display_name LIKE ? OR title LIKE ? OR category LIKE ? LIMIT 30"),
  startBroadcast: db.prepare('INSERT INTO broadcasts (user_id, title, category, started_at) VALUES (?, ?, ?, ?)'),
  endBroadcast: db.prepare('UPDATE broadcasts SET ended_at = ?, peak_viewers = ? WHERE id = ?'),
  lastBroadcast: db.prepare('SELECT * FROM broadcasts WHERE user_id = ? AND ended_at IS NOT NULL ORDER BY ended_at DESC LIMIT 1'),
  closeDangling: db.prepare('UPDATE broadcasts SET ended_at = started_at WHERE ended_at IS NULL'),
};
q.closeDangling.run(); // server restarted mid-stream
