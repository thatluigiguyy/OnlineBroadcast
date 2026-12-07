// Minimal RTMP *ingest* server (publish only), enough for OBS, FFmpeg, OnlineBroadcast Studio and
// other encoders. Handles handshake, chunk streams, AMF0 commands and forwards
// audio/video messages as FLV-ready payloads. Enhanced RTMP (HEVC/AV1 via OBS 30+)
// passes through untouched because tags are forwarded byte-for-byte.
import net from 'node:net';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

// ---------- AMF0 ----------
function readVal(b, o) {
  const t = b[o++];
  switch (t) {
    case 0: return [b.readDoubleBE(o), o + 8];
    case 1: return [b[o] !== 0, o + 1];
    case 2: { const l = b.readUInt16BE(o); return [b.toString('utf8', o + 2, o + 2 + l), o + 2 + l]; }
    case 3: return readObj(b, o);
    case 5: return [null, o];
    case 6: return [undefined, o];
    case 8: return readObj(b, o + 4);
    case 10: { const n = b.readUInt32BE(o); o += 4; const a = []; for (let i = 0; i < n; i++) { const [v, no] = readVal(b, o); a.push(v); o = no; } return [a, o]; }
    case 11: return [b.readDoubleBE(o), o + 10];
    case 12: { const l = b.readUInt32BE(o); return [b.toString('utf8', o + 4, o + 4 + l), o + 4 + l]; }
    default: throw new Error(`unsupported AMF0 type ${t}`);
  }
}
function readObj(b, o) {
  const obj = {};
  while (o + 3 <= b.length) {
    const l = b.readUInt16BE(o); o += 2;
    if (l === 0 && b[o] === 9) return [obj, o + 1];
    const k = b.toString('utf8', o, o + l); o += l;
    const [v, no] = readVal(b, o); obj[k] = v; o = no;
  }
  return [obj, o];
}
export function amfDecode(buf) {
  const out = []; let o = 0;
  while (o < buf.length) { const [v, n] = readVal(buf, o); out.push(v); o = n; }
  return out;
}
function enc(v) {
  if (v === null || v === undefined) return Buffer.from([5]);
  if (typeof v === 'number') { const b = Buffer.alloc(9); b.writeDoubleBE(v, 1); return b; }
  if (typeof v === 'boolean') return Buffer.from([1, v ? 1 : 0]);
  if (typeof v === 'string') { const s = Buffer.from(v); const h = Buffer.alloc(3); h[0] = 2; h.writeUInt16BE(s.length, 1); return Buffer.concat([h, s]); }
  const parts = [Buffer.from([3])];
  for (const [k, val] of Object.entries(v)) { const kb = Buffer.from(k); const l = Buffer.alloc(2); l.writeUInt16BE(kb.length); parts.push(l, kb, enc(val)); }
  parts.push(Buffer.from([0, 0, 9]));
  return Buffer.concat(parts);
}
export const amfEncode = (...vals) => Buffer.concat(vals.map(enc));

// ---------- session ----------
const MAX_MESSAGE = 16 * 1024 * 1024;
const DEBUG = !!process.env.RTMP_DEBUG;

class RtmpSession extends EventEmitter {
  constructor(socket, server) {
    super();
    this.id = crypto.randomUUID();
    this.socket = socket;
    this.server = server;
    this.ip = socket.remoteAddress;
    this.buf = Buffer.alloc(0);
    this.state = 'c0c1';
    this.inChunk = 128;
    this.outChunk = 128;
    this.cs = new Map();
    this.bytesIn = 0; this.lastAck = 0; this.ackWindow = 0;
    this.app = ''; this.publishing = false; this.user = null;

    socket.setNoDelay(true);
    socket.setTimeout(30000, () => socket.destroy()); // no data for 30s → drop
    socket.on('data', (d) => {
      if (DEBUG) console.log(`[rtmp:debug] ${this.state} +${d.length} bytes`);
      this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
      try { this.parse(); } catch (err) { this.server.log(`[rtmp] protocol error from ${this.ip}: ${err.message}`); socket.destroy(); }
    });
    socket.on('error', (e) => { if (DEBUG) console.log('[rtmp:debug] socket error', e.message); });
    socket.on('close', () => this.end());
  }

