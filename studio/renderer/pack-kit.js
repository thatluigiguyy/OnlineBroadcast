/* Shared helpers for the OnlineBroadcast element packs (pack-*.js).
 * Every element is drawn by hand on the canvas - no emojis, no outside art. */
(function () {
  const K = window.ElementKit, T = window.ElementTypes;
  const DEF_FONT = 'Segoe UI Variable Display';

  function add(key, def) {
    if (T[key]) throw new Error('duplicate element type: ' + key);
    def.icon = def.icon || 'shape';
    def.fields = def.fields || [];
    def.defaults = def.defaults || {};
    // backgrounds, effects and screens never draw outside their own box
    if (def.clip || ['Backgrounds', 'Effects', 'Screens'].includes(def.cat)) {
      const draw = def.draw;
      def.draw = function (ctx, el, rt, now) { ctx.beginPath(); ctx.rect(0, 0, el.w, el.h); ctx.clip(); return draw.call(this, ctx, el, rt, now); };
    }
    T[key] = def;
  }

  // field shortcuts
  const F = {
    color: (key, label) => ({ key, label, type: 'color' }),
    range: (key, label, min, max, step) => ({ key, label, type: 'range', min, max, step }),
    text: (key, label, hint) => ({ key, label, type: 'text', hint }),
    area: (key, label, hint) => ({ key, label, type: 'textarea', hint }),
    num: (key, label, min, max, step) => ({ key, label, type: 'number', min, max, step }),
    check: (key, label) => ({ key, label, type: 'checkbox' }),
    sel: (key, label, options, hint) => ({ key, label, type: 'select', options, hint }),
    font: (key = 'font') => ({ key, label: 'Font', type: 'select', options: K.FONTS }),
    button: (label, action) => ({ key: '_btn_' + label, label, type: 'button', action }),
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;
  function rgba(hex, a) {
    const n = parseInt(String(hex || '#ffffff').slice(1), 16) || 0;
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${clamp(a, 0, 1)})`;
  }
  function mix(h1, h2, t) {
    const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
    const c = (s) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, t));
    return `rgb(${c(16)},${c(8)},${c(0)})`;
  }
  // stable pseudo-random numbers
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // smooth 2D value noise
  const NP = (() => { const r = rng(1337), p = new Uint8Array(512); for (let i = 0; i < 256; i++) p[i] = i; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 256; i++) p[i + 256] = p[i]; return p; })();
  function noise2(x, y) {
    const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255, xf = x - Math.floor(x), yf = y - Math.floor(y);
    const f = (t) => t * t * (3 - 2 * t), u = f(xf), v = f(yf);
    const h = (i, j) => NP[NP[xi + i] + yi + j] / 255;
    return lerp(lerp(h(0, 0), h(1, 0), u), lerp(h(0, 1), h(1, 1), u), v);
  }

  function font(weight, size, family) { return `${weight} ${Math.max(1, size)}px "${family || DEF_FONT}", "Segoe UI", sans-serif`; }
  function text(ctx, s, x, y, size, opts = {}) {
    ctx.font = font(opts.weight || 700, size, opts.font);
    ctx.textAlign = opts.align || 'center'; ctx.textBaseline = opts.base || 'middle';
    if (opts.color) ctx.fillStyle = opts.color;
    if (opts.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = opts.stroke; ctx.strokeStyle = opts.strokeColor || '#000'; ctx.strokeText(s, x, y, opts.maxW); }
    ctx.fillText(s, x, y, opts.maxW);
  }
  function fitSize(ctx, s, maxW, maxSize, weight, family) {
    ctx.font = font(weight || 700, maxSize, family);
    const w = ctx.measureText(s).width;
    return w > maxW ? maxSize * maxW / w : maxSize;
  }
  function card(ctx, w, h, r, color, opacity, rim) {
    ctx.save(); ctx.fillStyle = rgba(color, opacity / 100); K.rr(ctx, 0, 0, w, h, r); ctx.fill();
    if (rim) { ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; K.rr(ctx, 0.75, 0.75, w - 1.5, h - 1.5, r); ctx.stroke(); }
    ctx.restore();
  }
  // rounded rect added to the current path (K.rr starts a new path; this one doesn't, so you can cut holes with evenodd)
  function rrAdd(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function ring(ctx, w, h, r, b, ri) { ctx.beginPath(); rrAdd(ctx, 0, 0, w, h, r); rrAdd(ctx, b, b, w - b * 2, h - b * 2, ri == null ? Math.max(0, r - b) : ri); }
  function lines(s) { return String(s || '').split('\n').map((l) => l.trim()).filter(Boolean); }

  // time in a time zone ('' = this PC)
  const fmtCache = {};
  function timeIn(tz) {
    const d = new Date();
    if (!tz) return { h: d.getHours(), m: d.getMinutes(), s: d.getSeconds(), ms: d.getMilliseconds(), day: d.getDay(), date: d };
    try {
      const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short', hourCycle: 'h23' }));
      const parts = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
      return { h: +parts.hour % 24, m: +parts.minute, s: +parts.second, ms: d.getMilliseconds(), day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday), date: d };
    } catch { return timeIn(''); }
  }
  const pad2 = (n) => String(n).padStart(2, '0');
  function clockStr(t, h24, secs) {
    const h = h24 ? pad2(t.h) : String(((t.h + 11) % 12) + 1);
    return h + ':' + pad2(t.m) + (secs ? ':' + pad2(t.s) : '') + (h24 ? '' : (t.h < 12 ? ' AM' : ' PM'));
  }

  // audio analyser helpers (everything on stream feeds Studio.analyser)
  function spectrum(rt, n, sens) {
    const an = window.Studio.analyser; rt.vals = rt.vals || new Float32Array(n);
    if (rt.vals.length !== n) rt.vals = new Float32Array(n);
    if (!an) return rt.vals;
    rt.freq = rt.freq && rt.freq.length === an.frequencyBinCount ? rt.freq : new Uint8Array(an.frequencyBinCount);
    an.getByteFrequencyData(rt.freq);
    const lo = 2, hi = rt.freq.length * 0.7, g = (sens || 100) / 100;
    for (let i = 0; i < n; i++) {
      const a = Math.floor(lo * Math.pow(hi / lo, i / n)), b = Math.max(a + 1, Math.floor(lo * Math.pow(hi / lo, (i + 1) / n)));
      let m = 0; for (let j = a; j < b; j++) m = Math.max(m, rt.freq[j]);
      const v = Math.min(1, (m / 255) * g);
      rt.vals[i] = v > rt.vals[i] ? v : rt.vals[i] * 0.88 + v * 0.12;
    }
    return rt.vals;
  }
  function waveform(rt) {
    const an = window.Studio.analyser; if (!an) return null;
    rt.wave = rt.wave && rt.wave.length === an.fftSize ? rt.wave : new Float32Array(an.fftSize);
    an.getFloatTimeDomainData(rt.wave); return rt.wave;
  }
  function level(rt, sens) {
    const w = waveform(rt); if (!w) return 0;
    let s = 0; for (let i = 0; i < w.length; i += 4) s += w[i] * w[i];
    const v = clamp(Math.sqrt(s / (w.length / 4)) * 4 * (sens || 100) / 100, 0, 1);
    rt.lvl = rt.lvl == null ? v : v > rt.lvl ? v : rt.lvl * 0.9 + v * 0.1;
    return rt.lvl;
  }

  // particle system shared by the effect elements
  function particles(rt, count, make) {
    rt.ps = rt.ps || [];
    while (rt.ps.length < count) rt.ps.push(make(true));
    if (rt.ps.length > count) rt.ps.length = count;
    return rt.ps;
  }
  function dt(rt, now) { const d = rt.last ? Math.min(0.1, (now - rt.last) / 1000) : 0; rt.last = now; return d; }

  window.Pack = { add, F, K, rrAdd, ring, clamp, lerp, TAU, rgba, mix, rng, noise2, font, text, fitSize, card, lines, timeIn, pad2, clockStr, spectrum, waveform, level, particles, dt, DEF_FONT };
})();
