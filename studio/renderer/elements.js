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
      defaults: { followText: '{user} just followed!', subText: 'Welcome to the community', duration: 6, accent: '#e5e5ea', textColor: '#ffffff', font: 'Segoe UI Variable Display', sound: true, style: 'slide' },
      fields: [
        { key: 'followText', label: 'Follow message', type: 'text', hint: 'Follows come from your OnlineBroadcast channel (Settings → OnlineBroadcast account).' },
        { key: 'subText', label: 'Sub-line', type: 'text' },
        { key: 'duration', label: 'Duration (s)', type: 'number', min: 1, max: 30 },
        { key: 'style', label: 'Animation', type: 'select', options: [['slide', 'Slide'], ['pop', 'Pop'], ['fade', 'Fade']] },
        { key: 'accent', label: 'Accent', type: 'color' },
        { key: 'textColor', label: 'Text color', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
        { key: 'sound', label: 'Play sound (on stream)', type: 'checkbox' },
        { key: 'test', label: 'Send test alert', type: 'button', action: (el, rt) => rt.enqueue && rt.enqueue({ user: 'TestViewer' }) },
      ],
      mountKey: () => 'alerts',
      mount(el, rt) {
        rt.queue = [];
        rt.current = null;
        rt.enqueue = (a) => rt.queue.push(a);
        rt.cleanup = window.Studio.hubLink.on('follow', (e) => rt.enqueue({ user: e.user }));
      },
      draw(ctx, el, rt, now) {
        const p = el.props;
        if (!rt.current && rt.queue && rt.queue.length) {
          rt.current = { ...rt.queue.shift(), start: now };
          if (p.sound) window.Studio.playChime();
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
        // liquid-glass card: dark translucent body, silver rim, top specular highlight
        const R = Math.min(32, el.h / 3);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
        ctx.fillStyle = 'rgba(22,22,26,0.82)'; rr(ctx, 0, 0, el.w, el.h, R); ctx.fill();
        ctx.restore();
        const sheen = ctx.createLinearGradient(0, 0, 0, el.h);
        sheen.addColorStop(0, 'rgba(255,255,255,0.20)'); sheen.addColorStop(0.45, 'rgba(255,255,255,0.04)'); sheen.addColorStop(1, 'rgba(255,255,255,0.08)');
        ctx.fillStyle = sheen; rr(ctx, 0, 0, el.w, el.h, R); ctx.fill();
        const rim = ctx.createLinearGradient(0, 0, 0, el.h);
        rim.addColorStop(0, 'rgba(255,255,255,0.7)'); rim.addColorStop(0.5, 'rgba(255,255,255,0.15)'); rim.addColorStop(1, 'rgba(255,255,255,0.35)');
        ctx.lineWidth = 2; ctx.strokeStyle = rim; rr(ctx, 1, 1, el.w - 2, el.h - 2, R - 1); ctx.stroke();
        ctx.fillStyle = p.accent; rr(ctx, el.w / 2 - 40, el.h - 18, 80, 5, 3); ctx.fill(); // accent pill
        // shimmer
        const sx = ((t * 600) % (el.w * 2)) - el.w * 0.5;
        const sh = ctx.createLinearGradient(sx, 0, sx + 200, 0);
        sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.22)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.save(); rr(ctx, 0, 0, el.w, el.h, 28); ctx.clip(); ctx.fillStyle = sh; ctx.fillRect(0, 0, el.w, el.h); ctx.restore();
        ctx.fillStyle = p.textColor; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const big = Math.min(el.h * 0.3, el.w / 14);
        ctx.font = `800 ${big}px "${p.font}"`;
        ctx.fillText(p.followText.replace(/\{user\}/g, rt.current.user), el.w / 2, el.h * 0.42, el.w - 40);
        ctx.font = `500 ${big * 0.5}px "${p.font}"`; ctx.globalAlpha *= 0.9;
        ctx.fillText(p.subText.replace(/\{user\}/g, rt.current.user), el.w / 2, el.h * 0.7, el.w - 40);
        ctx.restore();
      },
    },

    goal: {
      label: 'Goal bar', size: [800, 110], cat: 'Interactive',
      defaults: { title: 'Follower goal', current: 0, target: 100, auto: true, barColor: '#c7c7cc', bgColor: '#1c1c21', textColor: '#ffffff', font: 'Segoe UI Variable Display' },
      fields: [
        { key: 'title', label: 'Title', type: 'text' },
        { key: 'auto', label: 'Use OnlineBroadcast follower count', type: 'checkbox' },
        { key: 'current', label: 'Current', type: 'number', min: 0 },
        { key: 'target', label: 'Target', type: 'number', min: 1 },
        { key: 'barColor', label: 'Bar color', type: 'color' },
        { key: 'bgColor', label: 'Track color', type: 'color' },
        { key: 'textColor', label: 'Text color', type: 'color' },
        { key: 'font', label: 'Font', type: 'select', options: FONTS },
      ],
      draw(ctx, el, rt) {
        const p = el.props;
        const cur = p.auto && window.Studio.hubInfo ? window.Studio.hubInfo.followers : +p.current;
        const pct = Math.max(0, Math.min(1, cur / Math.max(1, p.target)));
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
        ctx.fillText(`${cur} / ${p.target}`, el.w - r * 0.7, el.h / 2);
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

  const DESC = {
    display: 'Capture a monitor or app window', camera: 'Webcam with crop, border and green screen',
    image: 'Logos, frames, PNG overlays and GIFs', text: 'Titles and labels with live variables',
    timer: 'Countdown, clock, stopwatch or uptime', chat: 'Show Twitch or OnlineBroadcast chat on stream',
    alerts: 'Animated follow alerts with sound', goal: 'Progress bar toward a follower goal',
    ticker: 'Scrolling news-style banner', shape: 'Panels, frames and gradient blocks',
    particles: 'Snow, sparkles and floating effects', color: 'Animated gradient backdrop',
  };
  for (const [k, t] of Object.entries(TYPES)) { t.icon = k; t.desc = DESC[k]; } // icon names live in icons.js
  window.ElementTypes = TYPES;
})();