  // ---- outgoing ----
  send(csid, type, sid, payload, ts = 0) {
    const h = Buffer.alloc(12);
    h[0] = csid & 0x3f; h.writeUIntBE(Math.min(ts, 0xffffff), 1, 3); h.writeUIntBE(payload.length, 4, 3); h[7] = type; h.writeUInt32LE(sid, 8);
    const parts = [h];
    for (let o = 0; o < payload.length; o += this.outChunk) {
      if (o > 0) parts.push(Buffer.from([0xc0 | (csid & 0x3f)]));
      parts.push(payload.subarray(o, Math.min(o + this.outChunk, payload.length)));
    }
    const out = Buffer.concat(parts);
    if (DEBUG) console.log(`[rtmp:debug] send csid=${csid} type=${type} len=${payload.length}`);
    if (!this.socket.destroyed) this.socket.write(out);
  }
  control(type, value, extra) {
    const b = Buffer.alloc(extra === undefined ? 4 : 5); b.writeUInt32BE(value); if (extra !== undefined) b[4] = extra;
    this.send(2, type, 0, b);
  }
  command(sid, ...vals) { this.send(sid ? 5 : 3, 20, sid, amfEncode(...vals)); }
  status(level, code, description) { this.command(1, 'onStatus', 0, null, { level, code, description }); }

  // ---- incoming ----
  parse() {
    for (;;) {
      if (this.state === 'c0c1') {
        if (this.buf.length < 1537) return;
        const c1 = this.buf.subarray(1, 1537);
        const s1 = Buffer.alloc(1536); crypto.randomFillSync(s1, 8);
        this.socket.write(Buffer.concat([Buffer.from([3]), s1, c1])); // S0 S1 S2(=C1 echo)
        this.buf = this.buf.subarray(1537); this.state = 'c2'; continue;
      }
      if (this.state === 'c2') {
        if (this.buf.length < 1536) return;
        this.buf = this.buf.subarray(1536); this.state = 'chunks'; continue;
      }
      if (!this.readChunk()) return;
    }
  }

  readChunk() {
    const b = this.buf;
    if (b.length < 1) return false;
    const fmt = b[0] >> 6;
    let csid = b[0] & 0x3f, o = 1;
    if (csid === 0) { if (b.length < 2) return false; csid = 64 + b[1]; o = 2; }
    else if (csid === 1) { if (b.length < 3) return false; csid = 64 + b[1] + b[2] * 256; o = 3; }
    const hlen = [11, 7, 3, 0][fmt];
    if (b.length < o + hlen) return false;
    let cs = this.cs.get(csid);
    if (!cs) { cs = { ts: 0, delta: 0, length: 0, type: 0, sid: 0, extTs: false, parts: [], got: 0 }; this.cs.set(csid, cs); }

    let tsField = 0, length = cs.length, type = cs.type, sid = cs.sid;
    if (fmt <= 2) tsField = b.readUIntBE(o, 3);
    if (fmt <= 1) { length = b.readUIntBE(o + 3, 3); type = b[o + 6]; }
    if (fmt === 0) sid = b.readUInt32LE(o + 7);
    o += hlen;
    const hasExt = fmt <= 2 ? tsField === 0xffffff : cs.extTs;
    if (hasExt) { if (b.length < o + 4) return false; if (fmt <= 2) tsField = b.readUInt32BE(o); o += 4; }

    const starting = cs.got === 0;
    const total = starting ? length : cs.length;
    if (total > MAX_MESSAGE) throw new Error('message too large');
    const n = Math.min(total - cs.got, this.inChunk);
    if (b.length < o + n) return false;

    if (starting) {
      cs.length = length; cs.type = type; cs.sid = sid;
      if (fmt === 0) { cs.ts = tsField; cs.delta = 0; }
      else if (fmt === 1 || fmt === 2) { cs.delta = tsField; cs.ts += tsField; }
      else cs.ts += cs.delta;
      if (fmt <= 2) cs.extTs = hasExt;
    }
    cs.parts.push(b.subarray(o, o + n)); cs.got += n; o += n;
    this.buf = b.subarray(o);

    this.bytesIn += o;
    if (this.ackWindow && this.bytesIn - this.lastAck >= this.ackWindow) { this.lastAck = this.bytesIn; this.control(3, this.bytesIn >>> 0); }

    if (cs.got === cs.length) {
      const payload = cs.parts.length === 1 ? cs.parts[0] : Buffer.concat(cs.parts);
      cs.parts = []; cs.got = 0;
      this.onMessage(cs.type, cs.ts >>> 0, payload);
    }
    return true;
  }

