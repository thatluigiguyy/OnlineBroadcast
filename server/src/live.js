// Who is live right now (in memory; the RTMP session is the source of truth).
import { q } from './db.js';

const byUser = new Map(); // userId -> { startedAt, broadcastId, sessionId, peak }

export const live = {
  start(user, sessionId) {
    const { lastInsertRowid } = q.startBroadcast.run(user.id, user.title, user.category, Date.now());
    byUser.set(user.id, { startedAt: Date.now(), broadcastId: Number(lastInsertRowid), sessionId, peak: 0, username: user.username.toLowerCase() });
  },
  stop(userId) {
    const s = byUser.get(userId);
    if (!s) return;
    q.endBroadcast.run(Date.now(), s.peak, s.broadcastId);
    byUser.delete(userId);
  },
  get(userId) { return byUser.get(userId) || null; },
  bySession(sessionId) { for (const [uid, s] of byUser) if (s.sessionId === sessionId) return uid; return null; },
  all() { return [...byUser.entries()]; },
  trackViewers(channel, n) {
    for (const s of byUser.values()) if (s.username === channel) s.peak = Math.max(s.peak, n);
  },
};
