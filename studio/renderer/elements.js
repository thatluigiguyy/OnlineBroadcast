/* OnlineBroadcast Studio - element types.
 * Each type defines:
 *   label, icon, size [w,h], defaults (props)
 *   fields: property-panel inputs
 *   mountKey(el): string; when it changes the element is re-mounted (new camera, new channel...)
 *   mount(el, rt) / unmount(rt): acquire & release resources (media streams, sockets)
 *   draw(ctx, el, rt, now): paint into a box at (0,0,el.w,el.h)
 */
(function () {
  const FONTS = ['Segoe UI Variable Display', 'Inter', 'Segoe UI', 'Arial', 'Impact', 'Georgia', 'Courier New', 'Trebuchet MS', 'Verdana', 'Comic Sans MS', 'Bahnschrift', 'Consolas'];
  const FIT = [['cover', 'Fill (crop)'], ['contain', 'Fit'], ['stretch', 'Stretch']];

  // ---------- helpers ----------
  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawFit(ctx, src, sw, sh, w, h, fit, mirror) {
    if (!sw || !sh) return;
    let dx = 0, dy = 0, dw = w, dh = h, sx = 0, sy = 0, cw = sw, ch = sh;
    if (fit === 'contain') {
      const s = Math.min(w / sw, h / sh); dw = sw * s; dh = sh * s; dx = (w - dw) / 2; dy = (h - dh) / 2;
    } else if (fit === 'cover') {
      const s = Math.max(w / sw, h / sh); cw = w / s; ch = h / s; sx = (sw - cw) / 2; sy = (sh - ch) / 2;
    }
    if (mirror) { ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); dx = w - dx - dw; }
    ctx.drawImage(src, sx, sy, cw, ch, dx, dy, dw, dh);
    if (mirror) ctx.restore();
  }

  function font(p, size) {
    return `${p.italic ? 'italic ' : ''}${p.bold ? '700 ' : '400 '}${size || p.size}px "${p.font}", sans-serif`;
  }

  function wrap(ctx, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      const words = para.split(' ');
      let line = '';
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; }
        else line = test;
      }
      out.push(line);
    }
    return out;
  }

  function fmtDur(ms) {
    ms = Math.max(0, ms);
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
  }

  function vars(text) {
    const now = new Date();
    const S = window.Studio || {};
    return String(text)
      .replace(/\{time\}/g, now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
      .replace(/\{date\}/g, now.toLocaleDateString())
      .replace(/\{uptime\}/g, S.liveSince ? fmtDur(Date.now() - S.liveSince) : '00:00')
      .replace(/\{followers\}/g, S.hubInfo ? String(S.hubInfo.followers) : '0')
      .replace(/\{viewers\}/g, S.hubInfo ? String(S.hubInfo.viewers) : '0');
  }

  function styledText(ctx, p, lines, w, h, lineH) {
    ctx.font = font(p);
    ctx.textBaseline = 'top';
    ctx.textAlign = p.align || 'left';
    const tx = p.align === 'center' ? w / 2 : p.align === 'right' ? w - (p.padding || 0) : (p.padding || 0);
    const totalH = lines.length * lineH;
    let ty = p.valign === 'middle' ? (h - totalH) / 2 : p.valign === 'bottom' ? h - totalH - (p.padding || 0) : (p.padding || 0);
    if (p.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = p.size * 0.25; ctx.shadowOffsetY = p.size * 0.06; }
    for (const line of lines) {
      if (p.strokeWidth > 0) { ctx.lineWidth = p.strokeWidth * 2; ctx.strokeStyle = p.strokeColor; ctx.lineJoin = 'round'; ctx.strokeText(line, tx, ty); }
      ctx.fillStyle = p.color;
      ctx.fillText(line, tx, ty);
      ty += lineH;
    }
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  }

  function bgBox(ctx, p, w, h) {
    if (p.bgOpacity > 0) {
      ctx.save();
      ctx.globalAlpha *= p.bgOpacity / 100;
      ctx.fillStyle = p.bgColor;
      rr(ctx, 0, 0, w, h, p.radius || 0);
      ctx.fill();
      ctx.restore();
    }
  }

  const textFields = [
    { key: 'font', label: 'Font', type: 'select', options: FONTS },
    { key: 'size', label: 'Size', type: 'number', min: 8, max: 400 },
    { key: 'color', label: 'Color', type: 'color' },
    { key: 'bold', label: 'Bold', type: 'checkbox' },
    { key: 'italic', label: 'Italic', type: 'checkbox' },
    { key: 'align', label: 'Align', type: 'select', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] },
    { key: 'valign', label: 'Vertical', type: 'select', options: [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']] },
    { key: 'strokeWidth', label: 'Outline', type: 'range', min: 0, max: 20 },
    { key: 'strokeColor', label: 'Outline color', type: 'color' },
    { key: 'shadow', label: 'Shadow', type: 'checkbox' },
    { key: 'bgColor', label: 'Background', type: 'color' },
    { key: 'bgOpacity', label: 'Bg opacity', type: 'range', min: 0, max: 100 },
    { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 100 },
    { key: 'padding', label: 'Padding', type: 'range', min: 0, max: 100 },
  ];
  const textDefaults = { font: 'Segoe UI Variable Display', size: 64, color: '#ffffff', bold: true, italic: false, align: 'left', valign: 'top', strokeWidth: 0, strokeColor: '#000000', shadow: true, bgColor: '#000000', bgOpacity: 0, radius: 12, padding: 16 };

  // ---------- chroma key ----------
  function chroma(rt, video, p) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) return null;
    const scale = Math.min(1, 640 / vw);
    const w = Math.round(vw * scale), h = Math.round(vh * scale);
    if (!rt.keyCanvas) { rt.keyCanvas = document.createElement('canvas'); rt.keyCtx = rt.keyCanvas.getContext('2d', { willReadFrequently: true }); }
    const c = rt.keyCanvas, k = rt.keyCtx;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    k.drawImage(video, 0, 0, w, h);
    const img = k.getImageData(0, 0, w, h), d = img.data;
    const thr = 100 - p.keyStrength; // lower = more aggressive
    const soft = 30;
    const green = p.keyColor !== 'blue';
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const diff = green ? g - Math.max(r, b) : b - Math.max(r, g);
      if (diff > thr) {
        const a = Math.max(0, 1 - (diff - thr) / soft);
        d[i + 3] = a * 255;
        // despill
        if (green) d[i + 1] = Math.max(r, b); else d[i + 2] = Math.max(r, g);
      }
    }
    k.putImageData(img, 0, 0);
    return c;
  }

  // ---------- types ----------
  const TYPES = {
    display: {
      label: 'Screen / Window', size: [1920, 1080], cat: 'Sources',
      defaults: { sourceId: '', sourceName: '', fit: 'contain', radius: 0, captureCursor: true },
      fields: [
        { key: 'sourceId', label: 'Source', type: 'source' },
        { key: 'fit', label: 'Fit', type: 'select', options: FIT },
        { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 200 },
      ],
      mountKey: (el) => el.props.sourceId,
      async mount(el, rt) {
        if (!el.props.sourceId) return;
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: el.props.sourceId, maxWidth: 3840, maxHeight: 2160, maxFrameRate: 60 } },
        });
        rt.stream = stream;
        rt.video = Object.assign(document.createElement('video'), { srcObject: stream, muted: true, playsInline: true });
        await rt.video.play().catch(() => {});
      },
      draw(ctx, el, rt) {
        const p = el.props;
        if (!rt.video || !rt.video.videoWidth) return placeholder(ctx, el, p.sourceId ? 'Connecting…' : 'Pick a screen or window →');
        ctx.save();
        if (p.radius) { rr(ctx, 0, 0, el.w, el.h, p.radius); ctx.clip(); }
        drawFit(ctx, rt.video, rt.video.videoWidth, rt.video.videoHeight, el.w, el.h, p.fit);
        ctx.restore();
      },
    },

    camera: {
      label: 'Webcam', size: [640, 360], cat: 'Sources',
      defaults: { deviceId: '', fit: 'cover', mirror: false, radius: 24, borderWidth: 4, borderColor: '#e5e5ea', circle: false, chromaKey: false, keyColor: 'green', keyStrength: 60, resolution: '1280x720' },
      fields: [
        { key: 'deviceId', label: 'Camera', type: 'camera' },
        { key: 'resolution', label: 'Resolution', type: 'select', options: ['640x360', '1280x720', '1920x1080'] },
        { key: 'fit', label: 'Fit', type: 'select', options: FIT },
        { key: 'mirror', label: 'Mirror', type: 'checkbox' },
        { key: 'circle', label: 'Circle crop', type: 'checkbox' },
        { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 300 },
        { key: 'borderWidth', label: 'Border', type: 'range', min: 0, max: 30 },
        { key: 'borderColor', label: 'Border color', type: 'color' },
        { key: 'chromaKey', label: 'Green screen', type: 'checkbox' },
        { key: 'keyColor', label: 'Key color', type: 'select', options: [['green', 'Green'], ['blue', 'Blue']] },
        { key: 'keyStrength', label: 'Key strength', type: 'range', min: 0, max: 95 },
      ],
      mountKey: (el) => el.props.deviceId + '|' + el.props.resolution,
      async mount(el, rt) {
        if (window.Studio.noMedia) { rt.error = 'Camera off (test mode)'; return; }
        const [w, h] = el.props.resolution.split('x').map(Number);
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { deviceId: el.props.deviceId ? { exact: el.props.deviceId } : undefined, width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } },
        });
        rt.stream = stream;
        rt.video = Object.assign(document.createElement('video'), { srcObject: stream, muted: true, playsInline: true });
        await rt.video.play().catch(() => {});
      },
      draw(ctx, el, rt) {
        const p = el.props;
        if (!rt.video || !rt.video.videoWidth) return placeholder(ctx, el, rt.error || 'Starting camera…');
        const src = p.chromaKey ? chroma(rt, rt.video, p) : rt.video;
        if (!src) return;
        const sw = p.chromaKey ? src.width : rt.video.videoWidth, sh = p.chromaKey ? src.height : rt.video.videoHeight;
        ctx.save();
        const shape = () => {
          if (p.circle) { ctx.beginPath(); ctx.ellipse(el.w / 2, el.h / 2, el.w / 2, el.h / 2, 0, 0, Math.PI * 2); }
          else rr(ctx, 0, 0, el.w, el.h, p.radius);
        };
        shape(); ctx.clip();
        drawFit(ctx, src, sw, sh, el.w, el.h, p.fit, p.mirror);
        ctx.restore();
        if (p.borderWidth > 0 && !p.chromaKey) {
          ctx.save(); shape(); ctx.lineWidth = p.borderWidth * 2; ctx.strokeStyle = p.borderColor; ctx.clip(); ctx.stroke(); ctx.restore();
        }
      },
    },

    image: {
      label: 'Image / GIF', size: [400, 400], cat: 'Sources',
      defaults: { src: '', fit: 'contain', radius: 0 },
      fields: [
        { key: 'src', label: 'Image', type: 'image' },
        { key: 'fit', label: 'Fit', type: 'select', options: FIT },
        { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 300 },
      ],
      mountKey: (el) => el.props.src.slice(0, 200) + el.props.src.length,
      async mount(el, rt) {
        if (!el.props.src) return;
        const img = new Image();
        img.src = el.props.src;
        await img.decode().catch(() => {});
        rt.img = img;
        if (el.props.src.startsWith('data:image/gif')) {
          // animated GIFs only animate when attached to the DOM
          img.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px';
          document.body.appendChild(img);
          rt.cleanup = () => img.remove();
        }
      },
      draw(ctx, el, rt) {
        const p = el.props;
        if (!rt.img || !rt.img.naturalWidth) return placeholder(ctx, el, 'Choose an image →');
        ctx.save();
        if (p.radius) { rr(ctx, 0, 0, el.w, el.h, p.radius); ctx.clip(); }
        drawFit(ctx, rt.img, rt.img.naturalWidth, rt.img.naturalHeight, el.w, el.h, p.fit);
        ctx.restore();
      },
    },

    text: {
      label: 'Text', size: [800, 120], cat: 'Overlays',
      defaults: { ...textDefaults, text: 'Hello, stream' },
      fields: [{ key: 'text', label: 'Text', type: 'textarea', hint: 'Variables: {time} {date} {uptime} {followers} {viewers}' }, ...textFields],
      draw(ctx, el) {
        const p = el.props;
        bgBox(ctx, p, el.w, el.h);
        ctx.font = font(p);
        const lines = wrap(ctx, vars(p.text), el.w - p.padding * 2);
        styledText(ctx, p, lines, el.w, el.h, p.size * 1.2);
      },
    },

    timer: {
      label: 'Clock / Timer', size: [420, 120], cat: 'Overlays',
      defaults: { ...textDefaults, mode: 'countdown', minutes: 5, label: 'Starting in ', doneText: 'Starting now!', align: 'center', valign: 'middle', bgOpacity: 60, startedAt: 0, startOnLive: true, endScene: '', unmuteMic: true },
      fields: [
        { key: 'mode', label: 'Mode', type: 'select', options: [['clock', 'Clock'], ['countdown', 'Countdown'], ['stopwatch', 'Stopwatch'], ['uptime', 'Stream uptime']] },
        { key: 'minutes', label: 'Countdown (min)', type: 'number', min: 0, max: 1440, step: 0.5 },
        { key: 'label', label: 'Prefix', type: 'text' },
        { key: 'doneText', label: 'When finished', type: 'text' },
        { key: 'startOnLive', label: 'Start countdown when I go live', type: 'checkbox' },
        { key: 'endScene', label: 'When countdown ends, switch to', type: 'scene' },
        { key: 'unmuteMic', label: 'When countdown ends, unmute mic', type: 'checkbox' },
        { key: 'restart', label: 'Restart timer', type: 'button', action: (el, rt) => { el.props.startedAt = Date.now(); rt.fired = null; } },
        ...textFields,
      ],
      draw(ctx, el, rt) {
        const p = el.props;
        const now = Date.now();
        const liveSince = window.Studio.liveSince;
        if (!p.startedAt) p.startedAt = now;
        let s;
        if (p.mode === 'clock') s = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        else if (p.mode === 'stopwatch') s = fmtDur(now - p.startedAt);
        else if (p.mode === 'uptime') s = liveSince ? fmtDur(now - liveSince) : 'Offline';
        else if (p.startOnLive && !liveSince) s = fmtDur(p.minutes * 60000); // waiting for Go Live
        else {
          const start = p.startOnLive ? liveSince : p.startedAt;
          const left = p.minutes * 60000 - (now - start);
          s = left > 0 ? fmtDur(left + 999) : null;
          // fire end actions once per countdown run, only right as it finishes (not for long-expired timers)
          if (left <= 0 && left > -3000 && rt.fired !== start) {
            rt.fired = start;
            window.Studio.timerFinished && window.Studio.timerFinished(el);
          }
        }
        bgBox(ctx, p, el.w, el.h);
        styledText(ctx, p, [s === null ? p.doneText : (p.label || '') + s], el.w, el.h, p.size * 1.2);
      },
    },

    chat: {
      label: 'Chat box', size: [520, 640], cat: 'Interactive',
      defaults: { source: 'twitch', channel: '', size: 26, font: 'Segoe UI', color: '#ffffff', bgColor: '#000000', bgOpacity: 35, radius: 16, maxMessages: 30, fadeAfter: 0, bubble: true },
      fields: [
        { key: 'source', label: 'Chat from', type: 'select', options: [['twitch', 'Twitch'], ['hub', 'OnlineBroadcast (your site)'], ['demo', 'Demo messages']] },
        { key: 'channel', label: 'Channel', type: 'text', hint: 'Twitch: channel name. OnlineBroadcast: uses your OnlineBroadcast account from Settings.' },
        { key: 'size', label: 'Text size', type: 'number', min: 10, max: 80 },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
        { key: 'color', label: 'Text color', type: 'color' },
        { key: 'bubble', label: 'Message bubbles', type: 'checkbox' },
        { key: 'bgColor', label: 'Background', type: 'color' },
        { key: 'bgOpacity', label: 'Bg opacity', type: 'range', min: 0, max: 100 },
        { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 60 },
        { key: 'fadeAfter', label: 'Hide after (s, 0=never)', type: 'number', min: 0, max: 600 },
      ],
      mountKey: (el) => el.props.source + '|' + el.props.channel,
      mount(el, rt) {
        rt.msgs = [];
        const push = (m) => { rt.msgs.push({ ...m, ts: performance.now() }); if (rt.msgs.length > 60) rt.msgs.shift(); };
        const p = el.props;
        if (p.source === 'twitch' && p.channel) rt.cleanup = window.Studio.twitchChat(p.channel.toLowerCase().replace(/^#/, ''), push);
        else if (p.source === 'hub') rt.cleanup = window.Studio.hubLink.on('chat', push);
        else if (p.source === 'demo') {
          const demo = [['nightowl', '#fdba74', 'lets gooo'], ['pixelqueen', '#7dd3fc', 'first time here, love the overlay'], ['bobbytables', '#bef264', 'what game is next?'], ['mod_mira', '#fcd34d', 'remember to follow!'], ['zeal', '#f9a8d4', 'gg']];
          let i = 0;
          const t = setInterval(() => { const d = demo[i++ % demo.length]; push({ name: d[0], color: d[1], text: d[2] }); }, 1800);
          rt.cleanup = () => clearInterval(t);
        }
      },
      draw(ctx, el, rt, now) {
        const p = el.props;
        bgBox(ctx, p, el.w, el.h);
        const pad = 14, size = p.size, lineH = size * 1.3;
        ctx.save();
        rr(ctx, 0, 0, el.w, el.h, p.radius); ctx.clip();
        ctx.textBaseline = 'top';
        let y = el.h - pad;
        const perf = performance.now();
        const msgs = (rt.msgs || []).slice().reverse();
        if (!msgs.length) {
          ctx.font = `400 ${size * 0.8}px "${p.font}"`; ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.fillText(p.source === 'twitch' && !p.channel ? 'Set a Twitch channel →' : 'Waiting for chat…', pad, el.h - pad - size);
        }
        for (const m of msgs) {
          if (y < 0) break;
          const age = (perf - m.ts) / 1000;
          let alpha = Math.min(1, age * 4);
          if (p.fadeAfter > 0 && age > p.fadeAfter) alpha *= Math.max(0, 1 - (age - p.fadeAfter));
          if (alpha <= 0) continue;
          ctx.font = `700 ${size}px "${p.font}"`;
          const nameW = ctx.measureText(m.name + ': ').width;
          ctx.font = `400 ${size}px "${p.font}"`;
          // wrap so the first line starts after the name, following lines use the full width
          const maxW = el.w - pad * 2 - (p.bubble ? 16 : 0);
          const lines = [];
          let line = '', limit = maxW - nameW;
          for (const word of String(m.text).split(' ')) {
            const test = line ? line + ' ' + word : word;
            if (ctx.measureText(test).width > limit && line) { lines.push(line); line = word; limit = maxW; }
            else line = test;
          }
          lines.push(line);
          const blockH = lines.length * lineH + (p.bubble ? 14 : 4);
          y -= blockH + (p.bubble ? 6 : 0);
          ctx.globalAlpha = alpha;
          if (p.bubble) { ctx.fillStyle = 'rgba(0,0,0,0.38)'; rr(ctx, pad - 4, y, el.w - pad * 2 + 8, blockH, 10); ctx.fill(); }
          const ox = pad + (p.bubble ? 6 : 0), oy = y + (p.bubble ? 7 : 0);
          ctx.font = `700 ${size}px "${p.font}"`; ctx.fillStyle = m.color || '#bf94ff';
          ctx.fillText(m.name + ':', ox, oy);
          ctx.font = `400 ${size}px "${p.font}"`; ctx.fillStyle = p.color;
          lines.forEach((l, i) => ctx.fillText(l, i === 0 ? ox + nameW : ox, oy + i * lineH));
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      },
    },

    alerts: {
      label: 'Alerts', size: [900, 240], cat: 'Interactive',
      defaults: {
        followText: '{user} just followed!', subText: 'Welcome to the community', duration: 6, accent: '#e5e5ea', textColor: '#ffffff', font: 'Segoe UI Variable Display', sound: true, style: 'slide',
        media: '', mediaName: '', mediaLayout: 'left', customSound: '', soundName: '', soundVolume: 80, showCard: true, showBadge: true,
        onFollow: true, onSub: true, onGift: true, onBits: true, onRaid: true, onDonation: true, onMember: true, onSuperchat: true, onSubscriber: true,
        tplSub: '{user} subscribed!', tplResub: '{user} subscribed for {months} months!', tplGift: '{user} gifted {count} subs!', tplBits: '{user} cheered {amount} bits!',
        tplRaid: '{user} is raiding with {count} viewers!', tplDonation: '{user} donated {amount}!', tplMember: '{user} became a member!',
        tplSuperchat: '{user} sent a Super Chat: {amount}', tplSubscriber: 'New YouTube subscriber!', minBits: 1, minDonation: 0,
      },
      fields: [
        { key: 'followText', label: 'Follow message', type: 'text', hint: 'Variables: {user} {amount} {months} {count} {platform}. Connect platforms in Settings → Alert connections.' },
        { key: 'onFollow', label: 'Follows (Twitch, OnlineBroadcast)', type: 'checkbox' },
        { key: 'tplSub', label: 'New sub message', type: 'text' },
        { key: 'tplResub', label: 'Resub message', type: 'text' },
        { key: 'onSub', label: 'Subs & resubs (Twitch)', type: 'checkbox' },
        { key: 'tplGift', label: 'Gift subs / memberships message', type: 'text' },
        { key: 'onGift', label: 'Gifted subs & memberships', type: 'checkbox' },
        { key: 'tplBits', label: 'Bits message', type: 'text' },
        { key: 'onBits', label: 'Bits (Twitch)', type: 'checkbox' },
        { key: 'minBits', label: 'Minimum bits', type: 'number', min: 1, max: 100000 },
        { key: 'tplRaid', label: 'Raid message', type: 'text' },
        { key: 'onRaid', label: 'Raids (Twitch)', type: 'checkbox' },
        { key: 'tplDonation', label: 'Donation message', type: 'text' },
        { key: 'onDonation', label: 'Donations (Streamlabs, StreamElements)', type: 'checkbox' },
        { key: 'minDonation', label: 'Minimum donation', type: 'number', min: 0, max: 100000, step: 0.5 },
        { key: 'tplMember', label: 'Member message', type: 'text' },
        { key: 'onMember', label: 'Members (YouTube)', type: 'checkbox' },
        { key: 'tplSuperchat', label: 'Super Chat message', type: 'text' },
        { key: 'onSuperchat', label: 'Super Chats (YouTube)', type: 'checkbox' },
        { key: 'tplSubscriber', label: 'YouTube subscriber message', type: 'text', hint: "YouTube doesn't share who subscribed, only that the count went up." },
        { key: 'onSubscriber', label: 'Subscribers (YouTube)', type: 'checkbox' },
        { key: 'subText', label: 'Sub-line (when there is no message)', type: 'text' },
        { key: 'showBadge', label: 'Show platform badge', type: 'checkbox' },
        { key: 'media', label: 'Alert GIF / image', type: 'file', kind: 'image', nameKey: 'mediaName', hint: 'Animated GIFs play on stream.' },
        { key: 'mediaLayout', label: 'GIF position', type: 'select', options: [['left', 'Left of text'], ['top', 'Above text'], ['background', 'Behind text'], ['only', 'GIF only (no card)']] },
        { key: 'sound', label: 'Play sound (on stream)', type: 'checkbox' },
        { key: 'customSound', label: 'Custom sound', type: 'file', kind: 'audio', nameKey: 'soundName', hint: 'MP3, WAV, OGG or M4A. Empty = built-in chime.' },
        { key: 'soundVolume', label: 'Sound volume', type: 'range', min: 0, max: 150 },
        { key: 'duration', label: 'Duration (s)', type: 'number', min: 1, max: 30 },
        { key: 'style', label: 'Animation', type: 'select', options: [['slide', 'Slide'], ['pop', 'Pop'], ['fade', 'Fade']] },
        { key: 'showCard', label: 'Glass card behind text', type: 'checkbox' },
        { key: 'accent', label: 'Accent', type: 'color' },
        { key: 'textColor', label: 'Text color', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
        { key: 'test', label: 'Send test alert (cycles through types)', type: 'button', action: (el, rt) => {
          const tests = [
            { kind: 'follow', platform: 'twitch', user: 'TestViewer' },
            { kind: 'sub', platform: 'twitch', user: 'TestViewer', months: 1 },
            { kind: 'resub', platform: 'twitch', user: 'TestViewer', months: 7, message: 'Love the streams!' },
            { kind: 'giftsub', platform: 'twitch', user: 'TestViewer', count: 5 },
            { kind: 'bits', platform: 'twitch', user: 'TestViewer', amount: 500, display: '500 bits', message: 'Here are some bits' },
            { kind: 'raid', platform: 'twitch', user: 'TestViewer', count: 42 },
            { kind: 'donation', platform: 'streamlabs', user: 'TestViewer', amount: 5, currency: 'USD', display: '$5.00', message: 'For the server PC!' },
            { kind: 'member', platform: 'youtube', user: 'TestViewer' },
            { kind: 'superchat', platform: 'youtube', user: 'TestViewer', amount: 10, currency: 'USD', display: '$10.00', message: 'Great stream' },
            { kind: 'subscriber', platform: 'youtube', user: 'New subscriber' },
          ];
          rt.testIdx = ((rt.testIdx ?? -1) + 1) % tests.length;
          rt.enqueue && rt.enqueue({ amount: 0, count: 0, months: 0, message: '', ...tests[rt.testIdx] }, true);
        } },
      ],
      mountKey: (el) => 'alerts:' + (el.props.media || '').length,
      async mount(el, rt) {
        rt.queue = [];
        rt.current = null;
        const p = el.props;
        const allowed = (e) => {
          switch (e.kind) {
            case 'follow': return p.onFollow !== false;
            case 'sub': case 'resub': return p.onSub !== false;
            case 'giftsub': return p.onGift !== false;
            case 'bits': return p.onBits !== false && (e.amount || 0) >= (+p.minBits || 1);
            case 'raid': return p.onRaid !== false;
            case 'donation': return p.onDonation !== false && (e.amount || 0) >= (+p.minDonation || 0);
            case 'member': return p.onMember !== false;
            case 'superchat': return p.onSuperchat !== false;
            case 'subscriber': return p.onSubscriber !== false;
            default: return false;
          }
        };
        rt.enqueue = (e, force) => { if (force || allowed(e)) rt.queue.push(e); };
        const off = window.Studio.events.on((e) => rt.enqueue(e));
        let detach = () => {};
        if (el.props.media) {
          const img = new Image();
          img.src = el.props.media;
          await img.decode().catch(() => {});
          // GIFs only animate while attached to the document
          img.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
          document.body.appendChild(img);
          rt.img = img; detach = () => img.remove();
        }
        rt.cleanup = () => { off(); detach(); };
      },
      draw(ctx, el, rt, now) {
        const p = el.props;
        if (!rt.current && rt.queue && rt.queue.length) {
          rt.current = { ...rt.queue.shift(), start: now };
          if (p.sound) { if (p.customSound) window.Studio.playSound(p.customSound, p.soundVolume); else window.Studio.playChime(); }
        }
        if (!rt.current) {
          if (window.Studio.editing) placeholder(ctx, el, 'Alerts appear here', true);
          return;
        }
        const t = (now - rt.current.start) / 1000, dur = p.duration;
        if (t > dur) { rt.current = null; return; }
        const inT = Math.min(1, t / 0.45), outT = Math.max(0, (t - (dur - 0.45)) / 0.45);
        const ease = (x) => 1 - Math.pow(1 - x, 3);
        const vis = ease(inT) * (1 - ease(outT));
        ctx.save();
        if (p.style === 'slide') ctx.translate(0, (1 - vis) * -el.h * 0.6);
        if (p.style === 'pop') { const s = 0.6 + 0.4 * vis + (inT < 1 ? Math.sin(inT * Math.PI) * 0.08 : 0); ctx.translate(el.w / 2, el.h / 2); ctx.scale(s, s); ctx.translate(-el.w / 2, -el.h / 2); }
        ctx.globalAlpha *= vis;
        const img = rt.img && rt.img.naturalWidth ? rt.img : null;
        const layout = img ? p.mediaLayout : 'none';
        if (layout === 'only') { drawFit(ctx, img, img.naturalWidth, img.naturalHeight, el.w, el.h, 'contain'); ctx.restore(); return; }
        // card area (for "above text" the GIF takes the top part of the box)
        let cy = 0, ch = el.h;
        if (layout === 'top') { ch = Math.round(el.h * 0.42); cy = el.h - ch; drawFit(ctx, img, img.naturalWidth, img.naturalHeight, el.w, cy - 8, 'contain'); }
        const R = Math.min(32, ch / 3);
        ctx.save(); ctx.translate(0, cy);
        if (p.showCard) {
          // liquid-glass card: dark translucent body, silver rim, top specular highlight
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
          ctx.fillStyle = 'rgba(22,22,26,0.82)'; rr(ctx, 0, 0, el.w, ch, R); ctx.fill();
          ctx.restore();
        }
        if (layout === 'background') {
          ctx.save(); rr(ctx, 0, 0, el.w, ch, R); ctx.clip();
          drawFit(ctx, img, img.naturalWidth, img.naturalHeight, el.w, ch, 'cover');
          ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, el.w, ch);
          ctx.restore();
        }
        if (p.showCard) {
          const sheen = ctx.createLinearGradient(0, 0, 0, ch);
          sheen.addColorStop(0, 'rgba(255,255,255,0.20)'); sheen.addColorStop(0.45, 'rgba(255,255,255,0.04)'); sheen.addColorStop(1, 'rgba(255,255,255,0.08)');
          ctx.fillStyle = sheen; rr(ctx, 0, 0, el.w, ch, R); ctx.fill();
          const rim = ctx.createLinearGradient(0, 0, 0, ch);
          rim.addColorStop(0, 'rgba(255,255,255,0.7)'); rim.addColorStop(0.5, 'rgba(255,255,255,0.15)'); rim.addColorStop(1, 'rgba(255,255,255,0.35)');
          ctx.lineWidth = 2; ctx.strokeStyle = rim; rr(ctx, 1, 1, el.w - 2, ch - 2, R - 1); ctx.stroke();
          ctx.fillStyle = p.accent; rr(ctx, el.w / 2 - 40, ch - 18, 80, 5, 3); ctx.fill(); // accent pill
          // shimmer
          const sx = ((t * 600) % (el.w * 2)) - el.w * 0.5;
          const sh = ctx.createLinearGradient(sx, 0, sx + 200, 0);
          sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.22)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.save(); rr(ctx, 0, 0, el.w, ch, R); ctx.clip(); ctx.fillStyle = sh; ctx.fillRect(0, 0, el.w, ch); ctx.restore();
        }
        // text area (GIF on the left takes a square on the left side)
        let tx = 0, tw = el.w;
        if (layout === 'left') {
          const pad = Math.round(ch * 0.1), s = ch - pad * 2;
          ctx.save(); ctx.translate(pad, pad); rr(ctx, 0, 0, s, s, Math.min(20, s / 5)); ctx.clip();
          drawFit(ctx, img, img.naturalWidth, img.naturalHeight, s, s, 'cover'); ctx.restore();
          tx = s + pad * 2; tw = el.w - tx - pad;
        }
        ctx.fillStyle = p.textColor; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (!p.showCard) { ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 2; }
        const big = Math.min(ch * 0.3, tw / 13);
        ctx.font = `800 ${big}px "${p.font}"`;
        const ev = rt.current;
        const tplKey = { follow: 'followText', sub: 'tplSub', resub: 'tplResub', giftsub: 'tplGift', bits: 'tplBits', raid: 'tplRaid', donation: 'tplDonation', member: 'tplMember', superchat: 'tplSuperchat', subscriber: 'tplSubscriber' }[ev.kind] || 'followText';
        const platName = { twitch: 'Twitch', youtube: 'YouTube', streamlabs: 'Streamlabs', streamelements: 'StreamElements', onlinebroadcast: 'OnlineBroadcast' }[ev.platform] || ev.platform || '';
        const fill = (tpl) => String(tpl || '')
          .replace(/\{user\}/g, ev.user || 'Someone')
          .replace(/\{amount\}/g, ev.display || (ev.amount != null ? String(ev.amount) : ''))
          .replace(/\{months\}/g, String(ev.months || 1)).replace(/\{count\}/g, String(ev.count || 1)).replace(/\{platform\}/g, platName)
          .replace(/\s+/g, ' ').trim();
        ctx.fillText(fill(p[tplKey] || p.followText), tx + tw / 2, ch * 0.42, tw - 30);
        ctx.font = `500 ${big * 0.5}px "${p.font}"`; ctx.globalAlpha *= 0.9;
        ctx.fillText(ev.message ? `"${ev.message}"` : fill(p.subText), tx + tw / 2, ch * 0.7, tw - 30);
        ctx.restore();
        // platform badge in the top-right corner of the card
        if (p.showBadge !== false && ev.platform && PLATFORM_BADGES[ev.platform]) {
          const [bg, mono] = PLATFORM_BADGES[ev.platform];
          const bs = Math.max(22, ch * 0.2), bx = el.w - bs - ch * 0.08, by = cy + ch * 0.08;
          ctx.fillStyle = bg; rr(ctx, bx, by, bs, bs, bs * 0.28); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; rr(ctx, bx, by, bs, bs, bs * 0.28); ctx.stroke();
          ctx.fillStyle = ['onlinebroadcast', 'streamlabs'].includes(ev.platform) ? '#1c1c1e' : '#fff';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 ${bs * 0.42}px "${p.font}"`;
          ctx.fillText(mono, bx + bs / 2, by + bs / 2 + 1);
        }
        ctx.restore();
      },
    },

    goal: {
      label: 'Goal bar', size: [800, 110], cat: 'Interactive',
      defaults: { title: 'Follower goal', track: 'followers', current: 0, target: 100, extra: 0, useSourceGoal: true, barColor: '#c7c7cc', bgColor: '#1c1c21', textColor: '#ffffff', font: 'Segoe UI Variable Display' },
      fields: [
        { key: 'title', label: 'Title', type: 'text' },
        { key: 'track', label: 'Track', type: 'select', options: [
          ['followers', 'OnlineBroadcast followers'], ['manual', 'Manual (type the number)'],
          ['kofi', 'Money: Ko-fi goal'], ['bmac', 'Money: Buy Me a Coffee'], ['patreon', 'Money: Patreon (monthly)'], ['ghsponsors', 'Money: GitHub Sponsors (monthly)'],
          ['kickstarter', 'Money: Kickstarter'], ['indiegogo', 'Money: Indiegogo'], ['tiltify', 'Money: Tiltify'], ['givebutter', 'Money: Givebutter'],
          ['pages', 'Money: GoFundMe & other pages'], ['paypal', 'Money: PayPal received'], ['custom', 'Money: custom server / URL'], ['all', 'Money: all sources combined'],
        ], hint: 'Money sources are set up in Settings → Goal funding. Ko-fi only shares a whole percentage, so a Ko-fi goal shows "X% of goal".' },
        { key: 'current', label: 'Current (manual)', type: 'number', min: 0 },
        { key: 'extra', label: 'Add to money total (raised elsewhere)', type: 'number', min: 0, step: 0.5 },
        { key: 'target', label: 'Target', type: 'number', min: 1 },
        { key: 'useSourceGoal', label: "Use the source's own goal if it has one", type: 'checkbox' },
        { key: 'barColor', label: 'Bar color', type: 'color' },
        { key: 'bgColor', label: 'Track color', type: 'color' },
        { key: 'textColor', label: 'Text color', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
      ],
      draw(ctx, el, rt) {
        const p = el.props;
        const track = p.track || (p.auto === false ? 'manual' : 'followers');
        let cur = +p.current || 0, target = +p.target || 1, label, exactPct = null;
        if (track === 'followers') { cur = window.Studio.hubInfo ? window.Studio.hubInfo.followers : 0; label = `${cur} / ${target}`; }
        else if (track === 'manual') label = `${cur} / ${target}`;
        else {
          const f = window.Studio.fundTotal(track);
          cur = +(f.total + (+p.extra || 0)).toFixed(2);
          if (p.useSourceGoal !== false && f.target) target = f.target;
          const fmt = (v) => { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: f.currency || 'USD', maximumFractionDigits: v % 1 ? 2 : 0 }).format(v); } catch { return '$' + v; } };
          if (f.percent != null && !(+p.extra) && (p.useSourceGoal !== false || !f.target || f.target === target)) {
            // Ko-fi gives only a percentage: show that, not a guessed amount.
            exactPct = f.percent / 100;
            label = `${f.percent}% of ${fmt(target)}`;
          } else label = f.found || p.extra ? `${f.approx ? '~' : ''}${fmt(cur)} / ${fmt(target)}` : 'Not connected';
        }
        const pct = Math.max(0, Math.min(1, exactPct != null ? exactPct : cur / Math.max(1, target)));
        rt.shown = rt.shown == null ? pct : rt.shown + (pct - rt.shown) * 0.08;
        const r = el.h / 2;
        ctx.fillStyle = p.bgColor; rr(ctx, 0, 0, el.w, el.h, r); ctx.fill();
        if (rt.shown > 0.001) {
          const g = ctx.createLinearGradient(0, 0, el.w, 0);
          g.addColorStop(0, shade(p.barColor, -30)); g.addColorStop(1, p.barColor);
          ctx.save(); rr(ctx, 0, 0, el.w, el.h, r); ctx.clip();
          ctx.fillStyle = g; rr(ctx, 0, 0, Math.max(el.h, el.w * rt.shown), el.h, r); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = p.textColor; ctx.textBaseline = 'middle';
        ctx.font = `700 ${el.h * 0.36}px "${p.font}"`; ctx.textAlign = 'left';
        ctx.fillText(p.title, r * 0.7, el.h / 2, el.w * 0.6);
        ctx.textAlign = 'right';
        ctx.fillText(label, el.w - r * 0.7, el.h / 2);
      },
    },

    ticker: {
      label: 'Scrolling ticker', size: [1920, 64], cat: 'Overlays',
      defaults: { text: 'Welcome to the stream  ·  Follow for more  ·  Be kind in chat', speed: 100, size: 30, font: 'Segoe UI Variable Display', color: '#f2f2f7', bgColor: '#1c1c21', bgOpacity: 75, bold: true },
      fields: [
        { key: 'text', label: 'Text', type: 'textarea' },
        { key: 'speed', label: 'Speed (px/s)', type: 'range', min: 20, max: 600 },
        { key: 'size', label: 'Size', type: 'number', min: 8, max: 200 },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
        { key: 'bold', label: 'Bold', type: 'checkbox' },
        { key: 'color', label: 'Text color', type: 'color' },
        { key: 'bgColor', label: 'Background', type: 'color' },
        { key: 'bgOpacity', label: 'Bg opacity', type: 'range', min: 0, max: 100 },
      ],
      draw(ctx, el, rt, now) {
        const p = el.props;
        bgBox(ctx, { ...p, radius: 0 }, el.w, el.h);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, el.w, el.h); ctx.clip();
        ctx.font = `${p.bold ? 700 : 400} ${p.size}px "${p.font}"`;
        ctx.textBaseline = 'middle'; ctx.fillStyle = p.color; ctx.textAlign = 'left';
        const text = vars(p.text) + '     ';
        const tw = Math.max(1, ctx.measureText(text).width);
        let x = -((now / 1000) * p.speed % tw);
        while (x < el.w) { ctx.fillText(text, x, el.h / 2); x += tw; }
        ctx.restore();
      },
    },

    shape: {
      label: 'Shape / Frame', size: [600, 340], cat: 'Overlays',
      defaults: { shape: 'rect', fill: '#ffffff', fill2: '#c7c7cc', gradient: true, fillOpacity: 16, stroke: '#ffffff', strokeWidth: 1, radius: 24, shadow: 0 },
      fields: [
        { key: 'shape', label: 'Shape', type: 'select', options: [['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['frame', 'Frame (outline only)']] },
        { key: 'fill', label: 'Fill', type: 'color' },
        { key: 'gradient', label: 'Gradient', type: 'checkbox' },
        { key: 'fill2', label: 'Gradient to', type: 'color' },
        { key: 'fillOpacity', label: 'Fill opacity', type: 'range', min: 0, max: 100 },
        { key: 'stroke', label: 'Outline', type: 'color' },
        { key: 'strokeWidth', label: 'Outline width', type: 'range', min: 0, max: 60 },
        { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 300 },
        { key: 'shadow', label: 'Shadow', type: 'range', min: 0, max: 100 },
      ],
      draw(ctx, el) {
        const p = el.props;
        const path = () => {
          if (p.shape === 'ellipse') { ctx.beginPath(); ctx.ellipse(el.w / 2, el.h / 2, el.w / 2, el.h / 2, 0, 0, Math.PI * 2); }
          else rr(ctx, 0, 0, el.w, el.h, p.radius);
        };
        ctx.save();
        if (p.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = p.shadow; ctx.shadowOffsetY = p.shadow / 4; }
        if (p.shape !== 'frame') {
          let fs = p.fill;
          if (p.gradient) { fs = ctx.createLinearGradient(0, 0, el.w, el.h); fs.addColorStop(0, p.fill); fs.addColorStop(1, p.fill2); }
          ctx.save();
          ctx.globalAlpha *= p.fillOpacity / 100;
          ctx.fillStyle = fs; path(); ctx.fill();
          ctx.restore();
        }
        const sw = p.shape === 'frame' ? Math.max(2, p.strokeWidth) : p.strokeWidth;
        if (sw > 0) {
          let ss = p.stroke;
          if (p.shape === 'frame' && p.gradient) { ss = ctx.createLinearGradient(0, 0, el.w, el.h); ss.addColorStop(0, p.fill); ss.addColorStop(1, p.fill2); }
          ctx.lineWidth = sw * 2; ctx.strokeStyle = ss; path(); ctx.save(); ctx.clip(); ctx.stroke(); ctx.restore();
        }
        ctx.restore();
      },
    },

    particles: {
      label: 'Particles', size: [1920, 1080], cat: 'Overlays',
      defaults: { kind: 'snow', count: 80, color: '#ffffff', speed: 60 },
      fields: [
        { key: 'kind', label: 'Effect', type: 'select', options: [['snow', 'Snow'], ['sparkle', 'Sparkles'], ['hearts', 'Floating hearts'], ['bubbles', 'Bubbles']] },
        { key: 'count', label: 'Amount', type: 'range', min: 5, max: 400 },
        { key: 'speed', label: 'Speed', type: 'range', min: 5, max: 400 },
        { key: 'color', label: 'Color', type: 'color' },
      ],
      draw(ctx, el, rt, now) {
        const p = el.props;
        const dt = rt.last ? Math.min(0.1, (now - rt.last) / 1000) : 0; rt.last = now;
        rt.parts = rt.parts || [];
        while (rt.parts.length < p.count) rt.parts.push({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random(), ph: Math.random() * 6.28 });
        rt.parts.length = Math.min(rt.parts.length, p.count);
        ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
        for (const q of rt.parts) {
          const up = p.kind === 'bubbles';
          q.y += (up ? -1 : 1) * dt * p.speed * q.s / el.h;
          q.x += Math.sin(now / 1000 + q.ph) * dt * 0.01;
          if (q.y > 1.05) { q.y = -0.05; q.x = Math.random(); }
          if (q.y < -0.05) { q.y = 1.05; q.x = Math.random(); }
          const x = q.x * el.w, y = q.y * el.h;
          if (p.kind === 'hearts' || p.kind === 'emoji') {
            const sz = 18 * q.s + 10;
            ctx.save(); ctx.globalAlpha = 0.85; ctx.translate(x, y); ctx.rotate(Math.sin(now / 900 + q.ph) * 0.25); ctx.scale(sz / 24, sz / 24);
            ctx.fill(heartPath); ctx.restore();
          }
          else if (p.kind === 'sparkle') {
            const a = 0.5 + 0.5 * Math.sin(now / 200 + q.ph * 3); ctx.globalAlpha = a; const r = 3 * q.s + 1;
            ctx.beginPath(); ctx.moveTo(x, y - r * 3); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 3); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
          } else if (p.kind === 'bubbles') { ctx.globalAlpha = 0.5; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 8 * q.s + 4, 0, 6.28); ctx.stroke(); ctx.globalAlpha = 1; }
          else { ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(x, y, 2.5 * q.s + 1, 0, 6.28); ctx.fill(); ctx.globalAlpha = 1; }
        }
      },
    },

    color: {
      label: 'Background', size: [1920, 1080], cat: 'Overlays',
      defaults: { c1: '#1c1c21', c2: '#3a3a40', animate: true },
      fields: [
        { key: 'c1', label: 'Color 1', type: 'color' },
        { key: 'c2', label: 'Color 2', type: 'color' },
        { key: 'animate', label: 'Animated', type: 'checkbox' },
      ],
      draw(ctx, el, rt, now) {
        const p = el.props;
        const a = p.animate ? now / 4000 : 0.8;
        const g = ctx.createLinearGradient(el.w / 2 + Math.cos(a) * el.w / 2, el.h / 2 + Math.sin(a) * el.h / 2, el.w / 2 - Math.cos(a) * el.w / 2, el.h / 2 - Math.sin(a) * el.h / 2);
        g.addColorStop(0, p.c1); g.addColorStop(1, p.c2);
        ctx.fillStyle = g; ctx.fillRect(0, 0, el.w, el.h);
      },
    },
  };

  const heartPath = new Path2D('M0 8s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 0-4.8a4.2 4.2 0 0 1 7.5 2.5C7.5 3.4 0 8 0 8z');

  function placeholder(ctx, el, msg, faint) {
    if (!window.Studio.editing) return; // never show placeholders on stream
    ctx.save();
    ctx.fillStyle = faint ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, 0, el.w, el.h);
    ctx.setLineDash([16, 10]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.strokeRect(2, 2, el.w - 4, el.h - 4);
    const fs = Math.max(16, Math.min(40, el.w / 20));
    const icon = Math.min(el.h * 0.35, fs * 2.2);
    window.Icons.draw(ctx, TYPES[el.type].icon, el.w / 2 - icon / 2, el.h / 2 - icon - fs * 0.2, icon, 'rgba(255,255,255,0.75)');
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.font = `600 ${fs}px "Segoe UI Variable Display", "Segoe UI"`;
    ctx.fillText(msg, el.w / 2, el.h / 2 + fs * 0.3, el.w - 20);
    ctx.restore();
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.max(0, Math.min(255, v + amt));
    return '#' + ((c(n >> 16) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, '0');
  }

  // ======================= more elements =======================
  const ease3 = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
  const chatFields = [
    { key: 'source', label: 'Chat from', type: 'select', options: [['twitch', 'Twitch'], ['hub', 'OnlineBroadcast (your site)'], ['demo', 'Demo messages']] },
    { key: 'channel', label: 'Twitch channel', type: 'text', hint: 'Only needed for Twitch.' },
  ];
  function glassCard(ctx, w, h, r) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
    ctx.fillStyle = 'rgba(22,22,26,0.8)'; rr(ctx, 0, 0, w, h, r); ctx.fill();
    ctx.restore();
    const sheen = ctx.createLinearGradient(0, 0, 0, h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.18)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0.03)'); sheen.addColorStop(1, 'rgba(255,255,255,0.07)');
    ctx.fillStyle = sheen; rr(ctx, 0, 0, w, h, r); ctx.fill();
    const rim = ctx.createLinearGradient(0, 0, 0, h);
    rim.addColorStop(0, 'rgba(255,255,255,0.6)'); rim.addColorStop(0.5, 'rgba(255,255,255,0.12)'); rim.addColorStop(1, 'rgba(255,255,255,0.3)');
    ctx.lineWidth = 1.5; ctx.strokeStyle = rim; rr(ctx, 0.75, 0.75, w - 1.5, h - 1.5, r); ctx.stroke();
  }
  const PLATFORM_BADGES = {
    twitch: ['#9146ff', 'Tw'], youtube: ['#ff0033', 'YT'], tiktok: ['#18181b', 'Tk'], kick: ['#3ccf0e', 'K'], x: ['#111111', 'X'], twitter: ['#111111', 'X'],
    instagram: ['#e1306c', 'IG'], discord: ['#5865f2', 'D'], facebook: ['#1877f2', 'f'], onlinebroadcast: ['#d8d8de', 'OB'], web: ['#3a3a40', 'W'],
    streamlabs: ['#80f5d2', 'SL'], streamelements: ['#2c46e8', 'SE'],
  };
  const starPath = new Path2D('M0 -10 L2.9 -3.1 L10 -3.1 L4.3 1.4 L6.5 8.5 L0 4.2 L-6.5 8.5 L-4.3 1.4 L-10 -3.1 L-2.9 -3.1 Z');

  Object.assign(TYPES, {
    video: {
      label: 'Video / media file', size: [960, 540], cat: 'Sources', desc: 'Play an MP4 or WebM, with its sound on stream',
      defaults: { src: '', name: '', fit: 'contain', loop: true, volume: 80, muted: false, monitor: false, radius: 0 },
      fields: [
        { key: 'src', label: 'Video file', type: 'file', kind: 'video', nameKey: 'name' },
        { key: 'fit', label: 'Fit', type: 'select', options: FIT },
        { key: 'loop', label: 'Loop', type: 'checkbox' },
        { key: 'volume', label: 'Volume', type: 'range', min: 0, max: 150 },
        { key: 'muted', label: 'Mute', type: 'checkbox' },
        { key: 'monitor', label: 'Also play on my speakers', type: 'checkbox' },
        { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 200 },
        { key: 'restart', label: 'Restart video', type: 'button', action: (el, rt) => { if (rt.video) { rt.video.currentTime = 0; rt.video.play().catch(() => {}); } } },
      ],
      mountKey: (el) => el.props.src,
      async mount(el, rt) {
        if (!el.props.src) return;
        const v = document.createElement('video');
        v.src = el.props.src; v.playsInline = true; v.loop = !!el.props.loop; v.crossOrigin = 'anonymous';
        rt.video = v;
        const S = window.Studio;
        if (S.audioCtx) {
          rt.node = S.audioCtx.createMediaElementSource(v);
          rt.gain = S.audioCtx.createGain(); rt.node.connect(rt.gain);
          if (S.audioOut) rt.gain.connect(S.audioOut);
          rt.mon = S.audioCtx.createGain(); rt.gain.connect(rt.mon); rt.mon.connect(S.audioCtx.destination);
        }
        v.addEventListener('error', () => { rt.error = "Can't play this video file"; });
        await v.play().catch(() => {});
        rt.cleanup = () => { v.pause(); v.removeAttribute('src'); v.load(); try { rt.node && rt.node.disconnect(); rt.gain && rt.gain.disconnect(); } catch {} };
      },
      draw(ctx, el, rt) {
        const p = el.props, v = rt.video;
        if (!v || !v.videoWidth) return placeholder(ctx, el, rt.error || (p.src ? 'Loading video…' : 'Choose a video file →'));
        v.loop = !!p.loop;
        if (rt.gain) rt.gain.gain.value = p.muted ? 0 : p.volume / 100;
        if (rt.mon) rt.mon.gain.value = p.monitor ? 1 : 0;
        if (v.paused && !v.ended) v.play().catch(() => {});
        ctx.save();
        if (p.radius) { rr(ctx, 0, 0, el.w, el.h, p.radius); ctx.clip(); }
        drawFit(ctx, v, v.videoWidth, v.videoHeight, el.w, el.h, p.fit);
        ctx.restore();
      },
    },

    browser: {
      label: 'Browser source', size: [800, 600], cat: 'Sources', desc: 'Any web page or widget (alerts, goals, donation bars)',
      defaults: { url: 'https://', fps: 30, css: 'html, body { background: transparent !important; }', audio: false },
      fields: [
        { key: 'url', label: 'Web address', type: 'text', hint: 'Press Enter or click away to load. The page renders at this element\'s size when loaded.' },
        { key: 'css', label: 'Custom CSS', type: 'textarea' },
        { key: 'fps', label: 'Frame rate', type: 'select', options: [[10, '10 fps'], [15, '15 fps'], [30, '30 fps']] },
        { key: 'audio', label: 'Page sound (plays on your speakers)', type: 'checkbox' },
        { key: 'reload', label: 'Reload page', type: 'button', action: (el) => window.studioApi.browserReload(el.id) },
        { key: 'resize', label: 'Re-render at current size', type: 'button', action: (el) => { el.props._v = Date.now(); } },
      ],
      mountKey: (el) => [el.props.url, el.props.css, el.props.fps, el.props.audio, el.props._v || 0].join('|'),
      async mount(el, rt) {
        rt.canvas = document.createElement('canvas');
        rt.cctx = rt.canvas.getContext('2d');
        const off = window.Studio.onBrowserFrame(el.id, (f) => {
          if (f.error) { rt.error = f.error; return; }
          const px = new Uint8ClampedArray(f.data.buffer, f.data.byteOffset, f.data.byteLength);
          for (let i = 0; i < px.length; i += 4) { const b = px[i]; px[i] = px[i + 2]; px[i + 2] = b; } // BGRA -> RGBA
          if (rt.canvas.width !== f.w || rt.canvas.height !== f.h) { rt.canvas.width = f.w; rt.canvas.height = f.h; }
          rt.cctx.putImageData(new ImageData(px, f.w, f.h), 0, 0);
          rt.ready = true; rt.error = null;
        });
        const res = await window.studioApi.browserOpen(el.id, { url: el.props.url, width: el.w, height: el.h, fps: +el.props.fps || 30, css: el.props.css, audio: !!el.props.audio });
        if (res && res.error) rt.error = res.error;
        rt.cleanup = () => { off(); window.studioApi.browserClose(el.id); };
      },
      draw(ctx, el, rt) {
        if (!rt.ready) return placeholder(ctx, el, rt.error || 'Loading page…');
        ctx.drawImage(rt.canvas, 0, 0, el.w, el.h);
      },
    },

    slideshow: {
      label: 'Slideshow', size: [960, 540], cat: 'Sources', desc: 'Rotate through your images with fades',
      defaults: { images: [], interval: 6, fit: 'cover', transition: 'fade', radius: 0, shuffle: false },
      fields: [
        { key: 'images', label: 'Images', type: 'images' },
        { key: 'interval', label: 'Seconds per image', type: 'number', min: 1, max: 600 },
        { key: 'transition', label: 'Transition', type: 'select', options: [['fade', 'Fade'], ['slide', 'Slide'], ['none', 'Cut']] },
        { key: 'fit', label: 'Fit', type: 'select', options: FIT },
        { key: 'radius', label: 'Corner radius', type: 'range', min: 0, max: 200 },
      ],
      mountKey: (el) => (el.props.images || []).map((i) => i.dataUrl.length).join(','),
      async mount(el, rt) {
        rt.imgs = await Promise.all((el.props.images || []).map(async (im) => { const i = new Image(); i.src = im.dataUrl; await i.decode().catch(() => {}); return i; }));
        rt.start = performance.now();
      },
      draw(ctx, el, rt, now) {
        const p = el.props, imgs = (rt.imgs || []).filter((i) => i.naturalWidth);
        if (!imgs.length) return placeholder(ctx, el, 'Add images →');
        const per = Math.max(1, p.interval) * 1000, t = now - rt.start;
        const idx = Math.floor(t / per) % imgs.length, next = (idx + 1) % imgs.length;
        const into = (t % per) / per, tr = Math.min(1, 900 / per);
        const k = imgs.length > 1 && p.transition !== 'none' ? ease3((into - (1 - tr)) / tr) : 0;
        ctx.save();
        if (p.radius) { rr(ctx, 0, 0, el.w, el.h, p.radius); ctx.clip(); }
        const drawI = (im) => drawFit(ctx, im, im.naturalWidth, im.naturalHeight, el.w, el.h, p.fit);
        if (p.transition === 'slide' && k > 0) {
          ctx.save(); ctx.translate(-k * el.w, 0); drawI(imgs[idx]); ctx.restore();
          ctx.save(); ctx.translate((1 - k) * el.w, 0); drawI(imgs[next]); ctx.restore();
        } else {
          drawI(imgs[idx]);
          if (k > 0) { ctx.globalAlpha *= k; drawI(imgs[next]); }
        }
        ctx.restore();
      },
    },

    lowerthird: {
      label: 'Lower third', size: [900, 150], cat: 'Overlays', desc: 'Your name and tagline that slides in',
      defaults: { title: 'Your Name', subtitle: 'Live every weekday', accent: '#e5e5ea', textColor: '#ffffff', font: 'Segoe UI Variable Display', mode: 'interval', every: 5, show: 12 },
      fields: [
        { key: 'title', label: 'Title', type: 'text' },
        { key: 'subtitle', label: 'Subtitle', type: 'text' },
        { key: 'mode', label: 'When to show', type: 'select', options: [['interval', 'Every few minutes'], ['always', 'Always']] },
        { key: 'every', label: 'Show every (minutes)', type: 'number', min: 1, max: 120 },
        { key: 'show', label: 'Stay on screen (seconds)', type: 'number', min: 3, max: 120 },
        { key: 'accent', label: 'Accent', type: 'color' },
        { key: 'textColor', label: 'Text color', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
        { key: 'now', label: 'Show it now', type: 'button', action: (el, rt) => { rt.forceAt = performance.now(); } },
      ],
      mount(el, rt) { rt.start = performance.now(); },
      draw(ctx, el, rt, now) {
        const p = el.props;
        let vis = 1;
        if (p.mode !== 'always') {
          const showMs = p.show * 1000;
          let t = rt.forceAt != null && now - rt.forceAt < showMs ? now - rt.forceAt : (now - rt.start) % (Math.max(1, p.every) * 60000);
          vis = t < showMs ? Math.min(ease3(t / 600), ease3((showMs - t) / 600)) : 0;
          if (rt.forceAt != null && now - rt.forceAt >= showMs) rt.forceAt = null;
        }
        if (vis <= 0) { if (window.Studio.editing) placeholder(ctx, el, 'Lower third (hidden until its turn)', true); return; }
        const h = el.h, w = el.w * (0.35 + 0.65 * vis);
        ctx.save(); ctx.globalAlpha *= Math.min(1, vis * 1.5);
        ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
        glassCard(ctx, el.w, h, h * 0.22);
        ctx.fillStyle = p.accent; rr(ctx, h * 0.16, h * 0.2, Math.max(4, h * 0.05), h * 0.6, 4); ctx.fill();
        const x = h * 0.36;
        ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
        ctx.fillStyle = p.textColor; ctx.font = `700 ${h * 0.34}px "${p.font}"`;
        ctx.fillText(p.title, x, h * 0.52, el.w - x - 20);
        ctx.globalAlpha *= 0.75; ctx.font = `500 ${h * 0.2}px "${p.font}"`;
        ctx.fillText(p.subtitle, x, h * 0.8, el.w - x - 20);
        ctx.restore();
      },
    },

    social: {
      label: 'Social links', size: [620, 90], cat: 'Overlays', desc: 'Rotating handles with platform badges',
      defaults: { entries: 'twitch: yourname\nyoutube: @yourname\ntiktok: @yourname\ndiscord: discord.gg/yourcode', interval: 5, font: 'Segoe UI Variable Display', textColor: '#ffffff', card: true },
      fields: [
        { key: 'entries', label: 'Links (platform: handle, one per line)', type: 'textarea', hint: 'Platforms: twitch, youtube, tiktok, kick, x, instagram, discord, facebook, onlinebroadcast, web' },
        { key: 'interval', label: 'Seconds per link', type: 'number', min: 2, max: 60 },
        { key: 'card', label: 'Glass card', type: 'checkbox' },
        { key: 'textColor', label: 'Text color', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
      ],
      draw(ctx, el, rt, now) {
        const p = el.props;
        const items = String(p.entries).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
          const m = l.match(/^([a-z]+)\s*:\s*(.+)$/i);
          return m ? { plat: m[1].toLowerCase(), handle: m[2] } : { plat: 'web', handle: l };
        });
        if (!items.length) return placeholder(ctx, el, 'Add your links →');
        const per = Math.max(2, p.interval) * 1000, t = now % (per * items.length);
        const idx = Math.floor(t / per), into = (t % per) / per;
        const inK = ease3(into * per / 500), outK = ease3((per - into * per) / 500);
        const k = items.length > 1 ? Math.min(inK, outK) : 1;
        const it = items[idx], h = el.h;
        if (p.card) glassCard(ctx, el.w, h, h / 2);
        ctx.save();
        ctx.globalAlpha *= k; ctx.translate(0, (1 - k) * h * 0.35);
        const [bg, mono] = PLATFORM_BADGES[it.plat] || PLATFORM_BADGES.web;
        const s = h * 0.6, bx = (h - s) / 2;
        ctx.fillStyle = bg; rr(ctx, bx, bx, s, s, s * 0.28); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5; rr(ctx, bx, bx, s, s, s * 0.28); ctx.stroke();
        ctx.fillStyle = it.plat === 'onlinebroadcast' ? '#1c1c1e' : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `800 ${s * 0.42}px "${p.font}"`; ctx.fillText(mono, bx + s / 2, bx + s / 2 + 1);
        ctx.fillStyle = p.textColor; ctx.textAlign = 'left'; ctx.font = `600 ${h * 0.36}px "${p.font}"`;
        ctx.fillText(it.handle, h + 4, h / 2 + 1, el.w - h - 24);
        ctx.restore();
      },
    },

    rotating: {
      label: 'Rotating messages', size: [900, 110], cat: 'Overlays', desc: 'Cycles through your messages with a fade',
      defaults: { ...textDefaults, lines: 'Thanks for watching\nFollow so you never miss a stream\nBe kind in chat', interval: 6, align: 'center', valign: 'middle', size: 52, bgOpacity: 0 },
      fields: [{ key: 'lines', label: 'Messages (one per line)', type: 'textarea', hint: 'Variables work too: {time} {uptime} {followers}' },
        { key: 'interval', label: 'Seconds per message', type: 'number', min: 1, max: 600 }, ...textFields],
      draw(ctx, el, rt, now) {
        const p = el.props;
        const lines = String(p.lines).split('\n').map((l) => l.trim()).filter(Boolean);
        if (!lines.length) return placeholder(ctx, el, 'Add messages →');
        const per = Math.max(1, p.interval) * 1000, t = now % (per * lines.length);
        const idx = Math.floor(t / per), ms = t % per;
        const k = lines.length > 1 ? Math.min(ease3(ms / 450), ease3((per - ms) / 450)) : 1;
        bgBox(ctx, p, el.w, el.h);
        ctx.save(); ctx.globalAlpha *= k;
        ctx.font = font(p);
        styledText(ctx, p, wrap(ctx, vars(lines[idx]), el.w - p.padding * 2), el.w, el.h, p.size * 1.2);
        ctx.restore();
      },
    },

    qr: {
      label: 'QR code', size: [260, 310], cat: 'Overlays', desc: 'Scannable link to your channel or socials',
      defaults: { text: 'https://thatluigiguyy.github.io/OnlineBroadcast/', label: 'Scan to follow', dark: '#000000', light: '#ffffff', font: 'Segoe UI Variable Display' },
      fields: [
        { key: 'text', label: 'Link or text', type: 'text' },
        { key: 'label', label: 'Caption', type: 'text' },
        { key: 'dark', label: 'Code color', type: 'color' },
        { key: 'light', label: 'Background', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
      ],
      mountKey: (el) => [el.props.text, el.props.dark, el.props.light].join('|'),
      async mount(el, rt) {
        const url = await window.studioApi.makeQr(el.props.text, { dark: el.props.dark + 'ff', light: el.props.light + 'ff' });
        const img = new Image(); img.src = url; await img.decode().catch(() => {}); rt.img = img;
      },
      draw(ctx, el, rt) {
        const p = el.props;
        if (!rt.img) return placeholder(ctx, el, 'Making QR…');
        const pad = Math.round(el.w * 0.07), hasLabel = !!p.label;
        const labelH = hasLabel ? Math.max(24, el.w * 0.14) : 0;
        const s = Math.min(el.w - pad * 2, el.h - pad * 2 - labelH);
        ctx.fillStyle = p.light; rr(ctx, 0, 0, el.w, el.h, Math.min(24, el.w * 0.08)); ctx.fill();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(rt.img, (el.w - s) / 2, pad, s, s);
        ctx.imageSmoothingEnabled = true;
        if (hasLabel) {
          ctx.fillStyle = p.dark; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = `700 ${labelH * 0.5}px "${p.font}"`;
          ctx.fillText(p.label, el.w / 2, pad + s + labelH / 2 + pad * 0.2, el.w - pad * 2);
        }
      },
    },

    follower: {
      label: 'Latest follower', size: [520, 110], cat: 'Interactive', desc: 'Shows who followed most recently',
      defaults: { label: 'Latest follower', last: '', accent: '#ff6482', textColor: '#ffffff', font: 'Segoe UI Variable Display', card: true },
      fields: [
        { key: 'label', label: 'Label', type: 'text' },
        { key: 'card', label: 'Glass card', type: 'checkbox' },
        { key: 'accent', label: 'Heart color', type: 'color' },
        { key: 'textColor', label: 'Text color', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
        { key: 'test', label: 'Test follow', type: 'button', action: (el, rt) => { el.props.last = 'TestViewer'; rt.flash = performance.now(); } },
      ],
      mountKey: () => 'follower',
      mount(el, rt) {
        rt.cleanup = window.Studio.events.on((e) => { if (e.kind !== 'follow') return; el.props.last = e.user; rt.flash = performance.now(); window.Studio.save && window.Studio.save(); });
      },
      draw(ctx, el, rt, now) {
        const p = el.props, h = el.h;
        if (p.card) glassCard(ctx, el.w, h, h * 0.25);
        const pop = rt.flash ? 1 + 0.25 * Math.max(0, 1 - (now - rt.flash) / 500) * Math.sin((now - rt.flash) / 40) : 1;
        ctx.save(); ctx.translate(h * 0.5, h * 0.52); ctx.scale(h / 40 * pop, h / 40 * pop);
        ctx.fillStyle = p.accent; ctx.fill(heartPath); ctx.restore();
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = p.textColor; ctx.globalAlpha *= 0.7; ctx.font = `600 ${h * 0.2}px "${p.font}"`;
        ctx.fillText(p.label.toUpperCase(), h * 0.95, h * 0.4, el.w - h - 16);
        ctx.globalAlpha /= 0.7; ctx.font = `700 ${h * 0.34}px "${p.font}"`;
        ctx.fillText(p.last || 'No one yet', h * 0.95, h * 0.78, el.w - h - 16);
      },
    },

    poll: {
      label: 'Chat poll', size: [620, 360], cat: 'Interactive', desc: 'Viewers vote by typing 1, 2, 3… in chat',
      defaults: { question: 'What should we play next?', options: 'Mario Kart\nMinecraft\nFortnite', source: 'twitch', channel: '', duration: 120, accent: '#e5e5ea', textColor: '#ffffff', font: 'Segoe UI Variable Display' },
      fields: [
        { key: 'question', label: 'Question', type: 'text' },
        { key: 'options', label: 'Options (one per line, up to 6)', type: 'textarea' },
        ...chatFields,
        { key: 'duration', label: 'Duration (seconds, 0 = until ended)', type: 'number', min: 0, max: 3600 },
        { key: 'start', label: 'Start poll', type: 'button', action: (el, rt) => { rt.votes = new Map(); rt.running = true; rt.started = performance.now(); } },
        { key: 'end', label: 'End poll', type: 'button', action: (el, rt) => { rt.running = false; rt.ended = performance.now(); } },
        { key: 'hide', label: 'Hide poll', type: 'button', action: (el, rt) => { rt.running = false; rt.started = null; } },
        { key: 'accent', label: 'Bar color', type: 'color' },
        { key: 'textColor', label: 'Text color', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
      ],
      mountKey: (el) => el.props.source + '|' + el.props.channel,
      mount(el, rt) {
        rt.votes = rt.votes || new Map();
        rt.cleanup = window.Studio.subscribeChat(el.props.source, el.props.channel, (m) => {
          if (!rt.running) return;
          const v = String(m.text || '').trim().match(/^!?(\d)$/);
          const n = String(el.props.options).split('\n').filter((s) => s.trim()).length;
          if (v && +v[1] >= 1 && +v[1] <= Math.min(6, n)) rt.votes.set(m.name, +v[1] - 1);
        });
      },
      draw(ctx, el, rt, now) {
        const p = el.props;
        const opts = String(p.options).split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 6);
        if (rt.running && p.duration > 0 && now - rt.started > p.duration * 1000) { rt.running = false; rt.ended = now; }
        if (!rt.started) { if (window.Studio.editing) placeholder(ctx, el, 'Poll: press "Start poll" in properties', true); return; }
        const counts = opts.map(() => 0); for (const v of rt.votes.values()) if (counts[v] != null) counts[v]++;
        const total = counts.reduce((a, b) => a + b, 0), max = Math.max(...counts);
        rt.shown = rt.shown || []; counts.forEach((c, i) => { const target = total ? c / total : 0; rt.shown[i] = (rt.shown[i] ?? 0) + (target - (rt.shown[i] ?? 0)) * 0.12; });
        glassCard(ctx, el.w, el.h, 24);
        const pad = el.w * 0.05, top = el.h * 0.2, rowH = (el.h - top - el.h * 0.14) / Math.max(1, opts.length);
        ctx.fillStyle = p.textColor; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        ctx.font = `700 ${el.h * 0.075}px "${p.font}"`; ctx.fillText(p.question, pad, top * 0.55, el.w - pad * 2);
        opts.forEach((o, i) => {
          const y = top + i * rowH + rowH * 0.12, bh = rowH * 0.76, bw = el.w - pad * 2;
          ctx.fillStyle = 'rgba(255,255,255,0.08)'; rr(ctx, pad, y, bw, bh, bh / 2.4); ctx.fill();
          const fw = Math.max(0, bw * rt.shown[i]);
          if (fw > 1) { ctx.save(); ctx.fillStyle = p.accent; ctx.globalAlpha *= !rt.running && counts[i] === max && total ? 0.95 : 0.55; rr(ctx, pad, y, Math.max(bh, fw), bh, bh / 2.4); ctx.fill(); ctx.restore(); }
          ctx.fillStyle = p.textColor; ctx.font = `600 ${bh * 0.42}px "${p.font}"`; ctx.textAlign = 'left';
          ctx.fillText(`${i + 1}  ${o}`, pad + bh * 0.4, y + bh / 2, bw * 0.7);
          ctx.textAlign = 'right'; ctx.fillText(`${Math.round((total ? counts[i] / total : 0) * 100)}%`, pad + bw - bh * 0.4, y + bh / 2);
        });
        ctx.textAlign = 'left'; ctx.globalAlpha *= 0.7; ctx.font = `500 ${el.h * 0.05}px "${p.font}"`;
        const left = rt.running && p.duration > 0 ? ` · ${Math.ceil((p.duration * 1000 - (now - rt.started)) / 1000)}s left` : '';
        ctx.fillText(rt.running ? `Type ${opts.map((_, i) => i + 1).join(', ')} in chat to vote · ${total} vote${total === 1 ? '' : 's'}${left}` : `Poll closed · ${total} vote${total === 1 ? '' : 's'}`, pad, el.h - el.h * 0.07, el.w - pad * 2);
      },
    },

    hype: {
      label: 'Hype meter', size: [560, 90], cat: 'Interactive', desc: 'Fills up as chat gets busier',
      defaults: { label: 'Hype', source: 'twitch', channel: '', full: 30, barColor: '#e5e5ea', textColor: '#ffffff', font: 'Segoe UI Variable Display' },
      fields: [
        { key: 'label', label: 'Label', type: 'text' }, ...chatFields,
        { key: 'full', label: 'Messages per minute for 100%', type: 'number', min: 1, max: 1000 },
        { key: 'barColor', label: 'Bar color', type: 'color' }, { key: 'textColor', label: 'Text color', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
      ],
      mountKey: (el) => el.props.source + '|' + el.props.channel,
      mount(el, rt) { rt.times = []; rt.level = 0; rt.cleanup = window.Studio.subscribeChat(el.props.source, el.props.channel, () => rt.times.push(performance.now())); },
      draw(ctx, el, rt, now) {
        const p = el.props;
        rt.times = (rt.times || []).filter((t) => now - t < 30000);
        const target = Math.min(1, (rt.times.length * 2) / Math.max(1, p.full));
        rt.level = (rt.level || 0) + (target - (rt.level || 0)) * 0.04;
        const h = el.h, lvl = rt.level, maxed = lvl > 0.97;
        glassCard(ctx, el.w, h, h / 2);
        const pad = h * 0.18, bw = el.w - pad * 2, bh = h * 0.3, by = h - pad - bh;
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; rr(ctx, pad, by, bw, bh, bh / 2); ctx.fill();
        if (lvl > 0.005) {
          const g = ctx.createLinearGradient(pad, 0, pad + bw, 0);
          g.addColorStop(0, shade(p.barColor, -70)); g.addColorStop(1, p.barColor);
          ctx.save(); if (maxed) { ctx.shadowColor = 'rgba(255,255,255,0.6)'; ctx.shadowBlur = 8 + 6 * Math.sin(now / 120); }
          ctx.fillStyle = g; rr(ctx, pad, by, Math.max(bh, bw * lvl), bh, bh / 2); ctx.fill(); ctx.restore();
        }
        ctx.fillStyle = p.textColor; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        ctx.font = `700 ${h * 0.24}px "${p.font}"`; ctx.fillText(p.label, pad, pad + h * 0.12, bw * 0.6);
        ctx.textAlign = 'right'; ctx.fillText(maxed ? 'MAX HYPE' : `Level ${1 + Math.min(4, Math.floor(lvl * 5))}`, pad + bw, pad + h * 0.12);
      },
    },

    reactions: {
      label: 'Chat reactions', size: [420, 1080], cat: 'Interactive', desc: 'A heart floats up for every chat message',
      defaults: { source: 'twitch', channel: '', shape: 'hearts', size: 40, speed: 160, userColors: true, color: '#ff6482' },
      fields: [...chatFields,
        { key: 'shape', label: 'Shape', type: 'select', options: [['hearts', 'Hearts'], ['stars', 'Stars'], ['bubbles', 'Bubbles']] },
        { key: 'size', label: 'Size', type: 'range', min: 12, max: 120 },
        { key: 'speed', label: 'Speed', type: 'range', min: 40, max: 600 },
        { key: 'userColors', label: "Use chatter's name color", type: 'checkbox' },
        { key: 'color', label: 'Color', type: 'color' },
        { key: 'test', label: 'Test reaction', type: 'button', action: (el, rt) => rt.spawn && rt.spawn({}) }],
      mountKey: (el) => el.props.source + '|' + el.props.channel,
      mount(el, rt) {
        rt.parts = [];
        rt.spawn = (m) => { if (rt.parts.length < 300) rt.parts.push({ x: 0.15 + Math.random() * 0.7, born: performance.now(), ph: Math.random() * 6.28, s: 0.7 + Math.random() * 0.6, color: m.color }); };
        rt.cleanup = window.Studio.subscribeChat(el.props.source, el.props.channel, rt.spawn);
      },
      draw(ctx, el, rt, now) {
        const p = el.props;
        if (!rt.parts || !rt.parts.length) { if (window.Studio.editing) placeholder(ctx, el, 'Reactions float up here', true); return; }
        rt.parts = rt.parts.filter((q) => (now - q.born) / 1000 * p.speed < el.h + p.size * 2);
        for (const q of rt.parts) {
          const age = (now - q.born) / 1000, y = el.h - age * p.speed * q.s, x = q.x * el.w + Math.sin(age * 2.2 + q.ph) * el.w * 0.08;
          const life = 1 - age * p.speed * q.s / (el.h + p.size);
          ctx.save(); ctx.globalAlpha *= Math.max(0, Math.min(1, life * 1.6, age * 5));
          ctx.translate(x, y); const sc = (p.size * q.s) / 20; ctx.scale(sc, sc); ctx.rotate(Math.sin(age * 3 + q.ph) * 0.25);
          const col = p.userColors && q.color ? q.color : p.color;
          if (p.shape === 'stars') { ctx.fillStyle = col; ctx.fill(starPath); }
          else if (p.shape === 'bubbles') { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.28); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(-3, -3, 2.5, 0, 6.28); ctx.fill(); }
          else { ctx.fillStyle = col; ctx.fill(heartPath); }
          ctx.restore();
        }
      },
    },

    visualizer: {
      label: 'Audio visualizer', size: [900, 200], cat: 'Interactive', desc: 'Bars or waves that move with your audio',
      defaults: { style: 'bars', bars: 48, color: '#f2f2f7', color2: '#8e8e93', sensitivity: 100, mirror: true, round: true },
      fields: [
        { key: 'style', label: 'Style', type: 'select', options: [['bars', 'Bars'], ['wave', 'Wave'], ['circle', 'Circle']] },
        { key: 'bars', label: 'Bars', type: 'range', min: 8, max: 128 },
        { key: 'sensitivity', label: 'Sensitivity', type: 'range', min: 20, max: 300 },
        { key: 'mirror', label: 'Mirror (bars grow both ways)', type: 'checkbox' },
        { key: 'round', label: 'Rounded bars', type: 'checkbox' },
        { key: 'color', label: 'Color', type: 'color' },
        { key: 'color2', label: 'Fade to', type: 'color' },
      ],
      draw(ctx, el, rt, now) {
        const p = el.props, an = window.Studio.analyser;
        if (!an) return placeholder(ctx, el, 'Audio not ready');
        const n = Math.max(8, Math.min(128, Math.round(p.bars)));
        if (!rt.freq || rt.freq.length !== an.frequencyBinCount) { rt.freq = new Uint8Array(an.frequencyBinCount); rt.wave = new Uint8Array(an.fftSize); }
        rt.vals = rt.vals && rt.vals.length === n ? rt.vals : new Float32Array(n);
        const g = ctx.createLinearGradient(0, el.h, 0, 0); g.addColorStop(0, p.color2); g.addColorStop(1, p.color);
        const gain = p.sensitivity / 100;
        if (p.style === 'wave') {
          an.getByteTimeDomainData(rt.wave);
          ctx.strokeStyle = g; ctx.lineWidth = Math.max(2, el.h * 0.03); ctx.lineJoin = 'round'; ctx.beginPath();
          for (let i = 0; i < rt.wave.length; i += 4) { const x = (i / rt.wave.length) * el.w, y = el.h / 2 + ((rt.wave[i] - 128) / 128) * (el.h / 2) * gain; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
          ctx.stroke(); return;
        }
        an.getByteFrequencyData(rt.freq);
        // log-spaced bins so bass and treble both get room
        const lo = 2, hi = rt.freq.length * 0.7;
        for (let i = 0; i < n; i++) {
          const a = Math.floor(lo * Math.pow(hi / lo, i / n)), b = Math.max(a + 1, Math.floor(lo * Math.pow(hi / lo, (i + 1) / n)));
          let m = 0; for (let j = a; j < b; j++) m = Math.max(m, rt.freq[j]);
          const v = Math.min(1, (m / 255) * gain);
          rt.vals[i] = v > rt.vals[i] ? v : rt.vals[i] * 0.88 + v * 0.12;
        }
        ctx.fillStyle = g;
        if (p.style === 'circle') {
          const cx = el.w / 2, cy = el.h / 2, r0 = Math.min(el.w, el.h) * 0.22, rMax = Math.min(el.w, el.h) * 0.48 - r0;
          const bw = Math.max(2, (2 * Math.PI * r0) / n * 0.6);
          for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2 - Math.PI / 2, len = 3 + rt.vals[i] * rMax;
            ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); rr(ctx, r0, -bw / 2, len, bw, p.round ? bw / 2 : 0); ctx.fill(); ctx.restore();
          }
          return;
        }
        const slot = el.w / n, bw = Math.max(1, slot * 0.62);
        for (let i = 0; i < n; i++) {
          const bh = Math.max(3, rt.vals[i] * el.h * (p.mirror ? 1 : 0.98));
          const x = i * slot + (slot - bw) / 2, y = p.mirror ? (el.h - bh) / 2 : el.h - bh;
          rr(ctx, x, y, bw, bh, p.round ? bw / 2 : 0); ctx.fill();
        }
      },
    },
  });

  const DESC = {
    display: 'Capture a monitor or app window', camera: 'Webcam with crop, border and green screen',
    image: 'Logos, frames, PNG overlays and GIFs', text: 'Titles and labels with live variables',
    timer: 'Countdown, clock, stopwatch or uptime', chat: 'Show Twitch or OnlineBroadcast chat on stream',
    alerts: 'Animated follow alerts with sound', goal: 'Progress bar toward a follower goal',
    ticker: 'Scrolling news-style banner', shape: 'Panels, frames and gradient blocks',
    particles: 'Snow, sparkles and floating effects', color: 'Animated gradient backdrop',
  };
  for (const [k, t] of Object.entries(TYPES)) { t.icon = k; t.desc = t.desc || DESC[k]; } // icon names live in icons.js
  window.ElementTypes = TYPES;
  // shared drawing helpers for the element packs (pack-*.js)
  window.ElementKit = { rr, drawFit, wrap, fmtDur, vars, glassCard, shade, ease3, placeholder, FONTS, heartPath, starPath, PLATFORM_BADGES, chatFields };
})();