  onMessage(type, ts, payload) {
    if (DEBUG && type !== 8 && type !== 9) console.log(`[rtmp:debug] msg type=${type} len=${payload.length}`, type === 20 ? amfDecode(payload).slice(0, 4) : '');
    switch (type) {
      case 1: this.inChunk = payload.readUInt32BE(0) & 0x7fffffff; break;
      case 5: this.ackWindow = payload.readUInt32BE(0); break;
      case 8: case 9: if (this.publishing) this.emit('av', type, ts, payload); break;
      case 18: if (this.publishing) this.emit('data', payload); break;
      case 17: this.onCommand(amfDecode(payload.subarray(1))); break;
      case 20: this.onCommand(amfDecode(payload)); break;
      default: break; // acks, user control, etc.
    }
  }

  onCommand([name, txid, cmdObj, ...args]) {
    switch (name) {
      case 'connect':
        this.app = String((cmdObj && cmdObj.app) || '').replace(/\/+$/, '');
        this.control(5, 5000000);         // window ack size
        this.control(6, 5000000, 2);      // peer bandwidth (dynamic)
        this.control(1, 4096); this.outChunk = 4096; // chunk size
        this.command(0, '_result', txid, { fmsVer: 'FMS/3,0,1,123', capabilities: 31 },
          { level: 'status', code: 'NetConnection.Connect.Success', description: 'Connection succeeded.', objectEncoding: 0 });
        break;
      case 'releaseStream': case 'FCPublish': case '_checkbw':
        this.command(0, '_result', txid, null, undefined);
        break;
      case 'createStream':
        this.command(0, '_result', txid, null, 1);
        break;
      case 'publish': {
        const key = String(args[0] || '').split('?')[0];
        const verdict = this.app === 'live' ? this.server.authorize(key, this) : { error: 'Unknown app' };
        if (verdict.error) {
          this.status('error', 'NetStream.Publish.BadName', verdict.error);
          this.server.log(`[rtmp] rejected publish from ${this.ip}: ${verdict.error}`);
          setTimeout(() => this.socket.destroy(), 300);
          return;
        }
        this.user = verdict.user; this.publishing = true;
        this.status('status', 'NetStream.Publish.Start', 'Start publishing');
        this.server.emit('publish', this);
        break;
      }
      case 'FCUnpublish': case 'deleteStream': case 'closeStream':
        this.end();
        break;
      case 'play':
        this.status('error', 'NetStream.Play.Failed', 'Playback over RTMP is not supported; use HLS');
        setTimeout(() => this.socket.destroy(), 300);
        break;
      default: break;
    }
  }

  end() {
    if (this.publishing) { this.publishing = false; this.server.emit('unpublish', this); }
  }
  close() { this.end(); this.socket.destroy(); }
}

export class RtmpServer extends EventEmitter {
  /** @param {{ authorize:(key:string, session:RtmpSession)=>({user?:any, error?:string}), log?:(m:string)=>void }} opts */
  constructor(opts) {
    super();
    this.authorize = opts.authorize;
    this.log = opts.log || console.log;
    this.server = net.createServer((sock) => new RtmpSession(sock, this));
  }
  // '::' = dual-stack (IPv6 + IPv4) so rtmp://localhost works whichever family it resolves to
  listen(port, host = '::') { return new Promise((res) => this.server.listen({ port, host, ipv6Only: false }, res)); }
}

// ---------- FLV helpers for the packager ----------
export const FLV_HEADER = Buffer.from([0x46, 0x4c, 0x56, 1, 5, 0, 0, 0, 9, 0, 0, 0, 0]);
export function flvTag(type, ts, data) {
  const h = Buffer.alloc(11);
  h[0] = type; h.writeUIntBE(data.length, 1, 3); h.writeUIntBE(ts & 0xffffff, 4, 3); h[7] = (ts >>> 24) & 0xff;
  const p = Buffer.alloc(4); p.writeUInt32BE(11 + data.length);
  return Buffer.concat([h, data, p]);
}
export function videoInfo(d) {
  if (!d.length) return { key: false, seq: false };
  const ex = (d[0] & 0x80) !== 0; // enhanced RTMP
  const frameType = ex ? (d[0] >> 4) & 7 : d[0] >> 4;
  const seq = ex ? (d[0] & 0x0f) === 0 : ((d[0] & 0x0f) === 7 || (d[0] & 0x0f) === 12) && d[1] === 0;
  return { key: frameType === 1, seq };
}
export const isAacSeq = (d) => d.length > 1 && d[0] >> 4 === 10 && d[1] === 0;
