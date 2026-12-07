// Media pipeline: RTMP ingest (src/rtmp.js) → FFmpeg HLS packager (stream copy, no re-encode)
// → data/media/live/<stream key>/index.m3u8, served publicly by *username* (/hls route in index.js)
// so stream keys never reach viewers. Also makes thumbnails every 30s.
import { execFileSync, execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { q } from './db.js';
import { live } from './live.js';
import { broadcast } from './chat.js';
import { RtmpServer, FLV_HEADER, flvTag, videoInfo, isAacSeq } from './rtmp.js';
import { FFMPEG, MEDIA_DIR, THUMB_DIR, RTMP_PORT } from './config.js';

function resolveFfmpeg() {
  if (path.isAbsolute(FFMPEG)) return FFMPEG;
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    return execFileSync(cmd, [FFMPEG], { encoding: 'utf8' }).split(/\r?\n/)[0].trim();
  } catch {
    throw new Error('FFmpeg not found. Install it (Windows: winget install Gyan.FFmpeg) or set FFMPEG_PATH.');
  }
}
export const ffmpegPath = resolveFfmpeg();

export function hlsDir(user) { return path.join(MEDIA_DIR, 'live', user.stream_key); }
export function thumbFile(user) { return path.join(THUMB_DIR, `${user.id}.jpg`); }

// ---------- thumbnails ----------
function makeThumb(user) {
  const src = path.join(hlsDir(user), 'index.m3u8');
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  const tmp = thumbFile(user) + '.tmp.jpg';
  execFile(ffmpegPath, ['-y', '-loglevel', 'error', '-live_start_index', '-1', '-i', src, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', tmp],
    { timeout: 15000, windowsHide: true }, (err) => { if (!err) fs.rename(tmp, thumbFile(user), () => {}); });
}

// ---------- HLS packager (one per live channel) ----------
class Packager {
  constructor(user) {
    this.user = user;
    this.dir = hlsDir(user);
    this.videoSeq = null; this.audioSeq = null;
    this.stopped = false;
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
    this.spawn();
  }
  spawn() {
    this.needKey = true;
    this.proc = spawn(ffmpegPath, [
      '-hide_banner', '-loglevel', 'error', '-fflags', '+genpts',
      '-f', 'flv', '-i', 'pipe:0',
      '-map', '0:v?', '-map', '0:a?', '-c', 'copy',
      '-f', 'hls', '-hls_time', '2', '-hls_list_size', '6',
      '-hls_flags', 'delete_segments+independent_segments+omit_endlist',
      '-hls_segment_filename', path.join(this.dir, 'seg_%05d.ts'),
      path.join(this.dir, 'index.m3u8'),
    ], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    let err = '';
    this.proc.stderr.on('data', (d) => { err = (err + d).slice(-500); });
    this.proc.stdin.on('error', () => {});
    this.proc.on('exit', () => {
      if (this.stopped) return;
      console.log(`[hls] packager for ${this.user.username} exited (${err.trim().split('\n').pop() || 'no error'}), restarting`);
      setTimeout(() => { if (!this.stopped) this.spawn(); }, 1000);
    });
    this.proc.stdin.write(FLV_HEADER);
    this.started = false;
  }
  write(type, ts, data) {
    if (type === 9) {
      const v = videoInfo(data);
      if (v.seq) { this.videoSeq = data; }
      else if (this.needKey) { if (!v.key) return; this.needKey = false; this.flushHeaders(ts); }
    } else if (type === 8) {
      if (isAacSeq(data)) this.audioSeq = data;
      else if (this.needKey && this.videoSeq) return; // hold audio until first keyframe if there is video
    }
    if (!this.started && type === 9 && !videoInfo(data).seq) this.started = true;
    const s = this.proc.stdin;
    if (s.writable && s.writableLength < 32 * 1024 * 1024) s.write(flvTag(type, ts, data));
  }
  flushHeaders(ts) {
    const s = this.proc.stdin;
    if (this.videoSeq) s.write(flvTag(9, ts, this.videoSeq));
    if (this.audioSeq) s.write(flvTag(8, ts, this.audioSeq));
  }
  stop() {
    this.stopped = true;
    try { this.proc.stdin.end(); } catch {}
    setTimeout(() => { try { this.proc.kill(); } catch {} }, 2000);
    setTimeout(() => fs.rm(this.dir, { recursive: true, force: true }, () => {}), 4000);
  }
}

// ---------- server ----------
const packagers = new Map(); // userId -> Packager
const sessions = new Map();  // userId -> RtmpSession

export function kickPublisher(userId) {
  const s = sessions.get(userId);
  if (s) s.close();
}

export async function startMedia() {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  const rtmp = new RtmpServer({
    authorize(key) {
      const user = key ? q.userByKey.get(key) : null;
      if (!user) return { error: 'Invalid stream key' };
      if (sessions.has(user.id)) return { error: 'This channel is already live from another encoder' };
      return { user };
    },
  });

  rtmp.on('publish', (session) => {
    const user = session.user;
    sessions.set(user.id, session);
    live.start(user, session.id);
    const pkg = new Packager(user);
    packagers.set(user.id, pkg);
    session.on('av', (type, ts, data) => pkg.write(type, ts, data));
    console.log(`[rtmp] ${user.username} went live (${session.ip})`);
    broadcast(user.username, { type: 'live', live: true, title: user.title });
    setTimeout(() => makeThumb(user), 9000);
  });

  rtmp.on('unpublish', (session) => {
    const user = session.user;
    if (sessions.get(user.id) !== session) return;
    sessions.delete(user.id);
    packagers.get(user.id)?.stop();
    packagers.delete(user.id);
    live.stop(user.id);
    console.log(`[rtmp] ${user.username} went offline`);
    broadcast(user.username, { type: 'live', live: false });
  });

  await rtmp.listen(RTMP_PORT);

  setInterval(() => {
    for (const [userId] of live.all()) { const u = q.userById.get(userId); if (u) makeThumb(u); }
  }, 30000).unref();
}
