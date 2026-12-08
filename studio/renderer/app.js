/* OnlineBroadcast Studio - renderer app: scenes, editor, mixer, go-live pipeline */
(async function () {
  const T = window.ElementTypes;
  const S = window.Studio;
  const $ = (s) => document.querySelector(s);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const I = (name, size = 16) => window.Icons.el(name, size);
  document.querySelectorAll('[data-icon]').forEach((n) => n.prepend(I(n.dataset.icon, +(n.dataset.size || 16))));
  const tile = (type, size = 14) => { const t = T[type]; const d = document.createElement('span'); d.className = `type-tile cat-${t.cat}`; d.appendChild(I(t.icon, size)); return d; };
  const PLAT_STYLE = {
    twitch: ['#9146ff', 'Tw'], youtube: ['#ff0033', 'YT'], tiktok: ['#18181b', 'Tk'], kick: ['#3ccf0e', 'K'],
    facebook: ['#1877f2', 'f'], hub: ['linear-gradient(180deg,#fbfbfd,#c9c9cf);color:#1c1c1e', 'OB'], custom: ['#3f3f4b', 'R'],
  };

  // ---------- platforms ----------
  const PLATFORMS = {
    twitch: { name: 'Twitch', server: 'rtmp://live.twitch.tv/app', help: 'Twitch → Creator Dashboard → Settings → Stream → Primary Stream Key' },
    youtube: { name: 'YouTube', server: 'rtmp://a.rtmp.youtube.com/live2', help: 'YouTube Studio → Create → Go live → Stream key' },
    tiktok: { name: 'TikTok', server: '', help: 'TikTok LIVE Producer (needs LIVE access) → copy Server URL and Stream Key' },
    kick: { name: 'Kick', server: 'rtmps://fa723fc1b171.global-contribute.live-video.net/app', help: 'Kick → Dashboard → Settings → Stream URL & Key' },
    facebook: { name: 'Facebook', server: 'rtmps://live-api-s.facebook.com:443/rtmp', help: 'Facebook Live Producer → Streaming software → Stream key' },
    hub: { name: 'OnlineBroadcast', server: 'rtmp://localhost:1935/live', help: 'Your OnlineBroadcast site → Dashboard → Stream key' },
    custom: { name: 'Custom RTMP', server: '', help: 'Any RTMP/RTMPS server' },
  };

  // ---------- defaults ----------
  function el(type, x, y, w, h, props = {}, name) {
    const t = T[type];
    return { id: uid(), type, name: name || t.label, x, y, w: w ?? t.size[0], h: h ?? t.size[1], opacity: 1, visible: true, locked: false, props: { ...structuredClone(t.defaults), ...props } };
  }
  function defaultData() {
    return {
      version: 1,
      settings: {
        width: 1920, height: 1080, fps: 30, bitrate: 6000, encoder: 'libx264', x264Preset: 'veryfast', audioBitrate: 160,
        record: false, recordPath: '', hubServer: 'http://localhost:8080', hubChannel: '',
        micId: 'default', micGain: 1, micMuted: false, noiseSuppression: true, deskEnabled: true, deskGain: 1, deskMuted: false,
        appAudio: [], // [{ id, exe, name, gain, muted }] - per-app sound sources
      },
      destinations: [
        { id: uid(), platform: 'twitch', server: PLATFORMS.twitch.server, key: '', enabled: false },
        { id: uid(), platform: 'youtube', server: PLATFORMS.youtube.server, key: '', enabled: false },
        { id: uid(), platform: 'tiktok', server: '', key: '', enabled: false },
        { id: uid(), platform: 'hub', server: PLATFORMS.hub.server, key: '', enabled: false },
      ],
      scenes: [
        { id: uid(), name: 'Starting Soon', elements: [
          el('color', 0, 0, null, null, { c1: '#111114', c2: '#3b3b42' }, 'Backdrop'),
          el('particles', 0, 0, null, null, { kind: 'sparkle', count: 40, color: '#e5e5ea', speed: 30 }, 'Sparkles'),
          el('shape', 900, 318, 120, 6, { gradient: true, fill: '#f2f2f7', fill2: '#8e8e93', radius: 3, strokeWidth: 0, fillOpacity: 100 }, 'Accent line'),
          el('text', 360, 348, 1200, 60, { text: 'THE STREAM IS ABOUT TO BEGIN', size: 30, align: 'center', valign: 'middle', font: 'Segoe UI Variable Display', color: '#c7c7cc', shadow: false, padding: 0 }, 'Kicker'),
          el('text', 260, 410, 1400, 190, { text: 'Starting Soon', size: 150, align: 'center', valign: 'middle', font: 'Segoe UI Variable Display', shadow: true, padding: 0 }, 'Title'),
          el('timer', 735, 640, 450, 96, { mode: 'countdown', minutes: 5, size: 44, label: 'Starting in ', bgColor: '#ffffff', bgOpacity: 8, radius: 48, font: 'Segoe UI Variable Display', shadow: false }, 'Countdown'),
          el('ticker', 0, 1020, 1920, 60, { text: 'Welcome in  ·  Grab a drink and get comfy  ·  Follow so you never miss a stream  ·  Be kind in chat', size: 26, bgColor: '#0b0b10', bgOpacity: 80, color: '#d4d4e0', speed: 90 }, 'Ticker'),
        ] },
        { id: uid(), name: 'Live', elements: [
          el('display', 0, 0, 1920, 1080, {}, 'Gameplay'),
          el('camera', 1400, 716, 480, 324, { radius: 22, borderWidth: 3, borderColor: '#e5e5ea' }, 'Webcam'),
          el('chat', 40, 380, 440, 560, { source: 'demo', bgOpacity: 45, radius: 18, size: 24, font: 'Segoe UI Variable Display' }, 'Chat'),
          el('alerts', 560, 48, 800, 200, { accent: '#e5e5ea', font: 'Segoe UI Variable Display' }, 'Follow alerts'),
          el('goal', 640, 1000, 640, 48, { title: 'Follower goal', target: 100, barColor: '#c7c7cc', bgColor: '#1c1c21', font: 'Segoe UI Variable Display' }, 'Follower goal'),
        ] },
        { id: uid(), name: 'Be Right Back', elements: [
          el('color', 0, 0, null, null, { c1: '#16161a', c2: '#45454d' }, 'Backdrop'),
          el('particles', 0, 0, null, null, { kind: 'snow', count: 70, speed: 40, color: '#f2f2f7' }, 'Snow'),
          el('text', 260, 400, 1400, 180, { text: 'Be Right Back', size: 140, align: 'center', valign: 'middle', font: 'Segoe UI Variable Display', padding: 0 }, 'Title'),
          el('timer', 760, 610, 400, 80, { mode: 'stopwatch', label: 'Away for ', size: 36, bgColor: '#ffffff', bgOpacity: 8, radius: 40, font: 'Segoe UI Variable Display', shadow: false, startOnLive: false }, 'Away timer'),
        ] },
      ],
      activeSceneId: null,
    };
  }

  function freshData() {
    const d = defaultData();
    const liveScene = d.scenes.find((sc) => sc.name === 'Live');
    for (const e of d.scenes[0].elements) if (e.type === 'timer') e.props.endScene = liveScene.id;
    return d;
  }
  let data = (await studioApi.load()) || freshData();
  // migrate settings saved under the app's previous name
  {
    const s = data.settings || (data.settings = {});
    if (s.glowServer !== undefined && s.hubServer === undefined) s.hubServer = s.glowServer;
    if (s.glowChannel !== undefined && s.hubChannel === undefined) s.hubChannel = s.glowChannel;
    delete s.glowServer; delete s.glowChannel;
    for (const d of data.destinations || []) if (d.platform === 'glow') d.platform = 'hub';
    for (const sc of data.scenes || []) for (const e of sc.elements) {
      if (e.type === 'chat' && e.props.source === 'glow') e.props.source = 'hub';
      if (e.type === 'shape' && 'glow' in e.props) { e.props.shadow = 0; delete e.props.glow; }
    }
  }
  data.settings = { ...defaultData().settings, ...data.settings };
  // Countdown timers: start on Go Live, then unmute mic + switch to the "Live" scene when done.
  // Also upgrades timers saved before these options existed.
  {
    const liveScene = data.scenes.find((sc) => /^live$/i.test(sc.name.trim()));
    for (const sc of data.scenes) for (const e of sc.elements) {
      if (e.type !== 'timer' || e.props.startOnLive !== undefined) continue;
      const isCountdown = e.props.mode === 'countdown';
      e.props.startOnLive = isCountdown;
      e.props.unmuteMic = isCountdown;
      e.props.endScene = isCountdown && liveScene && liveScene !== sc ? liveScene.id : '';
    }
  }
  if (!data.activeSceneId || !data.scenes.find((s) => s.id === data.activeSceneId)) data.activeSceneId = data.scenes[0].id;
  if (!data.settings.recordPath) data.settings.recordPath = (await studioApi.paths()).videos;

  let saveTimer;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => studioApi.save(data), 400); };
  S.save = save;
  const scene = () => data.scenes.find((s) => s.id === data.activeSceneId);
  let selectedId = null;
  const selected = () => scene().elements.find((e) => e.id === selectedId);

  // ---------- UI helpers ----------
  function toast(msg, ms = 2600) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms);
  }
  function log(line, err) {
    const div = document.createElement('div');
    const t = document.createElement('span'); t.className = 't';
    t.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    div.append(t, line);
    if (err || /error|failed|refused|invalid|denied/i.test(line)) div.className = 'err';
    else if (/connected|starting|unmuted|switched|ready/i.test(line)) div.className = 'good';
    const box = $('#log'); box.appendChild(div);
    while (box.children.length > 300) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
  }
  function h(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (k === 'value') n.value = v;
      else if (k in n && typeof v !== 'string') n[k] = v;
      else n.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(k));
    return n;
  }
  // sticky: clicking outside the window does not close it (used by Settings)
  function openModal(content, { sticky = false } = {}) { const c = $('#modalCard'); c.replaceChildren(content); $('#modal').dataset.sticky = sticky ? '1' : ''; $('#modal').classList.remove('hidden'); }
  function closeModal() { $('#modal').classList.add('hidden'); }
  $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal' && !$('#modal').dataset.sticky) closeModal(); });

  // ---------- canvas ----------
  const program = $('#program'), overlay = $('#overlay');
  const ctx = program.getContext('2d', { alpha: false });
  const octx = overlay.getContext('2d');
  const buf = document.createElement('canvas'); const bctx = buf.getContext('2d');

  function applyResolution() {
    const { width, height } = data.settings;
    for (const c of [program, overlay, buf]) { c.width = width; c.height = height; }
    $('#canvasInfo').textContent = `${width} × ${height} · ${data.settings.fps} fps`;
    fitCanvas();
  }
  function fitCanvas() {
    const wrap = $('#canvasWrap').getBoundingClientRect();
    const { width, height } = data.settings;
    const s = Math.min((wrap.width - 24) / width, (wrap.height - 24) / height);
    const box = $('#canvasBox');
    box.style.width = Math.floor(width * s) + 'px';
    box.style.height = Math.floor(height * s) + 'px';
  }
  new ResizeObserver(fitCanvas).observe($('#canvasWrap'));

  // ---------- runtime (mounted resources) ----------
  const rts = new Map(); // el.id -> rt

  async function mount(el) {
    const t = T[el.type];
    const key = t.mountKey ? t.mountKey(el) : 'static';
    let rt = rts.get(el.id);
    if (rt && rt.key === key) return;
    if (rt) unmountRt(rt);
    rt = { key, vis: el.visible ? 1 : 0 };
    rts.set(el.id, rt);
    if (t.mount) {
      try { await t.mount(el, rt); }
      catch (err) { rt.error = err.message || String(err); log(`${el.name}: ${rt.error}`, true); }
    }
  }
  function unmountRt(rt) {
    try { rt.cleanup && rt.cleanup(); } catch {}
    if (rt.stream) rt.stream.getTracks().forEach((t) => t.stop());
  }
  function syncMounts() {
    const live = new Set();
    for (const sc of data.scenes) for (const e of sc.elements) { live.add(e.id); mount(e); }
    for (const [id, rt] of rts) if (!live.has(id)) { unmountRt(rt); rts.delete(id); }
  }

  // ---------- render loop ----------
  let transition = null; // { from: scene, start }
  const TRANSITION_MS = 350;

  function drawScene(c, sc, now) {
    c.fillStyle = '#000'; c.fillRect(0, 0, data.settings.width, data.settings.height);
    for (const e of sc.elements) {
      const rt = rts.get(e.id); if (!rt) continue;
      const target = e.visible ? 1 : 0;
      rt.vis += (target - rt.vis) * 0.25; if (Math.abs(target - rt.vis) < 0.01) rt.vis = target;
      if (rt.vis <= 0) continue;
      c.save();
      c.translate(e.x, e.y);
      c.globalAlpha = e.opacity * rt.vis;
      try { T[e.type].draw(c, e, rt, now); } catch (err) { if (!rt.drawErr) { rt.drawErr = 1; log(`${e.name}: ${err.message}`, true); } }
      c.restore();
    }
  }

  function render() {
    const now = performance.now();
    S.editing = !live;
    if (transition) {
      const t = (now - transition.start) / TRANSITION_MS;
      if (t >= 1) transition = null;
      else {
        drawScene(ctx, transition.from, now);
        drawScene(bctx, scene(), now);
        ctx.globalAlpha = t; ctx.drawImage(buf, 0, 0); ctx.globalAlpha = 1;
        return drawOverlay();
      }
    }
    drawScene(ctx, scene(), now);
    drawOverlay();
  }

  let loop;
  function startLoop() { clearInterval(loop); loop = setInterval(render, 1000 / data.settings.fps); }

  // ---------- editor overlay ----------
  const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  let snapLines = [];
  function handlePos(e, hnd) {
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    return { x: hnd.includes('w') ? e.x : hnd.includes('e') ? e.x + e.w : cx, y: hnd.includes('n') ? e.y : hnd.includes('s') ? e.y + e.h : cy };
  }
  const pxScale = () => data.settings.width / overlay.getBoundingClientRect().width;

  function drawOverlay() {
    octx.clearRect(0, 0, overlay.width, overlay.height);
    const e = selected(); const k = pxScale();
    if (hoverId && hoverId !== selectedId) {
      const he = scene().elements.find((x) => x.id === hoverId);
      if (he) { octx.strokeStyle = 'rgba(255,255,255,0.4)'; octx.lineWidth = 2 * k; octx.strokeRect(he.x, he.y, he.w, he.h); }
    }
    if (snapLines.length) {
      octx.strokeStyle = '#0a84ff'; octx.lineWidth = 1.5 * k; octx.setLineDash([8 * k, 6 * k]);
      for (const l of snapLines) { octx.beginPath(); if (l.x != null) { octx.moveTo(l.x, 0); octx.lineTo(l.x, data.settings.height); } else { octx.moveTo(0, l.y); octx.lineTo(data.settings.width, l.y); } octx.stroke(); }
      octx.setLineDash([]);
    }
    if (!e) return;
    octx.strokeStyle = e.locked ? '#8e8e93' : '#0a84ff'; octx.lineWidth = 2.5 * k;
    octx.strokeRect(e.x, e.y, e.w, e.h);
    if (e.locked) return;
    const s = 7 * k;
    for (const hnd of HANDLES) {
      const p = handlePos(e, hnd);
      octx.fillStyle = '#fff'; octx.fillRect(p.x - s, p.y - s, s * 2, s * 2);
      octx.strokeStyle = '#0a84ff'; octx.lineWidth = 2 * k; octx.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
    }
    // size label
    octx.font = `600 ${13 * k}px Segoe UI`; octx.fillStyle = '#0a84ff';
    const label = `${Math.round(e.w)} × ${Math.round(e.h)}`;
    const tw = octx.measureText(label).width;
    octx.fillRect(e.x, e.y - 22 * k, tw + 12 * k, 20 * k);
    octx.fillStyle = '#fff'; octx.textBaseline = 'middle'; octx.fillText(label, e.x + 6 * k, e.y - 12 * k);
  }

  function toCanvas(ev) {
    const r = overlay.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * (data.settings.width / r.width), y: (ev.clientY - r.top) * (data.settings.height / r.height) };
  }
  function hitTest(p) {
    const els = scene().elements;
    for (let i = els.length - 1; i >= 0; i--) {
      const e = els[i];
      if (!e.visible) continue;
      if (p.x >= e.x && p.x <= e.x + e.w && p.y >= e.y && p.y <= e.y + e.h) return e;
    }
    return null;
  }

  let drag = null, hoverId = null;
  overlay.addEventListener('pointerdown', (ev) => {
    const p = toCanvas(ev); const k = pxScale();
    const cur = selected();
    if (cur && !cur.locked) {
      for (const hnd of HANDLES) {
        const hp = handlePos(cur, hnd);
        if (Math.abs(p.x - hp.x) < 12 * k && Math.abs(p.y - hp.y) < 12 * k) {
          drag = { mode: 'resize', hnd, start: p, orig: { ...cur } }; overlay.setPointerCapture(ev.pointerId); return;
        }
      }
    }
    const hit = (cur && p.x >= cur.x && p.x <= cur.x + cur.w && p.y >= cur.y && p.y <= cur.y + cur.h) ? cur : hitTest(p);
    select(hit ? hit.id : null);
    if (hit && !hit.locked) { drag = { mode: 'move', start: p, orig: { ...hit } }; overlay.setPointerCapture(ev.pointerId); }
  });

  overlay.addEventListener('pointermove', (ev) => {
    const p = toCanvas(ev);
    if (!drag) {
      const hit = hitTest(p); hoverId = hit ? hit.id : null;
      const cur = selected(); let cursor = hit ? (hit.locked ? 'default' : 'move') : 'default';
      if (cur && !cur.locked) for (const hnd of HANDLES) {
        const hp = handlePos(cur, hnd); const k = pxScale();
        if (Math.abs(p.x - hp.x) < 12 * k && Math.abs(p.y - hp.y) < 12 * k) cursor = { nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw', n: 'ns', s: 'ns', e: 'ew', w: 'ew' }[hnd] + '-resize';
      }
      overlay.style.cursor = cursor;
      return;
    }
    const e = selected(); if (!e) return;
    const dx = p.x - drag.start.x, dy = p.y - drag.start.y, o = drag.orig;
    const W = data.settings.width, H = data.settings.height, snap = 12 * pxScale();
    snapLines = [];
    if (drag.mode === 'move') {
      let nx = o.x + dx, ny = o.y + dy;
      if (!ev.altKey) {
        const xs = [[0, 0], [W - o.w, W], [(W - o.w) / 2, W / 2]];
        const ys = [[0, 0], [H - o.h, H], [(H - o.h) / 2, H / 2]];
        for (const [v, line] of xs) if (Math.abs(nx - v) < snap) { nx = v; snapLines.push({ x: line }); break; }
        for (const [v, line] of ys) if (Math.abs(ny - v) < snap) { ny = v; snapLines.push({ y: line }); break; }
      }
      e.x = Math.round(nx); e.y = Math.round(ny);
    } else {
      let { x, y, w, h } = o; const hd = drag.hnd;
      if (hd.includes('e')) w = o.w + dx;
      if (hd.includes('s')) h = o.h + dy;
      if (hd.includes('w')) { w = o.w - dx; x = o.x + dx; }
      if (hd.includes('n')) { h = o.h - dy; y = o.y + dy; }
      if (ev.shiftKey && hd.length === 2) { // keep aspect ratio
        const ar = o.w / o.h;
        if (Math.abs(w / o.w) > Math.abs(h / o.h)) h = w / ar; else w = h * ar;
        if (hd.includes('w')) x = o.x + o.w - w;
        if (hd.includes('n')) y = o.y + o.h - h;
      }
      if (!ev.altKey) {
        if (hd.includes('e') && Math.abs(x + w - W) < snap) { w = W - x; snapLines.push({ x: W }); }
        if (hd.includes('s') && Math.abs(y + h - H) < snap) { h = H - y; snapLines.push({ y: H }); }
        if (hd.includes('w') && Math.abs(x) < snap) { w += x; x = 0; snapLines.push({ x: 0 }); }
        if (hd.includes('n') && Math.abs(y) < snap) { h += y; y = 0; snapLines.push({ y: 0 }); }
      }
      e.x = Math.round(x); e.y = Math.round(y); e.w = Math.max(10, Math.round(w)); e.h = Math.max(10, Math.round(h));
    }
    updateTransformInputs();
  });
  overlay.addEventListener('pointerup', () => { if (drag) { drag = null; snapLines = []; save(); } });
  overlay.addEventListener('pointerleave', () => { hoverId = null; });
  overlay.addEventListener('dblclick', () => { const f = document.querySelector('#props textarea, #props input[type=text]'); if (f) f.focus(); });

  // ---------- keyboard ----------
  document.addEventListener('keydown', (ev) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    if (/^[1-9]$/.test(ev.key) && !ev.ctrlKey) { const sc = data.scenes[+ev.key - 1]; if (sc) switchScene(sc.id); return; }
    const e = selected(); if (!e) return;
    const step = ev.shiftKey ? 10 : 1;
    if (ev.key === 'Delete' || ev.key === 'Backspace') { removeElement(e.id); ev.preventDefault(); }
    else if (ev.key === 'd' && ev.ctrlKey) { duplicateElement(e.id); ev.preventDefault(); }
    else if (ev.key === 'Escape') select(null);
    else if (ev.key.startsWith('Arrow') && !e.locked) {
      if (ev.key === 'ArrowLeft') e.x -= step; if (ev.key === 'ArrowRight') e.x += step;
      if (ev.key === 'ArrowUp') e.y -= step; if (ev.key === 'ArrowDown') e.y += step;
      updateTransformInputs(); save(); ev.preventDefault();
    }
  });

  // ---------- scenes ----------
  function switchScene(id) {
    if (id === data.activeSceneId) return;
    transition = { from: scene(), start: performance.now() };
    data.activeSceneId = id; selectedId = null;
    renderScenes(); renderLayers(); renderProps(); save();
  }
  function renderScenes() {
    const ul = $('#scenes'); ul.replaceChildren();
    data.scenes.forEach((sc, i) => {
      const li = h('li', { class: sc.id === data.activeSceneId ? 'active' : '', onclick: () => switchScene(sc.id) },
        h('span', { class: 'key' }, i < 9 ? String(i + 1) : ''),
        h('span', { class: 'name', title: 'Double-click to rename', ondblclick: (ev) => { ev.stopPropagation(); rename(sc.name, (n) => { sc.name = n; renderScenes(); save(); }); } }, sc.name),
        h('span', { class: 'tools' },
          h('button', { class: 'mini', title: 'Duplicate scene', onclick: (ev) => { ev.stopPropagation(); duplicateScene(sc); } }, I('copy', 14)),
          h('button', { class: 'mini', title: 'Delete scene', onclick: (ev) => { ev.stopPropagation(); deleteScene(sc); } }, I('trash', 14))));
      ul.appendChild(li);
    });
    $('#sceneTitle').textContent = scene().name;
  }
  function duplicateScene(sc) {
    const copy = structuredClone(sc); copy.id = uid(); copy.name = sc.name + ' copy';
    copy.elements.forEach((e) => (e.id = uid()));
    data.scenes.splice(data.scenes.indexOf(sc) + 1, 0, copy);
    syncMounts(); renderScenes(); save();
  }
  function deleteScene(sc) {
    if (data.scenes.length === 1) return toast('You need at least one scene');
    if (!confirm(`Delete scene "${sc.name}"?`)) return;
    data.scenes = data.scenes.filter((s) => s !== sc);
    if (data.activeSceneId === sc.id) data.activeSceneId = data.scenes[0].id;
    syncMounts(); renderScenes(); renderLayers(); renderProps(); save();
  }
  $('#addScene').onclick = () => {
    const sc = { id: uid(), name: 'Scene ' + (data.scenes.length + 1), elements: [] };
    data.scenes.push(sc); switchScene(sc.id);
  };
  function rename(current, done) {
    const input = h('input', { type: 'text', value: current });
    openModal(h('div', {}, h('h2', {}, 'Rename'), input,
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn ghost', onclick: closeModal }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: () => { if (input.value.trim()) done(input.value.trim()); closeModal(); } }, 'Save'))));
    input.focus(); input.select();
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { if (input.value.trim()) done(input.value.trim()); closeModal(); } });
  }

  // ---------- layers ----------
  let dragLayer = null;
  function renderLayers() {
    const ul = $('#layers'); ul.replaceChildren();
    const els = scene().elements;
    if (!els.length) ul.appendChild(h('p', { class: 'empty' }, h('b', {}, 'This scene is empty'), h('br'), 'Use the + button to add a screen, webcam, chat, alerts and more.'));
    [...els].reverse().forEach((e) => {
      const li = h('li', {
        class: (e.id === selectedId ? 'active ' : '') + (e.visible ? '' : 'hidden-el'), draggable: true,
        onclick: () => select(e.id),
        ondragstart: () => { dragLayer = e.id; },
        ondragover: (ev) => { ev.preventDefault(); li.classList.add('drag-over'); },
        ondragleave: () => li.classList.remove('drag-over'),
        ondrop: (ev) => {
          ev.preventDefault();
          const from = els.findIndex((x) => x.id === dragLayer); if (from < 0) return;
          const [moved] = els.splice(from, 1);
          const to = els.findIndex((x) => x.id === e.id);
          els.splice(to + 1, 0, moved); // dropped onto = place above it
          renderLayers(); save();
        },
      },
        tile(e.type),
        h('span', { class: 'name', ondblclick: (ev) => { ev.stopPropagation(); rename(e.name, (n) => { e.name = n; renderLayers(); renderProps(); save(); }); } }, e.name),
        h('span', { class: 'tools' + (e.locked || !e.visible ? ' pinned' : '') },
          h('button', { class: 'mini' + (e.locked ? ' off' : ''), title: e.locked ? 'Unlock' : 'Lock', onclick: (ev) => { ev.stopPropagation(); e.locked = !e.locked; renderLayers(); save(); } }, I(e.locked ? 'lock' : 'unlock', 14)),
          h('button', { class: 'mini' + (e.visible ? '' : ' off'), title: e.visible ? 'Hide' : 'Show', onclick: (ev) => { ev.stopPropagation(); e.visible = !e.visible; renderLayers(); save(); } }, I(e.visible ? 'eye' : 'eyeOff', 14))));
      ul.appendChild(li);
    });
  }
  function select(id) { selectedId = id; renderLayers(); renderProps(); }

  function addElement(type) {
    const t = T[type];
    const W = data.settings.width, H = data.settings.height;
    let [w, h2] = t.size;
    const s = Math.min(1, W / w, H / h2); w *= s; h2 *= s;
    const e = el(type, Math.round((W - w) / 2), Math.round((H - h2) / 2), Math.round(w), Math.round(h2));
    if (type === 'chat' && data.settings.hubChannel) e.props.source = 'hub';
    scene().elements.push(e);
    mount(e); select(e.id); save();
    if (type === 'display') pickSource(e);
  }
  function removeElement(id) {
    const sc = scene(); sc.elements = sc.elements.filter((e) => e.id !== id);
    if (selectedId === id) selectedId = null;
    syncMounts(); renderLayers(); renderProps(); save();
  }
  function duplicateElement(id) {
    const e = scene().elements.find((x) => x.id === id);
    const c = structuredClone(e); c.id = uid(); c.x += 30; c.y += 30; c.name = e.name + ' copy';
    scene().elements.push(c); mount(c); select(c.id); save();
  }

  // Add-element browser: search box + category chips (there are 100+ element types).
  const CAT_ORDER = ['Sources', 'Audio', 'Text', 'Interactive', 'Overlays', 'Clocks & Timers', 'Backgrounds', 'Frames & Borders', 'Effects', 'Shapes & Decor', 'Visualizers', 'Info & Stats', 'Labels & Badges', 'Screens'];
  $('#addElement').onclick = () => {
    const all = Object.entries(T).filter(([, t]) => !t.hidden);
    const items = [...all.map(([k, t]) => ({ k, t, cat: t.cat, label: t.label, desc: t.desc || '' })),
      { k: '@appaudio', cat: 'Audio', label: 'Application audio', desc: 'One app\'s sound on stream, like only Spotify or your game', special: true }];
    const cats = [...new Set(items.map((i) => i.cat))].sort((a, b) => ((CAT_ORDER.indexOf(a) + 1) || 99) - ((CAT_ORDER.indexOf(b) + 1) || 99));
    let q = '', cat = 'All';
    const list = h('div', { class: 'add-list' }), count = h('span', { class: 'add-count' });
    const chips = h('div', { class: 'cat-chips' });
    const card = (it) => h('div', { class: 'type-card', onclick: () => { closeModal(); if (it.special) openAppAudioPicker(); else addElement(it.k); } },
      it.special ? (() => { const d = h('span', { class: 'type-tile cat-Audio' }); d.appendChild(I('speaker', 19)); return d; })() : tile(it.k, 19),
      h('div', {}, h('div', { class: 'nm' }, it.label), h('div', { class: 'ds' }, it.desc)));
    const render = () => {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const shown = items.filter((it) => (cat === 'All' || it.cat === cat) && words.every((w) => (it.label + ' ' + it.desc + ' ' + it.cat).toLowerCase().includes(w)));
      count.textContent = `${shown.length} of ${items.length}`;
      chips.replaceChildren(...['All', ...cats].map((c) => h('button', { class: 'cat-chip' + (c === cat ? ' on' : ''), onclick: () => { cat = c; render(); } }, c)));
      list.replaceChildren();
      if (!shown.length) { list.append(h('div', { class: 'add-empty' }, 'Nothing matches that search.')); return; }
      for (const c of cats) {
        const inCat = shown.filter((it) => it.cat === c); if (!inCat.length) continue;
        list.append(h('h4', {}, c), h('div', { class: 'type-grid' }, inCat.map(card)));
      }
    };
    const search = h('input', { type: 'search', placeholder: 'Search elements: clock, frame, rain, neon, subscriber…', oninput: (ev) => { q = ev.target.value; render(); } });
    openModal(h('div', {}, h('h2', {}, 'Add element'), h('p', { class: 'sub' }, `Adds to "${scene().name}". You can move, resize and style it afterwards.`),
      h('div', { class: 'add-top' }, search, count), chips, list));
    render(); setTimeout(() => search.focus(), 50);
  };

  // ---------- properties ----------
  function updateTransformInputs() {
    const e = selected(); if (!e) return;
    for (const k of ['x', 'y', 'w', 'h']) { const i = document.getElementById('tf-' + k); if (i && document.activeElement !== i) i.value = Math.round(e[k]); }
  }

  async function pickSource(e) {
    openModal(h('div', {}, h('h2', {}, 'Choose a screen or window'), h('p', { class: 'hint' }, 'Loading…')));
    const sources = await studioApi.listSources();
    openModal(h('div', {}, h('h2', {}, 'Choose a screen or window'),
      h('h4', {}, 'Screens'),
      h('div', { class: 'source-grid' }, sources.filter((s) => s.isScreen).map(card)),
      h('h4', {}, 'Windows'),
      h('div', { class: 'source-grid' }, sources.filter((s) => !s.isScreen).map(card)),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn ghost', onclick: closeModal }, 'Cancel'))));
    function card(s) {
      return h('div', { class: 'source-card', onclick: () => {
        e.props.sourceId = s.id; e.props.sourceName = s.name; e.name = s.isScreen ? s.name : s.name.slice(0, 40);
        closeModal(); mount(e); renderLayers(); renderProps(); save();
      } }, h('img', { src: s.thumb }), h('div', {}, s.name));
    }
  }

  function renderProps() {
    const box = $('#props'); box.replaceChildren();
    const e = selected();
    if (!e) {
      const k = (key, what) => [h('kbd', {}, key), h('span', {}, what)];
      box.append(h('div', { class: 'props-empty' },
        h('div', { class: 'big-ico' }, I('edit', 24)),
        h('div', {}, h('b', { style: 'color:var(--text)' }, 'Nothing selected'), h('br'), 'Click an element on the canvas or in the Elements list to edit it.'),
        h('div', { class: 'kbd-list' }, k('Shift', 'Keep aspect ratio'), k('Alt', 'Disable snapping'), k('Arrows', 'Nudge (Shift = 10px)'), k('Ctrl+D', 'Duplicate'), k('Del', 'Remove'), k('1 – 9', 'Switch scene'))));
      return;
    }
    const t = T[e.type];
    const changed = (key) => {
      if (t.mountKey) mount(e);
      if (key === 'mode' || key === 'minutes') e.props.startedAt = Date.now();
      save();
    };

    box.append(h('div', { class: 'props-head' }, tile(e.type, 18),
      h('div', { class: 'meta' },
        h('input', { type: 'text', value: e.name, title: 'Rename', oninput: (ev) => { e.name = ev.target.value; renderLayersDebounced(); save(); } }),
        h('small', {}, t.label))));

    box.append(h('div', { class: 'group-title' }, 'Layout'));
    const tf = h('div', { class: 'grid4' });
    for (const k of ['x', 'y', 'w', 'h']) {
      tf.append(h('div', {}, h('label', {}, k.toUpperCase()), h('input', { id: 'tf-' + k, type: 'number', value: Math.round(e[k]),
        oninput: (ev) => { const v = +ev.target.value; if (!isNaN(v)) { e[k] = k === 'w' || k === 'h' ? Math.max(10, v) : v; save(); } } })));
    }
    box.append(tf, h('div', { class: 'btn-row' },
      h('button', { class: 'btn sm', onclick: () => { Object.assign(e, { x: 0, y: 0, w: data.settings.width, h: data.settings.height }); updateTransformInputs(); save(); } }, I('fill', 14), 'Fill canvas'),
      h('button', { class: 'btn sm', onclick: () => { e.x = Math.round((data.settings.width - e.w) / 2); e.y = Math.round((data.settings.height - e.h) / 2); updateTransformInputs(); save(); } }, I('center', 14), 'Center')));
    box.append(fieldInput(e, { key: '__opacity', label: 'Opacity', type: 'range', min: 0, max: 100 }, () => save(), {
      get: () => Math.round(e.opacity * 100), set: (v) => { e.opacity = v / 100; } }));

    box.append(h('div', { class: 'group-title' }, 'Settings'));
    for (const f of t.fields) box.append(fieldInput(e, f, changed));

    box.append(h('div', { class: 'props-footer' },
      h('button', { class: 'btn sm icon-only', title: 'Move up a layer', onclick: () => moveLayer(e, 1) }, I('up', 15)),
      h('button', { class: 'btn sm icon-only', title: 'Move down a layer', onclick: () => moveLayer(e, -1) }, I('down', 15)),
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn sm', onclick: () => duplicateElement(e.id) }, I('copy', 14), 'Duplicate'),
      h('button', { class: 'btn sm danger', onclick: () => removeElement(e.id) }, I('trash', 14), 'Delete')));
  }
  let rlTimer; function renderLayersDebounced() { clearTimeout(rlTimer); rlTimer = setTimeout(renderLayers, 200); }
  function moveLayer(e, dir) {
    const els = scene().elements; const i = els.indexOf(e); const j = i + dir;
    if (j < 0 || j >= els.length) return;
    [els[i], els[j]] = [els[j], els[i]]; renderLayers(); save();
  }

  function fieldInput(e, f, changed, accessor) {
    const p = accessor ? new Proxy({}, { get: () => accessor.get(), set: (_t, _k, v) => { accessor.set(v); return true; } }) : e.props;
    const set = (v) => { p[f.key] = v; changed(f.key); };
    const wrap = (input, row, extra) => h('div', { class: 'field' + (row ? ' row' : '') },
      extra ? h('div', { style: 'display:flex;justify-content:space-between' }, h('label', {}, f.label), extra) : h('label', {}, f.label),
      input, f.hint && !row ? h('p', { class: 'hint' }, f.hint) : null);
    switch (f.type) {
      case 'text': return wrap(h('input', { type: 'text', value: p[f.key] ?? '', onchange: (ev) => set(ev.target.value), oninput: (ev) => { p[f.key] = ev.target.value; if (!T[e.type].mountKey) save(); } }));
      case 'textarea': return wrap(h('textarea', { value: p[f.key] ?? '', oninput: (ev) => set(ev.target.value) }));
      case 'number': return wrap(h('input', { type: 'number', value: p[f.key], min: f.min, max: f.max, step: f.step || 1, oninput: (ev) => { if (ev.target.value !== '') set(+ev.target.value); } }));
      case 'range': {
        const val = h('span', { class: 'hint', style: 'font-variant-numeric:tabular-nums' }, String(p[f.key]));
        const r = h('input', { type: 'range', value: p[f.key], min: f.min, max: f.max, step: f.step || 1, oninput: (ev) => { set(+ev.target.value); val.textContent = ev.target.value; paintRange(r); } });
        paintRange(r);
        return wrap(r, false, val);
      }
      case 'color': return wrap(h('input', { type: 'color', value: p[f.key], oninput: (ev) => set(ev.target.value) }), true);
      case 'checkbox': return wrap(h('input', { type: 'checkbox', checked: !!p[f.key], onchange: (ev) => set(ev.target.checked) }), true);
      case 'select': {
        const sel = h('select', { onchange: (ev) => set(ev.target.value) },
          f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: p[f.key] === v }, l); }));
        return wrap(sel);
      }
      case 'button': return h('button', { class: 'btn sm', onclick: () => { f.action(e, rts.get(e.id) || {}); save(); } }, I('play', 12), f.label);
      case 'scene': return wrap(h('select', { onchange: (ev) => set(ev.target.value) },
        h('option', { value: '' }, "Don't switch"),
        data.scenes.filter((sc) => !sc.elements.includes(e)).map((sc) => h('option', { value: sc.id, selected: p[f.key] === sc.id }, sc.name))));
      case 'source': return wrap(h('button', { class: 'btn', style: 'justify-content:flex-start', onclick: () => pickSource(e) }, I('display', 15),
        h('span', { style: 'overflow:hidden;text-overflow:ellipsis' }, p.sourceName ? p.sourceName.slice(0, 34) : 'Choose screen or window…')));
      case 'camera': {
        const sel = h('select', { onchange: (ev) => set(ev.target.value) }, h('option', { value: '' }, 'Default camera'));
        navigator.mediaDevices.enumerateDevices().then((ds) => ds.filter((d) => d.kind === 'videoinput').forEach((d, i) =>
          sel.append(h('option', { value: d.deviceId, selected: d.deviceId === p.deviceId }, d.label || `Camera ${i + 1}`))));
        return wrap(sel);
      }
      case 'file': {
        const has = !!p[f.key];
        const name = (f.nameKey && p[f.nameKey]) || (has ? 'Custom file' : 'None');
        const ico = f.kind === 'audio' ? 'speaker' : f.kind === 'video' ? 'video' : 'image';
        return wrap(h('div', { class: 'file-row' },
          f.kind === 'image' && has ? h('img', { class: 'file-thumb', src: p[f.key] }) : h('span', { class: 'file-ico' }, I(ico, 16)),
          h('span', { class: 'file-name', title: name }, name),
          h('button', { class: 'btn sm', onclick: async () => {
            const r = await studioApi.pickFile(f.kind);
            if (!r) return;
            if (r.error) return toast(r.error, 4000);
            p[f.key] = f.kind === 'video' ? r.url : r.dataUrl;
            if (f.nameKey) p[f.nameKey] = r.name;
            changed(f.key); renderProps();
          } }, has ? 'Replace' : 'Choose…'),
          f.kind === 'audio' && has ? h('button', { class: 'btn sm icon-only', title: 'Play sound', onclick: () => S.playSound(p[f.key], p.soundVolume ?? 80) }, I('play', 12)) : null,
          has ? h('button', { class: 'btn sm icon-only', title: 'Remove', onclick: () => { p[f.key] = ''; if (f.nameKey) p[f.nameKey] = ''; changed(f.key); renderProps(); } }, I('close', 12)) : null));
      }
      case 'images': {
        const list = Array.isArray(p[f.key]) ? p[f.key] : (p[f.key] = []);
        return wrap(h('div', { class: 'images-field' },
          h('div', { class: 'thumb-grid' }, list.map((im, i) => h('div', { class: 'thumb-cell', title: im.name },
            h('img', { src: im.dataUrl }),
            h('button', { class: 'thumb-x', title: 'Remove', onclick: () => { list.splice(i, 1); changed(f.key); renderProps(); } }, I('close', 10))))),
          h('button', { class: 'btn sm', onclick: async () => {
            const picked = await studioApi.pickFile('image', true);
            if (!picked) return;
            for (const r of picked) { if (r.error) toast(r.error, 4000); else list.push({ name: r.name, dataUrl: r.dataUrl }); }
            changed(f.key); renderProps();
          } }, I('plus', 12), list.length ? 'Add more images' : 'Add images')));
      }
      case 'image': return wrap(h('div', { style: 'display:flex;gap:10px;align-items:center' },
        p.src ? h('img', { src: p.src, style: 'width:52px;height:52px;object-fit:contain;background:#0c0c10;border:1px solid var(--line-2);border-radius:8px' }) : null,
        h('button', { class: 'btn', onclick: async () => { const src = await studioApi.pickImage(); if (src) { set(src); renderProps(); } } }, I('folder', 15), p.src ? 'Replace image' : 'Choose image')));
    }
    return h('div');
  }
  function paintRange(r) {
    const min = +r.min || 0, max = +r.max || 100;
    r.style.setProperty('--fill', `${((r.value - min) / (max - min)) * 100}%`);
  }

  // ---------- audio ----------
  const actx = new AudioContext({ sampleRate: 48000 });
  S.audioCtx = actx;
  const mixDest = actx.createMediaStreamDestination();
  const master = actx.createGain(); master.connect(mixDest);
  S.audioOut = master;
  // everything on stream (mic, desktop, media, alert sounds) also feeds the audio visualizer
  const mixAnalyser = actx.createAnalyser(); mixAnalyser.fftSize = 2048; mixAnalyser.smoothingTimeConstant = 0.75;
  master.connect(mixAnalyser); S.analyser = mixAnalyser;
  document.addEventListener('pointerdown', () => actx.state === 'suspended' && actx.resume(), { once: false });

  const channels = {}; // name -> { gain, analyser, stream, source }
  async function setupChannel(name, getStream) {
    const ch = channels[name] || (channels[name] = { gain: actx.createGain(), analyser: actx.createAnalyser() });
    ch.analyser.fftSize = 512;
    if (ch.source) { ch.source.disconnect(); ch.stream.getTracks().forEach((t) => t.stop()); ch.source = null; }
    if (!ch.wired) { ch.gain.connect(master); ch.gain.connect(ch.analyser); ch.wired = true; }
    try {
      const stream = await getStream();
      if (!stream) return;
      stream.getVideoTracks().forEach((t) => t.stop());
      ch.stream = stream; ch.source = actx.createMediaStreamSource(stream); ch.source.connect(ch.gain);
      ch.error = null;
    } catch (err) { ch.error = err.message; log(`${name} audio: ${err.message}`, true); }
    applyGains();
  }
  function applyGains() {
    const s = data.settings;
    if (channels.mic) channels.mic.gain.gain.value = s.micMuted ? 0 : s.micGain;
    if (channels.desktop) channels.desktop.gain.gain.value = s.deskMuted || !s.deskEnabled ? 0 : s.deskGain;
    for (const a of s.appAudio || []) { const ch = channels['app:' + a.id]; if (ch) ch.gain.gain.value = a.muted ? 0 : a.gain; }
  }

  // ---------- application audio (one app's sound, e.g. only Spotify) ----------
  let workletReady = null;
  const appPlayers = {}; // id -> { push(Float32Array), node }
  const appStatus = {};  // id -> { state, detail }
  function makeAppPlayer() {
    // Preferred: AudioWorklet (audio thread). Fallback: ScriptProcessor with the same buffering.
    if (!workletReady) workletReady = actx.audioWorklet.addModule('appaudio-worklet.js').then(() => true, (e) => { log('App audio: using fallback player (' + e.message + ')'); return false; });
    return workletReady.then((ok) => {
      if (ok) {
        const node = new AudioWorkletNode(actx, 'ob-app-audio', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
        // the direct port goes into the worklet itself: sound arrives on the audio thread
        return { node, attach: (port) => node.port.postMessage({ feed: port }, [port]) };
      }
      const SEC = 48000 * 2, L = SEC * 3, buf = new Float32Array(L); let r = 0, w = 0, n = 0, playing = false;
      const node = actx.createScriptProcessor(2048, 1, 2);
      node.onaudioprocess = (ev) => {
        const a = ev.outputBuffer.getChannelData(0), b = ev.outputBuffer.getChannelData(1);
        if (!playing && n < SEC * 0.25) { a.fill(0); b.fill(0); return; }
        playing = true;
        for (let i = 0; i < a.length; i++) {
          if (n >= 2) { a[i] = buf[r]; b[i] = buf[(r + 1) % L]; r = (r + 2) % L; n -= 2; } else { a[i] = 0; b[i] = 0; playing = false; }
        }
      };
      const push = (f) => {
        for (let i = 0; i < f.length; i++) { buf[w] = f[i]; w = (w + 1) % L; }
        n = Math.min(L, n + f.length);
        if (n > SEC * 1.5) { const drop = (n - Math.floor(SEC * 0.6)) & ~1; r = (r + drop) % L; n -= drop; }
      };
      return { node, attach: (port) => { port.onmessage = (m) => { const f = toF32(m.data); if (f) push(f); }; port.start(); } };
    });
  }
  function toF32(d) {
    if (!d || !d.byteLength) return null;
    const bytes = d.byteLength - (d.byteLength % 4);
    return d.byteOffset % 4 === 0 ? new Float32Array(d.buffer, d.byteOffset, bytes / 4) : new Float32Array(d.buffer.slice(d.byteOffset, d.byteOffset + bytes));
  }
  // direct audio ports from the main process (see preload): one per application audio source
  const pendingPorts = {};
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.type !== 'ob-appaudio-port' || !ev.ports || !ev.ports[0]) return;
    const id = ev.data.id, port = ev.ports[0];
    if (appPlayers[id]) appPlayers[id].attach(port); else pendingPorts[id] = port;
  });
  async function startAppSource(a) {
    const key = 'app:' + a.id;
    const ch = channels[key] || (channels[key] = { gain: actx.createGain(), analyser: actx.createAnalyser() });
    ch.analyser.fftSize = 512;
    if (!ch.wired) { ch.gain.connect(master); ch.gain.connect(ch.analyser); ch.wired = true; }
    if (!appPlayers[a.id]) { const pl = await makeAppPlayer(); pl.node.connect(ch.gain); appPlayers[a.id] = pl; }
    if (pendingPorts[a.id]) { appPlayers[a.id].attach(pendingPorts[a.id]); delete pendingPorts[a.id]; }
    applyGains();
    const r = await studioApi.appAudioStart(a.id, a.exe);
    if (r && r.error) { appStatus[a.id] = { state: 'error', detail: r.error }; log(`${a.name}: ${r.error}`, true); }
  }
  function stopAppSource(a) {
    studioApi.appAudioStop(a.id);
    const pl = appPlayers[a.id]; if (pl) { try { pl.node.disconnect(); } catch {} delete appPlayers[a.id]; }
    const ch = channels['app:' + a.id]; if (ch) { try { ch.gain.disconnect(); } catch {} delete channels['app:' + a.id]; }
    delete meters['app:' + a.id]; delete appStatus[a.id];
  }
  let mixerTimer;
  studioApi.on('appaudio:status', (st) => {
    const prev = appStatus[st.id];
    appStatus[st.id] = st;
    const a = (data.settings.appAudio || []).find((x) => x.id === st.id);
    if (a && (!prev || prev.state !== st.state)) {
      if (st.state === 'error') log(`${a.name}: ${st.detail}`, true);
      else if (st.state === 'capturing') log(`Application audio: capturing ${a.name}`);
      clearTimeout(mixerTimer); mixerTimer = setTimeout(renderMixer, 150);
    }
  });
  const appName = (exe) => exe.replace(/\.exe$/i, '').replace(/^./, (c) => c.toUpperCase());
  async function openAppAudioPicker() {
    const s = data.settings;
    openModal(h('div', {}, h('h2', {}, 'Application audio'), h('p', { class: 'hint' }, 'Looking for apps…')));
    const res = await studioApi.appAudioList();
    if (res.error) { openModal(h('div', {}, h('h2', {}, 'Application audio'), h('p', { class: 'hint err-text' }, res.error), h('div', { class: 'modal-actions' }, h('button', { class: 'btn ghost', onclick: closeModal }, 'Close')))); return; }
    const have = new Set((s.appAudio || []).map((a) => a.exe.toLowerCase()));
    const muteDesk = h('input', { type: 'checkbox', checked: !s.deskMuted && !(s.appAudio || []).length });
    const pick = (app) => {
      const a = { id: uid(), exe: app.exe, name: appName(app.exe), gain: 1, muted: false };
      (s.appAudio = s.appAudio || []).push(a);
      if (muteDesk.checked) s.deskMuted = true;
      save(); closeModal(); startAppSource(a).then(renderMixer); renderMixer();
      toast(`${a.name} added to the audio mixer`);
    };
    const card = (app) => {
      const tag = app.active ? ['Playing now', 'ok'] : app.hasAudio ? ['Has made sound', ''] : ['No sound yet', 'faint'];
      const added = have.has(app.exe.toLowerCase());
      return h('div', { class: 'app-card' + (added ? ' added' : ''), onclick: added ? null : () => pick(app), title: app.exe },
        h('span', { class: 'app-ico' }, I('speaker', 18)),
        h('div', { class: 'app-meta' }, h('b', {}, appName(app.exe)), h('small', {}, app.title || app.exe)),
        h('span', { class: 'app-tag ' + tag[1] }, added ? 'Added' : tag[0]));
    };
    const withSound = res.apps.filter((a) => a.hasAudio), others = res.apps.filter((a) => !a.hasAudio);
    openModal(h('div', {},
      h('h2', {}, 'Application audio'),
      h('p', { class: 'sub' }, 'Put one app\'s sound on stream, like only Spotify or only your game, with its own volume. Apps you don\'t pick (Discord, notifications) stay off stream.'),
      withSound.length ? [h('h4', {}, 'Apps making sound'), h('div', { class: 'app-grid' }, withSound.map(card))] : null,
      others.length ? [h('h4', {}, 'Other open apps'), h('p', { class: 'hint' }, 'These haven\'t played sound yet. You can still add them; they\'re heard once they play something.'), h('div', { class: 'app-grid' }, others.map(card))] : null,
      h('label', { class: 'check-row' }, muteDesk, h('span', {}, 'Mute Desktop audio, so only the apps I pick are heard (avoids hearing Spotify twice)')),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn ghost', onclick: closeModal }, 'Cancel'))));
  }
  S.openAppAudioPicker = openAppAudioPicker;

  // ---------- in-game overlay (chat over your game that only you can see) ----------
  const OV_DEFAULTS = { enabled: false, mode: 'fullscreen', apps: 'javaw.exe, Minecraft.Windows.exe', position: 'top-right', width: 420, height: 520, fontSize: 16, opacity: 72,
    showChat: true, showAlerts: true, showSong: true, fadeAfter: 30, maxMessages: 12, hotkey: 'Ctrl+Shift+O', chatSource: 'auto', channel: '' };
  const OV_KIND = { follow: 'followed', sub: 'subscribed', resub: 'resubscribed', giftsub: 'gifted subs', bits: 'cheered bits', raid: 'is raiding', donation: 'donated', member: 'became a member', superchat: 'sent a Super Chat', subscriber: 'subscribed' };
  let ovSubs = [];
  function applyOverlay() {
    const o = data.settings.overlay = { ...OV_DEFAULTS, ...(data.settings.overlay || {}) };
    studioApi.overlayConfigure({ ...o });
    ovSubs.forEach((f) => { try { f && f(); } catch {} }); ovSubs = [];
    if (!o.enabled) return;
    const push = (m) => studioApi.overlayPush(m);
    const ig = data.settings.integrations || {};
    const channel = String(o.channel || ig.twitchChannel || '').trim().toLowerCase().replace(/^#/, '');
    const src = o.chatSource === 'auto' ? (channel ? 'twitch' : data.settings.hubChannel ? 'hub' : 'none') : o.chatSource;
    const chat = (m) => push({ type: 'chat', name: m.name, color: m.color, text: m.text });
    if (src === 'twitch' && channel) ovSubs.push(S.twitchChat(channel, chat));
    else if (src === 'hub') ovSubs.push(S.hubLink.on('chat', chat));
    ovSubs.push(S.events.on((e) => push({ type: 'event', text: `${e.user || 'Someone'} ${OV_KIND[e.kind] || e.kind}${e.display ? ' ' + e.display : e.kind === 'bits' && e.amount ? ' ' + e.amount : ''}`, sub: e.message || '' })));
    if (o.showSong) {
      const poll = async () => {
        try {
          const t = (await studioApi.appTitle('Spotify.exe') || []).find((x) => x.includes(' - '));
          push(t ? { type: 'song', playing: true, artist: t.slice(0, t.indexOf(' - ')), song: t.slice(t.indexOf(' - ') + 3) } : { type: 'song', playing: false });
        } catch {}
      };
      poll(); const iv = setInterval(poll, 3000); ovSubs.push(() => clearInterval(iv));
    }
    log(`Game overlay on: shows over ${o.mode === 'always' ? 'everything' : o.mode === 'listed' ? 'your listed apps' : 'fullscreen games'}${src === 'none' ? ' (no chat source set - add your Twitch channel)' : ''}. ${o.hotkey} hides it.`);
  }
  function overlaySection(o) {
    const fld = (label, input, hint) => h('div', { class: 'field' }, h('label', {}, label), input, hint ? h('p', { class: 'hint' }, hint) : null);
    const sel = (key, opts) => h('select', { onchange: (ev) => (o[key] = ev.target.value) }, opts.map(([v, l]) => h('option', { value: v, selected: String(o[key]) === v }, l)));
    const num = (key, min, max) => h('input', { type: 'number', min, max, value: o[key], oninput: (ev) => { if (ev.target.value !== '') o[key] = +ev.target.value; } });
    const txt = (key, ph) => h('input', { type: 'text', value: o[key] || '', placeholder: ph || '', oninput: (ev) => (o[key] = ev.target.value) });
    const chk = (key, label) => h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: !!o[key], onchange: (ev) => (o[key] = ev.target.checked) }), h('span', {}, label));
    return [
      h('h4', { id: 'overlayHead' }, 'Game overlay (only you can see it)'),
      h('p', { class: 'hint' }, 'Shows chat, alerts and your Spotify song on top of your game, so you can play fullscreen and still read chat. Windows hides it from every screen capture, so it never shows on stream. Works over borderless / windowed fullscreen (most games, Minecraft Bedrock, Java with F11 on most PCs).'),
      chk('enabled', 'Turn on the game overlay'),
      h('div', { class: 'settings-grid', style: 'margin-top:10px' },
        fld('Show it', sel('mode', [['fullscreen', 'When a fullscreen game is in front'], ['listed', 'Only for the apps listed below'], ['always', 'Always']])),
        fld('Also always show for these apps', txt('apps', 'javaw.exe, Minecraft.Windows.exe'), 'Program names, comma separated. javaw.exe = Minecraft Java.'),
        fld('Corner', sel('position', [['top-right', 'Top right'], ['top-left', 'Top left'], ['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left']])),
        fld('Hide / show hotkey', txt('hotkey', 'Ctrl+Shift+O'), 'Works while you\'re in the game.'),
        fld('Chat from', sel('chatSource', [['auto', 'Automatic (your Twitch channel)'], ['twitch', 'Twitch'], ['hub', 'OnlineBroadcast'], ['none', 'No chat']])),
        fld('Twitch channel (if different)', txt('channel', 'uses your Twitch channel from Alert connections')),
        fld('Width (px)', num('width', 240, 1200)), fld('Height (px)', num('height', 160, 1400)),
        fld('Text size', num('fontSize', 10, 40)), fld('Background opacity (%)', num('opacity', 0, 100)),
        fld('Hide each message after (s, 0 = never)', num('fadeAfter', 0, 600)), fld('Messages shown', num('maxMessages', 3, 40))),
      h('div', { style: 'display:flex;gap:18px;flex-wrap:wrap' }, chk('showChat', 'Chat'), chk('showAlerts', 'Alerts (follows, subs, bits...)'), chk('showSong', 'Spotify song')),
    ];
  }
  $('#addAppAudio').onclick = openAppAudioPicker;
  const setupMic = () => setupChannel('mic', () => navigator.mediaDevices.getUserMedia({
    audio: { deviceId: data.settings.micId && data.settings.micId !== 'default' ? { exact: data.settings.micId } : undefined, echoCancellation: false, autoGainControl: false, noiseSuppression: data.settings.noiseSuppression },
  }));
  const setupDesktop = () => setupChannel('desktop', () => data.settings.deskEnabled ? navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: 'desktop' } }, video: { mandatory: { chromeMediaSource: 'desktop', maxWidth: 16, maxHeight: 16, maxFrameRate: 1 } },
  }) : null);

  async function renderMixer() {
    const s = data.settings; const box = $('#mixer'); box.replaceChildren();
    const mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
    const row = (name, label, icon, offIcon, gainKey, muteKey) => {
      const meter = h('div'); meters[name] = meter;
      const pct = h('span', { class: 'pct' }, Math.round(s[gainKey] * 100) + '%');
      const slider = h('input', { class: 'slider', type: 'range', min: 0, max: 200, value: s[gainKey] * 100,
        oninput: (ev) => { s[gainKey] = ev.target.value / 100; pct.textContent = ev.target.value + '%'; paintRange(slider); applyGains(); save(); } });
      paintRange(slider);
      const mute = h('button', { class: 'mute' + (s[muteKey] ? ' on' : ''), title: s[muteKey] ? 'Unmute' : 'Mute',
        onclick: () => { s[muteKey] = !s[muteKey]; applyGains(); save(); renderMixer(); } }, I(s[muteKey] ? offIcon : icon, 15));
      return h('div', { class: 'channel' }, h('span', { class: 'ch-ico' }, I(icon, 16)), h('span', { class: 'label', title: label }, label), pct, slider, mute, h('div', { class: 'meter' }, meter));
    };
    box.append(
      row('mic', 'Microphone', 'mic', 'micOff', 'micGain', 'micMuted'),
      h('div', { class: 'channel-extra' },
        h('select', { onchange: (ev) => { s.micId = ev.target.value; setupMic(); save(); } },
          h('option', { value: 'default' }, 'Default microphone'),
          mics.filter((d) => d.deviceId !== 'default' && d.deviceId !== 'communications').map((d) => h('option', { value: d.deviceId, selected: d.deviceId === s.micId }, d.label || 'Microphone'))),
        h('label', { class: 'switch accent', title: 'Noise suppression' }, h('input', { type: 'checkbox', checked: s.noiseSuppression, onchange: (ev) => { s.noiseSuppression = ev.target.checked; setupMic(); save(); } }),
          h('span', { class: 'track' }, h('span', { class: 'knob' })), h('span', { class: 'switch-label' }, 'Noise filter'))),
      row('desktop', 'Desktop audio', 'speaker', 'speakerOff', 'deskGain', 'deskMuted'));
    // one row per application audio source
    for (const a of s.appAudio || []) {
      const key = 'app:' + a.id, st = appStatus[a.id];
      const meter = h('div'); meters[key] = meter;
      const pct = h('span', { class: 'pct' }, Math.round(a.gain * 100) + '%');
      const slider = h('input', { class: 'slider', type: 'range', min: 0, max: 200, value: a.gain * 100,
        oninput: (ev) => { a.gain = ev.target.value / 100; pct.textContent = ev.target.value + '%'; paintRange(slider); applyGains(); save(); } });
      paintRange(slider);
      const note = !st ? 'Starting…' : st.state === 'capturing' ? '' : st.state === 'waiting' ? 'Not running' : st.state === 'error' ? 'Problem' : '';
      box.append(h('div', { class: 'channel app' },
        h('span', { class: 'ch-ico' }, I('speaker', 16)),
        h('span', { class: 'label', title: `${a.exe}${st && st.detail ? ' - ' + st.detail : ''}` }, a.name, note ? h('small', { class: 'ch-note' }, ' ' + note) : null),
        pct, slider,
        h('button', { class: 'mute' + (a.muted ? ' on' : ''), title: a.muted ? 'Unmute' : 'Mute', onclick: () => { a.muted = !a.muted; applyGains(); save(); renderMixer(); } }, I(a.muted ? 'speakerOff' : 'speaker', 15)),
        h('button', { class: 'mute rm', title: 'Remove from mixer', onclick: () => { stopAppSource(a); s.appAudio = s.appAudio.filter((x) => x !== a); save(); renderMixer(); } }, I('close', 14)),
        h('div', { class: 'meter' }, meter)));
    }
    box.append(h('button', { class: 'btn sm ghost add-app', onclick: openAppAudioPicker }, I('plus', 14), 'Add application audio'));
  }
  const meters = {};
  const meterBuf = new Float32Array(512);
  (function meterLoop() {
    for (const [name, ch] of Object.entries(channels)) {
      if (!meters[name]) continue;
      ch.analyser.getFloatTimeDomainData(meterBuf);
      let peak = 0; for (const v of meterBuf) peak = Math.max(peak, Math.abs(v));
      const db = 20 * Math.log10(peak || 1e-6);
      meters[name].style.width = Math.max(0, Math.min(100, ((db + 60) / 60) * 100)) + '%';
    }
    requestAnimationFrame(meterLoop);
  })();

  // ---------- destinations ----------
  function destLabel(d) { return PLATFORMS[d.platform]?.name || 'Custom'; }
  function renderDestQuick() {
    const box = $('#destQuick'); box.replaceChildren();
    for (const d of data.destinations) {
      const [bg, mono] = PLAT_STYLE[d.platform] || PLAT_STYLE.custom;
      const noKey = !d.key && d.platform !== 'custom';
      const state = live && d.enabled ? 'LIVE' : !d.enabled ? 'Off' : noKey ? 'Needs key' : 'Ready';
      box.append(h('label', { class: 'dest-row' + (live && d.enabled ? ' live' : '') + (d.enabled && noKey ? ' nokey' : '') },
        h('input', { type: 'checkbox', checked: d.enabled, disabled: live, onchange: (ev) => { d.enabled = ev.target.checked; save(); renderDestQuick(); } }),
        h('span', { class: 'check' }, I('check', 12)),
        h('span', { class: 'plat', style: `background:${bg}` }, mono),
        h('span', { class: 'dname' }, destLabel(d)),
        h('span', { class: 'dstate' }, state)));
    }
    if (!data.destinations.length) box.append(h('p', { class: 'hint' }, 'No destinations yet.'));
  }
  $('#editDests').onclick = () => openSettings('dest');

  // ---------- alert connections & goal funding ----------
  const IG_DEFAULTS = {
    twitchChannel: '', twitchClientId: '', twitchAccessSecret: '', twitchRefreshSecret: '', twitchLogin: '',
    youtubeChannel: '', youtubeKeySecret: '', youtubeVideo: '',
    streamlabsSecret: '', streamlabsRelay: false, streamelementsSecret: '', streamelementsRelay: false,
    fundraiserUrls: '', kofiUrl: '', kickstarterUrl: '', indiegogoUrl: '', bmacSecret: '', bmacSince: '', bmacExtras: false, patreonSecret: '', ghSponsorsSecret: '',
    tiltifyClientId: '', tiltifySecret: '', tiltifyCampaign: '', givebutterSecret: '', givebutterCampaign: '',
    paypalClientId: '', paypalSecret: '', paypalSandbox: false, paypalSince: '',
    customWsUrl: '', customPollUrl: '', customPollSeconds: 15, webhookEnabled: false, webhookPort: 4747, webhookLan: false, webhookSecret: '',
  };
  data.settings.integrations = { ...IG_DEFAULTS, ...(data.settings.integrations || {}) };
  const igStatus = {}; // id -> { state, detail }
  const igStatusEls = new Map(); // id -> Set<element>
  const paintStatus = (id) => {
    const st = igStatus[id] || { state: 'off', detail: '' };
    for (const el of igStatusEls.get(id) || []) {
      el.className = 'conn-status ' + st.state;
      el.lastChild.textContent = st.state === 'off' ? 'Not connected' : st.state === 'connecting' ? 'Connecting…' : st.detail || (st.state === 'connected' ? 'Connected' : 'Error');
    }
  };
  studioApi.on('integration:status', (st) => { igStatus[st.id] = st; paintStatus(st.id); if (st.state === 'error' && st.detail) log(`${st.id}: ${st.detail}`, true); });
  // While Settings is open, igLive = { draft, last } so refreshed tokens reach the draft too.
  let igLive = null;
  studioApi.on('integration:tokens', (t) => {
    Object.assign(data.settings.integrations, t); save();
    if (igLive) { Object.assign(igLive.draft, t); igLive.last = JSON.stringify(igLive.draft); }
  });
  studioApi.integrationsStatuses().then((all) => { Object.assign(igStatus, all || {}); for (const id of Object.keys(igStatus)) paintStatus(id); }).catch(() => {});
  const applyIntegrations = () => studioApi.integrationsConfigure({ ...data.settings.integrations });

  function connectionSections(ig) {
    const statusEl = (id) => {
      const el = h('div', { class: 'conn-status off' }, h('i'), h('span', {}, ''));
      if (!igStatusEls.has(id)) igStatusEls.set(id, new Set());
      igStatusEls.get(id).add(el); setTimeout(() => paintStatus(id));
      return el;
    };
    const fld = (label, input, hint) => h('div', { class: 'field' }, h('label', {}, label), input, hint ? h('p', { class: 'hint' }, hint) : null);
    const txt = (key, placeholder) => h('input', { type: 'text', value: ig[key] || '', placeholder: placeholder || '', oninput: (e) => (ig[key] = e.target.value.trim()) });
    const secret = (key, placeholder) => {
      const inp = h('input', { type: 'password', value: ig[key] || '', placeholder: placeholder || 'Paste here', oninput: (e) => (ig[key] = e.target.value.trim()) });
      return h('div', { class: 'keywrap' }, inp, h('button', { class: 'btn icon-only', title: 'Show / hide', onclick: (ev) => { inp.type = inp.type === 'password' ? 'text' : 'password'; ev.currentTarget.replaceChildren(I(inp.type === 'password' ? 'eye' : 'eyeOff', 15)); } }, I('eye', 15)));
    };
    const chk = (key, label) => h('label', { class: 'switch accent' }, h('input', { type: 'checkbox', checked: !!ig[key], onchange: (e) => (ig[key] = e.target.checked) }), h('span', { class: 'track' }, h('span', { class: 'knob' })), h('span', { class: 'switch-label' }, label));
    const linkBtn = (label, url) => h('button', { class: 'link', onclick: () => studioApi.open(url) }, label);
    const card = (badge, title, statusId, ...body) => h('div', { class: 'conn-card' },
      h('div', { class: 'conn-head' }, h('span', { class: 'plat', style: `background:${badge[0]};color:${badge[2] || '#fff'}` }, badge[1]), h('b', {}, title), h('div', { class: 'spacer' }), statusEl(statusId)), ...body);

    // Twitch login (device code: you approve in your browser, Studio never sees your password)
    const twitchBox = h('div');
    const renderTwitch = () => {
      if (ig.twitchAccessSecret) {
        twitchBox.replaceChildren(h('div', { class: 'conn-row' }, h('span', {}, `Logged in${ig.twitchLogin ? ' as ' + ig.twitchLogin : ''}: follows, subs, gift subs, bits and raids.`),
          h('button', { class: 'btn sm ghost', onclick: () => { ig.twitchAccessSecret = ''; ig.twitchRefreshSecret = ''; ig.twitchLogin = ''; renderTwitch(); } }, 'Disconnect')));
        return;
      }
      const msg = h('p', { class: 'hint' }, 'Without logging in you still get subs, gift subs, bits and raids. Follows need the login below.');
      const btn = h('button', { class: 'btn sm primary', onclick: async () => {
        if (!ig.twitchClientId) { msg.className = 'hint err-text'; msg.textContent = 'Paste your Twitch Client ID first.'; return; }
        btn.disabled = true; msg.className = 'hint'; msg.textContent = 'Opening Twitch…';
        const d = await studioApi.twitchDeviceStart(ig.twitchClientId);
        if (d.error) { msg.className = 'hint err-text'; msg.textContent = d.error; btn.disabled = false; return; }
        msg.replaceChildren('Your browser opened Twitch. If it asks for a code, enter ', h('b', { class: 'code' }, d.user_code), ' then click Authorize.');
        const until = Date.now() + (d.expires_in || 1800) * 1000;
        while (Date.now() < until) {
          await new Promise((r) => setTimeout(r, Math.max(5, d.interval || 5) * 1000));
          const r = await studioApi.twitchDevicePoll(ig.twitchClientId, d.device_code);
          if (r.pending) continue;
          if (r.error) { msg.className = 'hint err-text'; msg.textContent = r.error; btn.disabled = false; return; }
          ig.twitchAccessSecret = r.access; ig.twitchRefreshSecret = r.refresh;
          try { const v = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: `OAuth ${r.access}` } }).then((x) => x.json()); ig.twitchLogin = v.login || ''; } catch {}
          renderTwitch(); toast('Twitch connected.'); return;
        }
        msg.className = 'hint err-text'; msg.textContent = 'The code expired. Try again.'; btn.disabled = false;
      } }, 'Log in with Twitch');
      twitchBox.replaceChildren(
        fld('Twitch Client ID (for follows)', txt('twitchClientId', 'e.g. abc123…'), null),
        h('p', { class: 'hint' }, 'Free, one time: ', linkBtn('dev.twitch.tv/console/apps', 'https://dev.twitch.tv/console/apps'), ' → Register Your Application → name it anything, OAuth Redirect URL ', h('code', {}, 'http://localhost'), ', Category "Broadcaster Suite", Client Type ', h('b', {}, 'Public'), ' → copy the Client ID.'),
        h('div', { class: 'conn-row' }, btn), msg);
    };
    renderTwitch();

    // local webhook token
    if (!ig.webhookSecret) ig.webhookSecret = (crypto.randomUUID ? crypto.randomUUID() : uid() + uid()).replace(/-/g, '').slice(0, 24);
    const hookUrl = () => `http://localhost:${ig.webhookPort || 4747}/fund`;

    return [
      h('h4', { id: 'alertsHead' }, 'Alert connections'),
      h('p', { class: 'sub' }, 'These trigger your Alerts element. Everything you paste here is stored encrypted on this PC.'),
      card(['#9146ff', 'Tw'], 'Twitch', 'twitch',
        fld('Your Twitch channel name', txt('twitchChannel', 'yourchannel')), twitchBox),
      card(['#ff0033', 'YT'], 'YouTube', 'youtube',
        h('div', { class: 'settings-grid' }, fld('Channel (@handle or ID)', txt('youtubeChannel', '@yourname')), fld('API key', secret('youtubeKeySecret'))),
        fld('Live video URL (optional)', txt('youtubeVideo', 'https://youtube.com/live/…'), 'Leave empty: Studio finds your live video by itself while you are live (uses more of YouTube\'s free daily quota).'),
        h('p', { class: 'hint' }, 'Free API key: ', linkBtn('console.cloud.google.com', 'https://console.cloud.google.com/apis/library/youtube.googleapis.com'), ' → enable "YouTube Data API v3" → Credentials → Create API key. No billing needed. Gives members, Super Chats and a "new subscriber" alert (YouTube does not share subscriber names).')),
      card(['#80f5d2', 'SL', '#1c1c1e'], 'Streamlabs', 'streamlabs',
        fld('Socket API token', secret('streamlabsSecret'), null),
        h('p', { class: 'hint' }, linkBtn('streamlabs.com/dashboard#/settings/api-settings', 'https://streamlabs.com/dashboard#/settings/api-settings'), ' → API Tokens → copy "Your Socket API Token".'),
        chk('streamlabsRelay', 'Also get my Twitch / YouTube events through Streamlabs (easy alternative to the logins above)')),
      card(['#2c46e8', 'SE'], 'StreamElements', 'streamelements',
        fld('JWT token', secret('streamelementsSecret'), null),
        h('p', { class: 'hint' }, linkBtn('streamelements.com/dashboard/account/channels', 'https://streamelements.com/dashboard/account/channels'), ' → Show secrets → copy the JWT Token.'),
        chk('streamelementsRelay', 'Also get my Twitch / YouTube events through StreamElements')),

      h('h4', { id: 'fundsHead' }, 'Goal funding'),
      h('p', { class: 'sub' }, 'These feed money totals into your Goal bar (set its Track to a money source). They never pop up as alerts. Cash App, Venmo and Throne have no way to read totals: use the Local webhook or type the amount in the Goal bar.'),
      card(['#ff5e5b', 'Ko'], 'Ko-fi', 'kofi',
        fld('Your Ko-fi page', txt('kofiUrl', 'https://ko-fi.com/yourname'), 'Turn on a Goal on your Ko-fi page (Ko-fi → Settings → Goal): Studio reads its progress every minute.')),
      card(['#ffdd00', 'BM', '#1c1c1e'], 'Buy Me a Coffee', 'bmac',
        h('div', { class: 'settings-grid' }, fld('API token', secret('bmacSecret')), fld('Count supports since', h('input', { type: 'date', value: ig.bmacSince || '', onchange: (e) => (ig.bmacSince = e.target.value) }))),
        h('p', { class: 'hint' }, linkBtn('developers.buymeacoffee.com', 'https://developers.buymeacoffee.com/'), ' → New token → copy it. Empty date = all time.'),
        chk('bmacExtras', 'Also count shop "Extras" sales')),
      card(['#f96854', 'Pa'], 'Patreon', 'patreon',
        fld("Creator's access token", secret('patreonSecret')),
        h('p', { class: 'hint' }, linkBtn('patreon.com/portal/registration/register-clients', 'https://www.patreon.com/portal/registration/register-clients'), ' → Create client → copy "Creator\'s Access Token". Shows your current monthly pledges.')),
      card(['#24292f', 'GH'], 'GitHub Sponsors', 'ghsponsors',
        fld('GitHub token', secret('ghSponsorsSecret')),
        h('p', { class: 'hint' }, linkBtn('github.com/settings/tokens', 'https://github.com/settings/tokens/new?scopes=read:user&description=OnlineBroadcast%20Studio'), ' → Generate token (classic) with "read:user". Shows your estimated monthly sponsorship.')),
      card(['#05ce78', 'KS'], 'Kickstarter', 'kickstarter',
        fld('Project link', txt('kickstarterUrl', 'https://www.kickstarter.com/projects/you/project'), 'Reads the pledged total and goal from your project page every minute.')),
      card(['#eb1478', 'IG'], 'Indiegogo', 'indiegogo',
        fld('Campaign link', txt('indiegogoUrl', 'https://www.indiegogo.com/projects/your-campaign'), 'Reads the raised total and goal from your campaign page every minute.')),
      card(['#3a3a40', 'Ti'], 'Tiltify (charity streams)', 'tiltify',
        h('div', { class: 'settings-grid' }, fld('Client ID', txt('tiltifyClientId')), fld('Client secret', secret('tiltifySecret'))),
        fld('Campaign link or ID', txt('tiltifyCampaign', 'https://tiltify.com/@you/your-campaign')),
        h('p', { class: 'hint' }, linkBtn('app.tiltify.com/developers', 'https://app.tiltify.com/developers'), ' → Create application → copy Client ID and Secret.')),
      card(['#f5a623', 'GB', '#1c1c1e'], 'Givebutter', 'givebutter',
        h('div', { class: 'settings-grid' }, fld('API key', secret('givebutterSecret')), fld('Campaign ID', txt('givebutterCampaign', 'e.g. 123456'))),
        h('p', { class: 'hint' }, 'Givebutter → Settings → Integrations → API keys.')),
      card(['#00b964', 'GF'], 'GoFundMe & other pages', 'pages',
        fld('Page links (one per line)', h('textarea', { rows: 2, value: ig.fundraiserUrls || '', placeholder: 'https://www.gofundme.com/f/your-fundraiser', oninput: (e) => (ig.fundraiserUrls = e.target.value) }),
          'GoFundMe, PayPal fundraisers or any page that shows a "raised" amount. Checked every minute.')),
      card(['#003087', 'PP'], 'PayPal', 'paypal',
        h('div', { class: 'settings-grid' }, fld('Client ID', txt('paypalClientId')), fld('Secret', secret('paypalSecret'))),
        fld('Count money received since', h('input', { type: 'date', value: ig.paypalSince || '', onchange: (e) => (ig.paypalSince = e.target.value) }), 'Empty = last 30 days. Checked every 5 minutes.'),
        h('p', { class: 'hint' }, 'Business account: ', linkBtn('developer.paypal.com/dashboard/applications', 'https://developer.paypal.com/dashboard/applications/live'), ' → Create App → turn on "Transaction search" → copy Client ID and Secret. PayPal can take up to 3 hours to report new payments.'),
        chk('paypalSandbox', 'Sandbox (test mode)')),
      card(['#3a3a40', '{ }'], 'Custom server / URL', 'customPoll',
        fld('JSON URL to check', txt('customPollUrl', 'https://your-server/total'), 'Return a number, or {"total": 123, "goal": 500, "currency": "USD"}.'),
        h('div', { class: 'settings-grid' }, fld('Check every (seconds)', h('input', { type: 'number', min: 5, max: 3600, value: ig.customPollSeconds || 15, oninput: (e) => (ig.customPollSeconds = +e.target.value) })),
          h('div', {}, h('div', { class: 'conn-mini' }, 'WebSocket'), statusEl('customWs'))),
        fld('Or a WebSocket URL', txt('customWsUrl', 'wss://your-server/funds'), 'Each message is a number or the same JSON.')),
      card(['#3a3a40', 'WH'], 'Local webhook', 'webhook',
        chk('webhookEnabled', 'Let other apps and scripts set my goal total'),
        h('div', { class: 'settings-grid' }, fld('Port', h('input', { type: 'number', min: 1024, max: 65535, value: ig.webhookPort || 4747, oninput: (e) => (ig.webhookPort = +e.target.value) })),
          fld('Token', h('div', { class: 'keywrap' }, h('input', { type: 'text', readOnly: true, value: ig.webhookSecret }), h('button', { class: 'btn icon-only', title: 'Copy', onclick: () => { navigator.clipboard.writeText(ig.webhookSecret); toast('Token copied'); } }, I('copy', 15))))),
        h('p', { class: 'hint' }, 'POST to ', h('code', {}, hookUrl()), ' with header ', h('code', {}, 'X-Token: <token>'), ' and body ', h('code', {}, '{"total": 250}'), ' to set the amount or ', h('code', {}, '{"add": 5}'), ' to add to it.'),
        chk('webhookLan', 'Allow other devices on my network')),
    ];
  }

  // ---------- settings ----------
  let encoders = null;
  async function openSettings(focus) {
    const s = data.settings;
    if (!encoders) { openModal(h('p', {}, 'Checking your encoders…')); encoders = await studioApi.detectEncoders(); }
    const draft = structuredClone({ settings: s, destinations: data.destinations });
    const ds = draft.settings;
    const destBox = h('div');
    const renderDests = () => {
      destBox.replaceChildren(...draft.destinations.map((d) => {
        const keyInput = h('input', { type: 'password', placeholder: 'Stream key', value: d.key, oninput: (ev) => (d.key = ev.target.value) });
        return h('div', {},
          h('div', { class: 'dest-edit' },
            h('input', { type: 'checkbox', checked: d.enabled, onchange: (ev) => (d.enabled = ev.target.checked) }),
            h('select', { onchange: (ev) => { d.platform = ev.target.value; d.server = d.platform === 'hub' ? hubRtmp(ds.hubServer) : PLATFORMS[d.platform].server; renderDests(); } },
              Object.entries(PLATFORMS).map(([k, v]) => h('option', { value: k, selected: d.platform === k }, v.name))),
            h('input', { type: 'text', placeholder: 'Server URL (rtmp://…)', value: d.server, oninput: (ev) => (d.server = ev.target.value) }),
            h('div', { class: 'keywrap' }, keyInput, h('button', { class: 'btn icon-only', title: 'Show / hide key', onclick: (ev) => { keyInput.type = keyInput.type === 'password' ? 'text' : 'password'; ev.currentTarget.replaceChildren(I(keyInput.type === 'password' ? 'eye' : 'eyeOff', 15)); } }, I('eye', 15))),
            h('button', { class: 'btn icon-only danger', title: 'Remove', onclick: () => { draft.destinations = draft.destinations.filter((x) => x !== d); renderDests(); } }, I('trash', 15))),
          h('p', { class: 'dest-help' }, PLATFORMS[d.platform]?.help || ''));
      }));
    };
    renderDests();
    const res = `${ds.width}x${ds.height}`;
    const field = (label, input) => h('div', { class: 'field' }, h('label', {}, label), input);
    const st = S.hubLink.status;
    const hubStatus = h('span', { class: 'inline-status' + (st === 'connected' ? ' ok' : '') }, h('i'),
      st === 'connected' ? `Chat & alerts connected to ${data.settings.hubChannel}` : st === 'off' ? 'Chat & alerts not connected' : st === 'connecting' ? 'Connecting…' : 'Cannot reach server');

    // --- OnlineBroadcast sign-in: fills in stream key, server and username automatically ---
    const accountBox = h('div');
    const applyAccount = (user, rtmpUrl, token) => {
      ds.hubToken = token; ds.hubChannel = user.username;
      let d = draft.destinations.find((x) => x.platform === 'hub');
      if (!d) { d = { id: uid(), platform: 'hub', server: '', key: '', enabled: true }; draft.destinations.push(d); }
      d.server = rtmpUrl; d.key = user.streamKey; d.enabled = true;
      renderDests(); renderAccount();
    };
    const renderAccount = () => {
      if (ds.hubToken && ds.hubChannel) {
        accountBox.replaceChildren(h('div', { class: 'account-card' },
          h('div', { class: 'account-avatar' }, ds.hubChannel[0].toUpperCase()),
          h('div', { class: 'account-meta' }, h('b', {}, ds.hubChannel), h('small', {}, `Signed in to ${ds.hubServer}`)),
          h('button', { class: 'btn sm', onclick: async (ev) => {
            ev.currentTarget.disabled = true;
            const r = await syncHubAccount(ds.hubServer, ds.hubToken);
            if (r.user) { applyAccount(r.user, r.rtmpUrl, ds.hubToken); toast('Stream key synced'); }
            else { toast(r.error, 4000); if (r.expired) { ds.hubToken = ''; renderAccount(); } }
          } }, 'Sync stream key'),
          h('button', { class: 'btn sm ghost', onclick: () => {
            hubFetch(ds.hubServer, '/api/auth/logout', { method: 'POST', token: ds.hubToken }).catch(() => {});
            ds.hubToken = '';
            const d = draft.destinations.find((x) => x.platform === 'hub');
            if (d) { d.key = ''; d.enabled = false; }
            renderDests(); renderAccount();
          } }, 'Sign out')));
        return;
      }
      const server = h('input', { type: 'url', value: ds.hubServer, placeholder: 'https://your-server', oninput: (ev) => (ds.hubServer = ev.target.value.trim().replace(/\/+$/, '')) });
      const user = h('input', { type: 'text', placeholder: 'Username', autocomplete: 'username' });
      const pass = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password' });
      const msg = h('p', { class: 'hint' }, 'Sign in to fill in your stream key automatically and show your chat, follow alerts and goal bar on stream.');
      const go = h('button', { class: 'btn primary', onclick: async () => {
        msg.className = 'hint'; msg.textContent = 'Signing in…'; go.disabled = true;
        try {
          const r = await hubFetch(ds.hubServer, '/api/auth/login', { method: 'POST', body: { username: user.value.trim(), password: pass.value } });
          const cfg = await hubFetch(ds.hubServer, '/api/config');
          applyAccount(r.user, cfg.rtmpUrl, r.token);
          toast(`Signed in as ${r.user.username}`);
        } catch (err) { msg.className = 'hint err-text'; msg.textContent = err.message; go.disabled = false; }
      } }, 'Sign in');
      pass.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
      accountBox.replaceChildren(
        h('div', { class: 'settings-grid' }, field('Server', server), h('div')),
        h('div', { class: 'settings-grid', style: 'margin-top:10px' }, field('Username', user), field('Password', pass)),
        h('div', { class: 'btn-row', style: 'margin-top:12px;justify-content:flex-start' }, go,
          h('button', { class: 'btn ghost', onclick: () => studioApi.open(`${ds.hubServer}/signup`) }, 'Create an account')),
        msg);
    };
    renderAccount();

    const settingsRoot = h('div', {},
      h('h2', {}, 'Settings'),
      h('p', { class: 'sub' }, 'Output quality, recording, where you stream to, and your OnlineBroadcast account.'),
      h('h4', {}, 'Video output'),
      h('div', { class: 'settings-grid' },
        field('Canvas', h('select', { onchange: (ev) => { const [w, hh] = ev.target.value.split('x').map(Number); ds.width = w; ds.height = hh; } },
          [['1920x1080', '1920×1080 (1080p landscape)'], ['1280x720', '1280×720 (720p landscape)'], ['2560x1440', '2560×1440 (1440p)'], ['1080x1920', '1080×1920 (vertical – TikTok / Shorts)'], ['720x1280', '720×1280 (vertical 720p)']]
            .map(([v, l]) => h('option', { value: v, selected: v === res }, l)))),
        field('Frame rate', h('select', { onchange: (ev) => (ds.fps = +ev.target.value) }, [30, 60].map((f) => h('option', { value: f, selected: ds.fps === f }, f + ' fps')))),
        field('Video bitrate (kbps)', h('input', { type: 'number', min: 500, max: 50000, step: 500, value: ds.bitrate, oninput: (ev) => (ds.bitrate = +ev.target.value) })),
        field('Audio bitrate (kbps)', h('select', { onchange: (ev) => (ds.audioBitrate = +ev.target.value) }, [96, 128, 160, 192, 320].map((b) => h('option', { value: b, selected: ds.audioBitrate === b }, b)))),
        field('Encoder', encoders.found
          ? h('select', { onchange: (ev) => (ds.encoder = ev.target.value) }, encoders.encoders.map((e) => h('option', { value: e.id, selected: ds.encoder === e.id }, e.label)))
          : h('p', { class: 'hint', style: 'color:#ff8a8a' }, 'FFmpeg not found. Install it (winget install Gyan.FFmpeg) or set FFMPEG_PATH.')),
        field('x264 preset (CPU only)', h('select', { onchange: (ev) => (ds.x264Preset = ev.target.value) }, ['ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium'].map((p) => h('option', { value: p, selected: ds.x264Preset === p }, p))))),
      h('p', { class: 'hint' }, 'Twitch: max ~6000 kbps. YouTube: up to 12000 for 1080p60. TikTok: ~2500–6000, vertical canvas recommended.'),
      h('h4', {}, 'Recording'),
      h('div', { style: 'display:flex;gap:8px;align-items:center' },
        h('input', { type: 'text', value: ds.recordPath, readOnly: true }),
        h('button', { class: 'btn', onclick: async (ev) => { const f = await studioApi.pickFolder(); if (f) { ds.recordPath = f; ev.currentTarget.previousSibling.value = f; } } }, I('folder', 15), 'Change'),
        h('button', { class: 'btn ghost', onclick: () => studioApi.open(ds.recordPath) }, 'Open folder')),
      h('h4', { id: 'destHead' }, 'Destinations (multistream)'),
      destBox,
      h('button', { class: 'btn', onclick: () => { draft.destinations.push({ id: uid(), platform: 'custom', server: '', key: '', enabled: true }); renderDests(); } }, I('plus', 15), 'Add destination'),
      h('h4', { id: 'accountHead' }, 'OnlineBroadcast account'),
      accountBox,
      hubStatus,
      ...connectionSections(ds.integrations),
      ...overlaySection(ds.overlay = { ...OV_DEFAULTS, ...(ds.overlay || {}) }),
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn ghost', onclick: closeModal }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: () => {
          const oldW = s.width, oldH = s.height;
          Object.assign(data.settings, ds);
          data.destinations = draft.destinations;
          for (const d of data.destinations) if (d.platform === 'hub' && !d.server) d.server = hubRtmp(ds.hubServer);
          if (oldW !== ds.width || oldH !== ds.height) rescale(oldW, oldH);
          applyResolution(); startLoop(); renderDestQuick(); connectHub(); applyIntegrations(); applyOverlay(); save(); closeModal(); toast('Settings saved');
        } }, 'Save')));
    openModal(settingsRoot, { sticky: true });

    // Alert connections and goal funding save themselves as you change them,
    // so Cancel never loses them. Connections restart once typing settles.
    const live = igLive = { draft: ds.integrations, last: JSON.stringify(ds.integrations) };
    let applyAt = 0;
    const syncIg = (final) => {
      const now = JSON.stringify(ds.integrations);
      if (now !== live.last) { live.last = now; data.settings.integrations = structuredClone(ds.integrations); save(); applyAt = Date.now() + 1500; }
      if (applyAt && (final || Date.now() >= applyAt)) { applyAt = 0; applyIntegrations(); }
    };
    const igTick = setInterval(() => {
      const open = settingsRoot.isConnected && !$('#modal').classList.contains('hidden');
      if (!open) { clearInterval(igTick); syncIg(true); if (igLive === live) igLive = null; return; }
      syncIg(false);
    }, 600);
    if (focus === 'dest') document.getElementById('destHead').scrollIntoView();
    if (focus === 'alerts') document.getElementById('alertsHead').scrollIntoView();
  }
  function hubRtmp(server) {
    try { return `rtmp://${new URL(server).hostname}:1935/live`; } catch { return PLATFORMS.hub.server; }
  }
  function rescale(ow, oh) {
    const nw = data.settings.width, nh = data.settings.height;
    if (Math.abs(ow / oh - nw / nh) < 0.01) {
      const k = nw / ow;
      for (const sc of data.scenes) for (const e of sc.elements) { e.x *= k; e.y *= k; e.w *= k; e.h *= k; if (e.props.size) e.props.size = Math.round(e.props.size * k); }
    } else {
      // different aspect: stretch full-canvas elements, centre the rest
      for (const sc of data.scenes) for (const e of sc.elements) {
        if (e.w >= ow - 2 && e.h >= oh - 2) { e.x = 0; e.y = 0; e.w = nw; e.h = nh; continue; }
        const k = Math.min(nw / ow, nh / oh);
        e.w *= k; e.h *= k; e.x = (e.x / ow) * nw; e.y = (e.y / oh) * nh;
        e.x = Math.min(e.x, nw - e.w); e.y = Math.min(e.y, nh - e.h);
      }
      toast('Canvas aspect changed - check your layout', 4000);
    }
  }
  $('#btnSettings').onclick = () => openSettings();

  // called by countdown timers when they reach zero
  S.timerFinished = (el) => {
    const p = el.props;
    if (p.unmuteMic && data.settings.micMuted) {
      data.settings.micMuted = false; applyGains(); renderMixer(); save();
      log('Countdown finished → mic unmuted');
    }
    const target = p.endScene && data.scenes.find((sc) => sc.id === p.endScene);
    if (target && target.id !== data.activeSceneId) {
      switchScene(target.id);
      log(`Countdown finished → switched to "${target.name}"`);
    }
  };

  function connectHub() { S.hubLink.configure(data.settings.hubServer, data.settings.hubChannel); }

  // ---------- OnlineBroadcast account ----------
  async function hubFetch(server, apiPath, { method = 'GET', body, token } = {}) {
    if (!/^https?:\/\//.test(server || '')) throw new Error('Enter the server address first (https://…)');
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    let res;
    try { res = await fetch(server.replace(/\/+$/, '') + apiPath, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
    catch { throw new Error(`Can't reach ${server}`); }
    const json = await res.json().catch(() => null);
    if (!json) throw new Error(`${server} isn't an OnlineBroadcast server`);
    if (!res.ok) { const e = new Error(json.error || `Request failed (${res.status})`); e.status = res.status; throw e; }
    return json;
  }
  /** Re-reads the signed-in account (stream key may have been reset on the website). */
  async function syncHubAccount(server, token) {
    try {
      const [user, cfg] = await Promise.all([hubFetch(server, '/api/me', { token }), hubFetch(server, '/api/config')]);
      return { user, rtmpUrl: cfg.rtmpUrl };
    } catch (e) {
      return { error: e.status === 401 ? 'Your OnlineBroadcast sign-in expired. Sign in again in Settings.' : e.message, expired: e.status === 401 };
    }
  }
  async function syncOnStartup() {
    const s = data.settings;
    if (!s.hubToken) return;
    const r = await syncHubAccount(s.hubServer, s.hubToken);
    if (r.expired) { s.hubToken = ''; save(); log(r.error, true); return; }
    if (!r.user) return; // offline: keep the saved key
    s.hubChannel = r.user.username;
    let d = data.destinations.find((x) => x.platform === 'hub');
    if (!d) { d = { id: uid(), platform: 'hub', server: '', key: '', enabled: true }; data.destinations.push(d); }
    const changed = d.key !== r.user.streamKey || d.server !== r.rtmpUrl;
    d.server = r.rtmpUrl; d.key = r.user.streamKey;
    save(); renderDestQuick(); connectHub();
    log(`Signed in to OnlineBroadcast as ${r.user.username}${changed ? ' (stream key updated)' : ''}`);
  }
  S.hubLink.on('status', (st) => { if (st === 'connected') log(`Connected to OnlineBroadcast channel "${data.settings.hubChannel}"`); });

  // ---------- go live ----------
  let live = false, recorder = null, chain = Promise.resolve(), uptimeTimer;
  const recToggle = $('#recordToggle');
  recToggle.checked = data.settings.record;
  recToggle.onchange = () => { data.settings.record = recToggle.checked; save(); };

  function pickMime() {
    const list = ['video/x-matroska;codecs=avc1,opus', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    return list.find((m) => MediaRecorder.isTypeSupported(m));
  }

  async function goLive() {
    const s = data.settings;
    const dests = data.destinations.filter((d) => d.enabled && d.server);
    const missing = dests.filter((d) => !d.key && d.platform !== 'custom');
    if (missing.length) return toast(`Add a stream key for ${missing.map(destLabel).join(', ')} (Settings)`, 4000);
    if (!dests.length && !s.record) return toast('Enable a destination or turn on Rec first', 3500);
    if (!encoders) encoders = await studioApi.detectEncoders();
    if (!encoders.found) return toast('FFmpeg was not found - see Settings', 4000);
    if (!encoders.encoders.find((e) => e.id === s.encoder)) s.encoder = encoders.encoders[0].id;

    $('#btnGoLive').disabled = true;
    const res = await studioApi.startStream({ ...s, destinations: dests.map((d) => ({ name: destLabel(d), server: d.server, key: d.key })) });
    $('#btnGoLive').disabled = false;
    if (!res.ok) { toast(res.error, 4000); log(res.error, true); return; }
    log(`Starting → ${res.outputs.join(', ')} · ${s.width}x${s.height}@${s.fps} ${s.bitrate}kbps ${s.encoder}`);

    if (actx.state === 'suspended') await actx.resume();
    const stream = new MediaStream([...program.captureStream(s.fps).getVideoTracks(), ...mixDest.stream.getAudioTracks()]);
    const mimeType = pickMime();
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: Math.max(8_000_000, s.bitrate * 3000), audioBitsPerSecond: 256000 });
    chain = Promise.resolve();
    recorder.ondataavailable = (ev) => {
      if (!ev.data.size) return;
      const blob = ev.data;
      chain = chain.then(async () => studioApi.sendChunk(await blob.arrayBuffer()));
    };
    recorder.onstop = () => { chain.then(() => studioApi.stopStream()); };
    recorder.start(100);

    live = true; S.liveSince = Date.now();
    setLiveUI();
  }
  async function stopLive() {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    else studioApi.stopStream();
    log('Stopping…');
  }
  function setLiveUI() {
    const b = $('#btnGoLive');
    b.querySelector('.lbl').textContent = live ? 'End Stream' : 'Go Live'; b.classList.toggle('on', live);
    $('#liveBadge span').textContent = live ? 'Live' : 'Offline'; $('#liveBadge').classList.toggle('on', live);
    document.body.classList.toggle('is-live', live);
    clearInterval(uptimeTimer);
    if (live) uptimeTimer = setInterval(() => { const sec = Math.floor((Date.now() - S.liveSince) / 1000); $('#statUptime').textContent = `${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; }, 1000);
    else { $('#statFps').textContent = '–'; $('#statKbps').textContent = '–'; $('#statUptime').textContent = '00:00'; }
    renderDestQuick();
  }
  $('#btnGoLive').onclick = () => (live ? stopLive() : goLive());

  studioApi.on('stream:stats', (st) => {
    $('#statFps').textContent = `${Math.round(st.fps)}`;
    $('#statKbps').textContent = `${st.bitrate ? Math.round(st.bitrate) : data.settings.bitrate} kb/s`;
    $('#statFps').style.color = st.speed && st.speed < 0.95 ? 'var(--warn)' : '';
  });
  studioApi.on('stream:log', (l) => log(l));
  studioApi.on('stream:ended', ({ code }) => {
    const wasLive = live;
    live = false; S.liveSince = 0;
    if (recorder && recorder.state !== 'inactive') { recorder.onstop = null; recorder.stop(); }
    recorder = null;
    setLiveUI();
    if (wasLive) { log(`Stream ended (ffmpeg exit ${code})`, code !== 0 && code !== null); toast(code === 0 || code === null ? 'Stream ended' : 'Stream stopped - see log', 3000); }
  });

  $('#clearLog').onclick = () => $('#log').replaceChildren();

  // ---------- boot ----------
  applyResolution();
  renderScenes(); renderLayers(); renderProps(); renderDestQuick();
  syncMounts();
  startLoop();
  connectHub();
  syncOnStartup();
  applyIntegrations();
  if (!S.noMedia) { await setupMic(); await setupDesktop(); }
  applyOverlay();
  for (const a of data.settings.appAudio || []) startAppSource(a).catch((e) => log(`${a.name}: ${e.message}`, true));
  renderMixer();
  log('OnlineBroadcast Studio ready. Add elements with +, set stream keys in Settings, then Go Live.');
  studioApi.detectEncoders().then((e) => {
    encoders = e;
    if (!e.found) log('FFmpeg not found - install with: winget install Gyan.FFmpeg', true);
    else {
      log(`Encoders available: ${e.encoders.map((x) => x.id).join(', ')}`);
      // first run: prefer a GPU encoder
      if (data.settings.encoder === 'libx264' && e.encoders[0].id !== 'libx264' && !data.settings._encoderChosen) { data.settings.encoder = e.encoders[0].id; data.settings._encoderChosen = true; save(); }
    }
  });
  window.__studio = { data, rts, render, syncMounts, switchScene, makeElement: el, select, channels, addElement, // debugging / self-test hook
    addAppAudio: (exe) => { const a = { id: uid(), exe, name: appName(exe), gain: 1, muted: false }; data.settings.appAudio.push(a); return startAppSource(a).then(() => { renderMixer(); return a.id; }); } };
})();
