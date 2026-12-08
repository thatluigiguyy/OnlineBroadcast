/* OnlineBroadcast Studio - shared live services used by elements:
 *  - Twitch chat reader (anonymous IRC over WebSocket, read-only, no login needed)
 *  - OnlineBroadcast link: connection to your own OnlineBroadcast server for chat, follow alerts and channel stats
 *  - Alert chime (mixed into the stream audio)
 */
(function () {
  const Studio = (window.Studio = {
    editing: true,   // true = draw editor-only placeholders
    noMedia: new URLSearchParams(location.search).has('nomedia'), // test mode: never open mic/camera
    liveSince: 0,
    hubInfo: null,  // { followers, viewers, live }
    audioOut: null,  // set by app: AudioNode that feeds the stream mix
    audioCtx: null,
  });

  // ---------- alert events from every connected platform ----------
  // ev = { id, kind, platform, user, amount, currency, display, count, months, message }
  const evListeners = new Set();
  Studio.events = {
    on(fn) { evListeners.add(fn); return () => evListeners.delete(fn); },
    recent: [], // last 100 events since Studio opened, newest first (used by event list / top supporter elements)
    emit(ev) {
      if (!ev.test) { this.recent.unshift({ ...ev, at: Date.now() }); if (this.recent.length > 100) this.recent.pop(); }
      evListeners.forEach((f) => { try { f(ev); } catch (e) { console.error(e); } });
    },
  };

  // ---------- goal money totals (fundraiser pages, PayPal, custom server/URL) ----------
  Studio.funds = {}; // id -> { source, total, currency, target, label }
  /** source: 'pages' | 'paypal' | 'custom' | 'all' -> { total, currency, target } */
  Studio.fundTotal = (source) => {
    let total = 0, currency = 'USD', target, found = false, approx = false;
    const hits = [];
    for (const f of Object.values(Studio.funds)) {
      if (source !== 'all' && f.source !== source) continue;
      total += f.total || 0; currency = f.currency || currency; found = true; hits.push(f);
      if (f.approx) approx = true;
      if (f.target && !target) target = f.target;
    }
    // A single source that only reports a percentage (Ko-fi) passes it through as-is.
    const percent = hits.length === 1 && hits[0].percent != null ? hits[0].percent : null;
    return { total: +total.toFixed(2), currency, target, found, approx, percent };
  };

  // ---------- Twitch chat ----------
  const twitch = {}; // channel -> { ws, listeners:Set }
  Studio.twitchChat = function (channel, fn) {
    let entry = twitch[channel];
    if (!entry) {
      entry = twitch[channel] = { listeners: new Set(), ws: null, closed: false };
      const connect = () => {
        const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
        entry.ws = ws;
        ws.onopen = () => {
          ws.send('CAP REQ :twitch.tv/tags');
          ws.send('PASS SCHMOOPIIE');
          ws.send('NICK justinfan' + Math.floor(10000 + Math.random() * 80000));
          ws.send('JOIN #' + channel);
        };
        ws.onmessage = (ev) => {
          for (const raw of String(ev.data).split('\r\n')) {
            if (!raw) continue;
            if (raw.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
            const m = raw.match(/^(?:@([^ ]*) )?:([^!]+)![^ ]* PRIVMSG #[^ ]+ :(.*)$/);
            if (!m) continue;
            const tags = Object.fromEntries((m[1] || '').split(';').map((t) => t.split('=')));
            const msg = { name: tags['display-name'] || m[2], color: tags.color || null, text: m[3] };
            entry.listeners.forEach((l) => l(msg));
          }
        };
        ws.onclose = () => { if (!entry.closed) setTimeout(connect, 3000); };
      };
      connect();
    }
    entry.listeners.add(fn);
    return () => {
      entry.listeners.delete(fn);
      if (!entry.listeners.size) { entry.closed = true; try { entry.ws.close(); } catch {} delete twitch[channel]; }
    };
  };

  // ---------- OnlineBroadcast link ----------
  const hubLink = {
    listeners: { chat: new Set(), follow: new Set(), status: new Set() },
    ws: null, server: '', channel: '', status: 'off', timer: null, infoTimer: null,
    on(evt, fn) { this.listeners[evt].add(fn); return () => this.listeners[evt].delete(fn); },
    emit(evt, data) { this.listeners[evt].forEach((f) => { try { f(data); } catch (e) { console.error(e); } }); },
    setStatus(s) { this.status = s; this.emit('status', s); },
    configure(server, channel) {
      server = (server || '').replace(/\/+$/, '');
      channel = (channel || '').trim().toLowerCase();
      if (server === this.server && channel === this.channel) return;
      this.server = server; this.channel = channel;
      this.disconnect();
      if (server && channel) this.connect();
    },
    disconnect() {
      clearTimeout(this.timer); clearInterval(this.infoTimer);
      if (this.ws) { this.ws.onclose = null; try { this.ws.close(); } catch {} this.ws = null; }
      Studio.hubInfo = null;
      this.setStatus('off');
    },
    connect() {
      const wsUrl = this.server.replace(/^http/, 'ws') + '/ws';
      let ws;
      try { ws = new WebSocket(wsUrl); } catch { this.setStatus('error'); return; }
      this.ws = ws;
      this.setStatus('connecting');
      ws.onopen = () => { ws.send(JSON.stringify({ type: 'join', channel: this.channel, role: 'studio' })); this.setStatus('connected'); };
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.type === 'chat') this.emit('chat', { name: m.user, color: m.color, text: m.text });
        else if (m.type === 'follow') {
          this.emit('follow', { user: m.user }); if (Studio.hubInfo) Studio.hubInfo.followers++;
          Studio.events.emit({ id: 'ob:' + Date.now() + m.user, kind: 'follow', platform: 'onlinebroadcast', user: m.user, amount: 0, count: 0, months: 0, message: '' });
        }
        else if (m.type === 'viewers' && Studio.hubInfo) Studio.hubInfo.viewers = m.count;
      };
      ws.onclose = () => { this.ws = null; this.setStatus('error'); this.timer = setTimeout(() => this.connect(), 4000); };
      const poll = async () => {
        try {
          const r = await fetch(`${this.server}/api/channels/${encodeURIComponent(this.channel)}`);
          if (r.ok) { const c = await r.json(); Studio.hubInfo = { followers: c.followers, viewers: c.viewers, live: c.live }; }
        } catch {}
      };
      clearInterval(this.infoTimer);
      poll(); this.infoTimer = setInterval(poll, 15000);
    },
  };
  Studio.hubLink = hubLink;

  // ---------- alert chime ----------
  Studio.playChime = function () {
    const ctx = Studio.audioCtx; if (!ctx) return;
    const out = ctx.createGain(); out.gain.value = 0.25;
    out.connect(ctx.destination);           // you hear it
    if (Studio.audioOut) out.connect(Studio.audioOut); // viewers hear it
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.8, t + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.6);
      o.connect(g).connect(out); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.7);
    });
  };

  // ---------- custom sounds (alerts etc.), mixed into the stream ----------
  const soundCache = new Map(); // dataUrl -> Promise<AudioBuffer>
  function decodeDataUrl(dataUrl) {
    if (!soundCache.has(dataUrl)) {
      const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      soundCache.set(dataUrl, Studio.audioCtx.decodeAudioData(bytes.buffer));
    }
    return soundCache.get(dataUrl);
  }
  /** Plays a data-URL sound for you and your viewers. volume 0..100 */
  Studio.playSound = async function (dataUrl, volume = 80) {
    const ctx = Studio.audioCtx; if (!ctx || !dataUrl) return;
    try {
      const buf = await decodeDataUrl(dataUrl);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const g = ctx.createGain(); g.gain.value = Math.max(0, volume) / 100;
      src.connect(g); g.connect(ctx.destination); if (Studio.audioOut) g.connect(Studio.audioOut);
      src.start();
    } catch (e) { console.warn('sound failed', e); }
  };

  // ---------- one chat feed, shared by any element that reacts to chat ----------
  const DEMO = [['nightowl', '#fdba74', 'lets gooo'], ['pixelqueen', '#7dd3fc', 'first time here, love the overlay'], ['bobbytables', '#bef264', '1'],
    ['mod_mira', '#fcd34d', 'remember to follow!'], ['zeal', '#f9a8d4', '2'], ['kappa_kid', '#a5b4fc', 'HYPE'], ['lunar', '#99f6e4', '1'], ['grumpy', '#fda4af', 'gg']];
  /** source: 'twitch' | 'hub' | 'demo'. Returns an unsubscribe function. msg = { name, color, text } */
  Studio.subscribeChat = function (source, channel, fn) {
    if (source === 'twitch' && channel) return Studio.twitchChat(String(channel).toLowerCase().replace(/^#/, ''), fn);
    if (source === 'hub') return Studio.hubLink.on('chat', fn);
    if (source === 'demo') {
      let i = Math.floor(Math.random() * DEMO.length);
      const t = setInterval(() => { const d = DEMO[i++ % DEMO.length]; fn({ name: d[0], color: d[1], text: d[2] }); }, 1700);
      return () => clearInterval(t);
    }
    return () => {};
  };

  // ---------- browser-source frames from the main process ----------
  const browserSinks = new Map(); // id -> (frame) => void
  Studio.onBrowserFrame = (id, fn) => { browserSinks.set(id, fn); return () => browserSinks.delete(id); };
  if (window.studioApi) {
    window.studioApi.on('integration:event', (ev) => Studio.events.emit(ev));
    window.studioApi.on('integration:fund', (fd) => { Studio.funds[fd.id] = fd; });
    window.studioApi.on('integration:fund-reset', () => { Studio.funds = {}; });
    window.studioApi.integrationsFunds().then((all) => { Object.assign(Studio.funds, all || {}); }).catch(() => {});
    window.studioApi.on('browser:frame', (f) => { const fn = browserSinks.get(f.id); if (fn) fn(f); });
    window.studioApi.on('browser:error', (f) => { const fn = browserSinks.get(f.id); if (fn) fn({ error: f.error }); });
  }
})();
