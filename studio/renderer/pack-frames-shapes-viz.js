/* Element pack 3: frames & borders (put them over your camera), shapes & decor, audio visualizers. */
(function () {
  const { add, F, K, ring, clamp, lerp, TAU, rgba, mix, rng, text, fitSize, spectrum, waveform, level, dt, font } = window.Pack;
  const FR = 'Frames & Borders', SH = 'Shapes & Decor', VZ = 'Visualizers';
  const cam = [640, 360];
  const labelF = [F.text('label', 'Label (optional)'), F.color('labelColor', 'Label text color')];

  // ---------------- frames ----------------
  add('frameGlass', {
    label: 'Glass camera frame', cat: FR, icon: 'frame', size: cam, desc: 'Silver glass border with an optional name tab',
    defaults: { width: 10, radius: 28, label: '', labelColor: '#1c1c1e', tint: '#e5e5ea' },
    fields: [F.range('width', 'Border width', 2, 60), F.range('radius', 'Corner radius', 0, 200), F.color('tint', 'Metal tint'), ...labelF],
    draw(ctx, el) {
      const p = el.props, w = el.w, h = el.h, b = p.width, tab = p.label ? Math.max(30, h * 0.11) : 0, H = h - tab;
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, K.shade(p.tint, 25)); g.addColorStop(0.5, K.shade(p.tint, -70)); g.addColorStop(1, K.shade(p.tint, -10));
      ring(ctx, w, H, p.radius, b); ctx.fillStyle = g; ctx.fill('evenodd');
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; K.rr(ctx, 0.75, 0.75, w - 1.5, H - 1.5, p.radius); ctx.stroke();
      if (p.label) {
        ctx.font = font(700, tab * 0.5); const tw = Math.min(w * 0.8, ctx.measureText(p.label).width + tab * 1.2), x = (w - tw) / 2;
        const tg = ctx.createLinearGradient(0, H - tab * 0.4, 0, h); tg.addColorStop(0, K.shade(p.tint, 25)); tg.addColorStop(1, K.shade(p.tint, -40));
        ctx.fillStyle = tg; K.rr(ctx, x, H - tab * 0.35, tw, tab * 1.25, tab * 0.45); ctx.fill();
        ctx.fillStyle = p.labelColor; text(ctx, p.label, w / 2, H + tab * 0.28, tab * 0.5, { maxW: tw - tab * 0.6 });
      }
    },
  });

  add('frameCorners', {
    label: 'Corner brackets', cat: FR, icon: 'frame', size: cam, desc: 'Four camera-style corner marks',
    defaults: { color: '#ffffff', width: 6, length: 22, pulse: true },
    fields: [F.color('color', 'Color'), F.range('width', 'Thickness', 1, 30), F.range('length', 'Length (%)', 5, 50), F.check('pulse', 'Breathe in and out')],
    draw(ctx, el, rt, now) {
      const p = el.props, k = p.pulse ? 1 + 0.03 * Math.sin(now / 500) : 1, L = Math.min(el.w, el.h) * p.length / 100 * k, o = p.width / 2 + (p.pulse ? (k - 1) * -40 : 0);
      ctx.strokeStyle = p.color; ctx.lineWidth = p.width; ctx.lineCap = 'round';
      const c = (x, y, sx, sy) => { ctx.beginPath(); ctx.moveTo(x, y + sy * L); ctx.lineTo(x, y); ctx.lineTo(x + sx * L, y); ctx.stroke(); };
      c(o, o, 1, 1); c(el.w - o, o, -1, 1); c(o, el.h - o, 1, -1); c(el.w - o, el.h - o, -1, -1);
    },
  });

  add('frameAnts', {
    label: 'Marching dashes', cat: FR, icon: 'frame', size: cam, desc: 'Dashed border that moves around the edge',
    defaults: { color: '#ffffff', width: 5, dash: 24, radius: 20, speed: 40 },
    fields: [F.color('color', 'Color'), F.range('width', 'Thickness', 1, 30), F.range('dash', 'Dash length', 4, 120), F.range('radius', 'Corner radius', 0, 200), F.range('speed', 'Speed', 0, 100)],
    draw(ctx, el, rt, now) {
      const p = el.props; ctx.strokeStyle = p.color; ctx.lineWidth = p.width; ctx.setLineDash([p.dash, p.dash * 0.7]); ctx.lineDashOffset = -now / 1000 * p.speed;
      K.rr(ctx, p.width / 2, p.width / 2, el.w - p.width, el.h - p.width, p.radius); ctx.stroke(); ctx.setLineDash([]);
    },
  });

  add('frameSpin', {
    label: 'Spinning gradient border', cat: FR, icon: 'frame', size: cam, desc: 'Border whose colors rotate around the frame',
    defaults: { c1: '#ffffff', c2: '#6e6e78', c3: '#d1d1d6', width: 8, radius: 28, speed: 30 },
    fields: [F.color('c1', 'Color 1'), F.color('c2', 'Color 2'), F.color('c3', 'Color 3'), F.range('width', 'Thickness', 1, 40), F.range('radius', 'Corner radius', 0, 200), F.range('speed', 'Speed', 0, 100)],
    draw(ctx, el, rt, now) {
      const p = el.props, a = now / 1000 * p.speed / 15, cx = el.w / 2, cy = el.h / 2;
      const g = ctx.createConicGradient(a, cx, cy); [p.c1, p.c2, p.c3, p.c1].forEach((c, i) => g.addColorStop(i / 3, c));
      ring(ctx, el.w, el.h, p.radius, p.width); ctx.fillStyle = g; ctx.fill('evenodd');
    },
  });

  add('frameDouble', {
    label: 'Double line frame', cat: FR, icon: 'frame', size: cam, desc: 'Elegant two-line border',
    defaults: { color: '#f2f2f7', outer: 4, inner: 2, gap: 10, radius: 16 },
    fields: [F.color('color', 'Color'), F.range('outer', 'Outer line', 1, 20), F.range('inner', 'Inner line', 1, 20), F.range('gap', 'Gap', 2, 60), F.range('radius', 'Corner radius', 0, 120)],
    draw(ctx, el) {
      const p = el.props; ctx.strokeStyle = p.color;
      ctx.lineWidth = p.outer; K.rr(ctx, p.outer / 2, p.outer / 2, el.w - p.outer, el.h - p.outer, p.radius); ctx.stroke();
      const o = p.outer + p.gap + p.inner / 2; ctx.lineWidth = p.inner; K.rr(ctx, o, o, el.w - o * 2, el.h - o * 2, Math.max(0, p.radius - p.gap)); ctx.stroke();
    },
  });

  add('frameFilm', {
    label: 'Film strip', cat: FR, icon: 'video', size: cam, desc: 'Movie film border with sprocket holes',
    defaults: { color: '#111114', holes: '#e5e5ea', band: 12, scroll: true },
    fields: [F.color('color', 'Film color'), F.color('holes', 'Hole color'), F.range('band', 'Band size (%)', 4, 30), F.check('scroll', 'Holes move')],
    draw(ctx, el, rt, now) {
      const p = el.props, b = el.h * p.band / 100, hw = b * 0.5, hh = b * 0.45, step = hw * 2, off = p.scroll ? (now / 30) % step : 0;
      ctx.fillStyle = p.color; ctx.fillRect(0, 0, el.w, b); ctx.fillRect(0, el.h - b, el.w, b); ctx.fillRect(0, 0, b * 0.35, el.h); ctx.fillRect(el.w - b * 0.35, 0, b * 0.35, el.h);
      ctx.fillStyle = p.holes;
      for (let x = -step + off; x < el.w; x += step) { K.rr(ctx, x, (b - hh) / 2, hw, hh, hh * 0.25); ctx.fill(); K.rr(ctx, x, el.h - b + (b - hh) / 2, hw, hh, hh * 0.25); ctx.fill(); }
    },
  });

  add('framePolaroid', {
    label: 'Instant photo frame', cat: FR, icon: 'image', size: [520, 600], desc: 'White instant-photo border with a caption',
    defaults: { paper: '#fbfbf8', caption: 'live now', ink: '#2c2c30', tilt: -3, font: 'Comic Sans MS' },
    fields: [F.color('paper', 'Paper color'), F.text('caption', 'Caption'), F.color('ink', 'Caption color'), F.range('tilt', 'Tilt', -15, 15), F.font()],
    draw(ctx, el) {
      const p = el.props, w = el.w, h = el.h, s = Math.min(w, h) * 0.06, bottom = h * 0.2;
      ctx.translate(w / 2, h / 2); ctx.rotate(p.tilt * Math.PI / 180); ctx.translate(-w / 2, -h / 2);
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; ctx.fillStyle = p.paper;
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(s, s, w - s * 2, h - s - bottom); ctx.fill('evenodd'); ctx.restore();
      ctx.fillStyle = p.ink; text(ctx, p.caption, w / 2, h - bottom / 2 - s * 0.2, bottom * 0.42, { font: p.font, weight: 500, maxW: w - s * 2 });
    },
  });

  add('frameTV', {
    label: 'Retro TV', cat: FR, icon: 'screen', size: [760, 600], desc: 'Wooden TV set around your camera, with knobs',
    defaults: { body: '#6b4a2e', trim: '#2a2a2a', screenRadius: 40 },
    fields: [F.color('body', 'Cabinet color'), F.color('trim', 'Trim color'), F.range('screenRadius', 'Screen roundness', 0, 120)],
    draw(ctx, el) {
      const p = el.props, w = el.w, h = el.h, pad = w * 0.06, side = w * 0.2, sx = pad, sy = pad, sw = w - side - pad * 2, sh = h - pad * 2 - h * 0.06;
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, K.shade(p.body, 20)); g.addColorStop(1, K.shade(p.body, -35));
      ctx.fillStyle = g; ctx.beginPath(); window.Pack.rrAdd(ctx, 0, 0, w, h - h * 0.06, w * 0.05); window.Pack.rrAdd(ctx, sx, sy, sw, sh, p.screenRadius); ctx.fill('evenodd');
      ctx.strokeStyle = p.trim; ctx.lineWidth = pad * 0.35; K.rr(ctx, sx - pad * 0.15, sy - pad * 0.15, sw + pad * 0.3, sh + pad * 0.3, p.screenRadius); ctx.stroke();
      const kx = sx + sw + pad + side * 0.35;
      for (let i = 0; i < 2; i++) { const ky = sy + sh * (0.2 + i * 0.3), r = side * 0.22; ctx.fillStyle = '#1c1c1e'; ctx.beginPath(); ctx.arc(kx, ky, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#8e8e93'; ctx.beginPath(); ctx.arc(kx, ky, r * 0.7, 0, TAU); ctx.fill(); ctx.strokeStyle = '#1c1c1e'; ctx.lineWidth = r * 0.15; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + r * 0.6 * Math.cos(i * 2), ky + r * 0.6 * Math.sin(i * 2)); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; for (let i = 0; i < 6; i++) ctx.fillRect(kx - side * 0.25, sy + sh * 0.75 + i * sh * 0.035, side * 0.5, sh * 0.015);
      ctx.fillStyle = K.shade(p.body, -60); ctx.fillRect(w * 0.12, h - h * 0.06, w * 0.08, h * 0.06); ctx.fillRect(w * 0.8, h - h * 0.06, w * 0.08, h * 0.06);
    },
  });

  add('frameMonitor', {
    label: 'Monitor bezel', cat: FR, icon: 'display', size: [800, 560], desc: 'Computer monitor around your gameplay or camera',
    defaults: { color: '#1c1c1e', bezel: 3, stand: true },
    fields: [F.color('color', 'Bezel color'), F.range('bezel', 'Bezel size (%)', 1, 10), F.check('stand', 'Show stand')],
    draw(ctx, el) {
      const p = el.props, w = el.w, b = w * p.bezel / 100, standH = p.stand ? el.h * 0.16 : 0, H = el.h - standH;
      ctx.fillStyle = p.color; ctx.beginPath(); K.rr(ctx, 0, 0, w, H, b * 1.2); ctx.rect(b, b, w - b * 2, H - b * 2.6); ctx.fill('evenodd');
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(w / 2, H - b * 0.8, Math.max(2, b * 0.18), 0, TAU); ctx.fill();
      if (p.stand) { ctx.fillStyle = K.shade(p.color, 20); ctx.fillRect(w * 0.46, H, w * 0.08, standH * 0.75); K.rr(ctx, w * 0.33, H + standH * 0.75, w * 0.34, standH * 0.25, standH * 0.1); ctx.fill(); }
    },
  });

  add('framePhone', {
    label: 'Phone frame', cat: FR, icon: 'display', size: [380, 760], desc: 'Smartphone mockup around vertical content',
    defaults: { color: '#a1a1a8', notch: true },
    fields: [F.color('color', 'Phone color'), F.check('notch', 'Camera notch')],
    draw(ctx, el) {
      const p = el.props, w = el.w, h = el.h, b = w * 0.05, r = w * 0.16;
      const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, K.shade(p.color, 30)); g.addColorStop(0.5, p.color); g.addColorStop(1, K.shade(p.color, 30));
      ctx.fillStyle = g; ring(ctx, w, h, r, b); ctx.fill('evenodd');
      if (p.notch) { ctx.fillStyle = '#000'; K.rr(ctx, w * 0.36, b + h * 0.012, w * 0.28, h * 0.035, h * 0.018); ctx.fill(); }
    },
  });

  add('frameWindow', {
    label: 'App window frame', cat: FR, icon: 'browser', size: [800, 520], desc: 'Desktop window with a title bar and buttons',
    defaults: { title: 'stream.exe', bar: '#e5e5ea', textColor: '#1c1c1e', border: 3, style: 'mac' },
    fields: [F.text('title', 'Window title'), F.color('bar', 'Title bar color'), F.color('textColor', 'Title color'), F.range('border', 'Side border', 0, 20), F.sel('style', 'Buttons', [['mac', 'Round (left)'], ['win', 'Square (right)']])],
    draw(ctx, el) {
      const p = el.props, w = el.w, h = el.h, bar = Math.max(26, h * 0.075), b = p.border, r = bar * 0.4;
      ctx.fillStyle = p.bar; ctx.beginPath(); K.rr(ctx, 0, 0, w, h, r); ctx.rect(b, bar, w - b * 2, h - bar - b); ctx.fill('evenodd');
      if (p.style === 'mac') ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(bar * (0.6 + i * 0.6), bar / 2, bar * 0.18, 0, TAU); ctx.fill(); });
      else { ctx.strokeStyle = p.textColor; ctx.lineWidth = 1.5; const s = bar * 0.25; [0, 1, 2].forEach((i) => { const cx = w - bar * (0.7 + i * 1.1), cy = bar / 2; ctx.beginPath(); if (i === 0) { ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s); ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s); } else if (i === 1) ctx.rect(cx - s, cy - s, s * 2, s * 2); else { ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy); } ctx.stroke(); }); }
      ctx.fillStyle = p.textColor; text(ctx, p.title, w / 2, bar / 2 + 1, bar * 0.42, { weight: 600, maxW: w * 0.6 });
    },
  });

  add('frameHUD', {
    label: 'Sci-fi HUD frame', cat: FR, icon: 'frame', size: cam, desc: 'Futuristic frame with ticks and a scanning line',
    defaults: { color: '#8fd3ff', width: 3, scan: true },
    fields: [F.color('color', 'Color'), F.range('width', 'Line width', 1, 10), F.check('scan', 'Scanning line')],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h, c = Math.min(w, h) * 0.08, lw = p.width;
      ctx.strokeStyle = p.color; ctx.lineWidth = lw; ctx.beginPath();
      ctx.moveTo(c, lw); ctx.lineTo(w * 0.35, lw); ctx.lineTo(w * 0.38, c * 0.4); ctx.lineTo(w * 0.62, c * 0.4); ctx.lineTo(w * 0.65, lw); ctx.lineTo(w - c, lw); ctx.lineTo(w - lw, c);
      ctx.lineTo(w - lw, h - c); ctx.lineTo(w - c, h - lw); ctx.lineTo(c, h - lw); ctx.lineTo(lw, h - c); ctx.lineTo(lw, c); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = p.color; for (let i = 0; i < 10; i++) ctx.fillRect(lw * 3, h * 0.3 + i * h * 0.04, i % 5 ? c * 0.2 : c * 0.4, Math.max(1, lw * 0.6));
      for (let i = 0; i < 10; i++) ctx.fillRect(w - lw * 3 - (i % 5 ? c * 0.2 : c * 0.4), h * 0.3 + i * h * 0.04, i % 5 ? c * 0.2 : c * 0.4, Math.max(1, lw * 0.6));
      if (p.scan) { const y = lw + ((now / 3000) % 1) * (h - lw * 2); ctx.fillStyle = rgba(p.color, 0.25); ctx.fillRect(lw * 2, y, w - lw * 4, Math.max(1, lw * 0.7)); }
    },
  });

  add('framePixel', {
    label: 'Pixel-art frame', cat: FR, icon: 'grid', size: cam, desc: 'Chunky 8-bit style border',
    defaults: { c1: '#f2f2f7', c2: '#8e8e93', pixel: 10 },
    fields: [F.color('c1', 'Light'), F.color('c2', 'Shadow'), F.range('pixel', 'Pixel size', 3, 30)],
    draw(ctx, el) {
      const p = el.props, s = p.pixel, w = el.w, h = el.h;
      const block = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), s, s); };
      for (let x = s; x < w - s; x += s) { block(x, 0, p.c1); block(x, s, p.c2); block(x, h - s, p.c2); block(x, h - s * 2, p.c1); }
      for (let y = s; y < h - s; y += s) { block(0, y, p.c1); block(s, y, p.c2); block(w - s, y, p.c2); block(w - s * 2, y, p.c1); }
    },
  });

  add('frameCircle', {
    label: 'Round camera ring', cat: FR, icon: 'frame', size: [420, 420], desc: 'Circle ring for round webcams, with optional spinning dash',
    defaults: { color: '#f2f2f7', width: 10, dash: true, dashColor: '#8e8e93' },
    fields: [F.color('color', 'Ring color'), F.range('width', 'Thickness', 2, 60), F.check('dash', 'Spinning outer dash'), F.color('dashColor', 'Dash color')],
    draw(ctx, el, rt, now) {
      const p = el.props, r = Math.min(el.w, el.h) / 2, cx = el.w / 2, cy = el.h / 2;
      ctx.strokeStyle = p.color; ctx.lineWidth = p.width; ctx.beginPath(); ctx.arc(cx, cy, r - p.width / 2 - (p.dash ? p.width : 0), 0, TAU); ctx.stroke();
      if (p.dash) { ctx.strokeStyle = p.dashColor; ctx.lineWidth = p.width * 0.4; ctx.setLineDash([r * 0.2, r * 0.12]); ctx.lineDashOffset = -now / 40; ctx.beginPath(); ctx.arc(cx, cy, r - p.width * 0.25, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    },
  });

  add('frameHex', {
    label: 'Hexagon frame', cat: FR, icon: 'shape', size: [420, 420], desc: 'Six-sided border for a camera or logo',
    defaults: { color: '#f2f2f7', width: 10, rotate: 0 },
    fields: [F.color('color', 'Color'), F.range('width', 'Thickness', 2, 60), F.range('rotate', 'Rotation', 0, 60)],
    draw(ctx, el) {
      const p = el.props, r = Math.min(el.w, el.h) / 2 - p.width / 2; ctx.translate(el.w / 2, el.h / 2); ctx.rotate(p.rotate * Math.PI / 180);
      ctx.strokeStyle = p.color; ctx.lineWidth = p.width; ctx.lineJoin = 'round'; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.stroke();
    },
  });

  add('frameTape', {
    label: 'Taped corners', cat: FR, icon: 'frame', size: cam, desc: 'Scrapbook tape pieces holding up the corners',
    defaults: { tape: '#f5e6b8', opacity: 80, border: true },
    fields: [F.color('tape', 'Tape color'), F.range('opacity', 'Tape opacity', 20, 100), F.check('border', 'Thin white border')],
    draw(ctx, el) {
      const p = el.props, s = Math.min(el.w, el.h) * 0.22;
      if (p.border) { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(3, s * 0.06); ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, el.w - ctx.lineWidth, el.h - ctx.lineWidth); }
      [[0, 0, -45], [el.w, 0, 45], [0, el.h, 45], [el.w, el.h, -45]].forEach(([x, y, a], i) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate((a + (i % 2 ? 4 : -4)) * Math.PI / 180); ctx.fillStyle = rgba(p.tape, p.opacity / 100);
        ctx.beginPath(); const tw = s, th = s * 0.3; ctx.moveTo(-tw / 2, -th / 2); for (let k = 0; k <= 6; k++) ctx.lineTo(-tw / 2 + tw * k / 6, -th / 2 + (k % 2 ? 2 : -2)); ctx.lineTo(tw / 2, th / 2); for (let k = 6; k >= 0; k--) ctx.lineTo(-tw / 2 + tw * k / 6, th / 2 + (k % 2 ? 2 : -2)); ctx.closePath(); ctx.fill(); ctx.restore();
      });
    },
  });

  add('frameComic', {
    label: 'Comic panel', cat: FR, icon: 'frame', size: cam, desc: 'Thick ink border with a halftone shadow',
    defaults: { ink: '#111111', width: 8, dots: '#ff453a', caption: '' },
    fields: [F.color('ink', 'Ink color'), F.range('width', 'Border width', 2, 30), F.color('dots', 'Halftone color'), F.text('caption', 'Caption box (optional)')],
    draw(ctx, el) {
      const p = el.props, b = p.width, off = b * 1.6;
      ctx.fillStyle = p.dots; for (let y = off; y < el.h + off; y += b * 0.9) for (let x = off; x < el.w + off; x += b * 0.9) { if (x < el.w - off * 0.2 && y < el.h - off * 0.2 && x > b && y > b) continue; ctx.beginPath(); ctx.arc(x, y, b * 0.25, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = p.ink; ctx.lineWidth = b; ctx.strokeRect(b / 2, b / 2, el.w - b - off * 0.2, el.h - b - off * 0.2);
      if (p.caption) { ctx.font = font(800, el.h * 0.07, 'Comic Sans MS'); const tw = ctx.measureText(p.caption).width + el.h * 0.06, th = el.h * 0.11; ctx.fillStyle = '#fff6c7'; ctx.fillRect(b, b, tw, th); ctx.strokeStyle = p.ink; ctx.lineWidth = b * 0.5; ctx.strokeRect(b, b, tw, th); ctx.fillStyle = p.ink; text(ctx, p.caption, b + tw / 2, b + th / 2, el.h * 0.07, { font: 'Comic Sans MS', weight: 800 }); }
    },
  });

  // ---------------- shapes & decor ----------------
  const fillF = [F.color('fill', 'Fill'), F.color('fill2', 'Gradient to'), F.check('gradient', 'Gradient'), F.color('stroke', 'Outline'), F.range('strokeWidth', 'Outline width', 0, 40), F.range('spin', 'Spin speed', 0, 100)];
  const fillD = { fill: '#f2f2f7', fill2: '#8e8e93', gradient: true, stroke: '#ffffff', strokeWidth: 0, spin: 0 };
  function shape(key, label, desc, icon, size, extraD, extraF, path) {
    add(key, {
      label, cat: SH, icon, size, desc, defaults: { ...fillD, ...extraD }, fields: [...extraF, ...fillF],
      draw(ctx, el, rt, now) {
        const p = el.props, r = Math.min(el.w, el.h) / 2;
        ctx.translate(el.w / 2, el.h / 2); if (p.spin) ctx.rotate(now / 1000 * p.spin / 30);
        ctx.beginPath(); path(ctx, r, p, el);
        let f = p.fill; if (p.gradient) { f = ctx.createLinearGradient(0, -r, 0, r); f.addColorStop(0, p.fill); f.addColorStop(1, p.fill2); }
        ctx.fillStyle = f; ctx.fill();
        if (p.strokeWidth) { ctx.lineJoin = 'round'; ctx.lineWidth = p.strokeWidth; ctx.strokeStyle = p.stroke; ctx.stroke(); }
      },
    });
  }
  shape('shapeStar', 'Star', 'A star with as many points as you like', 'star', [300, 300], { points: 5, inner: 45 }, [F.range('points', 'Points', 3, 16), F.range('inner', 'Inner size (%)', 10, 90)],
    (ctx, r, p) => { const n = p.points; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU - Math.PI / 2, rr2 = i % 2 ? r * p.inner / 100 : r * 0.96; ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } ctx.closePath(); });
  shape('shapeHeart', 'Heart', 'A heart that can beat', 'heart', [300, 280], { beat: true, fill: '#ff375f', fill2: '#c0163c' }, [F.check('beat', 'Heartbeat')],
    (ctx, r, p) => { const s = (p.beat ? 1 + 0.06 * Math.max(0, Math.sin(performance.now() / 180)) ** 8 : 1) * r / 10.5; ctx.save(); ctx.scale(s, s); ctx.translate(0, 0); ctx.restore(); const k = s; ctx.moveTo(0, 8 * k); ctx.bezierCurveTo(-1 * k, 7.2 * k, -10 * k, 1.5 * k, -10 * k, -3.5 * k); ctx.bezierCurveTo(-10 * k, -8 * k, -4 * k, -10 * k, 0, -5 * k); ctx.bezierCurveTo(4 * k, -10 * k, 10 * k, -8 * k, 10 * k, -3.5 * k); ctx.bezierCurveTo(10 * k, 1.5 * k, 1 * k, 7.2 * k, 0, 8 * k); ctx.closePath(); });
  shape('shapeArrow', 'Arrow', 'Point at something on screen', 'send', [400, 200], { bob: true }, [F.check('bob', 'Bob back and forth')],
    (ctx, r, p, el) => { const w = el.w / 2, h = el.h / 2, o = p.bob ? Math.sin(performance.now() / 300) * w * 0.08 : 0; ctx.moveTo(-w * 0.95 + o, -h * 0.3); ctx.lineTo(w * 0.2 + o, -h * 0.3); ctx.lineTo(w * 0.2 + o, -h * 0.9); ctx.lineTo(w * 0.95 + o, 0); ctx.lineTo(w * 0.2 + o, h * 0.9); ctx.lineTo(w * 0.2 + o, h * 0.3); ctx.lineTo(-w * 0.95 + o, h * 0.3); ctx.closePath(); });
  shape('shapeTriangle', 'Triangle', 'Three-sided shape', 'shape', [300, 260], {}, [],
    (ctx, r, p, el) => { ctx.moveTo(0, -el.h / 2); ctx.lineTo(el.w / 2, el.h / 2); ctx.lineTo(-el.w / 2, el.h / 2); ctx.closePath(); });
  shape('shapePolygon', 'Polygon', 'Any regular shape - pentagon, hexagon, octagon...', 'shape', [300, 300], { sides: 6 }, [F.range('sides', 'Sides', 3, 12)],
    (ctx, r, p) => { for (let i = 0; i < p.sides; i++) { const a = i / p.sides * TAU - Math.PI / 2; ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96); } ctx.closePath(); });
  shape('shapeRing', 'Ring', 'Donut-shaped ring', 'record', [300, 300], { thickness: 25 }, [F.range('thickness', 'Thickness (%)', 2, 90)],
    (ctx, r, p) => { ctx.arc(0, 0, r * 0.98, 0, TAU); ctx.moveTo(r * (0.98 - p.thickness / 100), 0); ctx.arc(0, 0, r * (0.98 - p.thickness / 100), 0, TAU, true); });
  shape('shapeBlob', 'Wobbly blob', 'Organic shape that slowly morphs', 'drop', [360, 360], { wobble: 40 }, [F.range('wobble', 'Wobble', 0, 100)],
    (ctx, r, p) => { const t = performance.now() / 1000, n = 64; for (let i = 0; i <= n; i++) { const a = i / n * TAU, k = 1 + p.wobble / 400 * (Math.sin(a * 3 + t) + Math.sin(a * 5 - t * 1.3) * 0.6 + Math.sin(a * 2 + t * 0.7) * 0.8); ctx.lineTo(Math.cos(a) * r * 0.8 * k, Math.sin(a) * r * 0.8 * k); } ctx.closePath(); });
  shape('shapePlus', 'Plus / cross', 'Plus sign or X', 'plus', [260, 260], { thickness: 30, diagonal: false }, [F.range('thickness', 'Thickness (%)', 5, 80), F.check('diagonal', 'Make it an X')],
    (ctx, r, p) => { if (p.diagonal) ctx.rotate(Math.PI / 4); const t = r * p.thickness / 100; ctx.rect(-r, -t, r * 2, t * 2); ctx.rect(-t, -r, t * 2, r * 2); });

  add('shapeBubble', {
    label: 'Speech bubble', cat: SH, icon: 'chat', size: [520, 260], desc: 'Comic speech bubble with your text',
    defaults: { text: 'Hello chat!', fill: '#ffffff', textColor: '#1c1c1e', tail: 'left', size: 48, font: 'Segoe UI Variable Display' },
    fields: [F.text('text', 'Text'), F.color('fill', 'Bubble color'), F.color('textColor', 'Text color'), F.sel('tail', 'Tail', [['left', 'Bottom left'], ['right', 'Bottom right'], ['none', 'None']]), F.num('size', 'Text size', 8, 200), F.font()],
    draw(ctx, el) {
      const p = el.props, tailH = p.tail === 'none' ? 0 : el.h * 0.22, h = el.h - tailH, r = Math.min(el.w, h) * 0.3;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4; ctx.fillStyle = p.fill; ctx.beginPath(); K.rr(ctx, 0, 0, el.w, h, r);
      if (tailH) { const x = p.tail === 'left' ? el.w * 0.2 : el.w * 0.8, dir = p.tail === 'left' ? -1 : 1; ctx.moveTo(x - el.w * 0.06, h - 1); ctx.lineTo(x + dir * el.w * 0.08, el.h); ctx.lineTo(x + el.w * 0.06, h - 1); }
      ctx.fill(); ctx.restore();
      ctx.fillStyle = p.textColor; text(ctx, p.text, el.w / 2, h / 2, fitSize(ctx, p.text, el.w * 0.86, Math.min(p.size, h * 0.5), 700, p.font), { font: p.font });
    },
  });

  add('shapeBurst', {
    label: 'Starburst badge', cat: SH, icon: 'star', size: [320, 320], desc: 'Spiky "NEW!" style sticker that wiggles',
    defaults: { text: 'NEW!', fill: '#ffd60a', textColor: '#1c1c1e', spikes: 18, wiggle: true, font: 'Impact' },
    fields: [F.text('text', 'Text'), F.color('fill', 'Badge color'), F.color('textColor', 'Text color'), F.range('spikes', 'Spikes', 8, 40), F.check('wiggle', 'Wiggle'), F.font()],
    draw(ctx, el, rt, now) {
      const p = el.props, r = Math.min(el.w, el.h) / 2; ctx.translate(el.w / 2, el.h / 2);
      if (p.wiggle) { ctx.rotate(Math.sin(now / 300) * 0.08); const s = 1 + Math.sin(now / 200) * 0.03; ctx.scale(s, s); }
      ctx.fillStyle = p.fill; ctx.beginPath(); for (let i = 0; i < p.spikes * 2; i++) { const a = i / (p.spikes * 2) * TAU, rr2 = i % 2 ? r * 0.78 : r * 0.97; ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } ctx.closePath(); ctx.fill();
      ctx.strokeStyle = K.shade(p.fill, -60); ctx.lineWidth = r * 0.03; ctx.stroke();
      ctx.fillStyle = p.textColor; ctx.rotate(-0.15); text(ctx, p.text, 0, 0, fitSize(ctx, p.text, r * 1.3, r * 0.5, 800, p.font), { font: p.font, weight: 800 });
    },
  });

  add('shapeSpinner', {
    label: 'Loading spinner', cat: SH, icon: 'rotating', size: [200, 200], desc: 'Spinning loader for "be right back" screens',
    defaults: { color: '#f2f2f7', style: 'dots', speed: 50 },
    fields: [F.color('color', 'Color'), F.sel('style', 'Style', [['dots', 'Dots'], ['arc', 'Arc'], ['bars', 'Bars']]), F.range('speed', 'Speed', 5, 100)],
    draw(ctx, el, rt, now) {
      const p = el.props, r = Math.min(el.w, el.h) / 2, t = now / 1000 * p.speed / 30; ctx.translate(el.w / 2, el.h / 2);
      if (p.style === 'arc') { ctx.rotate(t * 4); ctx.strokeStyle = p.color; ctx.lineCap = 'round'; ctx.lineWidth = r * 0.14; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * (1 + 0.5 * Math.sin(t * 2))); ctx.stroke(); return; }
      const n = p.style === 'bars' ? 12 : 8;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, k = ((i / n - t) % 1 + 1) % 1; ctx.fillStyle = rgba(p.color, 0.15 + 0.85 * k);
        if (p.style === 'bars') { ctx.save(); ctx.rotate(a); K.rr(ctx, -r * 0.06, -r * 0.92, r * 0.12, r * 0.4, r * 0.06); ctx.fill(); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, r * 0.12 * (0.6 + 0.4 * k), 0, TAU); ctx.fill(); }
      }
    },
  });

  add('shapeProgressRing', {
    label: 'Progress ring', cat: SH, icon: 'goal', size: [300, 300], desc: 'Circle filled to a percentage you set',
    defaults: { value: 65, color: '#30d158', track: '#ffffff', trackOpacity: 12, width: 12, showText: true, textColor: '#ffffff', font: 'Segoe UI Variable Display' },
    fields: [F.range('value', 'Percent', 0, 100), F.color('color', 'Color'), F.color('track', 'Track'), F.range('trackOpacity', 'Track opacity', 0, 100), F.range('width', 'Thickness (%)', 2, 40), F.check('showText', 'Show percent'), F.color('textColor', 'Text color'), F.font()],
    draw(ctx, el, rt) {
      const p = el.props, r = Math.min(el.w, el.h) / 2, lw = r * p.width / 100; rt.v = rt.v == null ? p.value : lerp(rt.v, p.value, 0.08);
      ctx.translate(el.w / 2, el.h / 2); ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(p.track, p.trackOpacity / 100); ctx.beginPath(); ctx.arc(0, 0, r - lw / 2, 0, TAU); ctx.stroke();
      ctx.strokeStyle = p.color; ctx.beginPath(); ctx.arc(0, 0, r - lw / 2, -Math.PI / 2, -Math.PI / 2 + TAU * rt.v / 100); ctx.stroke();
      if (p.showText) { ctx.fillStyle = p.textColor; text(ctx, Math.round(rt.v) + '%', 0, 0, r * 0.45, { font: p.font }); }
    },
  });

  add('shapeChevrons', {
    label: 'Moving chevrons', cat: SH, icon: 'send', size: [600, 120], desc: 'Arrows sliding along a strip',
    defaults: { color: '#f2f2f7', count: 6, speed: 40, direction: 'right' },
    fields: [F.color('color', 'Color'), F.range('count', 'Arrows', 2, 20), F.range('speed', 'Speed', 0, 100), F.sel('direction', 'Direction', [['right', 'Right'], ['left', 'Left']])],
    draw(ctx, el, rt, now) {
      const p = el.props, step = el.w / p.count, off = (now / 1000 * p.speed * 2) % step, h = el.h * 0.8, dir = p.direction === 'left' ? -1 : 1;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, el.w, el.h); ctx.clip(); ctx.fillStyle = p.color;
      if (dir < 0) { ctx.translate(el.w, 0); ctx.scale(-1, 1); }
      for (let x = -step + off; x < el.w + step; x += step) { const k = clamp(Math.min(x, el.w - x) / (el.w * 0.25), 0, 1); ctx.globalAlpha = k; ctx.beginPath(); ctx.moveTo(x, el.h / 2 - h / 2); ctx.lineTo(x + step * 0.35, el.h / 2 - h / 2); ctx.lineTo(x + step * 0.7, el.h / 2); ctx.lineTo(x + step * 0.35, el.h / 2 + h / 2); ctx.lineTo(x, el.h / 2 + h / 2); ctx.lineTo(x + step * 0.35, el.h / 2); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    },
  });

  add('shapeDivider', {
    label: 'Divider line', cat: SH, icon: 'ticker', size: [800, 40], desc: 'Decorative separator line',
    defaults: { color: '#f2f2f7', style: 'diamond', width: 3 },
    fields: [F.color('color', 'Color'), F.sel('style', 'Style', [['diamond', 'Line with diamond'], ['fade', 'Fading line'], ['dots', 'Dotted'], ['wave', 'Wavy']]), F.range('width', 'Thickness', 1, 20)],
    draw(ctx, el, rt, now) {
      const p = el.props, y = el.h / 2; ctx.strokeStyle = p.color; ctx.fillStyle = p.color; ctx.lineWidth = p.width; ctx.lineCap = 'round';
      if (p.style === 'fade') { const g = ctx.createLinearGradient(0, 0, el.w, 0); g.addColorStop(0, rgba(p.color, 0)); g.addColorStop(0.5, p.color); g.addColorStop(1, rgba(p.color, 0)); ctx.fillStyle = g; ctx.fillRect(0, y - p.width / 2, el.w, p.width); }
      else if (p.style === 'dots') { for (let x = p.width * 2; x < el.w; x += p.width * 4) { ctx.beginPath(); ctx.arc(x, y, p.width, 0, TAU); ctx.fill(); } }
      else if (p.style === 'wave') { ctx.beginPath(); for (let x = 0; x <= el.w; x += 4) ctx.lineTo(x, y + Math.sin(x / 18 + now / 400) * el.h * 0.25); ctx.stroke(); }
      else { const d = el.h * 0.35; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(el.w / 2 - d * 1.6, y); ctx.moveTo(el.w / 2 + d * 1.6, y); ctx.lineTo(el.w, y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(el.w / 2, y - d); ctx.lineTo(el.w / 2 + d, y); ctx.lineTo(el.w / 2, y + d); ctx.lineTo(el.w / 2 - d, y); ctx.closePath(); ctx.fill(); }
    },
  });

  const ICONS = [['heart', 'Heart'], ['star', 'Star'], ['music', 'Music note'], ['gamepad', 'Game controller'], ['trophy', 'Trophy'], ['mic', 'Microphone'], ['camera', 'Camera'], ['chat', 'Chat bubble'], ['broadcast', 'Broadcast'], ['clock', 'Clock'], ['hype', 'Lightning'], ['link', 'Link'], ['check', 'Check mark'], ['drop', 'Drop'], ['cloud', 'Cloud'], ['speaker', 'Speaker']];
  add('shapeIcon', {
    label: 'Icon', cat: SH, icon: 'heart', size: [200, 200], desc: 'A clean line icon: heart, controller, trophy, mic and more',
    defaults: { icon: 'gamepad', color: '#ffffff', badge: true, badgeColor: '#2c2c32', bounce: false },
    fields: [F.sel('icon', 'Icon', ICONS), F.color('color', 'Icon color'), F.check('badge', 'Round background'), F.color('badgeColor', 'Background color'), F.check('bounce', 'Bounce')],
    draw(ctx, el, rt, now) {
      const p = el.props, s = Math.min(el.w, el.h), b = p.bounce ? Math.abs(Math.sin(now / 350)) * s * 0.08 : 0;
      if (p.badge) { ctx.fillStyle = p.badgeColor; ctx.beginPath(); ctx.arc(el.w / 2, el.h / 2 - b, s / 2, 0, TAU); ctx.fill(); }
      const is = s * (p.badge ? 0.56 : 0.9); ctx.save(); ctx.lineWidth = 2; window.Icons.draw(ctx, p.icon, el.w / 2 - is / 2, el.h / 2 - is / 2 - b, is, p.color); ctx.restore();
    },
  });

  // ---------------- visualizers (react to everything on stream) ----------------
  const vzF = [F.range('sensitivity', 'Sensitivity', 20, 400)];
  add('vizWave', {
    label: 'Waveform line', cat: VZ, icon: 'wave', size: [900, 220], desc: 'Oscilloscope-style line that follows the sound',
    defaults: { color: '#f2f2f7', width: 3, sensitivity: 150 },
    fields: [F.color('color', 'Color'), F.range('width', 'Line width', 1, 12), ...vzF],
    draw(ctx, el, rt) {
      const p = el.props, w = waveform(rt), mid = el.h / 2; ctx.strokeStyle = p.color; ctx.lineWidth = p.width; ctx.lineJoin = 'round'; ctx.beginPath();
      if (!w) { ctx.moveTo(0, mid); ctx.lineTo(el.w, mid); ctx.stroke(); return; }
      const n = 256, step = Math.floor(w.length / n);
      for (let i = 0; i < n; i++) { const v = clamp(w[i * step] * p.sensitivity / 100, -1, 1), x = i / (n - 1) * el.w; ctx.lineTo(x, mid + v * mid * 0.9 * Math.sin(i / (n - 1) * Math.PI)); }
      ctx.stroke();
    },
  });

  add('vizRadialWave', {
    label: 'Circle waveform', cat: VZ, icon: 'visualizer', size: [420, 420], desc: 'Sound wave wrapped around a circle (nice around a logo)',
    defaults: { color: '#f2f2f7', width: 3, sensitivity: 150, fill: false },
    fields: [F.color('color', 'Color'), F.range('width', 'Line width', 1, 12), F.check('fill', 'Filled'), ...vzF],
    draw(ctx, el, rt, now) {
      const p = el.props, w = waveform(rt), r0 = Math.min(el.w, el.h) * 0.3, n = 180; ctx.translate(el.w / 2, el.h / 2); ctx.rotate(now / 8000);
      ctx.beginPath();
      for (let i = 0; i <= n; i++) { const a = i / n * TAU, v = w ? clamp(w[Math.floor(i / n * (w.length - 1))] * p.sensitivity / 100, -1, 1) : 0, r = r0 + v * r0 * 0.55; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); if (p.fill) { ctx.fillStyle = rgba(p.color, 0.35); ctx.fill(); } ctx.strokeStyle = p.color; ctx.lineWidth = p.width; ctx.stroke();
    },
  });

  add('vizDots', {
    label: 'Dot matrix spectrum', cat: VZ, icon: 'grid', size: [800, 260], desc: 'Columns of dots that light up with the music',
    defaults: { on: '#f2f2f7', off: '#ffffff', offOpacity: 8, columns: 32, rows: 10, sensitivity: 130 },
    fields: [F.color('on', 'Lit color'), F.color('off', 'Unlit color'), F.range('offOpacity', 'Unlit opacity', 0, 40), F.range('columns', 'Columns', 8, 96), F.range('rows', 'Rows', 4, 30), ...vzF],
    draw(ctx, el, rt) {
      const p = el.props, v = spectrum(rt, p.columns, p.sensitivity), cw = el.w / p.columns, ch = el.h / p.rows, r = Math.min(cw, ch) * 0.36;
      for (let c = 0; c < p.columns; c++) { const lit = Math.round(v[c] * p.rows); for (let q = 0; q < p.rows; q++) { ctx.fillStyle = q < lit ? p.on : rgba(p.off, p.offOpacity / 100); ctx.beginPath(); ctx.arc(c * cw + cw / 2, el.h - q * ch - ch / 2, r, 0, TAU); ctx.fill(); } }
    },
  });

  add('vizMountain', {
    label: 'Spectrum hills', cat: VZ, icon: 'wave', size: [900, 260], desc: 'Smooth filled curve of the music\'s frequencies',
    defaults: { color: '#f2f2f7', color2: '#5a5a66', sensitivity: 130, mirror: false },
    fields: [F.color('color', 'Top color'), F.color('color2', 'Bottom color'), F.check('mirror', 'Mirror (center)'), ...vzF],
    draw(ctx, el, rt) {
      const p = el.props, n = 48, v = spectrum(rt, n, p.sensitivity), g = ctx.createLinearGradient(0, 0, 0, el.h);
      g.addColorStop(0, p.color); g.addColorStop(1, rgba(p.color2, 0.2)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, el.h);
      const val = (i) => p.mirror ? v[Math.abs(Math.round((i / n) * 2 * n - n)) % n] : v[i];
      for (let i = 0; i <= n; i++) { const x = i / n * el.w, y = el.h - Math.max(0.02, val(Math.min(n - 1, i))) * el.h * 0.95; if (i === 0) ctx.lineTo(x, y); else { const px = (i - 0.5) / n * el.w; ctx.quadraticCurveTo(px, el.h - Math.max(0.02, val(i - 1)) * el.h * 0.95, x, y); } }
      ctx.lineTo(el.w, el.h); ctx.closePath(); ctx.fill();
    },
  });

  add('vizLED', {
    label: 'LED level meters', cat: VZ, icon: 'stats', size: [260, 520], desc: 'Studio-style green/yellow/red stacked meters',
    defaults: { bars: 2, segments: 20, sensitivity: 130 },
    fields: [F.range('bars', 'Meters', 1, 8), F.range('segments', 'Segments', 6, 40), ...vzF],
    draw(ctx, el, rt) {
      const p = el.props, v = spectrum(rt, Math.max(2, p.bars * 2), p.sensitivity), gap = el.w * 0.06, bw = (el.w - gap * (p.bars + 1)) / p.bars, sh = el.h / p.segments;
      rt.peak = rt.peak || [];
      for (let b = 0; b < p.bars; b++) {
        const val = Math.max(v[b * 2], v[b * 2 + 1] || 0), lit = Math.round(val * p.segments); rt.peak[b] = Math.max(lit, (rt.peak[b] || 0) - 0.15);
        for (let s = 0; s < p.segments; s++) {
          const k = s / p.segments, col = k > 0.85 ? '#ff453a' : k > 0.65 ? '#ffd60a' : '#30d158', on = s < lit || s === Math.floor(rt.peak[b]);
          ctx.fillStyle = on ? col : rgba(col, 0.1); K.rr(ctx, gap + b * (bw + gap), el.h - (s + 1) * sh + sh * 0.12, bw, sh * 0.76, sh * 0.15); ctx.fill();
        }
      }
    },
  });

  add('vizVU', {
    label: 'VU needle meter', cat: VZ, icon: 'goal', size: [440, 280], desc: 'Old-school analog loudness needle',
    defaults: { face: '#f5ecd2', ink: '#2c2c2c', needle: '#c0392b', sensitivity: 140 },
    fields: [F.color('face', 'Face color'), F.color('ink', 'Markings'), F.color('needle', 'Needle'), ...vzF],
    draw(ctx, el, rt) {
      const p = el.props, lv = level(rt, p.sensitivity), w = el.w, h = el.h;
      ctx.fillStyle = '#1c1c1e'; K.rr(ctx, 0, 0, w, h, h * 0.08); ctx.fill();
      ctx.fillStyle = p.face; K.rr(ctx, w * 0.04, h * 0.06, w * 0.92, h * 0.88, h * 0.06); ctx.fill();
      const cx = w / 2, cy = h * 0.95, r = h * 0.72, a0 = -Math.PI * 0.78, a1 = -Math.PI * 0.22;
      ctx.lineWidth = h * 0.012; ctx.strokeStyle = p.ink; ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke();
      ctx.strokeStyle = '#c0392b'; ctx.lineWidth = h * 0.025; ctx.beginPath(); ctx.arc(cx, cy, r, lerp(a0, a1, 0.75), a1); ctx.stroke();
      ctx.strokeStyle = p.ink; ctx.lineWidth = h * 0.01;
      for (let i = 0; i <= 10; i++) { const a = lerp(a0, a1, i / 10), r1 = r * (i % 5 ? 0.92 : 0.86); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke(); }
      ctx.fillStyle = p.ink; text(ctx, 'VU', cx, h * 0.62, h * 0.12, { font: 'Georgia', weight: 700 });
      rt.n = rt.n == null ? 0 : lerp(rt.n, lv, 0.25); const a = lerp(a0, a1, clamp(rt.n, 0, 1));
      ctx.strokeStyle = p.needle; ctx.lineWidth = h * 0.012; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r * 1.02); ctx.stroke();
      ctx.fillStyle = '#1c1c1e'; ctx.beginPath(); ctx.arc(cx, cy, h * 0.05, 0, TAU); ctx.fill();
    },
  });

  add('vizPulse', {
    label: 'Beat pulse', cat: VZ, icon: 'record', size: [360, 360], desc: 'Circle that thumps with the bass (put your logo on top)',
    defaults: { color: '#f2f2f7', rings: true, sensitivity: 160 },
    fields: [F.color('color', 'Color'), F.check('rings', 'Ripple rings'), ...vzF],
    draw(ctx, el, rt, now) {
      const p = el.props, v = spectrum(rt, 16, p.sensitivity), bass = (v[0] + v[1] + v[2]) / 3, r0 = Math.min(el.w, el.h) / 2;
      ctx.translate(el.w / 2, el.h / 2); rt.rings = rt.rings || []; rt.lastBeat = rt.lastBeat || 0;
      if (p.rings && bass > 0.7 && now - rt.lastBeat > 250) { rt.rings.push(now); rt.lastBeat = now; }
      rt.rings = rt.rings.filter((t) => { const k = (now - t) / 900; if (k > 1) return false; ctx.strokeStyle = rgba(p.color, 1 - k); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r0 * (0.5 + k * 0.48), 0, TAU); ctx.stroke(); return true; });
      ctx.fillStyle = rgba(p.color, 0.85); ctx.beginPath(); ctx.arc(0, 0, r0 * (0.38 + bass * 0.12), 0, TAU); ctx.fill();
    },
  });

  add('vizPills', {
    label: 'Rounded bars + peaks', cat: VZ, icon: 'visualizer', size: [900, 260], desc: 'Pill-shaped bars with falling peak markers',
    defaults: { color: '#f2f2f7', peak: '#ff453a', bars: 40, sensitivity: 130 },
    fields: [F.color('color', 'Bar color'), F.color('peak', 'Peak color'), F.range('bars', 'Bars', 8, 96), ...vzF],
    draw(ctx, el, rt) {
      const p = el.props, v = spectrum(rt, p.bars, p.sensitivity), slot = el.w / p.bars, bw = slot * 0.6; rt.pk = rt.pk && rt.pk.length === p.bars ? rt.pk : new Float32Array(p.bars);
      for (let i = 0; i < p.bars; i++) {
        const h = Math.max(bw, v[i] * el.h * 0.9), x = i * slot + (slot - bw) / 2; rt.pk[i] = Math.max(v[i], rt.pk[i] - 0.008);
        ctx.fillStyle = p.color; K.rr(ctx, x, el.h - h, bw, h, bw / 2); ctx.fill();
        ctx.fillStyle = p.peak; K.rr(ctx, x, el.h - Math.max(bw, rt.pk[i] * el.h * 0.9) - bw * 0.9, bw, bw * 0.45, bw * 0.2); ctx.fill();
      }
    },
  });

  add('vizLevel', {
    label: 'Loudness bar', cat: VZ, icon: 'stats', size: [700, 60], desc: 'Horizontal bar showing how loud the stream is',
    defaults: { color: '#30d158', hot: '#ff453a', bg: '#ffffff', bgOpacity: 10, sensitivity: 140 },
    fields: [F.color('color', 'Normal color'), F.color('hot', 'Loud color'), F.color('bg', 'Track'), F.range('bgOpacity', 'Track opacity', 0, 100), ...vzF],
    draw(ctx, el, rt) {
      const p = el.props, lv = level(rt, p.sensitivity), r = el.h / 2;
      ctx.fillStyle = rgba(p.bg, p.bgOpacity / 100); K.rr(ctx, 0, 0, el.w, el.h, r); ctx.fill();
      const g = ctx.createLinearGradient(0, 0, el.w, 0); g.addColorStop(0, p.color); g.addColorStop(0.7, p.color); g.addColorStop(1, p.hot);
      ctx.save(); K.rr(ctx, 0, 0, el.w, el.h, r); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(0, 0, el.w * lv, el.h); ctx.restore();
    },
  });
})();
