/* Element pack 4: live info & stats, labels & counters, full-screen scenes. */
(function () {
  const { add, F, K, clamp, lerp, TAU, rgba, rng, text, fitSize, card, lines, pad2, font, noise2 } = window.Pack;
  const IN = 'Info & Stats', LB = 'Labels & Badges', SC = 'Screens';
  const S = () => window.Studio;
  const KIND_NAMES = { follow: 'Follow', sub: 'Sub', resub: 'Resub', giftsub: 'Gift subs', bits: 'Bits', raid: 'Raid', donation: 'Donation', member: 'Member', superchat: 'Super Chat', subscriber: 'Subscriber' };
  const MONEY_KINDS = new Set(['donation', 'superchat']);
  const evLabel = (e) => {
    if (e.kind === 'bits') return `${e.amount || e.count || 0} bits`;
    if (MONEY_KINDS.has(e.kind)) return e.display || (e.amount ? '$' + (+e.amount).toFixed(2) : '');
    if (e.kind === 'giftsub') return `${e.count || 1} gift sub${(e.count || 1) > 1 ? 's' : ''}`;
    if (e.kind === 'raid') return `raid with ${e.count || e.amount || 0}`;
    if (e.kind === 'resub') return `${e.months || ''} months`;
    return KIND_NAMES[e.kind] || e.kind;
  };
  const fmtUp = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}`; };
  function onEvents(rt, fn) { rt.cleanup = S().events.on(fn); }
  const textF = [F.color('textColor', 'Text color'), F.font()];
  const textD = { textColor: '#ffffff', font: 'Segoe UI Variable Display' };

  // ---------------- info & stats ----------------
  add('infoLive', {
    label: 'LIVE badge', cat: IN, icon: 'broadcast', size: [220, 80], desc: 'Red LIVE tag with a pulsing dot (only shows while you\'re live)',
    defaults: { color: '#ff3b30', text: 'LIVE', always: false, font: 'Segoe UI Variable Display' },
    fields: [F.color('color', 'Badge color'), F.text('text', 'Text'), F.check('always', 'Show even when offline'), F.font()],
    draw(ctx, el, rt, now) {
      const p = el.props, live = !!S().liveSince;
      if (!live && !p.always) { if (!S().editing) return; ctx.globalAlpha *= 0.35; }
      const h = el.h; ctx.fillStyle = p.color; K.rr(ctx, 0, 0, el.w, h, h * 0.25); ctx.fill();
      const pulse = 0.5 + 0.5 * Math.sin(now / 300); ctx.fillStyle = rgba('#ffffff', 0.4 + pulse * 0.6);
      ctx.beginPath(); ctx.arc(h * 0.45, h / 2, h * 0.13, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; text(ctx, p.text, h * 0.75, h / 2 + 1, h * 0.48, { align: 'left', weight: 800, font: p.font, maxW: el.w - h * 0.9 });
    },
  });

  add('infoUptime', {
    label: 'Uptime pill', cat: IN, icon: 'timer', size: [320, 80], desc: 'How long you\'ve been live, in a tidy pill',
    defaults: { ...textD, bg: '#000000', bgOpacity: 55, dot: '#ff3b30' },
    fields: [F.color('bg', 'Background'), F.range('bgOpacity', 'Background opacity', 0, 100), F.color('dot', 'Dot color'), ...textF],
    draw(ctx, el, rt, now) {
      const p = el.props, h = el.h, live = S().liveSince; card(ctx, el.w, h, h / 2, p.bg, p.bgOpacity, true);
      ctx.fillStyle = live ? rgba(p.dot, 0.5 + 0.5 * Math.sin(now / 300)) : 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(h * 0.5, h / 2, h * 0.13, 0, TAU); ctx.fill();
      ctx.fillStyle = p.textColor; text(ctx, live ? fmtUp(Date.now() - live) : 'OFFLINE', h * 0.82, h / 2 + 1, h * 0.42, { align: 'left', font: p.font, maxW: el.w - h });
    },
  });

  add('infoFollowers', {
    label: 'Follower count', cat: IN, icon: 'follower', size: [420, 120], desc: 'Live follower number (OnlineBroadcast) or one you type in',
    defaults: { ...textD, source: 'hub', manual: 0, label: 'Followers', card: true, accent: '#ff375f' },
    fields: [F.sel('source', 'Count from', [['hub', 'OnlineBroadcast account'], ['manual', 'Type it myself']]), F.num('manual', 'Number (manual)', 0), F.text('label', 'Label'), F.check('card', 'Glass card'), F.color('accent', 'Heart color'), ...textF],
    draw(ctx, el, rt) {
      const p = el.props, h = el.h, real = p.source === 'hub' ? (S().hubInfo ? S().hubInfo.followers : null) : +p.manual;
      rt.v = rt.v == null ? (real || 0) : lerp(rt.v, real || 0, 0.1);
      if (p.card) K.glassCard(ctx, el.w, h, h * 0.25);
      ctx.save(); ctx.translate(h * 0.5, h * 0.53); ctx.scale(h / 42, h / 42); ctx.fillStyle = p.accent; ctx.fill(K.heartPath); ctx.restore();
      ctx.fillStyle = p.textColor; ctx.globalAlpha *= 0.7; text(ctx, p.label.toUpperCase(), h * 0.95, h * 0.33, h * 0.18, { align: 'left', weight: 600, font: p.font, maxW: el.w - h }); ctx.globalAlpha /= 0.7;
      text(ctx, real == null ? 'Sign in to OnlineBroadcast' : Math.round(rt.v).toLocaleString(), h * 0.95, h * 0.68, real == null ? h * 0.2 : h * 0.4, { align: 'left', weight: 800, font: p.font, maxW: el.w - h * 1.1 });
    },
  });

  add('infoRecent', {
    label: 'Recent events', cat: IN, icon: 'alerts', size: [480, 420], desc: 'List of the latest follows, subs, bits and donations',
    defaults: { ...textD, title: 'Recent', max: 6, card: true, accent: '#d1d1d6', kinds: 'all' },
    fields: [F.text('title', 'Title'), F.range('max', 'How many', 1, 15), F.sel('kinds', 'Show', [['all', 'Everything'], ['money', 'Only money (donations, bits, super chats)'], ['subs', 'Only subs & members'], ['follows', 'Only follows']]), F.check('card', 'Glass card'), F.color('accent', 'Accent'), ...textF],
    draw(ctx, el, rt, now) {
      const p = el.props, ok = { all: () => true, money: (e) => MONEY_KINDS.has(e.kind) || e.kind === 'bits', subs: (e) => /sub|member/.test(e.kind), follows: (e) => e.kind === 'follow' }[p.kinds] || (() => true);
      const evs = S().events.recent.filter(ok).slice(0, p.max), pad = el.w * 0.06;
      if (p.card) K.glassCard(ctx, el.w, el.h, Math.min(26, el.h * 0.07));
      const head = p.title ? el.h * 0.15 : pad, rh = (el.h - head - pad * 0.5) / p.max;
      ctx.fillStyle = p.textColor; if (p.title) text(ctx, p.title, pad, head * 0.56, head * 0.42, { align: 'left', font: p.font });
      if (!evs.length) { ctx.globalAlpha *= 0.5; text(ctx, 'Nothing yet this stream', el.w / 2, head + (el.h - head) / 2, rh * 0.32, { weight: 500, font: p.font }); return; }
      evs.forEach((e, i) => {
        const y = head + rh * (i + 0.5), fresh = clamp(1 - (Date.now() - e.at) / 1500, 0, 1);
        ctx.globalAlpha = 1 - i * 0.06; ctx.fillStyle = p.accent; K.rr(ctx, pad, y - rh * 0.3, rh * 0.08, rh * 0.6, rh * 0.04); ctx.fill();
        ctx.fillStyle = p.textColor; text(ctx, e.user || 'Someone', pad + rh * 0.3 + fresh * 20, y, rh * 0.38, { align: 'left', font: p.font, maxW: el.w * 0.5 });
        ctx.globalAlpha *= 0.65; text(ctx, evLabel(e), el.w - pad, y, rh * 0.32, { align: 'right', weight: 600, font: p.font, maxW: el.w * 0.4 });
      });
      ctx.globalAlpha = 1;
    },
  });

  add('infoTop', {
    label: 'Top supporter', cat: IN, icon: 'trophy', size: [520, 130], desc: 'Biggest donation or bits since Studio opened',
    defaults: { ...textD, label: 'Top supporter', card: true, accent: '#ffd60a' },
    fields: [F.text('label', 'Label'), F.check('card', 'Glass card'), F.color('accent', 'Trophy color'), ...textF],
    draw(ctx, el) {
      const p = el.props, h = el.h, val = (e) => e.kind === 'bits' ? (e.amount || 0) / 100 : MONEY_KINDS.has(e.kind) ? +e.amount || 0 : 0;
      let best = null; for (const e of S().events.recent) if (val(e) > 0 && (!best || val(e) > val(best))) best = e;
      if (p.card) K.glassCard(ctx, el.w, h, h * 0.25);
      window.Icons.draw(ctx, 'trophy', h * 0.2, h * 0.2, h * 0.6, p.accent);
      ctx.fillStyle = p.textColor; ctx.globalAlpha *= 0.7; text(ctx, p.label.toUpperCase(), h * 0.95, h * 0.33, h * 0.17, { align: 'left', weight: 600, font: p.font }); ctx.globalAlpha /= 0.7;
      text(ctx, best ? `${best.user}  ·  ${evLabel(best)}` : 'Be the first!', h * 0.95, h * 0.67, h * 0.3, { align: 'left', weight: 800, font: p.font, maxW: el.w - h * 1.1 });
    },
  });

  add('infoCounts', {
    label: 'Stream tally', cat: IN, icon: 'stats', size: [760, 130], desc: 'Counts follows, subs, bits and donations since Studio opened',
    defaults: { ...textD, card: true, accent: '#d1d1d6' },
    fields: [F.check('card', 'Glass card'), F.color('accent', 'Number color'), ...textF, F.button('Reset counts', (el) => { el.props.resetAt = Date.now(); })],
    draw(ctx, el) {
      const p = el.props, since = p.resetAt || 0, evs = S().events.recent.filter((e) => e.at > since);
      const sum = (f) => evs.reduce((a, e) => a + f(e), 0);
      const cells = [['Follows', sum((e) => e.kind === 'follow' ? 1 : 0)], ['Subs', sum((e) => /sub|member/.test(e.kind) ? (e.kind === 'giftsub' ? e.count || 1 : 1) : 0)], ['Bits', sum((e) => e.kind === 'bits' ? e.amount || 0 : 0)], ['Donations', '$' + sum((e) => MONEY_KINDS.has(e.kind) ? +e.amount || 0 : 0).toFixed(0)]];
      if (p.card) K.glassCard(ctx, el.w, el.h, el.h * 0.22);
      const cw = el.w / cells.length;
      cells.forEach(([l, v], i) => {
        const cx = cw * (i + 0.5); ctx.fillStyle = p.accent; text(ctx, String(v), cx, el.h * 0.42, el.h * 0.34, { font: p.font, maxW: cw * 0.9 });
        ctx.fillStyle = p.textColor; ctx.globalAlpha *= 0.6; text(ctx, l.toUpperCase(), cx, el.h * 0.76, el.h * 0.14, { weight: 600, font: p.font }); ctx.globalAlpha /= 0.6;
        if (i) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(cw * i, el.h * 0.2, 1, el.h * 0.6); }
      });
    },
  });

  add('infoGoalRing', {
    label: 'Goal ring', cat: IN, icon: 'goal', size: [320, 320], desc: 'Circular goal meter for followers, money or a manual number',
    defaults: { ...textD, title: 'Goal', track: 'followers', current: 0, target: 100, color: '#30d158' },
    fields: [F.text('title', 'Title'), F.sel('track', 'Track', [['followers', 'OnlineBroadcast followers'], ['manual', 'Manual number'], ['kofi', 'Money: Ko-fi'], ['pages', 'Money: fundraiser pages'], ['paypal', 'Money: PayPal'], ['custom', 'Money: custom'], ['all', 'Money: all combined']]), F.num('current', 'Current (manual)', 0), F.num('target', 'Target', 1), F.color('color', 'Ring color'), ...textF],
    draw(ctx, el, rt) {
      const p = el.props; let cur = +p.current || 0, target = +p.target || 1, label, pct = null;
      if (p.track === 'followers') cur = S().hubInfo ? S().hubInfo.followers : 0;
      else if (p.track !== 'manual') { const f = S().fundTotal(p.track); cur = f.total; if (f.target) target = f.target; if (f.percent != null) pct = f.percent / 100; label = f.percent != null ? f.percent + '%' : '$' + Math.round(cur); }
      const k = pct != null ? pct : clamp(cur / target, 0, 1); rt.k = rt.k == null ? k : lerp(rt.k, k, 0.06);
      const r = Math.min(el.w, el.h) / 2, lw = r * 0.12; ctx.translate(el.w / 2, el.h / 2); ctx.lineCap = 'round'; ctx.lineWidth = lw;
      ctx.strokeStyle = rgba(p.color, 0.15); ctx.beginPath(); ctx.arc(0, 0, r - lw / 2, 0, TAU); ctx.stroke();
      ctx.strokeStyle = p.color; ctx.beginPath(); ctx.arc(0, 0, r - lw / 2, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(rt.k, 0, 1)); ctx.stroke();
      ctx.fillStyle = p.textColor; text(ctx, label || String(Math.round(cur)), 0, r * 0.02, r * 0.38, { font: p.font, maxW: r * 1.4 });
      ctx.globalAlpha *= 0.65; text(ctx, p.title, 0, -r * 0.4, r * 0.14, { weight: 600, font: p.font, maxW: r * 1.3 }); text(ctx, pct != null ? 'of goal' : 'of ' + Math.round(target).toLocaleString(), 0, r * 0.38, r * 0.13, { weight: 600, font: p.font });
    },
  });

  add('infoStats', {
    label: 'Stream stats', cat: IN, icon: 'stats', size: [560, 90], desc: 'Your FPS, bitrate and uptime on screen (handy for tech streams)',
    defaults: { ...textD, bg: '#000000', bgOpacity: 55 },
    fields: [F.color('bg', 'Background'), F.range('bgOpacity', 'Background opacity', 0, 100), ...textF],
    draw(ctx, el) {
      const p = el.props, g = (id) => (document.getElementById(id) || {}).textContent || '-';
      const cells = [['FPS', g('statFps')], ['BITRATE', g('statKbps')], ['UPTIME', g('statUptime')]], cw = el.w / 3;
      card(ctx, el.w, el.h, el.h * 0.3, p.bg, p.bgOpacity, true);
      cells.forEach(([l, v], i) => { ctx.fillStyle = p.textColor; ctx.globalAlpha = 0.55; text(ctx, l, cw * (i + 0.5), el.h * 0.3, el.h * 0.17, { weight: 700, font: p.font }); ctx.globalAlpha = 1; text(ctx, v, cw * (i + 0.5), el.h * 0.64, el.h * 0.3, { font: p.font, maxW: cw * 0.9 }); });
    },
  });

  function chatMount(el, rt, push) {
    const p = el.props;
    if (p.source === 'twitch' && p.channel) rt.cleanup = S().twitchChat(p.channel.toLowerCase().replace(/^#/, ''), push);
    else if (p.source === 'hub') rt.cleanup = S().hubLink.on('chat', push);
    else if (p.source === 'demo') { const demo = [['nightowl', 'lets gooo'], ['pixelqueen', 'love the overlay'], ['bobbytables', 'what game is next?'], ['mod_mira', 'remember to follow!']]; let i = 0; const t = setInterval(() => { const d = demo[i++ % demo.length]; push({ name: d[0], color: '#d1d1d6', text: d[1] }); }, 2500); rt.cleanup = () => clearInterval(t); }
  }
  add('chatTicker', {
    label: 'Chat ticker', cat: IN, icon: 'chat', size: [1920, 60], desc: 'Latest chat messages scrolling along a bar',
    defaults: { source: 'demo', channel: '', speed: 120, bg: '#000000', bgOpacity: 60, ...textD },
    fields: [...K.chatFields.map((f) => f.key === 'source' ? { ...f, options: [['twitch', 'Twitch'], ['hub', 'OnlineBroadcast'], ['demo', 'Demo messages']] } : f), F.range('speed', 'Speed', 20, 400), F.color('bg', 'Bar color'), F.range('bgOpacity', 'Bar opacity', 0, 100), ...textF],
    mountKey: (el) => el.props.source + '|' + el.props.channel,
    mount(el, rt) { rt.items = []; rt.x = 0; chatMount(el, rt, (m) => { rt.items.push(m); if (rt.items.length > 12) rt.items.shift(); }); },
    draw(ctx, el, rt, now) {
      const p = el.props, d = window.Pack.dt(rt, now); card(ctx, el.w, el.h, 0, p.bg, p.bgOpacity);
      const items = rt.items || []; if (!items.length) { ctx.fillStyle = p.textColor; ctx.globalAlpha *= 0.5; text(ctx, 'Waiting for chat...', el.h * 0.4, el.h / 2, el.h * 0.4, { align: 'left', weight: 500, font: p.font }); return; }
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, el.w, el.h); ctx.clip(); ctx.font = font(600, el.h * 0.42, p.font); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      const parts = items.map((m) => [m.name + ': ', m.text + '     ']); const total = parts.reduce((a, [n, t]) => a + ctx.measureText(n + t).width, 0);
      rt.x = (rt.x + d * p.speed) % Math.max(1, total); let x = el.w - rt.x;
      while (x > -total) x -= total;
      for (let rep = 0; rep < 3 && x < el.w; rep++) for (const [n, t] of parts) { ctx.fillStyle = '#d1d1d6'; ctx.fillText(n, x, el.h / 2); x += ctx.measureText(n).width; ctx.fillStyle = p.textColor; ctx.fillText(t, x, el.h / 2); x += ctx.measureText(t).width; }
      ctx.restore();
    },
  });

  add('chatPopup', {
    label: 'Chat pop-up', cat: IN, icon: 'chat', size: [620, 180], desc: 'Each new chat message pops up in a bubble, then fades',
    defaults: { source: 'demo', channel: '', stay: 6, ...textD, bubble: '#ffffff', bubbleText: '#1c1c1e' },
    fields: [...K.chatFields, F.range('stay', 'Seconds on screen', 2, 30), F.color('bubble', 'Bubble color'), F.color('bubbleText', 'Message color'), ...textF],
    mountKey: (el) => el.props.source + '|' + el.props.channel,
    mount(el, rt) { chatMount(el, rt, (m) => { rt.msg = m; rt.at = performance.now(); }); },
    draw(ctx, el, rt, now) {
      const p = el.props, m = rt.msg; if (!m) return;
      const t = (now - rt.at) / 1000, a = Math.min(K.ease3(t / 0.3), K.ease3((p.stay - t) / 0.5)); if (a <= 0) return;
      ctx.globalAlpha *= a; ctx.translate(0, (1 - a) * 20);
      const nh = el.h * 0.22; ctx.fillStyle = p.textColor; text(ctx, m.name, el.h * 0.12, nh / 2, nh * 0.8, { align: 'left', font: p.font, maxW: el.w });
      const bh = el.h - nh * 1.3; ctx.fillStyle = p.bubble; K.rr(ctx, 0, nh * 1.3, el.w, bh, bh * 0.25); ctx.fill();
      ctx.fillStyle = p.bubbleText; ctx.font = font(500, bh * 0.28, p.font); const ls = K.wrap(ctx, m.text, el.w - bh * 0.4).slice(0, 2);
      ls.forEach((l, i) => text(ctx, l, bh * 0.2, nh * 1.3 + bh / 2 + (i - (ls.length - 1) / 2) * bh * 0.34, bh * 0.28, { align: 'left', weight: 500, font: p.font }));
    },
  });

  function latest(key, label, icon, kinds, defLabel, desc) {
    add(key, {
      label, cat: IN, icon, size: [520, 110], desc,
      defaults: { ...textD, label: defLabel, last: '', detail: '', accent: '#d1d1d6', card: true },
      fields: [F.text('label', 'Label'), F.check('card', 'Glass card'), F.color('accent', 'Icon color'), ...textF, F.button('Test', (el, rt) => { el.props.last = 'TestViewer'; el.props.detail = 'test'; rt.flash = performance.now(); })],
      mountKey: () => key,
      mount(el, rt) { onEvents(rt, (e) => { if (!kinds.includes(e.kind)) return; el.props.last = e.user || 'Someone'; el.props.detail = evLabel(e); rt.flash = performance.now(); S().save && S().save(); }); },
      draw(ctx, el, rt, now) {
        const p = el.props, h = el.h; if (p.card) K.glassCard(ctx, el.w, h, h * 0.25);
        const pop = rt.flash ? 1 + 0.25 * Math.max(0, 1 - (now - rt.flash) / 500) * Math.sin((now - rt.flash) / 40) : 1, is = h * 0.5 * pop;
        window.Icons.draw(ctx, icon, h * 0.5 - is / 2, h / 2 - is / 2, is, p.accent);
        ctx.fillStyle = p.textColor; ctx.globalAlpha *= 0.7; text(ctx, p.label.toUpperCase(), h * 0.95, h * 0.34, h * 0.18, { align: 'left', weight: 600, font: p.font, maxW: el.w - h }); ctx.globalAlpha /= 0.7;
        text(ctx, (p.last || 'No one yet') + (p.detail && p.last ? '  ·  ' + p.detail : ''), h * 0.95, h * 0.7, h * 0.3, { align: 'left', weight: 800, font: p.font, maxW: el.w - h * 1.1 });
      },
    });
  }
  latest('latestSub', 'Latest subscriber', 'star', ['sub', 'resub', 'giftsub', 'member', 'subscriber'], 'Latest sub', 'Newest sub, gift sub or member');
  latest('latestDonation', 'Latest donation', 'heart', ['donation', 'superchat'], 'Latest tip', 'Newest donation or Super Chat');
  latest('latestBits', 'Latest bits', 'hype', ['bits'], 'Latest cheer', 'Newest bits cheer');
  latest('latestRaid', 'Latest raid', 'broadcast', ['raid'], 'Latest raid', 'Who raided you last');

  // ---------------- labels & badges ----------------
  const PLAT = [['twitch', 'Twitch'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['kick', 'Kick'], ['x', 'X'], ['instagram', 'Instagram'], ['discord', 'Discord'], ['onlinebroadcast', 'OnlineBroadcast'], ['web', 'Website']];
  add('labelHandle', {
    label: 'Social handle', cat: LB, icon: 'social', size: [460, 90], desc: 'One @handle with its platform badge',
    defaults: { ...textD, platform: 'twitch', handle: '@yourname', bg: '#000000', bgOpacity: 55 },
    fields: [F.sel('platform', 'Platform', PLAT), F.text('handle', 'Handle'), F.color('bg', 'Background'), F.range('bgOpacity', 'Background opacity', 0, 100), ...textF],
    draw(ctx, el) {
      const p = el.props, h = el.h, [bg, mono] = K.PLATFORM_BADGES[p.platform] || K.PLATFORM_BADGES.web;
      card(ctx, el.w, h, h / 2, p.bg, p.bgOpacity, true);
      const s = h * 0.66, x = (h - s) / 2; ctx.fillStyle = bg; K.rr(ctx, x, x, s, s, s * 0.28); ctx.fill();
      ctx.fillStyle = '#ffffff'; text(ctx, mono, x + s / 2, h / 2 + 1, s * 0.42, { weight: 800 });
      ctx.fillStyle = p.textColor; text(ctx, p.handle, h * 0.95, h / 2 + 1, h * 0.4, { align: 'left', weight: 700, font: p.font, maxW: el.w - h * 1.2 });
    },
  });

  add('labelSponsor', {
    label: 'Sponsor card', cat: LB, icon: 'tag', size: [520, 160], desc: '"Supported by" card with a logo image',
    defaults: { ...textD, label: 'Supported by', name: 'Your sponsor', src: '', card: true },
    fields: [F.text('label', 'Small label'), F.text('name', 'Name'), { key: 'src', label: 'Logo', type: 'image' }, F.check('card', 'Glass card'), ...textF],
    draw(ctx, el, rt) {
      const p = el.props, h = el.h; if (p.card) K.glassCard(ctx, el.w, h, h * 0.2);
      if (p.src && rt.src !== p.src) { rt.src = p.src; rt.img = new Image(); rt.img.src = p.src; }
      const s = h * 0.7, x = h * 0.15; let tx = x;
      if (p.src && rt.img && rt.img.naturalWidth) { ctx.save(); ctx.translate(x, (h - s) / 2); K.drawFit(ctx, rt.img, rt.img.naturalWidth, rt.img.naturalHeight, s, s, 'contain'); ctx.restore(); tx = x + s + h * 0.15; }
      ctx.fillStyle = p.textColor; ctx.globalAlpha *= 0.6; text(ctx, p.label.toUpperCase(), tx, h * 0.36, h * 0.15, { align: 'left', weight: 700, font: p.font, maxW: el.w - tx - x }); ctx.globalAlpha /= 0.6;
      text(ctx, p.name, tx, h * 0.64, h * 0.26, { align: 'left', weight: 800, font: p.font, maxW: el.w - tx - x });
    },
  });

  add('labelNameplate', {
    label: 'Nameplate', cat: LB, icon: 'lowerthird', size: [560, 130], desc: 'Name and title under a camera, with an accent bar',
    defaults: { ...textD, name: 'Your name', title: 'Streamer', accent: '#f2f2f7', bg: '#000000', bgOpacity: 60, slide: true },
    fields: [F.text('name', 'Name'), F.text('title', 'Title / pronouns'), F.color('accent', 'Accent bar'), F.color('bg', 'Background'), F.range('bgOpacity', 'Background opacity', 0, 100), F.check('slide', 'Slide in when shown'), ...textF],
    draw(ctx, el, rt, now) {
      const p = el.props, h = el.h; rt.t0 = rt.t0 || now; const k = p.slide ? K.ease3((now - rt.t0) / 700) : 1;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, el.w * k, h); ctx.clip();
      card(ctx, el.w, h, h * 0.12, p.bg, p.bgOpacity); ctx.fillStyle = p.accent; ctx.fillRect(0, 0, h * 0.07, h);
      ctx.fillStyle = p.textColor; text(ctx, p.name, h * 0.25, h * 0.4, h * 0.36, { align: 'left', weight: 800, font: p.font, maxW: el.w - h * 0.4 });
      ctx.globalAlpha *= 0.65; text(ctx, p.title, h * 0.25, h * 0.74, h * 0.2, { align: 'left', weight: 600, font: p.font, maxW: el.w - h * 0.4 });
      ctx.restore();
    },
  });

  add('labelCategory', {
    label: 'Now playing (game)', cat: LB, icon: 'gamepad', size: [520, 100], desc: 'Shows what game or category you\'re in',
    defaults: { ...textD, label: 'Now playing', game: 'Minecraft', accent: '#30d158', bg: '#000000', bgOpacity: 55 },
    fields: [F.text('label', 'Label'), F.text('game', 'Game / category'), F.color('accent', 'Icon color'), F.color('bg', 'Background'), F.range('bgOpacity', 'Background opacity', 0, 100), ...textF],
    draw(ctx, el) {
      const p = el.props, h = el.h; card(ctx, el.w, h, h * 0.3, p.bg, p.bgOpacity, true);
      window.Icons.draw(ctx, 'gamepad', h * 0.2, h * 0.2, h * 0.6, p.accent);
      ctx.fillStyle = p.textColor; ctx.globalAlpha *= 0.6; text(ctx, p.label.toUpperCase(), h * 1.0, h * 0.34, h * 0.17, { align: 'left', weight: 700, font: p.font }); ctx.globalAlpha /= 0.6;
      text(ctx, p.game, h * 1.0, h * 0.67, h * 0.3, { align: 'left', weight: 800, font: p.font, maxW: el.w - h * 1.2 });
    },
  });

  add('labelKeycaps', {
    label: 'Keyboard keys', cat: LB, icon: 'grid', size: [640, 140], desc: 'Text drawn as keyboard keys, like !discord or CTRL + R',
    defaults: { keys: '!DISCORD', key: '#f2f2f7', textColor: '#1c1c1e', font: 'Segoe UI Variable Display', press: true },
    fields: [F.text('keys', 'Keys', 'Separate keys with spaces, e.g. "CTRL + R".'), F.color('key', 'Key color'), F.color('textColor', 'Letter color'), F.check('press', 'Keys press down now and then'), F.font()],
    draw(ctx, el, rt, now) {
      const p = el.props, ks = String(p.keys).split(/\s+/).filter(Boolean); if (!ks.length) return;
      const kh = el.h * 0.8; ctx.font = font(700, kh * 0.36, p.font);
      const ws = ks.map((k) => k === '+' ? kh * 0.4 : Math.max(kh, ctx.measureText(k).width + kh * 0.5)), gap = kh * 0.12, total = ws.reduce((a, b) => a + b, 0) + gap * (ks.length - 1);
      const sc = Math.min(1, el.w / total); ctx.translate((el.w - total * sc) / 2, (el.h - kh * sc) / 2); ctx.scale(sc, sc);
      let x = 0; ks.forEach((k, i) => {
        if (k === '+') { ctx.fillStyle = p.key; text(ctx, '+', x + ws[i] / 2, kh / 2, kh * 0.4, { weight: 700 }); x += ws[i] + gap; return; }
        const down = p.press && Math.floor(now / 1800) % ks.length === i && (now % 1800) < 220 ? kh * 0.06 : 0;
        ctx.fillStyle = K.shade(p.key, -70); K.rr(ctx, x, kh * 0.1, ws[i], kh * 0.9, kh * 0.16); ctx.fill();
        const g = ctx.createLinearGradient(0, 0, 0, kh * 0.82); g.addColorStop(0, p.key); g.addColorStop(1, K.shade(p.key, -25));
        ctx.fillStyle = g; K.rr(ctx, x, down, ws[i], kh * 0.82, kh * 0.16); ctx.fill();
        ctx.fillStyle = p.textColor; text(ctx, k, x + ws[i] / 2, kh * 0.41 + down, kh * 0.36, { weight: 700, font: p.font });
        x += ws[i] + gap;
      });
    },
  });

  add('labelCommands', {
    label: 'Chat commands', cat: LB, icon: 'chat', size: [600, 380], desc: 'List of !commands and what they do',
    defaults: { ...textD, title: 'Commands', rows: '!discord | Join the server\n!socials | All my links\n!schedule | When I stream\n!lurk | Lurk in style', accent: '#d1d1d6', card: true },
    fields: [F.text('title', 'Title'), F.area('rows', 'Commands (!cmd | what it does)'), F.color('accent', 'Command color'), F.check('card', 'Glass card'), ...textF],
    draw(ctx, el) {
      const p = el.props, rs = lines(p.rows).slice(0, 12).map((l) => l.split('|').map((s) => s.trim())), pad = el.w * 0.06;
      if (p.card) K.glassCard(ctx, el.w, el.h, Math.min(26, el.h * 0.07));
      const head = el.h * 0.17, rh = Math.min(el.h * 0.15, (el.h - head - pad * 0.5) / Math.max(1, rs.length));
      ctx.fillStyle = p.textColor; text(ctx, p.title, pad, head * 0.56, head * 0.42, { align: 'left', font: p.font });
      rs.forEach(([c, d], i) => { const y = head + rh * (i + 0.5); ctx.fillStyle = p.accent; text(ctx, c || '', pad, y, rh * 0.4, { align: 'left', font: 'Consolas', weight: 700, maxW: el.w * 0.38 }); ctx.fillStyle = p.textColor; ctx.globalAlpha = 0.8; text(ctx, d || '', pad + el.w * 0.4, y, rh * 0.36, { align: 'left', weight: 500, font: p.font, maxW: el.w * 0.54 - pad }); ctx.globalAlpha = 1; });
    },
  });

  add('labelSteps', {
    label: 'Progress steps', cat: LB, icon: 'check', size: [900, 140], desc: 'Step 1 - 2 - 3 tracker (e.g. game chapters or a build)',
    defaults: { ...textD, steps: 'Plan\nBuild\nTest\nShip', current: 2, accent: '#30d158' },
    fields: [F.area('steps', 'Steps (one per line)'), F.num('current', 'Current step', 1, 20), F.color('accent', 'Done color'), ...textF, F.button('Next step', (el) => { el.props.current = Math.min(lines(el.props.steps).length, (el.props.current || 1) + 1); }), F.button('Back a step', (el) => { el.props.current = Math.max(1, (el.props.current || 1) - 1); })],
    draw(ctx, el) {
      const p = el.props, st = lines(p.steps).slice(0, 10), n = st.length; if (!n) return;
      const r = Math.min(el.h * 0.2, el.w / n * 0.2), y = el.h * 0.35, x0 = el.w / n / 2, step = el.w / n;
      for (let i = 0; i < n - 1; i++) { ctx.fillStyle = i + 1 < p.current ? p.accent : 'rgba(255,255,255,0.18)'; ctx.fillRect(x0 + i * step + r, y - r * 0.12, step - r * 2, r * 0.24); }
      st.forEach((s, i) => {
        const x = x0 + i * step, done = i + 1 < p.current, cur = i + 1 === p.current;
        ctx.fillStyle = done || cur ? p.accent : 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(x, y, r * (cur ? 1.15 : 1), 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff'; text(ctx, done ? '' : String(i + 1), x, y + 1, r, { font: p.font });
        if (done) { ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - r * 0.4, y); ctx.lineTo(x - r * 0.1, y + r * 0.3); ctx.lineTo(x + r * 0.45, y - r * 0.3); ctx.stroke(); }
        ctx.fillStyle = p.textColor; ctx.globalAlpha = cur ? 1 : 0.6; text(ctx, s, x, el.h * 0.78, el.h * 0.17, { weight: cur ? 800 : 500, font: p.font, maxW: step * 0.95 }); ctx.globalAlpha = 1;
      });
    },
  });

  add('labelScore', {
    label: 'Scoreboard', cat: LB, icon: 'trophy', size: [700, 150], desc: 'Two-sided score with +1 buttons',
    defaults: { ...textD, left: 'Chat', right: 'Me', a: 0, b: 0, c1: '#0a84ff', c2: '#ff453a' },
    fields: [F.text('left', 'Left name'), F.text('right', 'Right name'), F.num('a', 'Left score', 0), F.num('b', 'Right score', 0), F.color('c1', 'Left color'), F.color('c2', 'Right color'), ...textF,
      F.button('Left +1', (el) => { el.props.a++; }), F.button('Right +1', (el) => { el.props.b++; }), F.button('Reset score', (el) => { el.props.a = 0; el.props.b = 0; })],
    draw(ctx, el) {
      const p = el.props, w = el.w, h = el.h, mid = w * 0.5, sw = h * 0.95;
      ctx.fillStyle = p.c1; K.rr(ctx, 0, 0, mid - sw / 2 + 8, h, h * 0.18); ctx.fill(); ctx.fillStyle = p.c2; K.rr(ctx, mid + sw / 2 - 8, 0, w - mid - sw / 2 + 8, h, h * 0.18); ctx.fill();
      ctx.fillStyle = '#1c1c1e'; K.rr(ctx, mid - sw / 2, 0, sw, h, h * 0.18); ctx.fill();
      ctx.fillStyle = '#ffffff'; text(ctx, p.left, (mid - sw / 2) / 2, h / 2, h * 0.3, { font: p.font, maxW: mid - sw / 2 - 20 }); text(ctx, p.right, mid + sw / 2 + (w - mid - sw / 2) / 2, h / 2, h * 0.3, { font: p.font, maxW: mid - sw / 2 - 20 });
      text(ctx, `${p.a} - ${p.b}`, mid, h / 2 + 2, h * 0.45, { font: p.font, maxW: sw * 0.9 });
    },
  });

  add('labelCounter', {
    label: 'Counter', cat: LB, icon: 'plus', size: [420, 150], desc: 'Death counter, wins, jumps... with +1 / -1 buttons',
    defaults: { ...textD, label: 'Deaths', value: 0, accent: '#ff453a', card: true },
    fields: [F.text('label', 'Label'), F.num('value', 'Value'), F.color('accent', 'Number color'), F.check('card', 'Glass card'), ...textF,
      F.button('+1', (el, rt) => { el.props.value++; rt.flash = performance.now(); }), F.button('-1', (el) => { el.props.value--; }), F.button('Reset', (el) => { el.props.value = 0; })],
    draw(ctx, el, rt, now) {
      const p = el.props, h = el.h; if (p.card) K.glassCard(ctx, el.w, h, h * 0.22);
      const pop = rt.flash ? 1 + 0.3 * Math.max(0, 1 - (now - rt.flash) / 400) : 1;
      ctx.fillStyle = p.textColor; text(ctx, p.label, el.w * 0.06, h / 2, h * 0.3, { align: 'left', font: p.font, maxW: el.w * 0.55 });
      ctx.save(); ctx.translate(el.w * 0.8, h / 2); ctx.scale(pop, pop); ctx.fillStyle = p.accent; text(ctx, String(p.value), 0, 2, h * 0.55, { font: p.font, maxW: el.w * 0.35 }); ctx.restore();
    },
  });

  add('labelWinLoss', {
    label: 'Win / loss record', cat: LB, icon: 'trophy', size: [520, 120], desc: 'Session W - L with buttons',
    defaults: { ...textD, w: 0, l: 0, win: '#30d158', loss: '#ff453a', bg: '#000000', bgOpacity: 55 },
    fields: [F.num('w', 'Wins', 0), F.num('l', 'Losses', 0), F.color('win', 'Win color'), F.color('loss', 'Loss color'), F.color('bg', 'Background'), F.range('bgOpacity', 'Background opacity', 0, 100), ...textF,
      F.button('Win', (el) => { el.props.w++; }), F.button('Loss', (el) => { el.props.l++; }), F.button('Reset record', (el) => { el.props.w = 0; el.props.l = 0; })],
    draw(ctx, el) {
      const p = el.props, h = el.h, tot = p.w + p.l; card(ctx, el.w, h, h * 0.3, p.bg, p.bgOpacity, true);
      ctx.fillStyle = p.win; text(ctx, 'W ' + p.w, el.w * 0.2, h / 2, h * 0.42, { font: p.font }); ctx.fillStyle = p.loss; text(ctx, 'L ' + p.l, el.w * 0.5, h / 2, h * 0.42, { font: p.font });
      ctx.fillStyle = p.textColor; ctx.globalAlpha *= 0.75; text(ctx, tot ? Math.round(p.w / tot * 100) + '% win' : '-', el.w * 0.8, h / 2, h * 0.28, { weight: 600, font: p.font });
    },
  });

  add('labelHealth', {
    label: 'Health bar', cat: LB, icon: 'heart', size: [700, 90], desc: 'Game-style HP bar with numbers (and +/- buttons)',
    defaults: { ...textD, value: 75, max: 100, label: 'HP', full: '#30d158', low: '#ff453a' },
    fields: [F.text('label', 'Label'), F.num('value', 'Value', 0), F.num('max', 'Max', 1), F.color('full', 'Healthy color'), F.color('low', 'Low color'), ...textF,
      F.button('+10', (el) => { el.props.value = Math.min(el.props.max, el.props.value + 10); }), F.button('-10', (el) => { el.props.value = Math.max(0, el.props.value - 10); })],
    draw(ctx, el, rt) {
      const p = el.props, k = clamp(p.value / p.max, 0, 1), h = el.h; rt.k = rt.k == null ? k : lerp(rt.k, k, 0.1); rt.ghost = Math.max(rt.k, (rt.ghost == null ? k : rt.ghost) - 0.004);
      const lw = h * 0.9, bx = lw, bw = el.w - lw;
      ctx.fillStyle = p.textColor; text(ctx, p.label, lw / 2, h / 2, h * 0.42, { font: p.font, maxW: lw * 0.9 });
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; K.rr(ctx, bx, h * 0.15, bw, h * 0.7, h * 0.15); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; K.rr(ctx, bx + 3, h * 0.15 + 3, (bw - 6) * rt.ghost, h * 0.7 - 6, h * 0.12); ctx.fill();
      ctx.fillStyle = window.Pack.mix(p.low, p.full, rt.k); K.rr(ctx, bx + 3, h * 0.15 + 3, Math.max(h * 0.2, (bw - 6) * rt.k), h * 0.7 - 6, h * 0.12); ctx.fill();
      ctx.fillStyle = '#ffffff'; text(ctx, `${Math.round(p.value)} / ${p.max}`, bx + bw / 2, h / 2 + 1, h * 0.32, { font: p.font, stroke: 3, strokeColor: 'rgba(0,0,0,0.6)' });
    },
  });

  add('labelXP', {
    label: 'Level & XP bar', cat: LB, icon: 'star', size: [700, 110], desc: 'Level badge with an XP progress bar',
    defaults: { ...textD, level: 7, xp: 420, need: 1000, color: '#bf5af2' },
    fields: [F.num('level', 'Level', 0), F.num('xp', 'XP', 0), F.num('need', 'XP needed', 1), F.color('color', 'Bar color'), ...textF, F.button('+100 XP', (el) => { const p = el.props; p.xp += 100; while (p.xp >= p.need) { p.xp -= p.need; p.level++; } })],
    draw(ctx, el, rt) {
      const p = el.props, h = el.h, k = clamp(p.xp / p.need, 0, 1); rt.k = rt.k == null ? k : lerp(rt.k, k, 0.1);
      ctx.fillStyle = p.color; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU - Math.PI / 2; ctx.lineTo(h / 2 + Math.cos(a) * h * 0.48, h / 2 + Math.sin(a) * h * 0.48); } ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; text(ctx, String(p.level), h / 2, h / 2 + 2, h * 0.4, { font: p.font, maxW: h * 0.7 });
      const bx = h * 1.1, bw = el.w - bx, by = h * 0.55, bh = h * 0.28;
      ctx.fillStyle = p.textColor; text(ctx, `LEVEL ${p.level}`, bx, h * 0.3, h * 0.22, { align: 'left', font: p.font }); ctx.globalAlpha *= 0.7; text(ctx, `${p.xp} / ${p.need} XP`, el.w, h * 0.3, h * 0.2, { align: 'right', weight: 600, font: p.font }); ctx.globalAlpha /= 0.7;
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; K.rr(ctx, bx, by, bw, bh, bh / 2); ctx.fill(); ctx.fillStyle = p.color; K.rr(ctx, bx, by, Math.max(bh, bw * rt.k), bh, bh / 2); ctx.fill();
    },
  });

  // ---------------- full-screen scenes ----------------
  const full = [1920, 1080];
  function screenBg(ctx, el, now, c1, c2) {
    const g = ctx.createLinearGradient(0, 0, el.w, el.h); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, el.w, el.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); for (let x = 0; x <= el.w; x += 24) ctx.lineTo(x, el.h * (0.3 + i * 0.12) + Math.sin(x / 260 + now / 1800 + i) * el.h * 0.04); ctx.stroke(); }
  }
  const scrF = [F.text('title', 'Title'), F.text('subtitle', 'Subtitle'), F.color('c1', 'Background 1'), F.color('c2', 'Background 2'), ...textF];
  const scrD = (title, subtitle) => ({ title, subtitle, c1: '#141418', c2: '#2c2c34', ...textD });

  add('screenStarting', {
    label: 'Starting soon screen', cat: SC, icon: 'screen', size: full, desc: 'Complete starting-soon screen with a loader',
    defaults: scrD('Starting soon', 'Grab a snack, we\'re about to begin'),
    fields: scrF,
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h; screenBg(ctx, el, now, p.c1, p.c2);
      ctx.fillStyle = p.textColor; text(ctx, p.title, w / 2, h * 0.42, fitSize(ctx, p.title, w * 0.85, h * 0.14, 800, p.font), { font: p.font, weight: 800 });
      ctx.globalAlpha = 0.7; text(ctx, p.subtitle, w / 2, h * 0.54, h * 0.04, { weight: 500, font: p.font, maxW: w * 0.8 }); ctx.globalAlpha = 1;
      for (let i = 0; i < 3; i++) { const k = 0.5 + 0.5 * Math.sin(now / 250 - i * 0.8); ctx.fillStyle = rgba(p.textColor, 0.3 + 0.7 * k); ctx.beginPath(); ctx.arc(w / 2 + (i - 1) * h * 0.045, h * 0.66 - k * h * 0.012, h * 0.012, 0, TAU); ctx.fill(); }
    },
  });

  add('screenBRB', {
    label: 'Be right back screen', cat: SC, icon: 'screen', size: full, desc: 'BRB screen with a mug and how long you\'ve been away',
    defaults: { ...scrD('Be right back', 'Stretching, snacking, hydrating'), showTimer: true },
    fields: [...scrF, F.check('showTimer', 'Show how long I\'ve been away')],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h; rt.t0 = rt.t0 || Date.now(); screenBg(ctx, el, now, p.c1, p.c2);
      const cx = w / 2, cy = h * 0.3, s = h * 0.1; ctx.strokeStyle = p.textColor; ctx.lineWidth = s * 0.12; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx - s * 0.6, cy - s * 0.3); ctx.lineTo(cx - s * 0.5, cy + s * 0.6); ctx.lineTo(cx + s * 0.5, cy + s * 0.6); ctx.lineTo(cx + s * 0.6, cy - s * 0.3); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + s * 0.72, cy + s * 0.1, s * 0.22, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      for (let i = 0; i < 3; i++) { ctx.globalAlpha = 0.6; ctx.beginPath(); for (let k = 0; k <= 10; k++) ctx.lineTo(cx + (i - 1) * s * 0.3 + Math.sin(k / 2 + now / 400 + i) * s * 0.06, cy - s * 0.5 - k * s * 0.06); ctx.stroke(); } ctx.globalAlpha = 1;
      ctx.fillStyle = p.textColor; text(ctx, p.title, w / 2, h * 0.53, fitSize(ctx, p.title, w * 0.85, h * 0.13, 800, p.font), { font: p.font, weight: 800 });
      ctx.globalAlpha = 0.7; text(ctx, p.subtitle, w / 2, h * 0.64, h * 0.04, { weight: 500, font: p.font, maxW: w * 0.8 });
      if (p.showTimer) text(ctx, 'Away for ' + fmtUp(Date.now() - rt.t0), w / 2, h * 0.74, h * 0.035, { weight: 600, font: p.font });
    },
  });

  add('screenEnding', {
    label: 'Stream ending screen', cat: SC, icon: 'screen', size: full, desc: 'Thanks-for-watching screen with a shout-out list',
    defaults: { ...scrD('Thanks for watching', 'See you next stream'), names: 'Mods\nSubscribers\nEveryone in chat' },
    fields: [...scrF, F.area('names', 'Shout-outs (one per line)')],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h; screenBg(ctx, el, now, p.c1, p.c2);
      ctx.fillStyle = p.textColor; text(ctx, p.title, w / 2, h * 0.3, fitSize(ctx, p.title, w * 0.85, h * 0.12, 800, p.font), { font: p.font, weight: 800 });
      ctx.globalAlpha = 0.7; text(ctx, p.subtitle, w / 2, h * 0.4, h * 0.04, { weight: 500, font: p.font, maxW: w * 0.8 }); ctx.globalAlpha = 1;
      const ns = lines(p.names).slice(0, 8); ns.forEach((n, i) => { const k = K.ease3(((now / 1000) % 12 - i * 0.3) / 0.6); ctx.globalAlpha = clamp(k, 0, 1); text(ctx, n, w / 2, h * 0.52 + i * h * 0.06, h * 0.038, { weight: 600, font: p.font, maxW: w * 0.7 }); });
    },
  });

  add('screenTechnical', {
    label: 'Technical difficulties', cat: SC, icon: 'screen', size: full, desc: 'Color bars with a "please stand by" message',
    defaults: { title: 'Technical difficulties', subtitle: 'Please stand by', ...textD },
    fields: [F.text('title', 'Title'), F.text('subtitle', 'Subtitle'), ...textF],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h, bars = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
      bars.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(i * w / 7, 0, w / 7 + 1, h * 0.68); });
      ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(i * w / 7, h * 0.68, w / 7 + 1, h * 0.08); });
      ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, h * 0.76, w, h * 0.24);
      const bw = w * 0.62, bh = h * 0.2; ctx.fillStyle = 'rgba(0,0,0,0.82)'; K.rr(ctx, (w - bw) / 2, h * 0.25, bw, bh, bh * 0.15); ctx.fill();
      ctx.fillStyle = p.textColor; text(ctx, p.title.toUpperCase(), w / 2, h * 0.32, fitSize(ctx, p.title.toUpperCase(), bw * 0.9, h * 0.06, 800, p.font), { font: p.font, weight: 800 });
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(now / 400); text(ctx, p.subtitle, w / 2, h * 0.4, h * 0.035, { weight: 600, font: p.font, maxW: bw * 0.9 });
    },
  });

  add('screenIntermission', {
    label: 'Intermission screen', cat: SC, icon: 'screen', size: full, desc: 'Break screen with a countdown until you\'re back',
    defaults: { ...scrD('Intermission', 'Back in'), minutes: 5, startedAt: 0 },
    fields: [...scrF, F.num('minutes', 'Break length (minutes)', 1, 120), F.button('Restart countdown', (el) => { el.props.startedAt = Date.now(); })],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h; if (!p.startedAt) p.startedAt = Date.now(); screenBg(ctx, el, now, p.c1, p.c2);
      const left = Math.max(0, p.minutes * 60000 - (Date.now() - p.startedAt)), s = Math.ceil(left / 1000);
      ctx.fillStyle = p.textColor; text(ctx, p.title, w / 2, h * 0.33, fitSize(ctx, p.title, w * 0.85, h * 0.11, 800, p.font), { font: p.font, weight: 800 });
      ctx.globalAlpha = 0.7; text(ctx, left ? p.subtitle : 'Any second now', w / 2, h * 0.47, h * 0.045, { weight: 500, font: p.font }); ctx.globalAlpha = 1;
      if (left) text(ctx, `${Math.floor(s / 60)}:${pad2(s % 60)}`, w / 2, h * 0.62, h * 0.14, { font: p.font, weight: 800 });
    },
  });

  add('screenCountdown', {
    label: 'Giant countdown', cat: SC, icon: 'timer', size: full, desc: 'Huge full-screen countdown numbers',
    defaults: { minutes: 3, startedAt: 0, endText: 'GO!', c1: '#0e0e12', c2: '#26262e', ...textD },
    fields: [F.num('minutes', 'Minutes', 1, 120), F.text('endText', 'Text when done'), F.color('c1', 'Background 1'), F.color('c2', 'Background 2'), ...textF, F.button('Restart', (el) => { el.props.startedAt = Date.now(); })],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h; if (!p.startedAt) p.startedAt = Date.now(); screenBg(ctx, el, now, p.c1, p.c2);
      const left = Math.max(0, p.minutes * 60000 - (Date.now() - p.startedAt)), s = Math.ceil(left / 1000), frac = (left % 1000) / 1000;
      ctx.fillStyle = p.textColor;
      if (!left) { text(ctx, p.endText, w / 2, h / 2, h * 0.3, { font: p.font, weight: 900, maxW: w * 0.9 }); return; }
      const sc = s <= 10 ? 1 + 0.15 * frac : 1; ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(sc, sc);
      text(ctx, s >= 60 ? `${Math.floor(s / 60)}:${pad2(s % 60)}` : String(s), 0, 0, h * 0.42, { font: p.font, weight: 900 }); ctx.restore();
    },
  });

  add('screenPaused', {
    label: 'Paused overlay', cat: SC, icon: 'screen', size: full, desc: 'Dims everything below it with a big pause sign',
    defaults: { text: 'Paused', dim: 65, ...textD },
    fields: [F.text('text', 'Text'), F.range('dim', 'Darkness', 10, 95), ...textF],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h; ctx.fillStyle = `rgba(0,0,0,${p.dim / 100})`; ctx.fillRect(0, 0, w, h);
      const s = h * 0.16, k = 0.85 + 0.15 * Math.sin(now / 500); ctx.fillStyle = rgba(p.textColor, k);
      K.rr(ctx, w / 2 - s * 0.55, h * 0.42 - s / 2, s * 0.35, s, s * 0.08); ctx.fill(); K.rr(ctx, w / 2 + s * 0.2, h * 0.42 - s / 2, s * 0.35, s, s * 0.08); ctx.fill();
      ctx.fillStyle = p.textColor; text(ctx, p.text, w / 2, h * 0.62, h * 0.07, { font: p.font, maxW: w * 0.8 });
    },
  });

  add('screenOffline', {
    label: 'Offline screen', cat: SC, icon: 'screen', size: full, desc: 'Offline card with your next stream time',
    defaults: { ...scrD('Currently offline', 'Next stream: Friday 7 PM'), handle: '@yourname' },
    fields: [...scrF, F.text('handle', 'Your handle')],
    draw(ctx, el, rt, now) {
      const p = el.props, w = el.w, h = el.h; screenBg(ctx, el, now, p.c1, p.c2);
      const cw = w * 0.5, ch = h * 0.42, x = (w - cw) / 2, y = (h - ch) / 2; ctx.save(); ctx.translate(x, y); K.glassCard(ctx, cw, ch, ch * 0.1); ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.arc(w / 2, y + ch * 0.22, ch * 0.05, 0, TAU); ctx.fill();
      ctx.fillStyle = p.textColor; text(ctx, p.title, w / 2, y + ch * 0.45, fitSize(ctx, p.title, cw * 0.85, ch * 0.16, 800, p.font), { font: p.font, weight: 800 });
      ctx.globalAlpha = 0.75; text(ctx, p.subtitle, w / 2, y + ch * 0.64, ch * 0.08, { weight: 600, font: p.font, maxW: cw * 0.85 });
      ctx.globalAlpha = 0.5; text(ctx, p.handle, w / 2, y + ch * 0.82, ch * 0.07, { weight: 600, font: p.font });
    },
  });
})();
