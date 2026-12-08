/* Element pack 1: clocks & timers, text effects. */
(function () {
  const { add, F, K, clamp, lerp, TAU, rgba, text, fitSize, card, lines, timeIn, pad2, clockStr, font } = window.Pack;
  const CC = 'Clocks & Timers', TX = 'Text';
  const TZ_HINT = 'Leave empty for this PC\'s time, or use a zone like America/New_York, Europe/London, Asia/Tokyo.';
  const restart = F.button('Restart', (el) => { el.props.startedAt = Date.now(); });
  function remaining(p) { // countdown helpers share minutes + startedAt (reset when minutes change)
    const start = p.startOnLive && window.Studio.liveSince ? window.Studio.liveSince : (p.startedAt || Date.now());
    const total = Math.max(1, p.minutes) * 60000;
    return { left: Math.max(0, total - (Date.now() - start)), total };
  }
  const mmss = (ms) => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ':' + pad2(m) : m) + ':' + pad2(s % 60); };

  // ---------------- clocks ----------------
  add('clockAnalog', {
    label: 'Analog clock', cat: CC, icon: 'clock', size: [420, 420], desc: 'Classic clock face with smooth hands',
    defaults: { face: '#f2f2f7', faceOpacity: 92, ink: '#1c1c1e', accent: '#ff453a', numbers: true, seconds: true, tz: '' },
    fields: [F.color('face', 'Face'), F.range('faceOpacity', 'Face opacity', 0, 100), F.color('ink', 'Hands & marks'), F.color('accent', 'Second hand'), F.check('numbers', 'Numbers'), F.check('seconds', 'Second hand'), F.text('tz', 'Time zone', TZ_HINT)],
    draw(ctx, el) {
      const p = el.props, r = Math.min(el.w, el.h) / 2 * 0.96, t = timeIn(p.tz);
      ctx.translate(el.w / 2, el.h / 2);
      const g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, rgba(p.face, p.faceOpacity / 100)); g.addColorStop(1, rgba(K.shade(p.face, -40), p.faceOpacity / 100));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.lineWidth = r * 0.03; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke();
      ctx.strokeStyle = p.ink; ctx.lineCap = 'round';
      for (let i = 0; i < 60; i++) {
        const big = i % 5 === 0, a = i / 60 * TAU;
        ctx.lineWidth = big ? r * 0.035 : r * 0.012;
        ctx.beginPath(); ctx.moveTo(Math.sin(a) * r * (big ? 0.8 : 0.86), -Math.cos(a) * r * (big ? 0.8 : 0.86)); ctx.lineTo(Math.sin(a) * r * 0.92, -Math.cos(a) * r * 0.92); ctx.stroke();
      }
      if (p.numbers) { ctx.fillStyle = p.ink; for (let i = 1; i <= 12; i++) { const a = i / 12 * TAU; text(ctx, String(i), Math.sin(a) * r * 0.66, -Math.cos(a) * r * 0.66, r * 0.15, { weight: 600 }); } }
      const sec = t.s + t.ms / 1000, min = t.m + sec / 60, hr = (t.h % 12) + min / 60;
      const hand = (a, len, w, col) => { ctx.save(); ctx.rotate(a); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(0, len * 0.15); ctx.lineTo(0, -len); ctx.stroke(); ctx.restore(); };
      hand(hr / 12 * TAU, r * 0.5, r * 0.06, p.ink); hand(min / 60 * TAU, r * 0.74, r * 0.04, p.ink);
      if (p.seconds) hand(sec / 60 * TAU, r * 0.82, r * 0.015, p.accent);
      ctx.fillStyle = p.seconds ? p.accent : p.ink; ctx.beginPath(); ctx.arc(0, 0, r * 0.045, 0, TAU); ctx.fill();
    },
  });

  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  function digit7(ctx, d, x, y, w, h, on, off) {
    const t = w * 0.18, segs = SEG[d] || '';
    const H = (sx, sy) => { ctx.beginPath(); ctx.moveTo(sx + t / 2, sy); ctx.lineTo(sx + w - t / 2, sy); ctx.lineTo(sx + w - t, sy + t / 2); ctx.lineTo(sx + w - t / 2, sy + t); ctx.lineTo(sx + t / 2, sy + t); ctx.lineTo(sx + t * 0, sy + t / 2); ctx.closePath(); };
    const V = (sx, sy, len) => { ctx.beginPath(); ctx.moveTo(sx + t / 2, sy); ctx.lineTo(sx + t, sy + t / 2); ctx.lineTo(sx + t, sy + len - t / 2); ctx.lineTo(sx + t / 2, sy + len); ctx.lineTo(sx, sy + len - t / 2); ctx.lineTo(sx, sy + t / 2); ctx.closePath(); };
    const half = (h - t) / 2;
    const parts = { a: () => H(x, y), g: () => H(x, y + half), d: () => H(x, y + half * 2), f: () => V(x, y + t / 2, half), b: () => V(x + w - t, y + t / 2, half), e: () => V(x, y + half + t / 2, half), c: () => V(x + w - t, y + half + t / 2, half) };
    for (const s of 'abcdefg') { ctx.fillStyle = segs.includes(s) ? on : off; parts[s](); ctx.fill(); }
  }
  add('clockDigital', {
    label: 'Digital clock (LED)', cat: CC, icon: 'clock', size: [620, 200], desc: 'Seven-segment LED display',
    defaults: { color: '#ffffff', offOpacity: 7, seconds: true, h24: false, blink: true, bgColor: '#0c0c10', bgOpacity: 70, radius: 24, tz: '' },
    fields: [F.color('color', 'Digit color'), F.range('offOpacity', 'Unlit segments', 0, 40), F.check('seconds', 'Show seconds'), F.check('h24', '24-hour'), F.check('blink', 'Blinking colon'), F.color('bgColor', 'Background'), F.range('bgOpacity', 'Background opacity', 0, 100), F.range('radius', 'Corner radius', 0, 100), F.text('tz', 'Time zone', TZ_HINT)],
    draw(ctx, el) {
      const p = el.props, t = timeIn(p.tz);
      card(ctx, el.w, el.h, p.radius, p.bgColor, p.bgOpacity);
      const hh = p.h24 ? t.h : ((t.h + 11) % 12) + 1;
      const groups = [pad2(hh), pad2(t.m)].concat(p.seconds ? [pad2(t.s)] : []);
      const nd = groups.length * 2, nc = groups.length - 1;
      const padX = el.w * 0.06, unit = (el.w - padX * 2) / (nd + nc * 0.45 + (nd - 1) * 0.18);
      const dw = unit, dh = Math.min(el.h * 0.7, dw * 1.9), y = (el.h - dh) / 2;
      const off = rgba(p.color, p.offOpacity / 100);
      let x = padX + ((el.w - padX * 2) - (nd * dw + (nd - 1) * dw * 0.18 + nc * dw * 0.45)) / 2;
      groups.forEach((g, gi) => {
        for (const ch of g) { digit7(ctx, +ch, x, y, dw, dh, p.color, off); x += dw * 1.18; }
        if (gi < groups.length - 1) {
          const on = !p.blink || t.ms < 500; ctx.fillStyle = on ? p.color : off;
          const cx = x + dw * 0.05, r = dw * 0.09;
          ctx.beginPath(); ctx.arc(cx, y + dh * 0.32, r, 0, TAU); ctx.arc(cx, y + dh * 0.7, r, 0, TAU); ctx.fill();
          x += dw * 0.45;
        }
      });
    },
  });

  add('clockFlip', {
    label: 'Flip clock', cat: CC, icon: 'clock', size: [640, 260], desc: 'Split-flap cards that flip every minute',
    defaults: { cardColor: '#2c2c32', textColor: '#f2f2f7', seconds: false, h24: false, font: 'Bahnschrift', tz: '' },
    fields: [F.color('cardColor', 'Card color'), F.color('textColor', 'Number color'), F.check('seconds', 'Show seconds'), F.check('h24', '24-hour'), F.font(), F.text('tz', 'Time zone', TZ_HINT)],
    draw(ctx, el, rt, now) {
      const p = el.props, t = timeIn(p.tz);
      const vals = [pad2(p.h24 ? t.h : ((t.h + 11) % 12) + 1), pad2(t.m)].concat(p.seconds ? [pad2(t.s)] : []);
      rt.prev = rt.prev || vals.slice(); rt.flipAt = rt.flipAt || vals.map(() => -1e9); rt.old = rt.old || vals.slice();
      vals.forEach((v, i) => { if (v !== rt.prev[i]) { rt.old[i] = rt.prev[i]; rt.prev[i] = v; rt.flipAt[i] = now; } });
      const n = vals.length, gap = el.w * 0.04, cw = (el.w - gap * (n - 1)) / n, ch = el.h, r = Math.min(cw, ch) * 0.1;
      vals.forEach((v, i) => {
        const x = i * (cw + gap), k = clamp((now - rt.flipAt[i]) / 500, 0, 1), old = rt.old[i];
        const face = (val, half, scaleY) => {
          ctx.save(); ctx.beginPath(); ctx.rect(x, half === 'top' ? 0 : ch / 2, cw, ch / 2); ctx.clip();
          if (scaleY != null) { ctx.translate(0, ch / 2); ctx.scale(1, Math.max(0.001, scaleY)); ctx.translate(0, -ch / 2); }
          const g = ctx.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, K.shade(p.cardColor, 18)); g.addColorStop(1, K.shade(p.cardColor, -14));
          ctx.fillStyle = g; K.rr(ctx, x, 0, cw, ch, r); ctx.fill();
          ctx.fillStyle = p.textColor; text(ctx, val, x + cw / 2, ch / 2 + ch * 0.03, ch * 0.72, { font: p.font, weight: 700 });
          ctx.restore();
        };
        face(v, 'top'); face(k < 1 ? old : v, 'bottom');
        if (k < 0.5) face(old, 'top', 1 - k * 2); else if (k < 1) face(v, 'bottom', (k - 0.5) * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x, ch / 2 - Math.max(1, ch * 0.008), cw, Math.max(2, ch * 0.016));
      });
    },
  });

  add('clockWorld', {
    label: 'World clocks', cat: CC, icon: 'clock', size: [560, 300], desc: 'Times for several cities at once',
    defaults: { zones: 'Los Angeles | America/Los_Angeles\nNew York | America/New_York\nLondon | Europe/London\nTokyo | Asia/Tokyo', h24: false, textColor: '#ffffff', card: true, font: 'Segoe UI Variable Display' },
    fields: [F.area('zones', 'Cities (Name | Time zone)', 'One per line, e.g. "Berlin | Europe/Berlin".'), F.check('h24', '24-hour'), F.check('card', 'Glass card'), F.color('textColor', 'Text color'), F.font()],
    draw(ctx, el) {
      const p = el.props, rows = lines(p.zones).slice(0, 10).map((l) => { const [n, z] = l.split('|').map((s) => s.trim()); return [n, z || '']; });
      if (p.card) K.glassCard(ctx, el.w, el.h, Math.min(28, el.h * 0.12));
      const pad = el.h * 0.07, rh = (el.h - pad * 2) / Math.max(1, rows.length);
      rows.forEach(([name, tz], i) => {
        const t = timeIn(tz), y = pad + rh * (i + 0.5), day = t.h >= 6 && t.h < 18;
        ctx.fillStyle = day ? '#ffd60a' : '#a5b4fc'; ctx.beginPath(); ctx.arc(pad + rh * 0.2, y, rh * 0.13, 0, TAU); ctx.fill();
        if (!day) { ctx.fillStyle = '#1c1c22'; ctx.beginPath(); ctx.arc(pad + rh * 0.26, y - rh * 0.05, rh * 0.11, 0, TAU); ctx.fill(); }
        ctx.fillStyle = p.textColor; text(ctx, name, pad + rh * 0.5, y, rh * 0.38, { align: 'left', weight: 600, font: p.font, maxW: el.w * 0.5 });
        text(ctx, clockStr(t, p.h24, false), el.w - pad, y, rh * 0.42, { align: 'right', weight: 700, font: p.font });
      });
    },
  });

  add('clockDate', {
    label: 'Date card', cat: CC, icon: 'clock', size: [320, 320], desc: 'Day, weekday and month on a calendar card',
    defaults: { accent: '#ff453a', paper: '#f5f5f7', ink: '#1c1c1e', font: 'Segoe UI Variable Display' },
    fields: [F.color('accent', 'Top band'), F.color('paper', 'Card'), F.color('ink', 'Text'), F.font()],
    draw(ctx, el) {
      const p = el.props, d = new Date(), w = el.w, h = el.h, r = Math.min(w, h) * 0.12;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6; ctx.fillStyle = p.paper; K.rr(ctx, 0, 0, w, h, r); ctx.fill(); ctx.restore();
      ctx.save(); K.rr(ctx, 0, 0, w, h, r); ctx.clip(); ctx.fillStyle = p.accent; ctx.fillRect(0, 0, w, h * 0.26); ctx.restore();
      ctx.fillStyle = '#fff'; text(ctx, d.toLocaleDateString('en-US', { month: 'long' }).toUpperCase(), w / 2, h * 0.13, h * 0.12, { font: p.font, weight: 700, maxW: w * 0.9 });
      ctx.fillStyle = p.ink; text(ctx, String(d.getDate()), w / 2, h * 0.58, h * 0.42, { font: p.font, weight: 800 });
      ctx.globalAlpha *= 0.65; text(ctx, d.toLocaleDateString('en-US', { weekday: 'long' }), w / 2, h * 0.87, h * 0.1, { font: p.font, weight: 600, maxW: w * 0.9 });
    },
  });

  add('clockBinary', {
    label: 'Binary clock', cat: CC, icon: 'clock', size: [420, 300], desc: 'Hours, minutes and seconds as dots in binary',
    defaults: { on: '#30d158', off: '#ffffff', offOpacity: 10, labels: true },
    fields: [F.color('on', 'Lit dots'), F.color('off', 'Unlit dots'), F.range('offOpacity', 'Unlit opacity', 0, 50), F.check('labels', 'Show the time under it')],
    draw(ctx, el) {
      const p = el.props, t = timeIn(''), digits = (pad2(t.h) + pad2(t.m) + pad2(t.s)).split('').map(Number);
      const lab = p.labels ? el.h * 0.16 : 0, cols = 6, rows = 4, cell = Math.min(el.w / (cols + 1.2), (el.h - lab) / rows);
      const ox = (el.w - cell * (cols + 1)) / 2;
      digits.forEach((dg, c) => {
        const x = ox + c * cell + (c >= 2 ? cell * 0.5 : 0) + (c >= 4 ? cell * 0.5 : 0) - cell * 0.25;
        for (let b = 0; b < 4; b++) {
          const on = (dg >> b) & 1; ctx.fillStyle = on ? p.on : rgba(p.off, p.offOpacity / 100);
          ctx.beginPath(); ctx.arc(x + cell / 2, (rows - 1 - b) * cell + cell / 2, cell * 0.36, 0, TAU); ctx.fill();
        }
      });
      if (p.labels) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; text(ctx, `${pad2(t.h)}:${pad2(t.m)}:${pad2(t.s)}`, el.w / 2, el.h - lab / 2, lab * 0.7, { weight: 600 }); }
    },
  });

  add('clockWords', {
    label: 'Word clock', cat: CC, icon: 'clock', size: [760, 200], desc: 'Tells the time in words: "quarter past ten"',
    defaults: { color: '#ffffff', size: 64, font: 'Georgia', italic: true },
    fields: [F.color('color', 'Text color'), F.num('size', 'Text size', 12, 200), F.font(), F.check('italic', 'Italic')],
    draw(ctx, el) {
      const t = timeIn(''), names = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
      const m5 = Math.round(t.m / 5) * 5, hr = (t.h + (m5 > 30 ? 1 : 0)) % 12, H = names[hr];
      const phrase = { 0: `${H} o'clock`, 5: `five past ${H}`, 10: `ten past ${H}`, 15: `quarter past ${H}`, 20: `twenty past ${H}`, 25: `twenty-five past ${H}`, 30: `half past ${H}`, 35: `twenty-five to ${H}`, 40: `twenty to ${H}`, 45: `quarter to ${H}`, 50: `ten to ${H}`, 55: `five to ${H}`, 60: `${H} o'clock` }[m5];
      const s = 'It\'s ' + phrase, p = el.props, size = fitSize(ctx, s, el.w * 0.96, p.size, 600, p.font);
      ctx.font = `${p.italic ? 'italic ' : ''}600 ${size}px "${p.font}"`; ctx.fillStyle = p.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(s, el.w / 2, el.h / 2);
    },
  });

  add('timerRing', {
    label: 'Countdown ring', cat: CC, icon: 'timer', size: [360, 360], desc: 'Circular countdown that empties as time runs out',
    defaults: { minutes: 5, startedAt: 0, startOnLive: false, color: '#f2f2f7', track: '#ffffff', trackOpacity: 12, width: 8, endText: 'Now!', label: 'Starting in', font: 'Segoe UI Variable Display' },
    fields: [F.num('minutes', 'Minutes', 1, 600), F.check('startOnLive', 'Start when I go live'), restart, F.text('label', 'Label'), F.text('endText', 'Text when done'), F.color('color', 'Ring color'), F.color('track', 'Track color'), F.range('trackOpacity', 'Track opacity', 0, 100), F.range('width', 'Ring width (%)', 2, 20), F.font()],
    draw(ctx, el) {
      const p = el.props; if (!p.startedAt) p.startedAt = Date.now();
      const { left, total } = remaining(p), r = Math.min(el.w, el.h) / 2, lw = r * p.width / 100;
      ctx.translate(el.w / 2, el.h / 2); ctx.lineCap = 'round'; ctx.lineWidth = lw;
      ctx.strokeStyle = rgba(p.track, p.trackOpacity / 100); ctx.beginPath(); ctx.arc(0, 0, r - lw, 0, TAU); ctx.stroke();
      ctx.strokeStyle = p.color; ctx.beginPath(); ctx.arc(0, 0, r - lw, -Math.PI / 2, -Math.PI / 2 + TAU * (left / total)); ctx.stroke();
      ctx.fillStyle = p.color;
      if (left > 0) { text(ctx, mmss(left), 0, r * 0.06, r * 0.42, { font: p.font }); ctx.globalAlpha *= 0.7; text(ctx, p.label, 0, -r * 0.36, r * 0.13, { font: p.font, weight: 600, maxW: r * 1.4 }); }
      else text(ctx, p.endText, 0, 0, r * 0.3, { font: p.font, maxW: r * 1.5 });
    },
  });

  add('timerBar', {
    label: 'Countdown bar', cat: CC, icon: 'timer', size: [900, 80], desc: 'Progress bar that fills up over a countdown',
    defaults: { minutes: 5, startedAt: 0, startOnLive: false, barColor: '#f2f2f7', bgColor: '#ffffff', bgOpacity: 12, textColor: '#1c1c1e', label: 'Starting soon', font: 'Segoe UI Variable Display' },
    fields: [F.num('minutes', 'Minutes', 1, 600), F.check('startOnLive', 'Start when I go live'), restart, F.text('label', 'Label'), F.color('barColor', 'Bar color'), F.color('bgColor', 'Track color'), F.range('bgOpacity', 'Track opacity', 0, 100), F.color('textColor', 'Text color'), F.font()],
    draw(ctx, el) {
      const p = el.props; if (!p.startedAt) p.startedAt = Date.now();
      const { left, total } = remaining(p), k = 1 - left / total, r = el.h / 2;
      card(ctx, el.w, el.h, r, p.bgColor, p.bgOpacity);
      ctx.save(); K.rr(ctx, 0, 0, el.w, el.h, r); ctx.clip();
      const g = ctx.createLinearGradient(0, 0, 0, el.h); g.addColorStop(0, p.barColor); g.addColorStop(1, K.shade(p.barColor, -40));
      if (el.w * k > 2) { ctx.fillStyle = g; K.rr(ctx, 0, 0, Math.max(el.h, el.w * k), el.h, r); ctx.fill(); } ctx.restore();
      ctx.fillStyle = k > 0.5 ? p.textColor : '#ffffff';
      text(ctx, p.label, r * 0.8, el.h / 2, el.h * 0.38, { align: 'left', weight: 600, font: p.font, maxW: el.w * 0.6 });
      text(ctx, left > 0 ? mmss(left) : 'Done', el.w - r * 0.8, el.h / 2, el.h * 0.4, { align: 'right', font: p.font });
    },
  });

  add('countdownTo', {
    label: 'Event countdown', cat: CC, icon: 'timer', size: [900, 240], desc: 'Days, hours, minutes and seconds until a date',
    defaults: { target: '', title: 'Next big stream', endText: 'It\'s happening!', boxColor: '#ffffff', boxOpacity: 10, textColor: '#ffffff', font: 'Segoe UI Variable Display' },
    fields: [F.text('target', 'Date & time', 'Like 2026-12-31 20:00 (your PC\'s time).'), F.text('title', 'Title'), F.text('endText', 'Text when it arrives'), F.color('boxColor', 'Box color'), F.range('boxOpacity', 'Box opacity', 0, 100), F.color('textColor', 'Text color'), F.font()],
    draw(ctx, el) {
      const p = el.props, when = Date.parse(String(p.target).replace(' ', 'T'));
      const titleH = p.title ? el.h * 0.22 : 0;
      ctx.fillStyle = p.textColor;
      if (p.title) text(ctx, p.title, el.w / 2, titleH / 2, titleH * 0.7, { weight: 600, font: p.font, maxW: el.w });
      if (isNaN(when)) { ctx.globalAlpha *= 0.6; text(ctx, 'Set a date in the element settings', el.w / 2, (el.h + titleH) / 2, el.h * 0.12, { weight: 500 }); return; }
      let s = Math.max(0, Math.floor((when - Date.now()) / 1000));
      if (s <= 0) { text(ctx, p.endText, el.w / 2, (el.h + titleH) / 2, el.h * 0.25, { font: p.font, maxW: el.w }); return; }
      const parts = [[Math.floor(s / 86400), 'DAYS'], [Math.floor(s % 86400 / 3600), 'HOURS'], [Math.floor(s % 3600 / 60), 'MINUTES'], [s % 60, 'SECONDS']];
      const gap = el.w * 0.025, bw = (el.w - gap * 3) / 4, bh = el.h - titleH - gap;
      parts.forEach(([v, l], i) => {
        const x = i * (bw + gap), y = titleH + gap;
        ctx.save(); ctx.translate(x, y); card(ctx, bw, bh, Math.min(bw, bh) * 0.14, p.boxColor, p.boxOpacity, true); ctx.restore();
        ctx.fillStyle = p.textColor; text(ctx, pad2(v), x + bw / 2, y + bh * 0.44, bh * 0.5, { font: p.font });
        ctx.globalAlpha *= 0.6; text(ctx, l, x + bw / 2, y + bh * 0.82, bh * 0.13, { weight: 600, font: p.font }); ctx.globalAlpha /= 0.6;
      });
    },
  });

  add('pomodoro', {
    label: 'Pomodoro timer', cat: CC, icon: 'timer', size: [380, 380], desc: 'Work / break cycles for study and co-working streams',
    defaults: { work: 25, rest: 5, startedAt: 0, workColor: '#ff6b6b', restColor: '#30d158', textColor: '#ffffff', font: 'Segoe UI Variable Display' },
    fields: [F.num('work', 'Focus minutes', 1, 180), F.num('rest', 'Break minutes', 1, 60), restart, F.color('workColor', 'Focus color'), F.color('restColor', 'Break color'), F.color('textColor', 'Text color'), F.font()],
    draw(ctx, el) {
      const p = el.props; if (!p.startedAt) p.startedAt = Date.now();
      const W = p.work * 60000, R = p.rest * 60000, cyc = W + R, e = (Date.now() - p.startedAt) % cyc, n = Math.floor((Date.now() - p.startedAt) / cyc) + 1;
      const working = e < W, left = working ? W - e : cyc - e, frac = working ? e / W : (e - W) / R, col = working ? p.workColor : p.restColor;
      const r = Math.min(el.w, el.h) / 2, lw = r * 0.09;
      ctx.translate(el.w / 2, el.h / 2); ctx.lineCap = 'round'; ctx.lineWidth = lw;
      ctx.strokeStyle = rgba(col, 0.18); ctx.beginPath(); ctx.arc(0, 0, r - lw, 0, TAU); ctx.stroke();
      ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(0, 0, r - lw, -Math.PI / 2, -Math.PI / 2 + TAU * frac); ctx.stroke();
      ctx.fillStyle = col; text(ctx, working ? 'FOCUS' : 'BREAK', 0, -r * 0.34, r * 0.14, { font: p.font });
      ctx.fillStyle = p.textColor; text(ctx, mmss(left), 0, r * 0.04, r * 0.4, { font: p.font });
      ctx.globalAlpha *= 0.6; text(ctx, `Session ${n}`, 0, r * 0.38, r * 0.12, { weight: 600, font: p.font });
    },
  });

  add('calendarMonth', {
    label: 'Month calendar', cat: CC, icon: 'clock', size: [460, 420], desc: 'This month with today and your stream days marked',
    defaults: { streamDays: 'Mon, Wed, Fri', accent: '#ff453a', textColor: '#ffffff', card: true, font: 'Segoe UI Variable Display' },
    fields: [F.text('streamDays', 'Stream days', 'Like "Mon, Wed, Fri" - those days get a dot.'), F.color('accent', 'Today color'), F.color('textColor', 'Text color'), F.check('card', 'Glass card'), F.font()],
    draw(ctx, el) {
      const p = el.props, d = new Date(), y0 = d.getFullYear(), m0 = d.getMonth(), first = new Date(y0, m0, 1).getDay(), days = new Date(y0, m0 + 1, 0).getDate();
      if (p.card) K.glassCard(ctx, el.w, el.h, Math.min(28, el.h * 0.07));
      const pad = el.w * 0.06, head = el.h * 0.15, cw = (el.w - pad * 2) / 7, chh = (el.h - head - pad * 1.6) / 7;
      const marks = String(p.streamDays).toLowerCase(), dn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      ctx.fillStyle = p.textColor; text(ctx, d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), pad, head * 0.6, head * 0.42, { align: 'left', font: p.font });
      dn.forEach((n, i) => { ctx.globalAlpha = 0.55; text(ctx, n[0], pad + cw * (i + 0.5), head + chh * 0.5, chh * 0.4, { weight: 600, font: p.font }); });
      ctx.globalAlpha = 1;
      for (let day = 1; day <= days; day++) {
        const idx = first + day - 1, c = idx % 7, r = Math.floor(idx / 7) + 1, cx = pad + cw * (c + 0.5), cy = head + chh * (r + 0.5);
        if (day === d.getDate()) { ctx.fillStyle = p.accent; ctx.beginPath(); ctx.arc(cx, cy, Math.min(cw, chh) * 0.42, 0, TAU); ctx.fill(); }
        ctx.fillStyle = p.textColor; text(ctx, String(day), cx, cy, chh * 0.42, { weight: day === d.getDate() ? 800 : 500, font: p.font });
        if (marks.includes(dn[c].toLowerCase())) { ctx.fillStyle = p.accent; ctx.beginPath(); ctx.arc(cx, cy + chh * 0.36, Math.max(1.5, chh * 0.06), 0, TAU); ctx.fill(); }
      }
    },
  });

  // ---------------- text effects ----------------
  const TF = (extra = []) => [F.text('text', 'Text'), F.num('size', 'Text size', 8, 400), F.font(), F.color('color', 'Color'), ...extra];
  const TD = { text: 'Your text here', size: 96, font: 'Segoe UI Variable Display', color: '#ffffff' };
  function letters(ctx, s, cx, cy, size, fontStr, each) {
    ctx.font = fontStr; const ws = [...s].map((c) => ctx.measureText(c).width), total = ws.reduce((a, b) => a + b, 0);
    let x = cx - total / 2; [...s].forEach((c, i) => { each(c, x + ws[i] / 2, cy, i); x += ws[i]; });
  }

  add('textTypewriter', {
    label: 'Typewriter text', cat: TX, icon: 'text', size: [1000, 160], desc: 'Types out lines letter by letter with a cursor',
    defaults: { ...TD, text: '', lines: 'Welcome to the stream\nDon\'t forget to follow\nHave fun in chat', speed: 14, hold: 2.5, align: 'left' },
    fields: [F.area('lines', 'Lines (one per line)'), F.num('size', 'Text size', 8, 400), F.font(), F.color('color', 'Color'), F.range('speed', 'Letters per second', 2, 60), F.range('hold', 'Pause on each line (s)', 0.5, 10, 0.5), F.sel('align', 'Align', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']])],
    draw(ctx, el, rt, now) {
      const p = el.props, ls = lines(p.lines); if (!ls.length) return;
      rt.t0 = rt.t0 || now;
      const durs = ls.map((l) => (l.length * 2) / p.speed + p.hold), cyc = durs.reduce((a, b) => a + b, 0);
      let t = ((now - rt.t0) / 1000) % cyc, i = 0; while (t > durs[i]) { t -= durs[i]; i++; }
      const l = ls[i], typeT = l.length / p.speed;
      const n = t < typeT ? Math.floor(t * p.speed) : t < typeT + p.hold ? l.length : Math.max(0, l.length - Math.floor((t - typeT - p.hold) * p.speed * 2));
      const shown = l.slice(0, n), cursor = Math.floor(now / 500) % 2 ? '' : '|';
      const x = p.align === 'center' ? el.w / 2 : p.align === 'right' ? el.w : 0;
      if (rt.fitKey !== ls.join('|') + el.w + p.size + p.font) { rt.fitKey = ls.join('|') + el.w + p.size + p.font; rt.fs = Math.min(...ls.map((l) => fitSize(ctx, l + '|', el.w, p.size, 600, p.font))); }
      ctx.fillStyle = p.color; text(ctx, shown + cursor, x, el.h / 2, rt.fs, { align: p.align, font: p.font, weight: 600 });
    },
  });

  add('textGradient', {
    label: 'Gradient text', cat: TX, icon: 'text', size: [1000, 160], desc: 'Text filled with a moving color gradient',
    defaults: { ...TD, color: '#ffffff', c1: '#f2f2f7', c2: '#8e8e93', c3: '#ffffff', animate: true },
    fields: [F.text('text', 'Text'), F.num('size', 'Text size', 8, 400), F.font(), F.color('c1', 'Color 1'), F.color('c2', 'Color 2'), F.color('c3', 'Color 3'), F.check('animate', 'Animate')],
    draw(ctx, el, rt, now) {
      const p = el.props, off = p.animate ? (now / 3000) % 1 : 0;
      const g = ctx.createLinearGradient(-el.w + off * el.w * 2, 0, el.w + off * el.w * 2, 0);
      [p.c1, p.c2, p.c3, p.c1, p.c2].forEach((c, i) => g.addColorStop(i / 4, c));
      ctx.fillStyle = g; text(ctx, p.text, el.w / 2, el.h / 2, fitSize(ctx, p.text, el.w, p.size, 800, p.font), { font: p.font, weight: 800 });
    },
  });

  add('textOutline', {
    label: 'Outline text', cat: TX, icon: 'text', size: [1000, 160], desc: 'Hollow letters with a thick outline',
    defaults: { ...TD, outline: '#ffffff', width: 4, fillOpacity: 0 },
    fields: [...TF(), F.color('outline', 'Outline color'), F.range('width', 'Outline width', 1, 30), F.range('fillOpacity', 'Fill opacity', 0, 100)],
    draw(ctx, el) {
      const p = el.props, size = fitSize(ctx, p.text, el.w - p.width * 2, p.size, 900, p.font);
      ctx.font = font(900, size, p.font); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      if (p.fillOpacity) { ctx.fillStyle = rgba(p.color, p.fillOpacity / 100); ctx.fillText(p.text, el.w / 2, el.h / 2); }
      ctx.lineWidth = p.width; ctx.strokeStyle = p.outline; ctx.strokeText(p.text, el.w / 2, el.h / 2);
    },
  });

  add('textWave', {
    label: 'Wavy text', cat: TX, icon: 'wave', size: [1000, 200], desc: 'Letters bob up and down in a wave',
    defaults: { ...TD, height: 30, speed: 3 },
    fields: [...TF(), F.range('height', 'Wave height (%)', 0, 100), F.range('speed', 'Speed', 1, 10)],
    draw(ctx, el, rt, now) {
      const p = el.props, size = fitSize(ctx, p.text, el.w * 0.95, p.size, 800, p.font); ctx.fillStyle = p.color;
      letters(ctx, p.text, el.w / 2, el.h / 2, size, font(800, size, p.font), (c, x, y, i) => {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(c, x, y + Math.sin(now / 1000 * p.speed + i * 0.5) * size * p.height / 200);
      });
    },
  });

  add('textBounce', {
    label: 'Bouncing letters', cat: TX, icon: 'text', size: [1000, 200], desc: 'Letters drop in and bounce, then repeat',
    defaults: { ...TD, every: 6 },
    fields: [...TF(), F.range('every', 'Repeat every (s)', 2, 30)],
    draw(ctx, el, rt, now) {
      const p = el.props, size = fitSize(ctx, p.text, el.w * 0.95, p.size, 900, p.font), t = (now / 1000) % p.every;
      ctx.fillStyle = p.color;
      letters(ctx, p.text, el.w / 2, el.h / 2, size, font(900, size, p.font), (c, x, y, i) => {
        const k = clamp((t - i * 0.06) / 0.7, 0, 1), b = k < 1 ? Math.abs(Math.cos(k * Math.PI * 2.5)) * (1 - k) : 0;
        ctx.globalAlpha = k > 0 ? 1 : 0; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(c, x, y - b * el.h * 0.45);
      });
      ctx.globalAlpha = 1;
    },
  });

  add('textScramble', {
    label: 'Decoding text', cat: TX, icon: 'text', size: [1000, 160], desc: 'Random characters settle into each line, hacker style',
    defaults: { ...TD, lines: 'SYSTEM ONLINE\nWELCOME TO THE STREAM\nFOLLOW FOR MORE', font: 'Consolas', hold: 3 },
    fields: [F.area('lines', 'Lines (one per line)'), F.num('size', 'Text size', 8, 400), F.font(), F.color('color', 'Color'), F.range('hold', 'Seconds per line', 1, 15)],
    draw(ctx, el, rt, now) {
      const p = el.props, ls = lines(p.lines); if (!ls.length) return;
      const per = p.hold * 1000, idx = Math.floor(now / per) % ls.length, t = (now % per) / 1000, l = ls[idx], chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=?';
      const out = [...l].map((c, i) => (c === ' ' || t > 0.25 + i * 0.04) ? c : chars[Math.floor((now / 50 + i * 7) % chars.length)]).join('');
      ctx.fillStyle = p.color; text(ctx, out, el.w / 2, el.h / 2, fitSize(ctx, l, el.w, p.size, 700, p.font), { font: p.font });
    },
  });

  add('textCredits', {
    label: 'Credits roll', cat: TX, icon: 'text', size: [800, 1080], clip: true, desc: 'Movie-style scrolling credits (lines starting with # are headings)',
    defaults: { credits: '# Thanks for watching\nStreamer\nYou\n\n# Moderators\nYour mods here\n\n# Special thanks\nEveryone in chat', size: 40, speed: 50, color: '#ffffff', font: 'Segoe UI Variable Display' },
    fields: [F.area('credits', 'Credits', 'Start a line with # to make it a heading. Empty line = gap.'), F.num('size', 'Text size', 8, 200), F.range('speed', 'Speed', 5, 300), F.color('color', 'Color'), F.font()],
    draw(ctx, el, rt, now) {
      const p = el.props, rows = String(p.credits).split('\n'), lh = p.size * 1.5, total = rows.length * lh + el.h;
      const y0 = el.h - ((now / 1000 * p.speed) % total);
      ctx.fillStyle = p.color;
      rows.forEach((r, i) => {
        const y = y0 + i * lh; if (y < -lh || y > el.h + lh) return;
        const head = r.startsWith('#');
        ctx.globalAlpha = head ? 0.65 : 1;
        text(ctx, head ? r.slice(1).trim().toUpperCase() : r, el.w / 2, y, head ? p.size * 0.6 : p.size, { weight: head ? 700 : 500, font: p.font, maxW: el.w });
      });
    },
  });

  add('textCountUp', {
    label: 'Counting number', cat: TX, icon: 'text', size: [600, 200], desc: 'A number that rolls up to its value (with prefix/suffix)',
    defaults: { value: 1000, prefix: '', suffix: '', duration: 2, decimals: 0, loop: false, size: 120, color: '#ffffff', font: 'Segoe UI Variable Display' },
    fields: [F.num('value', 'Number'), F.text('prefix', 'Before (e.g. $)'), F.text('suffix', 'After (e.g. followers)'), F.range('duration', 'Roll time (s)', 0.2, 10, 0.1), F.num('decimals', 'Decimals', 0, 4), F.check('loop', 'Repeat every 10 s'), F.num('size', 'Text size', 8, 400), F.color('color', 'Color'), F.font()],
    draw(ctx, el, rt, now) {
      const p = el.props;
      if (rt.target !== p.value) { rt.from = rt.cur || 0; rt.target = p.value; rt.t0 = now; }
      let k = clamp((now - rt.t0) / (p.duration * 1000), 0, 1);
      if (p.loop) { k = clamp(((now - rt.t0) % 10000) / (p.duration * 1000), 0, 1); rt.from = 0; }
      rt.cur = lerp(rt.from, p.value, K.ease3(k));
      const s = p.prefix + rt.cur.toLocaleString('en-US', { minimumFractionDigits: p.decimals, maximumFractionDigits: p.decimals }) + (p.suffix ? ' ' + p.suffix : '');
      ctx.fillStyle = p.color; text(ctx, s, el.w / 2, el.h / 2, fitSize(ctx, p.prefix + p.value.toLocaleString() + ' ' + p.suffix, el.w, p.size, 800, p.font), { font: p.font, weight: 800 });
    },
  });

  add('textRibbon', {
    label: 'Ribbon banner', cat: TX, icon: 'tag', size: [900, 150], desc: 'Text on a folded ribbon',
    defaults: { text: 'NEW EPISODE', ribbon: '#e5e5ea', textColor: '#1c1c1e', size: 56, font: 'Segoe UI Variable Display' },
    fields: [F.text('text', 'Text'), F.color('ribbon', 'Ribbon color'), F.color('textColor', 'Text color'), F.num('size', 'Text size', 8, 300), F.font()],
    draw(ctx, el) {
      const p = el.props, w = el.w, h = el.h, tail = h * 0.5, body = h * 0.72, top = (h - body) / 2;
      ctx.fillStyle = K.shade(p.ribbon, -60);
      const t0 = top + h * 0.18, t1 = t0 + body, mid = (t0 + t1) / 2, tl = tail * 1.6;
      // back tails with a V notch on the outer end
      ctx.beginPath(); ctx.moveTo(tl, t0); ctx.lineTo(0, t0); ctx.lineTo(tail * 0.6, mid); ctx.lineTo(0, t1); ctx.lineTo(tl, t1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w - tl, t0); ctx.lineTo(w, t0); ctx.lineTo(w - tail * 0.6, mid); ctx.lineTo(w, t1); ctx.lineTo(w - tl, t1); ctx.closePath(); ctx.fill();
      const g = ctx.createLinearGradient(0, top, 0, top + body); g.addColorStop(0, K.shade(p.ribbon, 20)); g.addColorStop(1, K.shade(p.ribbon, -30));
      ctx.fillStyle = g; ctx.fillRect(tail, top, w - tail * 2, body);
      ctx.fillStyle = K.shade(p.ribbon, -90);
      ctx.beginPath(); ctx.moveTo(tail, top + body); ctx.lineTo(tail + tail * 0.6, top + body + h * 0.18); ctx.lineTo(tail + tail * 0.6, top + body); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w - tail, top + body); ctx.lineTo(w - tail - tail * 0.6, top + body + h * 0.18); ctx.lineTo(w - tail - tail * 0.6, top + body); ctx.fill();
      ctx.fillStyle = p.textColor; text(ctx, p.text, w / 2, top + body / 2, fitSize(ctx, p.text, w - tail * 3, Math.min(p.size, body * 0.7), 800, p.font), { font: p.font, weight: 800 });
    },
  });

  add('textStamp', {
    label: 'Rubber stamp', cat: TX, icon: 'tag', size: [560, 240], desc: 'Tilted stamp-style text with a border',
    defaults: { text: 'APPROVED', color: '#ff453a', angle: -8, font: 'Impact', opacity: 85 },
    fields: [F.text('text', 'Text'), F.color('color', 'Ink color'), F.range('angle', 'Tilt', -30, 30), F.range('opacity', 'Ink opacity', 20, 100), F.font()],
    draw(ctx, el, rt) {
      // drawn on its own canvas so the worn-ink holes never cut into elements underneath
      const p = el.props, W = Math.max(1, Math.round(el.w)), H = Math.max(1, Math.round(el.h)), key = [W, H, p.text, p.color, p.angle, p.font].join('|');
      if (rt.key2 !== key) {
        rt.key2 = key; const cv = rt.cv || (rt.cv = document.createElement('canvas')); cv.width = W; cv.height = H;
        const c = cv.getContext('2d'); c.clearRect(0, 0, W, H); c.translate(W / 2, H / 2); c.rotate(p.angle * Math.PI / 180);
        const w = W * 0.86, h = H * 0.62; c.strokeStyle = p.color; c.fillStyle = p.color;
        c.lineWidth = h * 0.07; K.rr(c, -w / 2, -h / 2, w, h, h * 0.12); c.stroke();
        c.lineWidth = h * 0.025; K.rr(c, -w / 2 + h * 0.1, -h / 2 + h * 0.1, w - h * 0.2, h - h * 0.2, h * 0.08); c.stroke();
        text(c, p.text, 0, h * 0.03, fitSize(c, p.text, w * 0.8, h * 0.55, 800, p.font), { font: p.font, weight: 800 });
        c.globalCompositeOperation = 'destination-out'; const r = window.Pack.rng(7);
        for (let i = 0; i < 90; i++) { c.globalAlpha = 0.5 * r(); c.beginPath(); c.arc((r() - 0.5) * w, (r() - 0.5) * h, r() * h * 0.04, 0, TAU); c.fill(); }
      }
      ctx.globalAlpha *= p.opacity / 100; ctx.drawImage(rt.cv, 0, 0, el.w, el.h);
    },
  });

  add('textSplitFlap', {
    label: 'Split-flap board', cat: TX, icon: 'text', size: [1100, 160], desc: 'Airport departure-board letters that flip into place',
    defaults: { lines: 'NOW PLAYING\nJUST CHATTING\nBE RIGHT BACK', cells: 14, hold: 5, cardColor: '#1f1f24', textColor: '#f5f5f7', font: 'Consolas' },
    fields: [F.area('lines', 'Messages (one per line)'), F.num('cells', 'Letters wide', 4, 40), F.range('hold', 'Seconds per message', 2, 30), F.color('cardColor', 'Tile color'), F.color('textColor', 'Letter color'), F.font()],
    draw(ctx, el, rt, now) {
      const p = el.props, ls = lines(p.lines).map((l) => l.toUpperCase()); if (!ls.length) return;
      const n = Math.max(1, p.cells | 0), per = p.hold * 1000, idx = Math.floor(now / per) % ls.length, t = now % per;
      const target = ls[idx].padEnd(n).slice(0, n), prev = ls[(idx - 1 + ls.length) % ls.length].padEnd(n).slice(0, n);
      const AL = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?.-:\'&';
      const gap = el.w * 0.006, cw = (el.w - gap * (n - 1)) / n, ch = Math.min(el.h, cw * 1.5), y = (el.h - ch) / 2;
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, AL.indexOf(prev[i])), b = Math.max(0, AL.indexOf(target[i])), steps = (b - a + AL.length) % AL.length;
        const k = clamp((t - i * 40) / 1200, 0, 1), c = AL[(a + Math.floor(steps * k)) % AL.length], x = i * (cw + gap);
        ctx.fillStyle = p.cardColor; K.rr(ctx, x, y, cw, ch, cw * 0.12); ctx.fill();
        ctx.fillStyle = p.textColor; text(ctx, c, x + cw / 2, y + ch / 2 + ch * 0.03, ch * 0.66, { font: p.font });
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x, y + ch / 2 - 1, cw, 2);
      }
    },
  });

  add('textTiles', {
    label: 'Letter tiles', cat: TX, icon: 'text', size: [1000, 180], desc: 'Each letter on its own tile that pops in',
    defaults: { text: 'HELLO CHAT', tile: '#f2f2f7', textColor: '#1c1c1e', every: 8, font: 'Segoe UI Variable Display' },
    fields: [F.text('text', 'Text'), F.color('tile', 'Tile color'), F.color('textColor', 'Letter color'), F.range('every', 'Replay every (s)', 2, 60), F.font()],
    draw(ctx, el, rt, now) {
      const p = el.props, s = [...String(p.text).toUpperCase()], n = s.length; if (!n) return;
      const gap = el.w * 0.01, tw = Math.min(el.h * 0.9, (el.w - gap * (n - 1)) / n), total = n * tw + (n - 1) * gap, t = (now / 1000) % p.every;
      s.forEach((c, i) => {
        if (c === ' ') return;
        const k = K.ease3(clamp((t - i * 0.08) / 0.45, 0, 1)), sc = k < 1 ? k * (1 + 0.2 * Math.sin(k * Math.PI)) : 1;
        const x = (el.w - total) / 2 + i * (tw + gap) + tw / 2, y = el.h / 2;
        ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.rotate((i % 2 ? 1 : -1) * 0.04);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; K.rr(ctx, -tw / 2, -tw / 2 + tw * 0.05, tw, tw, tw * 0.16); ctx.fill();
        const g = ctx.createLinearGradient(0, -tw / 2, 0, tw / 2); g.addColorStop(0, K.shade(p.tile, 15)); g.addColorStop(1, K.shade(p.tile, -25));
        ctx.fillStyle = g; K.rr(ctx, -tw / 2, -tw / 2, tw, tw, tw * 0.16); ctx.fill();
        ctx.fillStyle = p.textColor; text(ctx, c, 0, tw * 0.03, tw * 0.62, { font: p.font, weight: 800 });
        ctx.restore();
      });
    },
  });

  add('textLongShadow', {
    label: 'Long shadow text', cat: TX, icon: 'text', size: [1000, 220], desc: 'Bold text casting a long flat shadow',
    defaults: { ...TD, shadow: '#000000', shadowOpacity: 45, length: 30, angle: 45 },
    fields: [...TF(), F.color('shadow', 'Shadow color'), F.range('shadowOpacity', 'Shadow opacity', 0, 100), F.range('length', 'Shadow length', 2, 120), F.range('angle', 'Shadow angle', 0, 360)],
    draw(ctx, el) {
      const p = el.props, size = fitSize(ctx, p.text, el.w * 0.9, p.size, 900, p.font), a = p.angle * Math.PI / 180;
      ctx.font = font(900, size, p.font); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(p.shadow, p.shadowOpacity / 100 / Math.max(1, p.length / 6));
      for (let i = p.length; i > 0; i -= 1) ctx.fillText(p.text, el.w / 2 + Math.cos(a) * i, el.h / 2 + Math.sin(a) * i);
      ctx.fillStyle = p.color; ctx.fillText(p.text, el.w / 2, el.h / 2);
    },
  });

  add('text3D', {
    label: '3D text', cat: TX, icon: 'text', size: [1000, 220], desc: 'Chunky extruded letters',
    defaults: { ...TD, side: '#8e8e93', depth: 14 },
    fields: [...TF(), F.color('side', 'Side color'), F.range('depth', 'Depth', 1, 60)],
    draw(ctx, el) {
      const p = el.props, size = fitSize(ctx, p.text, el.w * 0.9, p.size, 900, p.font);
      ctx.font = font(900, size, p.font); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = p.depth; i > 0; i--) { ctx.fillStyle = K.shade(p.side, -i * 3); ctx.fillText(p.text, el.w / 2 + i * 0.6, el.h / 2 + i); }
      const g = ctx.createLinearGradient(0, el.h / 2 - size / 2, 0, el.h / 2 + size / 2); g.addColorStop(0, p.color); g.addColorStop(1, K.shade(p.color, -35));
      ctx.fillStyle = g; ctx.fillText(p.text, el.w / 2, el.h / 2);
    },
  });

  add('textQuote', {
    label: 'Quote card', cat: TX, icon: 'text', size: [900, 300], desc: 'A quote with big quote marks and the author',
    defaults: { quote: 'The best way to predict the future is to create it.', author: 'Someone wise', textColor: '#ffffff', accent: '#c7c7cc', card: true, font: 'Georgia' },
    fields: [F.area('quote', 'Quote'), F.text('author', 'Author'), F.color('textColor', 'Text color'), F.color('accent', 'Quote mark color'), F.check('card', 'Glass card'), F.font()],
    draw(ctx, el) {
      const p = el.props, pad = el.h * 0.12;
      if (p.card) K.glassCard(ctx, el.w, el.h, Math.min(28, el.h * 0.1));
      ctx.fillStyle = p.accent; text(ctx, '“', pad, pad * 1.6, el.h * 0.6, { align: 'left', font: 'Georgia' });
      ctx.fillStyle = p.textColor; const fs = el.h * 0.12; ctx.font = `italic 500 ${fs}px "${p.font}"`;
      const ls = K.wrap(ctx, p.quote, el.w - pad * 3.4).slice(0, 4);
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ls.forEach((l, i) => ctx.fillText(l, pad * 2.4, el.h * 0.42 - (ls.length - 1) * fs * 0.62 + i * fs * 1.25));
      ctx.globalAlpha *= 0.65; text(ctx, p.author ? '- ' + p.author : '', el.w - pad, el.h - pad * 1.1, fs * 0.75, { align: 'right', weight: 600, font: p.font });
    },
  });

  add('textChecklist', {
    label: 'Checklist', cat: TX, icon: 'check', size: [520, 360], desc: 'Stream goals or to-do list with tick boxes ([x] = done)',
    defaults: { title: 'Stream goals', items: '[x] Say hi to chat\n[ ] Beat the boss\n[ ] Reach 100 followers', textColor: '#ffffff', accent: '#30d158', card: true, font: 'Segoe UI Variable Display' },
    fields: [F.text('title', 'Title'), F.area('items', 'Items', 'Start a line with [x] to tick it, [ ] for not done yet.'), F.color('textColor', 'Text color'), F.color('accent', 'Tick color'), F.check('card', 'Glass card'), F.font()],
    draw(ctx, el) {
      const p = el.props, its = lines(p.items).slice(0, 12), pad = Math.min(el.w, el.h) * 0.07;
      if (p.card) K.glassCard(ctx, el.w, el.h, Math.min(26, el.h * 0.08));
      const head = p.title ? el.h * 0.17 : pad, rh = Math.min(el.h * 0.15, (el.h - head - pad) / Math.max(1, its.length));
      ctx.fillStyle = p.textColor; if (p.title) text(ctx, p.title, pad, head * 0.58, head * 0.45, { align: 'left', font: p.font, maxW: el.w - pad * 2 });
      its.forEach((l, i) => {
        const done = /^\[x\]/i.test(l), label = l.replace(/^\[[ x]?\]\s*/i, ''), y = head + rh * (i + 0.5), b = rh * 0.5;
        ctx.lineWidth = Math.max(1.5, b * 0.12); ctx.strokeStyle = done ? p.accent : 'rgba(255,255,255,0.5)';
        if (done) { ctx.fillStyle = p.accent; K.rr(ctx, pad, y - b / 2, b, b, b * 0.25); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(pad + b * 0.24, y); ctx.lineTo(pad + b * 0.43, y + b * 0.2); ctx.lineTo(pad + b * 0.78, y - b * 0.22); ctx.stroke(); }
        else { K.rr(ctx, pad, y - b / 2, b, b, b * 0.25); ctx.stroke(); }
        ctx.fillStyle = p.textColor; ctx.globalAlpha = done ? 0.55 : 1;
        text(ctx, label, pad + b * 1.6, y, rh * 0.42, { align: 'left', weight: 500, font: p.font, maxW: el.w - pad * 2 - b * 1.6 });
        if (done) { const w = Math.min(ctx.measureText(label).width, el.w - pad * 2 - b * 1.6); ctx.fillRect(pad + b * 1.6, y, w, Math.max(1, rh * 0.03)); }
        ctx.globalAlpha = 1;
      });
    },
  });

  add('textSchedule', {
    label: 'Weekly schedule', cat: TX, icon: 'clock', size: [620, 460], desc: 'Your stream schedule, with today highlighted',
    defaults: { title: 'Stream schedule', rows: 'Mon | 7 PM | Minecraft\nWed | 7 PM | Just chatting\nFri | 8 PM | Viewer games\nSat | 3 PM | Long stream', textColor: '#ffffff', accent: '#ff453a', card: true, font: 'Segoe UI Variable Display' },
    fields: [F.text('title', 'Title'), F.area('rows', 'Rows (Day | Time | What)'), F.color('textColor', 'Text color'), F.color('accent', 'Today color'), F.check('card', 'Glass card'), F.font()],
    draw(ctx, el) {
      const p = el.props, rs = lines(p.rows).slice(0, 10).map((l) => l.split('|').map((s) => s.trim())), pad = el.w * 0.06;
      if (p.card) K.glassCard(ctx, el.w, el.h, Math.min(26, el.h * 0.06));
      const head = el.h * 0.16, rh = (el.h - head - pad * 0.6) / Math.max(1, rs.length), today = new Date().toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase();
      ctx.fillStyle = p.textColor; text(ctx, p.title, pad, head * 0.55, head * 0.42, { align: 'left', font: p.font, maxW: el.w - pad * 2 });
      rs.forEach(([d, t, w], i) => {
        const y = head + rh * i, isToday = d && today.startsWith(d.toLowerCase().slice(0, 3));
        if (isToday) { ctx.fillStyle = rgba(p.accent, 0.25); K.rr(ctx, pad * 0.5, y + rh * 0.08, el.w - pad, rh * 0.84, rh * 0.2); ctx.fill(); }
        ctx.fillStyle = isToday ? p.accent : p.textColor; text(ctx, (d || '').toUpperCase(), pad, y + rh / 2, rh * 0.34, { align: 'left', font: p.font });
        ctx.fillStyle = p.textColor; text(ctx, w || '', pad + el.w * 0.2, y + rh / 2, rh * 0.36, { align: 'left', weight: 500, font: p.font, maxW: el.w * 0.5 });
        ctx.globalAlpha = 0.7; text(ctx, t || '', el.w - pad, y + rh / 2, rh * 0.34, { align: 'right', weight: 600, font: p.font }); ctx.globalAlpha = 1;
      });
    },
  });

  add('textRules', {
    label: 'Chat rules', cat: TX, icon: 'text', size: [560, 420], desc: 'Numbered list of chat rules',
    defaults: { title: 'Chat rules', rules: 'Be kind\nNo spam\nNo spoilers\nHave fun', textColor: '#ffffff', accent: '#e5e5ea', card: true, font: 'Segoe UI Variable Display' },
    fields: [F.text('title', 'Title'), F.area('rules', 'Rules (one per line)'), F.color('textColor', 'Text color'), F.color('accent', 'Number color'), F.check('card', 'Glass card'), F.font()],
    draw(ctx, el) {
      const p = el.props, rs = lines(p.rules).slice(0, 10), pad = el.w * 0.07;
      if (p.card) K.glassCard(ctx, el.w, el.h, Math.min(26, el.h * 0.06));
      const head = el.h * 0.17, rh = Math.min(el.h * 0.14, (el.h - head - pad * 0.6) / Math.max(1, rs.length));
      ctx.fillStyle = p.textColor; text(ctx, p.title, pad, head * 0.55, head * 0.42, { align: 'left', font: p.font });
      rs.forEach((r, i) => {
        const y = head + rh * (i + 0.5), b = rh * 0.62;
        ctx.fillStyle = p.accent; ctx.beginPath(); ctx.arc(pad + b / 2, y, b / 2, 0, TAU); ctx.fill();
        ctx.fillStyle = '#1c1c1e'; text(ctx, String(i + 1), pad + b / 2, y + b * 0.03, b * 0.6, { font: p.font });
        ctx.fillStyle = p.textColor; text(ctx, r, pad + b * 1.5, y, rh * 0.4, { align: 'left', weight: 500, font: p.font, maxW: el.w - pad * 2 - b * 1.5 });
      });
    },
  });

  add('textCaption', {
    label: 'Caption bar', cat: TX, icon: 'text', size: [1400, 110], desc: 'Subtitle-style bar that cycles through lines',
    defaults: { lines: 'Welcome in!\nThis is a caption bar\nEdit these lines in the settings', hold: 4, textColor: '#ffffff', bgColor: '#000000', bgOpacity: 70, size: 44, font: 'Segoe UI Variable Display' },
    fields: [F.area('lines', 'Lines (one per line)'), F.range('hold', 'Seconds per line', 1, 30), F.num('size', 'Text size', 8, 200), F.color('textColor', 'Text color'), F.color('bgColor', 'Bar color'), F.range('bgOpacity', 'Bar opacity', 0, 100), F.font()],
    draw(ctx, el, rt, now) {
      const p = el.props, ls = lines(p.lines); if (!ls.length) return;
      const per = p.hold * 1000, l = ls[Math.floor(now / per) % ls.length], ms = now % per, a = Math.min(K.ease3(ms / 300), K.ease3((per - ms) / 300));
      ctx.font = font(600, p.size, p.font); const w = Math.min(el.w, ctx.measureText(l).width + p.size * 1.4), h = Math.min(el.h, p.size * 1.7);
      ctx.save(); ctx.translate((el.w - w) / 2, (el.h - h) / 2); card(ctx, w, h, h * 0.24, p.bgColor, p.bgOpacity); ctx.restore();
      ctx.globalAlpha *= a; ctx.fillStyle = p.textColor; text(ctx, l, el.w / 2, el.h / 2, p.size, { weight: 600, font: p.font, maxW: el.w - p.size });
    },
  });

  add('textGlitch', {
    label: 'Glitch text', cat: TX, icon: 'text', size: [1000, 200], desc: 'Text that jitters with color-split glitches',
    defaults: { ...TD, text: 'GLITCH', c1: '#ff2d55', c2: '#00e5ff', amount: 50 },
    fields: [...TF(), F.color('c1', 'Split color 1'), F.color('c2', 'Split color 2'), F.range('amount', 'Glitchiness', 0, 100)],
    draw(ctx, el, rt, now) {
      const p = el.props, size = fitSize(ctx, p.text, el.w * 0.9, p.size, 900, p.font), burst = (Math.sin(now / 130) + Math.sin(now / 47)) > 1.2 - p.amount / 100;
      ctx.font = font(900, size, p.font); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const off = burst ? size * 0.05 * (p.amount / 50) : size * 0.012;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.c1; ctx.fillText(p.text, el.w / 2 - off, el.h / 2);
      ctx.fillStyle = p.c2; ctx.fillText(p.text, el.w / 2 + off, el.h / 2);
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = p.color; ctx.fillText(p.text, el.w / 2, el.h / 2);
      if (burst) { // a few shifted slices of the text
        const r = window.Pack.rng(Math.floor(now / 80));
        for (let i = 0; i < 3; i++) {
          const y = el.h * (0.3 + r() * 0.4), hh = size * (0.05 + r() * 0.12), dx = (r() - 0.5) * size * 0.4;
          ctx.save(); ctx.beginPath(); ctx.rect(0, y, el.w, hh); ctx.clip(); ctx.fillStyle = i % 2 ? p.c1 : p.c2; ctx.fillText(p.text, el.w / 2 + dx, el.h / 2); ctx.restore();
        }
      }
    },
  });

  add('nowPlaying', {
    label: 'Now playing (music)', cat: TX, icon: 'music', size: [640, 140], desc: 'Song and artist - reads Spotify automatically or type it',
    defaults: { source: 'spotify', song: 'Song name', artist: 'Artist', hideWhenPaused: true, accent: '#30d158', textColor: '#ffffff', card: true, font: 'Segoe UI Variable Display' },
    fields: [F.sel('source', 'Song info from', [['spotify', 'Spotify (automatic)'], ['manual', 'Type it myself']]), F.text('song', 'Song (manual)'), F.text('artist', 'Artist (manual)'), F.check('hideWhenPaused', 'Hide when Spotify is paused'), F.color('accent', 'Accent'), F.color('textColor', 'Text color'), F.check('card', 'Glass card'), F.font()],
    mountKey: (el) => el.props.source,
    mount(el, rt) {
      if (el.props.source !== 'spotify' || !window.studioApi.appTitle) return;
      const poll = async () => {
        try {
          const titles = await window.studioApi.appTitle('Spotify.exe');
          const t = (titles || []).find((x) => x.includes(' - '));
          if (t) { const i = t.indexOf(' - '); rt.artist = t.slice(0, i); rt.song = t.slice(i + 3); rt.playing = true; }
          else { rt.playing = false; rt.running = (titles || []).length > 0; }
        } catch {}
      };
      poll(); const iv = setInterval(poll, 3000); rt.cleanup = () => clearInterval(iv);
    },
    draw(ctx, el, rt, now) {
      const p = el.props, auto = p.source === 'spotify';
      const song = auto ? (rt.playing ? rt.song : 'Paused') : p.song, artist = auto ? (rt.playing ? rt.artist : 'Spotify') : p.artist;
      if (auto && !rt.playing && p.hideWhenPaused) { if (window.Studio.editing) { ctx.globalAlpha *= 0.35; } else return; }
      const h = el.h; if (p.card) K.glassCard(ctx, el.w, h, h * 0.22);
      const s = h * 0.62, x0 = (h - s) / 2;
      const g = ctx.createLinearGradient(x0, x0, x0 + s, x0 + s); g.addColorStop(0, p.accent); g.addColorStop(1, K.shade(p.accent, -70));
      ctx.fillStyle = g; K.rr(ctx, x0, x0, s, s, s * 0.18); ctx.fill();
      for (let i = 0; i < 4; i++) { // little animated bars
        const bh = s * (0.25 + 0.45 * Math.abs(Math.sin(now / (260 + i * 70) + i))) * (rt.playing || !auto ? 1 : 0.3);
        ctx.fillStyle = '#ffffff'; K.rr(ctx, x0 + s * (0.22 + i * 0.16), x0 + s * 0.78 - bh, s * 0.1, bh, s * 0.05); ctx.fill();
      }
      const tx = h * 0.95, mw = el.w - tx - h * 0.2;
      ctx.fillStyle = p.textColor; text(ctx, song || '', tx, h * 0.4, h * 0.25, { align: 'left', font: p.font, maxW: mw });
      ctx.globalAlpha *= 0.65; text(ctx, artist || '', tx, h * 0.7, h * 0.19, { align: 'left', weight: 500, font: p.font, maxW: mw });
    },
  });
})();
