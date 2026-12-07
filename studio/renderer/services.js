/* OnlineBroadcast Studio - shared live services used by elements:
 *  - Twitch chat reader (anonymous IRC over WebSocket, read-only, no login needed)
 *  - OnlineBroadcast link: connection to your own OnlineBroadcast server for chat, follow alerts and channel stats
 *  - Alert chime (mixed into the stream audio)
 */
(function () {
  const Studio = (window.Studio = {
    editing: true,   // true = draw editor-only placeholders
    liveSince: 0,
    hubInfo: null,  // { followers, viewers, live }
    audioOut: null,  // set by app: AudioNode that feeds the stream mix
    audioCtx: null,
  });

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
        else if (m.type === 'follow') { this.emit('follow', { user: m.user }); if (Studio.hubInfo) Studio.hubInfo.followers++; }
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
})();
