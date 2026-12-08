// In-game overlay page: chat, alerts and the current song. Everything is set with
// textContent, so chat messages can never inject anything into the page.
(function () {
  const $ = (id) => document.getElementById(id);
  let cfg = { fontSize: 16, opacity: 72, showChat: true, showAlerts: true, showSong: true, fadeAfter: 30, maxMessages: 12, position: 'top-right' };
  let alertTimer;

  function apply() {
    document.documentElement.style.setProperty('--fs', (cfg.fontSize || 16) + 'px');
    document.documentElement.style.setProperty('--bg', String((cfg.opacity == null ? 72 : cfg.opacity) / 100));
    document.body.classList.toggle('bottom', String(cfg.position || '').includes('bottom'));
    $('chat').classList.toggle('hidden', cfg.showChat === false);
    $('song').classList.toggle('hidden', cfg.showSong === false);
  }

  function addChat(m) {
    if (cfg.showChat === false) return;
    const row = document.createElement('div'); row.className = 'msg card';
    const name = document.createElement('b'); name.textContent = m.name || 'chat'; name.style.color = /^#[0-9a-f]{3,8}$/i.test(m.color || '') ? m.color : '#d1d1d6';
    row.append(name, document.createTextNode(m.text || ''));
    const box = $('chat'); box.append(row);
    while (box.children.length > (cfg.maxMessages || 12)) box.firstChild.remove();
    const fade = +cfg.fadeAfter || 0;
    if (fade > 0) setTimeout(() => { row.classList.add('old'); setTimeout(() => row.remove(), 700); }, fade * 1000);
  }

  function showAlert(a) {
    if (cfg.showAlerts === false) return;
    const el = $('alert'); el.textContent = a.text || '';
    if (a.sub) { const s = document.createElement('small'); s.textContent = a.sub; el.append(s); }
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(alertTimer); alertTimer = setTimeout(() => el.classList.remove('on'), 6000);
  }

  function setSong(s) {
    const el = $('song'), t = el.querySelector('.t');
    if (!s || !s.playing || !s.song) { el.classList.remove('on'); return; }
    t.textContent = ''; const b = document.createElement('b'); b.textContent = s.song; const sp = document.createElement('span'); sp.textContent = s.artist ? '  ' + s.artist : '';
    t.append(b, sp); el.classList.add('on');
  }

  window.overlayApi.onConfig((c) => { cfg = { ...cfg, ...(c || {}) }; apply(); });
  window.overlayApi.onPush((m) => {
    if (!m) return;
    if (m.type === 'chat') addChat(m);
    else if (m.type === 'event') showAlert(m);
    else if (m.type === 'song') setSong(m);
  });
  apply();
})();
