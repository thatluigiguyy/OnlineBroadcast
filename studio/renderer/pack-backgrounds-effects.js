/* Element pack 2: animated backgrounds and effects. */
(function () {
  const { add, F, K, clamp, lerp, TAU, rgba, mix, rng, noise2, particles, dt } = window.Pack;
  const BG = 'Backgrounds', FX = 'Effects';
  const speedF = F.range('speed', 'Speed', 0, 100);
  const full = [1920, 1080];
  const offscreen = (rt, name, w, h) => {
    const c = rt[name] || (rt[name] = document.createElement('canvas'));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return c;
  };

  // ---------------- backgrounds ----------------
  add('bgWaves', {
    label: 'Waves', cat: BG, icon: 'wave', size: full, desc: 'Layers of soft rolling waves',
    defaults: { top: '#0f1720', bottom: '#1f3a4d', wave: '#9ec9e6', layers: 5, speed: 30 },
    fields: [F.color('top', 'Sky color'), F.color('bottom', 'Deep color'), F.color('wave', 'Wave color'), F.range('layers', 'Layers', 1, 10), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h, t = now / 1000 * p.speed / 30;
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, p.top); g.addColorStop(1, p.bottom); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < p.layers; i++) {
        const k = (i + 1) / p.layers, base = h * (0.35 + 0.6 * k), amp = h * 0.04 * (1 - k * 0.4), f = 2 + i * 0.7;
        ctx.fillStyle = rgba(p.wave, 0.08 + 0.1 * k); ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += w / 60) ctx.lineTo(x, base + Math.sin(x / w * TAU * f / 2 + t * (0.6 + i * 0.25) + i) * amp + Math.sin(x / w * TAU * f + t * 0.9) * amp * 0.4);
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      }
    },
  });

  add('bgRetroGrid', {
    label: 'Retro grid', cat: BG, icon: 'grid', size: full, desc: 'Endless perspective grid rolling toward you',
    defaults: { sky: '#120b1f', floor: '#05030a', line: '#ff4fb0', sun: true, sunColor: '#ffb340', speed: 40 },
    fields: [F.color('sky', 'Sky'), F.color('floor', 'Floor'), F.color('line', 'Grid lines'), F.check('sun', 'Sun'), F.color('sunColor', 'Sun color'), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h, hz = h * 0.52;
      const g = ctx.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, p.sky); g.addColorStop(1, K.shade(p.sky, 30)); ctx.fillStyle = g; ctx.fillRect(0, 0, w, hz);
      if (p.sun) {
        const r = h * 0.2, cx = w / 2, cy = hz - r * 0.15, sg = ctx.createLinearGradient(0, cy - r, 0, cy + r); sg.addColorStop(0, p.sunColor); sg.addColorStop(1, K.shade(p.sunColor, -90));
        ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip(); ctx.fillStyle = sg; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        ctx.fillStyle = p.sky; for (let i = 0; i < 6; i++) { const yy = cy + r * (0.05 + i * 0.16), hh = r * (0.02 + i * 0.018); ctx.fillRect(cx - r, yy, r * 2, hh); } ctx.restore();
      }
      ctx.fillStyle = p.floor; ctx.fillRect(0, hz, w, h - hz);
      ctx.strokeStyle = p.line; ctx.lineWidth = Math.max(1, h / 540);
      const off = (now / 1000 * p.speed / 40) % 1;
      for (let i = 0; i < 24; i++) { const z = (i + 1 - off) / 24, y = hz + (h - hz) * Math.pow(z, 2.2); ctx.globalAlpha = clamp(z * 1.6, 0, 1); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.globalAlpha = 1;
      for (let i = -20; i <= 20; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + i * w * 0.012, hz); ctx.lineTo(w / 2 + i * w * 0.16, h); ctx.stroke(); }
      ctx.fillStyle = p.line; ctx.fillRect(0, hz - 1, w, Math.max(2, h / 400));
    },
  });

  add('bgDots', {
    label: 'Dot pattern', cat: BG, icon: 'grid', size: full, desc: 'Grid of dots that ripple in size',
    defaults: { bg: '#141418', dot: '#ffffff', dotOpacity: 22, spacing: 48, speed: 30 },
    fields: [F.color('bg', 'Background'), F.color('dot', 'Dot color'), F.range('dotOpacity', 'Dot opacity', 2, 100), F.range('spacing', 'Spacing', 16, 160), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, s = p.spacing, t = now / 1000 * p.speed / 30;
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, el.w, el.h); ctx.fillStyle = rgba(p.dot, p.dotOpacity / 100);
      for (let y = s / 2; y < el.h; y += s) for (let x = s / 2; x < el.w; x += s) {
        const r = s * (0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2 - (x + y) / (s * 6))));
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
    },
  });

  add('bgStripes', {
    label: 'Moving stripes', cat: BG, icon: 'grid', size: full, desc: 'Diagonal candy stripes sliding past',
    defaults: { c1: '#1c1c22', c2: '#26262e', width: 80, angle: 35, speed: 30 },
    fields: [F.color('c1', 'Color 1'), F.color('c2', 'Color 2'), F.range('width', 'Stripe width', 10, 300), F.range('angle', 'Angle', 0, 180), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, d = Math.hypot(el.w, el.h), off = (now / 1000 * p.speed * 2) % (p.width * 2);
      ctx.fillStyle = p.c1; ctx.fillRect(0, 0, el.w, el.h);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, el.w, el.h); ctx.clip(); ctx.translate(el.w / 2, el.h / 2); ctx.rotate(p.angle * Math.PI / 180);
      ctx.fillStyle = p.c2; for (let x = -d - p.width * 2 + off; x < d; x += p.width * 2) ctx.fillRect(x, -d, p.width, d * 2);
      ctx.restore();
    },
  });

  add('bgCheckers', {
    label: 'Checkerboard', cat: BG, icon: 'grid', size: full, desc: 'Scrolling checkerboard',
    defaults: { c1: '#202026', c2: '#2b2b33', size: 90, speed: 20 },
    fields: [F.color('c1', 'Color 1'), F.color('c2', 'Color 2'), F.range('size', 'Square size', 10, 400), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, s = p.size, o = (now / 1000 * p.speed) % (s * 2);
      ctx.fillStyle = p.c1; ctx.fillRect(0, 0, el.w, el.h); ctx.fillStyle = p.c2;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, el.w, el.h); ctx.clip();
      for (let y = -s * 2 + o; y < el.h; y += s) for (let x = -s * 2 + o; x < el.w; x += s) if ((Math.round((x - o) / s) + Math.round((y - o) / s)) % 2 === 0) ctx.fillRect(x, y, s, s);
      ctx.restore();
    },
  });

  add('bgBokeh', {
    label: 'Bokeh lights', cat: BG, icon: 'particles', size: full, desc: 'Soft out-of-focus circles drifting slowly',
    defaults: { bg: '#0d0d12', c1: '#f2f2f7', c2: '#8e8e93', count: 40, speed: 20 },
    fields: [F.color('bg', 'Background'), F.color('c1', 'Color 1'), F.color('c2', 'Color 2'), F.range('count', 'Amount', 5, 150), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, d = dt(rt, now);
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, el.w, el.h);
      for (const q of particles(rt, p.count, () => ({ x: Math.random(), y: Math.random(), r: 0.02 + Math.random() * 0.08, a: 0.05 + Math.random() * 0.18, c: Math.random(), vx: (Math.random() - 0.5), vy: (Math.random() - 0.5), ph: Math.random() * TAU }))) {
        q.x += q.vx * d * p.speed / 2000; q.y += q.vy * d * p.speed / 2000;
        if (q.x < -0.1) q.x = 1.1; if (q.x > 1.1) q.x = -0.1; if (q.y < -0.1) q.y = 1.1; if (q.y > 1.1) q.y = -0.1;
        const r = q.r * el.h, x = q.x * el.w, y = q.y * el.h, col = q.c < 0.5 ? p.c1 : p.c2;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, q.a * (0.7 + 0.3 * Math.sin(now / 1500 + q.ph)))); g.addColorStop(0.8, rgba(col, q.a * 0.6)); g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
    },
  });

  add('bgStarfield', {
    label: 'Starfield warp', cat: BG, icon: 'star', size: full, desc: 'Flying through space past streaking stars',
    defaults: { bg: '#020205', star: '#ffffff', count: 300, speed: 40, trails: true },
    fields: [F.color('bg', 'Space color'), F.color('star', 'Star color'), F.range('count', 'Stars', 20, 1200), speedF, F.check('trails', 'Streaks')],
    draw(ctx, el, rt, now) {
      const p = el.props, d = dt(rt, now), cx = el.w / 2, cy = el.h / 2, f = Math.max(el.w, el.h) * 0.5;
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, el.w, el.h); ctx.strokeStyle = p.star; ctx.fillStyle = p.star; ctx.lineCap = 'round';
      for (const s of particles(rt, p.count, () => ({ x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, z: Math.random() }))) {
        const pz = s.z; s.z -= d * p.speed / 100;
        if (s.z <= 0.02) { s.x = (Math.random() - 0.5) * 2; s.y = (Math.random() - 0.5) * 2; s.z = 1; continue; }
        const x = cx + s.x / s.z * f * 0.5, y = cy + s.y / s.z * f * 0.5, px = cx + s.x / pz * f * 0.5, py = cy + s.y / pz * f * 0.5;
        if (x < 0 || x > el.w || y < 0 || y > el.h) { s.z = 1; continue; }
        const size = (1 - s.z) * 3 + 0.4; ctx.globalAlpha = clamp(1 - s.z, 0.1, 1);
        if (p.trails) { ctx.lineWidth = size; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke(); } else { ctx.beginPath(); ctx.arc(x, y, size, 0, TAU); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    },
  });

  add('bgCodeRain', {
    label: 'Code rain', cat: BG, icon: 'grid', size: full, desc: 'Falling columns of characters',
    defaults: { bg: '#020604', color: '#3dff7a', size: 22, speed: 40 },
    fields: [F.color('bg', 'Background'), F.color('color', 'Character color'), F.range('size', 'Character size', 8, 60), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, s = p.size, cols = Math.ceil(el.w / s), d = dt(rt, now), chars = '01ABCDEFGHJKLMNPRSTUVXYZ<>=+*#$%&@';
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, el.w, el.h);
      if (!rt.cols || rt.cols.length !== cols) rt.cols = Array.from({ length: cols }, () => ({ y: Math.random() * el.h, v: 0.5 + Math.random(), len: 8 + Math.floor(Math.random() * 20), seed: Math.random() * 1000 }));
      ctx.font = `600 ${s}px Consolas, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      rt.cols.forEach((c, i) => {
        c.y += d * p.speed * 6 * c.v; if (c.y - c.len * s > el.h) { c.y = -Math.random() * el.h * 0.5; c.len = 8 + Math.floor(Math.random() * 20); }
        for (let j = 0; j < c.len; j++) {
          const y = c.y - j * s; if (y < -s || y > el.h) continue;
          ctx.fillStyle = j === 0 ? '#ffffff' : rgba(p.color, 1 - j / c.len);
          ctx.fillText(chars[Math.floor(c.seed + j * 7 + now / (120 + (j % 5) * 40)) % chars.length], i * s + s / 2, y);
        }
      });
    },
  });

  add('bgTopo', {
    label: 'Topographic lines', cat: BG, icon: 'wave', size: full, desc: 'Slowly shifting map contour lines',
    defaults: { bg: '#121216', line: '#ffffff', lineOpacity: 18, levels: 12, scale: 3, speed: 20 },
    fields: [F.color('bg', 'Background'), F.color('line', 'Line color'), F.range('lineOpacity', 'Line opacity', 2, 100), F.range('levels', 'Lines', 3, 30), F.range('scale', 'Zoom', 1, 10), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props;
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, el.w, el.h);
      if (!rt.paths || now - rt.at > 120) { // recompute contours a few times a second
        rt.at = now; const z = now / 1000 * p.speed / 200, gx = 96, gy = Math.round(96 * el.h / el.w), sx = el.w / gx, sy = el.h / gy, sc = p.scale / gx * 3;
        const v = []; for (let j = 0; j <= gy; j++) { v[j] = []; for (let i = 0; i <= gx; i++) v[j][i] = noise2(i * sc + z, j * sc - z * 0.6) * 0.65 + noise2(i * sc * 2.3 - z, j * sc * 2.3) * 0.35; }
        const path = new Path2D();
        for (let l = 1; l < p.levels; l++) {
          const th = l / p.levels;
          for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
            const a = v[j][i], b = v[j][i + 1], c = v[j + 1][i + 1], d = v[j + 1][i];
            const pts = [];
            const e = (v1, v2, x1, y1, x2, y2) => { if ((v1 < th) !== (v2 < th)) { const k = (th - v1) / (v2 - v1); pts.push([(x1 + (x2 - x1) * k) * sx, (y1 + (y2 - y1) * k) * sy]); } };
            e(a, b, i, j, i + 1, j); e(b, c, i + 1, j, i + 1, j + 1); e(c, d, i + 1, j + 1, i, j + 1); e(d, a, i, j + 1, i, j);
            for (let q = 0; q + 1 < pts.length; q += 2) { path.moveTo(pts[q][0], pts[q][1]); path.lineTo(pts[q + 1][0], pts[q + 1][1]); }
          }
        }
        rt.paths = path;
      }
      ctx.strokeStyle = rgba(p.line, p.lineOpacity / 100); ctx.lineWidth = Math.max(1, el.h / 700); ctx.stroke(rt.paths);
    },
  });

  add('bgHex', {
    label: 'Hexagon grid', cat: BG, icon: 'grid', size: full, desc: 'Honeycomb cells that light up in waves',
    defaults: { bg: '#101014', line: '#ffffff', fill: '#8e8e93', size: 60, speed: 30 },
    fields: [F.color('bg', 'Background'), F.color('line', 'Outline'), F.color('fill', 'Highlight'), F.range('size', 'Cell size', 15, 200), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, r = p.size / 2, hw = Math.sqrt(3) * r, t = now / 1000 * p.speed / 30;
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, el.w, el.h); ctx.lineWidth = Math.max(1, r * 0.04);
      for (let row = -1, y = 0; y < el.h + r * 2; row++, y = row * r * 1.5) for (let col = -1; col * hw < el.w + hw; col++) {
        const x = col * hw + (row % 2 ? hw / 2 : 0), k = 0.5 + 0.5 * Math.sin(t * 1.5 - x / el.w * 6 + noise2(col * 0.4, row * 0.4) * 6);
        ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94); } ctx.closePath();
        ctx.fillStyle = rgba(p.fill, Math.pow(k, 6) * 0.35); ctx.fill(); ctx.strokeStyle = rgba(p.line, 0.08 + k * 0.08); ctx.stroke();
      }
    },
  });

  add('bgPlasma', {
    label: 'Plasma', cat: BG, icon: 'color', size: full, desc: 'Smooth swirling color field',
    defaults: { c1: '#1a1a2e', c2: '#5c5c70', c3: '#c7c7cc', speed: 30 },
    fields: [F.color('c1', 'Color 1'), F.color('c2', 'Color 2'), F.color('c3', 'Color 3'), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, W = 160, H = Math.max(9, Math.round(160 * el.h / el.w)), cv = offscreen(rt, 'cv', W, H), c = cv.getContext('2d');
      const img = rt.img && rt.img.width === W && rt.img.height === H ? rt.img : (rt.img = c.createImageData(W, H)), d = img.data, t = now / 1000 * p.speed / 30;
      const pal = [p.c1, p.c2, p.c3].map((h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = (Math.sin(x / 16 + t) + Math.sin(y / 11 - t * 0.7) + Math.sin((x + y) / 22 + t * 0.5) + Math.sin(Math.hypot(x - W / 2, y - H / 2) / 9 - t)) / 8 + 0.5;
        const k = v * 2, a = k < 1 ? pal[0] : pal[1], b = k < 1 ? pal[1] : pal[2], f = k < 1 ? k : k - 1, o = (y * W + x) * 4;
        d[o] = a[0] + (b[0] - a[0]) * f; d[o + 1] = a[1] + (b[1] - a[1]) * f; d[o + 2] = a[2] + (b[2] - a[2]) * f; d[o + 3] = 255;
      }
      c.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(cv, 0, 0, el.w, el.h);
    },
  });

  add('bgMesh', {
    label: 'Mesh gradient', cat: BG, icon: 'color', size: full, desc: 'Big soft color blobs blending and moving',
    defaults: { bg: '#141418', c1: '#6e6e80', c2: '#c7c7d1', c3: '#3a3a48', c4: '#9a9aa8', speed: 20 },
    fields: [F.color('bg', 'Base'), F.color('c1', 'Color 1'), F.color('c2', 'Color 2'), F.color('c3', 'Color 3'), F.color('c4', 'Color 4'), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, t = now / 1000 * p.speed / 40;
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, el.w, el.h);
      [p.c1, p.c2, p.c3, p.c4].forEach((c, i) => {
        const x = el.w * (0.5 + 0.38 * Math.sin(t * (0.5 + i * 0.13) + i * 1.7)), y = el.h * (0.5 + 0.38 * Math.cos(t * (0.4 + i * 0.11) + i * 2.3)), r = Math.max(el.w, el.h) * 0.55;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(c, 0.75)); g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, el.w, el.h);
      });
    },
  });

  add('bgClouds', {
    label: 'Drifting clouds', cat: BG, icon: 'cloud', size: full, desc: 'Puffy clouds floating across a sky',
    defaults: { skyTop: '#5ea4e8', skyBottom: '#cde6fb', cloud: '#ffffff', count: 9, speed: 20 },
    fields: [F.color('skyTop', 'Sky top'), F.color('skyBottom', 'Sky bottom'), F.color('cloud', 'Cloud color'), F.range('count', 'Clouds', 1, 30), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, d = dt(rt, now), g = ctx.createLinearGradient(0, 0, 0, el.h);
      g.addColorStop(0, p.skyTop); g.addColorStop(1, p.skyBottom); ctx.fillStyle = g; ctx.fillRect(0, 0, el.w, el.h);
      for (const c of particles(rt, p.count, (first) => ({ x: first ? Math.random() : -0.3, y: Math.random() * 0.7, s: 0.5 + Math.random(), seed: Math.random() * 1000 }))) {
        c.x += d * p.speed / 3000 * (0.6 + c.s * 0.4); if (c.x > 1.3) { c.x = -0.3; c.y = Math.random() * 0.7; }
        const x = c.x * el.w, y = c.y * el.h, s = el.h * 0.09 * c.s, r = rng(Math.floor(c.seed));
        ctx.fillStyle = rgba(K.shade(p.cloud, -25), 0.9); ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.arc(x + (r() - 0.5) * s * 3, y + s * 0.25 + r() * s * 0.3, s * (0.6 + r() * 0.5), 0, TAU); ctx.fill();
        const r2 = rng(Math.floor(c.seed)); ctx.fillStyle = p.cloud; ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.arc(x + (r2() - 0.5) * s * 3, y + r2() * s * 0.3, s * (0.6 + r2() * 0.5), 0, TAU); ctx.fill();
      }
    },
  });

  add('bgCity', {
    label: 'City at night', cat: BG, icon: 'grid', size: full, desc: 'Skyline silhouette with twinkling windows',
    defaults: { skyTop: '#05060f', skyBottom: '#1f2340', building: '#0a0b14', window: '#ffd27a', stars: true },
    fields: [F.color('skyTop', 'Sky top'), F.color('skyBottom', 'Sky bottom'), F.color('building', 'Buildings'), F.color('window', 'Window light'), F.check('stars', 'Stars')],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h, g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, p.skyTop); g.addColorStop(1, p.skyBottom); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const r = rng(42);
      if (p.stars) { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h * 0.6; ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(now / 900 + i)); ctx.fillRect(x, y, 2, 2); } ctx.globalAlpha = 1; }
      for (const layer of [0, 1]) {
        let x = -r() * 60; const rr2 = rng(layer ? 99 : 7);
        while (x < w) {
          const bw = w * (0.04 + rr2() * 0.07), bh = h * (layer ? 0.25 + rr2() * 0.35 : 0.35 + rr2() * 0.4), top = h - bh;
          ctx.fillStyle = layer ? K.shade(p.building, -4) : K.shade(p.building, 14); ctx.fillRect(x, top, bw, bh);
          if (layer) {
            const cw = bw / 6, ch = h * 0.022;
            for (let yy = top + ch; yy < h - ch; yy += ch * 1.8) for (let xx = x + cw * 0.6; xx < x + bw - cw; xx += cw * 1.5) {
              const s = rr2(); if (s < 0.45) continue;
              const on = Math.sin(now / 4000 + s * 400) > -0.6; ctx.fillStyle = on ? rgba(p.window, 0.55 + s * 0.4) : 'rgba(255,255,255,0.04)'; ctx.fillRect(xx, yy, cw, ch);
            }
          }
          x += bw + w * 0.004;
        }
      }
    },
  });

  add('bgMountains', {
    label: 'Mountains', cat: BG, icon: 'wave', size: full, desc: 'Layered mountain ranges with slow parallax',
    defaults: { skyTop: '#f6c28b', skyBottom: '#f8e5cf', far: '#9a8fb0', near: '#2d2840', layers: 4, speed: 10 },
    fields: [F.color('skyTop', 'Sky top'), F.color('skyBottom', 'Sky bottom'), F.color('far', 'Far mountains'), F.color('near', 'Near mountains'), F.range('layers', 'Layers', 2, 7), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h, g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, p.skyTop); g.addColorStop(1, p.skyBottom); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < p.layers; i++) {
        const k = i / Math.max(1, p.layers - 1), base = h * (0.45 + k * 0.35), amp = h * (0.22 - k * 0.08), off = now / 1000 * p.speed * (0.2 + k) * 3;
        ctx.fillStyle = mix(p.far, p.near, k); ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += w / 120) ctx.lineTo(x, base - (noise2((x + off) / (w * 0.18) + i * 10, i) * 0.8 + noise2((x + off) / (w * 0.05), i + 5) * 0.2) * amp);
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      }
    },
  });

  add('bgOcean', {
    label: 'Ocean sunset', cat: BG, icon: 'wave', size: full, desc: 'Sun setting over a shimmering sea',
    defaults: { skyTop: '#2a1b4a', skyBottom: '#ff8a5b', sea: '#16304a', sun: '#ffd27a', speed: 20 },
    fields: [F.color('skyTop', 'Sky top'), F.color('skyBottom', 'Horizon'), F.color('sea', 'Sea'), F.color('sun', 'Sun'), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h, hz = h * 0.6, g = ctx.createLinearGradient(0, 0, 0, hz);
      g.addColorStop(0, p.skyTop); g.addColorStop(1, p.skyBottom); ctx.fillStyle = g; ctx.fillRect(0, 0, w, hz);
      const r = h * 0.13; ctx.fillStyle = p.sun; ctx.beginPath(); ctx.arc(w / 2, hz, r, Math.PI, 0); ctx.fill();
      const sg = ctx.createLinearGradient(0, hz, 0, h); sg.addColorStop(0, K.shade(p.sea, 30)); sg.addColorStop(1, p.sea); ctx.fillStyle = sg; ctx.fillRect(0, hz, w, h - hz);
      const t = now / 1000 * p.speed / 20;
      for (let i = 0; i < 26; i++) {
        const y = hz + (h - hz) * Math.pow(i / 26, 1.5) + 4, len = r * (2.2 - i * 0.05) * (0.6 + 0.4 * Math.sin(t * 2 + i * 1.7));
        ctx.fillStyle = rgba(p.sun, 0.7 - i * 0.022); ctx.fillRect(w / 2 - len / 2 + Math.sin(t + i) * r * 0.2, y, len, Math.max(2, h * 0.004 + i * 0.4));
      }
    },
  });

  add('bgSunburst', {
    label: 'Sunburst rays', cat: BG, icon: 'star', size: full, desc: 'Rotating rays from the center (great behind a logo)',
    defaults: { c1: '#26262e', c2: '#1a1a20', rays: 24, speed: 10 },
    fields: [F.color('c1', 'Ray color'), F.color('c2', 'Background'), F.range('rays', 'Rays', 6, 72), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, d = Math.hypot(el.w, el.h), a0 = now / 1000 * p.speed / 100;
      ctx.fillStyle = p.c2; ctx.fillRect(0, 0, el.w, el.h); ctx.fillStyle = p.c1;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, el.w, el.h); ctx.clip(); ctx.translate(el.w / 2, el.h / 2);
      for (let i = 0; i < p.rays; i++) { const a = a0 + i / p.rays * TAU, s = TAU / p.rays / 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, d, a, a + s); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    },
  });

  add('bgLowPoly', {
    label: 'Low-poly', cat: BG, icon: 'shape', size: full, desc: 'Shimmering triangle mosaic',
    defaults: { c1: '#2a2a33', c2: '#5a5a66', cells: 14, speed: 20 },
    fields: [F.color('c1', 'Dark'), F.color('c2', 'Light'), F.range('cells', 'Detail', 4, 40), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, nx = p.cells, ny = Math.max(2, Math.round(nx * el.h / el.w)), t = now / 1000 * p.speed / 30;
      if (!rt.pts || rt.n !== nx + 'x' + ny) { rt.n = nx + 'x' + ny; const r = rng(11); rt.pts = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) rt.pts.push([i / nx + (i && i < nx ? (r() - 0.5) * 0.6 / nx : 0), j / ny + (j && j < ny ? (r() - 0.5) * 0.6 / ny : 0)]); }
      const P = (i, j) => rt.pts[j * (nx + 1) + i];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
        for (const tri of [[a, b, c], [a, c, d]]) {
          const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
          const k = clamp(cy * 0.6 + cx * 0.3 + 0.12 * Math.sin(t + cx * 7 + cy * 5), 0, 1);
          ctx.fillStyle = mix(p.c2, p.c1, k); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1;
          ctx.beginPath(); tri.forEach((q) => ctx.lineTo(q[0] * el.w, q[1] * el.h)); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }
    },
  });

  add('bgLiquidGlass', {
    label: 'Liquid silver', cat: BG, icon: 'drop', size: full, desc: 'Slow liquid-metal blobs in silver tones',
    defaults: { bg: '#18181c', metal: '#e5e5ea', count: 6, speed: 20 },
    fields: [F.color('bg', 'Background'), F.color('metal', 'Metal color'), F.range('count', 'Blobs', 2, 12), speedF],
    draw(ctx, el, rt, now) {
      const p = el.props, t = now / 1000 * p.speed / 40, m = Math.min(el.w, el.h);
      ctx.fillStyle = p.bg; ctx.fillRect(0, 0, el.w, el.h);
      for (let i = 0; i < p.count; i++) {
        const x = el.w * (0.5 + 0.4 * Math.sin(t * (0.3 + i * 0.07) + i * 2)), y = el.h * (0.5 + 0.35 * Math.cos(t * (0.25 + i * 0.05) + i * 3)), r = m * (0.12 + 0.06 * Math.sin(t + i));
        const g = ctx.createLinearGradient(x, y - r, x, y + r);
        g.addColorStop(0, K.shade(p.metal, 25)); g.addColorStop(0.45, K.shade(p.metal, -60)); g.addColorStop(0.55, K.shade(p.metal, -20)); g.addColorStop(1, K.shade(p.metal, -110));
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = r * 0.3; ctx.shadowOffsetY = r * 0.1;
        ctx.fillStyle = g; ctx.beginPath();
        for (let a = 0; a <= 32; a++) { const ang = a / 32 * TAU, rr2 = r * (1 + 0.08 * Math.sin(ang * 3 + t * 2 + i)); ctx.lineTo(x + Math.cos(ang) * rr2, y + Math.sin(ang) * rr2); }
        ctx.fill(); ctx.restore();
        const hi = ctx.createRadialGradient(x - r * 0.3, y - r * 0.45, 0, x - r * 0.3, y - r * 0.45, r * 0.5); hi.addColorStop(0, 'rgba(255,255,255,0.7)'); hi.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hi; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.45, r * 0.5, 0, TAU); ctx.fill();
      }
    },
  });

  add('bgBlueprint', {
    label: 'Blueprint', cat: BG, icon: 'grid', size: full, desc: 'Engineering blueprint grid',
    defaults: { bg: '#123a6b', line: '#ffffff', size: 40 },
    fields: [F.color('bg', 'Paper'), F.color('line', 'Lines'), F.range('size', 'Grid size', 10, 160)],
    draw(ctx, el) {
      const p = el.props, s = p.size; ctx.fillStyle = p.bg; ctx.fillRect(0, 0, el.w, el.h);
      for (let x = 0, i = 0; x <= el.w; x += s, i++) { ctx.fillStyle = rgba(p.line, i % 5 ? 0.08 : 0.2); ctx.fillRect(x, 0, i % 5 ? 1 : 2, el.h); }
      for (let y = 0, i = 0; y <= el.h; y += s, i++) { ctx.fillStyle = rgba(p.line, i % 5 ? 0.08 : 0.2); ctx.fillRect(0, y, el.w, i % 5 ? 1 : 2); }
      const g = ctx.createRadialGradient(el.w / 2, el.h / 2, 0, el.w / 2, el.h / 2, Math.hypot(el.w, el.h) / 2); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, el.w, el.h);
    },
  });

  add('bgStatic', {
    label: 'TV static', cat: BG, icon: 'screen', size: full, desc: 'Old TV snow noise',
    defaults: { tint: '#ffffff', amount: 100 },
    fields: [F.color('tint', 'Tint'), F.range('amount', 'Brightness', 10, 100)],
    draw(ctx, el, rt) {
      const W = 320, H = Math.max(18, Math.round(320 * el.h / el.w)), cv = offscreen(rt, 'cv', W, H), c = cv.getContext('2d');
      const img = rt.img && rt.img.width === W && rt.img.height === H ? rt.img : (rt.img = c.createImageData(W, H)), d = img.data, n = parseInt(el.props.tint.slice(1), 16), k = el.props.amount / 100;
      for (let i = 0; i < d.length; i += 4) { const v = Math.random() * k; d[i] = (n >> 16) * v; d[i + 1] = ((n >> 8) & 255) * v; d[i + 2] = (n & 255) * v; d[i + 3] = 255; }
      c.putImageData(img, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, 0, 0, el.w, el.h); ctx.imageSmoothingEnabled = true;
    },
  });

  // ---------------- effects (transparent overlays) ----------------
  const fxFields = (extra = []) => [F.range('count', 'Amount', 1, 600), speedF, ...extra];
  function fall(key, label, desc, icon, defaults, extra, spawn, step, drawOne) {
    add(key, {
      label, cat: FX, icon, size: full, desc, defaults, fields: fxFields(extra),
      draw(ctx, el, rt, now) {
        const p = el.props, d = dt(rt, now);
        for (const q of particles(rt, p.count, (first) => spawn(first, p))) { step(q, d, p, now); drawOne(ctx, q, el, p, now); }
      },
    });
  }
  const wrapY = (q, first) => { q.y = first ? Math.random() : -0.05; q.x = Math.random(); };

  fall('fxRain', 'Rain', 'Falling raindrops', 'drop', { count: 220, speed: 60, color: '#bcd7ff', angle: 12 }, [F.color('color', 'Color'), F.range('angle', 'Wind', -45, 45)],
    (first) => { const q = { s: 0.5 + Math.random() }; wrapY(q, first); return q; },
    (q, d, p) => { q.y += d * p.speed / 25 * q.s; q.x += d * p.speed / 25 * q.s * Math.tan(p.angle * Math.PI / 180) * 0.56; if (q.y > 1.05) wrapY(q, false); if (q.x > 1.05) q.x -= 1.1; if (q.x < -0.05) q.x += 1.1; },
    (ctx, q, el, p) => { const len = el.h * 0.03 * q.s, a = p.angle * Math.PI / 180; ctx.strokeStyle = rgba(p.color, 0.25 + 0.35 * q.s); ctx.lineWidth = 1 + q.s; ctx.beginPath(); ctx.moveTo(q.x * el.w, q.y * el.h); ctx.lineTo(q.x * el.w - Math.sin(a) * len, q.y * el.h - Math.cos(a) * len); ctx.stroke(); });

  const CONF = ['#ff453a', '#ffd60a', '#30d158', '#0a84ff', '#bf5af2', '#ff9f0a', '#ffffff'];
  fall('fxConfetti', 'Confetti', 'Colorful confetti tumbling down', 'particles', { count: 150, speed: 30, colorful: true, color: '#ffffff' }, [F.check('colorful', 'Rainbow colors'), F.color('color', 'Single color')],
    (first) => { const q = { s: 0.5 + Math.random(), c: CONF[Math.floor(Math.random() * CONF.length)], rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8, ph: Math.random() * TAU, shape: Math.random() < 0.5 }; wrapY(q, first); return q; },
    (q, d, p, now) => { q.y += d * p.speed / 120 * q.s; q.x += Math.sin(now / 700 + q.ph) * d * 0.03; q.rot += q.vr * d; if (q.y > 1.05) wrapY(q, false); },
    (ctx, q, el, p, now) => { const s = el.h * 0.012 * q.s; ctx.save(); ctx.translate(q.x * el.w, q.y * el.h); ctx.rotate(q.rot); ctx.scale(1, Math.abs(Math.cos(now / 300 + q.ph))); ctx.fillStyle = p.colorful ? q.c : p.color; if (q.shape) ctx.fillRect(-s, -s * 0.5, s * 2, s); else { ctx.beginPath(); ctx.arc(0, 0, s * 0.7, 0, TAU); ctx.fill(); } ctx.restore(); });

  fall('fxFireflies', 'Fireflies', 'Little lights wandering and blinking', 'particles', { count: 50, speed: 20, color: '#e8ff8a' }, [F.color('color', 'Color')],
    () => ({ x: Math.random(), y: Math.random(), ph: Math.random() * TAU, a: Math.random() * TAU }),
    (q, d, p, now) => { q.a += (noise2(q.ph * 10, now / 3000) - 0.5) * d * 4; q.x += Math.cos(q.a) * d * p.speed / 2000; q.y += Math.sin(q.a) * d * p.speed / 2000; q.x = (q.x + 1) % 1; q.y = (q.y + 1) % 1; },
    (ctx, q, el, p, now) => { const b = Math.max(0, Math.sin(now / 800 + q.ph)), r = el.h * 0.004 + b * el.h * 0.004; ctx.fillStyle = rgba(p.color, 0.2 + b * 0.8); ctx.beginPath(); ctx.arc(q.x * el.w, q.y * el.h, r, 0, TAU); ctx.fill(); });

  const leafPath = new Path2D('M0 -10 C6 -6 7 4 0 10 C-7 4 -6 -6 0 -10 Z M0 -9 L0 9');
  fall('fxLeaves', 'Falling leaves', 'Autumn leaves swaying down', 'drop', { count: 40, speed: 25, c1: '#e0802f', c2: '#b8471f' }, [F.color('c1', 'Leaf color 1'), F.color('c2', 'Leaf color 2')],
    (first) => { const q = { s: 0.6 + Math.random(), ph: Math.random() * TAU, rot: Math.random() * TAU, c: Math.random() < 0.5 }; wrapY(q, first); return q; },
    (q, d, p, now) => { q.y += d * p.speed / 250 * q.s; q.x += Math.sin(now / 900 + q.ph) * d * 0.05; q.rot += Math.sin(now / 700 + q.ph) * d; if (q.y > 1.05) wrapY(q, false); },
    (ctx, q, el, p) => { const s = el.h * 0.0022 * q.s * 6; ctx.save(); ctx.translate(q.x * el.w, q.y * el.h); ctx.rotate(q.rot); ctx.scale(s / 3, s / 3); ctx.fillStyle = q.c ? p.c1 : p.c2; ctx.fill(leafPath); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.stroke(leafPath); ctx.restore(); });

  fall('fxPetals', 'Cherry blossoms', 'Pink petals drifting in the breeze', 'drop', { count: 60, speed: 20, color: '#ffc0d4' }, [F.color('color', 'Petal color')],
    (first) => { const q = { s: 0.5 + Math.random(), ph: Math.random() * TAU, rot: Math.random() * TAU }; wrapY(q, first); return q; },
    (q, d, p, now) => { q.y += d * p.speed / 300 * q.s; q.x += (0.3 + Math.sin(now / 1100 + q.ph)) * d * 0.04; q.rot += d * 1.5; if (q.y > 1.05 || q.x > 1.05) { wrapY(q, false); q.x = Math.random() * 0.8; } },
    (ctx, q, el, p, now) => { const s = el.h * 0.008 * q.s; ctx.save(); ctx.translate(q.x * el.w, q.y * el.h); ctx.rotate(q.rot); ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.sin(now / 500 + q.ph))); ctx.fillStyle = p.color; ctx.beginPath(); ctx.ellipse(0, 0, s * 1.3, s * 0.8, 0, 0, TAU); ctx.fill(); ctx.fillStyle = rgba('#ffffff', 0.35); ctx.beginPath(); ctx.ellipse(-s * 0.3, -s * 0.2, s * 0.5, s * 0.3, 0, 0, TAU); ctx.fill(); ctx.restore(); });

  fall('fxTwinkle', 'Twinkling stars', 'Four-point stars that twinkle in place', 'star', { count: 70, speed: 30, color: '#ffffff' }, [F.color('color', 'Color')],
    () => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random(), ph: Math.random() * TAU }),
    () => {},
    (ctx, q, el, p, now) => { const k = Math.pow(Math.max(0, Math.sin(now / 1000 * p.speed / 20 + q.ph)), 3), r = el.h * 0.012 * q.s * (0.3 + k); if (k < 0.02) return; ctx.fillStyle = rgba(p.color, 0.3 + 0.7 * k); ctx.save(); ctx.translate(q.x * el.w, q.y * el.h); ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(0, 0, r, 0); ctx.quadraticCurveTo(0, 0, 0, r); ctx.quadraticCurveTo(0, 0, -r, 0); ctx.quadraticCurveTo(0, 0, 0, -r); ctx.fill(); ctx.restore(); });

  add('fxFireworks', {
    label: 'Fireworks', cat: FX, icon: 'star', size: full, desc: 'Rockets bursting into colorful sparks',
    defaults: { rate: 30, colorful: true, color: '#ffd27a' },
    fields: [F.range('rate', 'Launches', 1, 100), F.check('colorful', 'Rainbow colors'), F.color('color', 'Single color')],
    draw(ctx, el, rt, now) {
      const p = el.props, d = dt(rt, now); rt.rk = rt.rk || []; rt.sp = rt.sp || [];
      if (Math.random() < d * p.rate / 15) rt.rk.push({ x: 0.15 + Math.random() * 0.7, y: 1, vy: -(0.7 + Math.random() * 0.35), c: p.colorful ? CONF[Math.floor(Math.random() * 6)] : p.color, top: 0.15 + Math.random() * 0.35 });
      rt.rk = rt.rk.filter((r) => {
        r.y += r.vy * d; r.vy += 0.25 * d;
        ctx.fillStyle = r.c; ctx.fillRect(r.x * el.w - 2, r.y * el.h, 4, el.h * 0.02);
        if (r.y <= r.top || r.vy > -0.1) { const n = 40 + Math.floor(Math.random() * 30); for (let i = 0; i < n; i++) { const a = i / n * TAU, v = 0.12 + Math.random() * 0.12; rt.sp.push({ x: r.x, y: r.y, vx: Math.cos(a) * v * el.h / el.w, vy: Math.sin(a) * v, life: 1, c: r.c }); } return false; }
        return true;
      });
      if (rt.sp.length > 3000) rt.sp.splice(0, rt.sp.length - 3000);
      rt.sp = rt.sp.filter((s) => { s.x += s.vx * d; s.y += s.vy * d; s.vy += 0.12 * d; s.vx *= 0.99; s.life -= d * 0.7; if (s.life <= 0) return false; ctx.fillStyle = rgba(s.c, s.life); ctx.beginPath(); ctx.arc(s.x * el.w, s.y * el.h, Math.max(1, el.h * 0.003 * s.life + 1), 0, TAU); ctx.fill(); return true; });
    },
  });

  add('fxScanlines', {
    label: 'CRT scanlines', cat: FX, icon: 'screen', size: full, desc: 'Old monitor scanlines with a slow rolling bar',
    defaults: { gap: 4, opacity: 25, roll: true },
    fields: [F.range('gap', 'Line spacing', 2, 12), F.range('opacity', 'Strength', 2, 80), F.check('roll', 'Rolling bar')],
    draw(ctx, el, rt, now) {
      const p = el.props; ctx.fillStyle = `rgba(0,0,0,${p.opacity / 100})`;
      for (let y = 0; y < el.h; y += p.gap) ctx.fillRect(0, y, el.w, Math.max(1, p.gap / 2));
      if (p.roll) { const y = (now / 12) % (el.h * 1.4) - el.h * 0.2, g = ctx.createLinearGradient(0, y, 0, y + el.h * 0.15); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, y, el.w, el.h * 0.15); }
    },
  });

  add('fxVignette', {
    label: 'Vignette', cat: FX, icon: 'frame', size: full, desc: 'Darkens the edges to focus the middle',
    defaults: { color: '#000000', strength: 60, size: 60 },
    fields: [F.color('color', 'Color'), F.range('strength', 'Strength', 0, 100), F.range('size', 'Clear area', 10, 95)],
    draw(ctx, el) {
      const p = el.props, r = Math.hypot(el.w, el.h) / 2, g = ctx.createRadialGradient(el.w / 2, el.h / 2, r * p.size / 100 * 0.8, el.w / 2, el.h / 2, r);
      g.addColorStop(0, rgba(p.color, 0)); g.addColorStop(1, rgba(p.color, p.strength / 100)); ctx.fillStyle = g; ctx.fillRect(0, 0, el.w, el.h);
    },
  });

  add('fxGrain', {
    label: 'Film grain', cat: FX, icon: 'screen', size: full, desc: 'Subtle moving film grain over everything',
    defaults: { amount: 12 },
    fields: [F.range('amount', 'Amount', 1, 50)],
    draw(ctx, el, rt, now) {
      if (!rt.frames) { rt.frames = []; for (let f = 0; f < 6; f++) { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); rt.frames.push(c); } }
      const pat = ctx.createPattern(rt.frames[Math.floor(now / 50) % 6], 'repeat');
      ctx.globalAlpha *= el.props.amount / 100; ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = pat; ctx.fillRect(0, 0, el.w, el.h); ctx.globalCompositeOperation = 'source-over';
    },
  });

  fall('fxDust', 'Floating dust', 'Tiny specks drifting in the light', 'particles', { count: 120, speed: 10, color: '#ffffff' }, [F.color('color', 'Color')],
    () => ({ x: Math.random(), y: Math.random(), s: Math.random(), ph: Math.random() * TAU }),
    (q, d, p, now) => { q.x += (noise2(q.ph * 3, now / 4000) - 0.5) * d * p.speed / 200; q.y += (noise2(now / 4000, q.ph * 3) - 0.5) * d * p.speed / 200 - d * 0.002; q.x = (q.x + 1) % 1; q.y = (q.y + 1) % 1; },
    (ctx, q, el, p, now) => { ctx.fillStyle = rgba(p.color, 0.15 + 0.35 * q.s * (0.6 + 0.4 * Math.sin(now / 1200 + q.ph))); ctx.beginPath(); ctx.arc(q.x * el.w, q.y * el.h, 0.8 + q.s * 2, 0, TAU); ctx.fill(); });

  fall('fxEmbers', 'Rising embers', 'Hot sparks floating up', 'particles', { count: 90, speed: 30, c1: '#ffb340', c2: '#ff453a' }, [F.color('c1', 'Hot color'), F.color('c2', 'Cool color')],
    (first) => ({ x: Math.random(), y: first ? Math.random() : 1.05, s: 0.4 + Math.random(), ph: Math.random() * TAU, life: Math.random() }),
    (q, d, p, now) => { q.y -= d * p.speed / 300 * q.s; q.x += Math.sin(now / 600 + q.ph) * d * 0.02; if (q.y < -0.05) { q.y = 1.05; q.x = Math.random(); } },
    (ctx, q, el, p, now) => { const k = clamp(q.y, 0, 1); ctx.fillStyle = mix(p.c2, p.c1, k); ctx.globalAlpha = 0.3 + 0.7 * k * (0.6 + 0.4 * Math.sin(now / 150 + q.ph)); ctx.beginPath(); ctx.arc(q.x * el.w, q.y * el.h, 1 + q.s * 2.5, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; });

  fall('fxBalloons', 'Balloons', 'Party balloons floating up', 'drop', { count: 18, speed: 25, colorful: true, color: '#ff453a' }, [F.check('colorful', 'Rainbow colors'), F.color('color', 'Single color')],
    (first) => ({ x: Math.random(), y: first ? Math.random() * 1.2 : 1.2, s: 0.6 + Math.random() * 0.6, ph: Math.random() * TAU, c: CONF[Math.floor(Math.random() * 6)] }),
    (q, d, p, now) => { q.y -= d * p.speed / 400 * q.s; q.x += Math.sin(now / 1500 + q.ph) * d * 0.01; if (q.y < -0.25) { q.y = 1.2; q.x = Math.random(); } },
    (ctx, q, el, p, now) => {
      const r = el.h * 0.045 * q.s, x = q.x * el.w, y = q.y * el.h, c = p.colorful ? q.c : p.color;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y + r * 1.25); ctx.quadraticCurveTo(x + Math.sin(now / 500 + q.ph) * r * 0.5, y + r * 2.2, x, y + r * 3.2); ctx.stroke();
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.3); g.addColorStop(0, K.shade(c, 70)); g.addColorStop(1, K.shade(c, -50));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.2, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = K.shade(c, -50); ctx.beginPath(); ctx.moveTo(x - r * 0.15, y + r * 1.25); ctx.lineTo(x + r * 0.15, y + r * 1.25); ctx.lineTo(x, y + r * 1.12); ctx.fill();
    });

  add('fxShootingStars', {
    label: 'Shooting stars', cat: FX, icon: 'star', size: full, desc: 'Meteors streaking across the sky now and then',
    defaults: { rate: 20, color: '#ffffff', angle: 30 },
    fields: [F.range('rate', 'How often', 1, 100), F.color('color', 'Color'), F.range('angle', 'Angle', 5, 80)],
    draw(ctx, el, rt, now) {
      const p = el.props, d = dt(rt, now), a = p.angle * Math.PI / 180; rt.m = rt.m || [];
      if (Math.random() < d * p.rate / 40) rt.m.push({ x: Math.random() * 1.2 - 0.1, y: Math.random() * 0.4 - 0.1, v: 0.9 + Math.random() * 0.8, life: 1 });
      rt.m = rt.m.filter((m) => {
        m.x += Math.cos(a) * m.v * d * el.h / el.w; m.y += Math.sin(a) * m.v * d; m.life -= d * 0.9; if (m.life <= 0) return false;
        const x = m.x * el.w, y = m.y * el.h, len = el.h * 0.18 * m.v, g = ctx.createLinearGradient(x, y, x - Math.cos(a) * len, y - Math.sin(a) * len);
        g.addColorStop(0, rgba(p.color, m.life)); g.addColorStop(1, rgba(p.color, 0)); ctx.strokeStyle = g; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * len, y - Math.sin(a) * len); ctx.stroke(); return true;
      });
    },
  });

  fall('fxFog', 'Fog', 'Slow drifting mist', 'cloud', { count: 14, speed: 10, color: '#ffffff', opacity: 30 }, [F.color('color', 'Color'), F.range('opacity', 'Thickness', 2, 100)],
    () => ({ x: Math.random() * 1.4 - 0.2, y: 0.3 + Math.random() * 0.8, s: 0.6 + Math.random() * 0.8 }),
    (q, d, p) => { q.x += d * p.speed / 2500 * q.s; if (q.x > 1.4) q.x = -0.4; },
    (ctx, q, el, p) => { const r = el.h * 0.35 * q.s, x = q.x * el.w, y = q.y * el.h, g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(p.color, p.opacity / 100 * 0.35)); g.addColorStop(1, rgba(p.color, 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); });

  add('fxRipples', {
    label: 'Ripples', cat: FX, icon: 'wave', size: full, desc: 'Rings spreading out like raindrops on water',
    defaults: { rate: 30, color: '#ffffff', size: 30 },
    fields: [F.range('rate', 'How often', 1, 100), F.color('color', 'Color'), F.range('size', 'Ring size', 5, 100)],
    draw(ctx, el, rt, now) {
      const p = el.props, d = dt(rt, now); rt.r = rt.r || [];
      if (Math.random() < d * p.rate / 15) rt.r.push({ x: Math.random(), y: Math.random(), t: 0 });
      ctx.lineWidth = 2; rt.r = rt.r.filter((r) => { r.t += d * 0.6; if (r.t > 1) return false; for (let k = 0; k < 3; k++) { const tt = r.t - k * 0.12; if (tt <= 0) continue; ctx.strokeStyle = rgba(p.color, (1 - tt) * 0.5); ctx.beginPath(); ctx.ellipse(r.x * el.w, r.y * el.h, tt * el.h * p.size / 200, tt * el.h * p.size / 500, 0, 0, TAU); ctx.stroke(); } return true; });
    },
  });

  fall('fxCoins', 'Coin shower', 'Shiny gold coins raining down', 'star', { count: 50, speed: 40, color: '#ffd60a' }, [F.color('color', 'Coin color')],
    (first) => { const q = { s: 0.6 + Math.random() * 0.6, ph: Math.random() * TAU }; wrapY(q, first); return q; },
    (q, d, p) => { q.y += d * p.speed / 120 * q.s; if (q.y > 1.05) wrapY(q, false); },
    (ctx, q, el, p, now) => {
      const r = el.h * 0.018 * q.s, x = q.x * el.w, y = q.y * el.h, sx = Math.abs(Math.cos(now / 250 + q.ph));
      ctx.save(); ctx.translate(x, y); ctx.scale(Math.max(0.08, sx), 1);
      const g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, K.shade(p.color, 60)); g.addColorStop(1, K.shade(p.color, -70));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = K.shade(p.color, -90); ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, TAU); ctx.stroke();
      ctx.restore();
    });

  function flake(ctx, r) {
    for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.25, -r * 0.8); ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.25, -r * 0.8); ctx.stroke(); }
  }
  fall('fxSnowflakes', 'Snowflakes', 'Detailed six-arm snowflakes spinning down', 'particles', { count: 60, speed: 25, color: '#ffffff' }, [F.color('color', 'Color')],
    (first) => { const q = { s: 0.5 + Math.random(), ph: Math.random() * TAU, rot: Math.random() * TAU }; wrapY(q, first); return q; },
    (q, d, p, now) => { q.y += d * p.speed / 300 * q.s; q.x += Math.sin(now / 1300 + q.ph) * d * 0.02; q.rot += d * 0.5; if (q.y > 1.05) wrapY(q, false); },
    (ctx, q, el, p) => { ctx.save(); ctx.translate(q.x * el.w, q.y * el.h); ctx.rotate(q.rot); ctx.strokeStyle = rgba(p.color, 0.5 + q.s * 0.3); ctx.lineWidth = 1 + q.s; ctx.lineCap = 'round'; flake(ctx, el.h * 0.012 * q.s + 4); ctx.restore(); });
})();
