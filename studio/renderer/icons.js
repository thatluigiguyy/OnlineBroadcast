/* OnlineBroadcast icon set: hand-drawn 24×24 stroke icons (stroke 1.75, round caps).
 * Used both as DOM SVG (UI) and as Path2D (canvas placeholders). */
(function () {
  const P = {
    // element types
    display: 'M3.5 4.5h17a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z M8.5 20.5h7 M12 16.5v4',
    camera: 'M4 6.5h9.5a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 16V8A1.5 1.5 0 0 1 4 6.5z M15 10.5l5.2-3a.5.5 0 0 1 .8.4v8.2a.5.5 0 0 1-.8.4l-5.2-3',
    image: 'M4.5 3.5h15a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z M3.5 16l4.6-4.6a1 1 0 0 1 1.4 0L14 16 M13 15l2.1-2.1a1 1 0 0 1 1.4 0L20.5 17 M16.5 8a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0',
    text: 'M4.5 7V4.5h15V7 M12 4.5v15 M9 19.5h6',
    timer: 'M19.5 13.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 1 1 15 0 M12 9.5v4l2.5 1.8 M9.5 2.5h5 M18.5 5.5l1.5 1.5',
    chat: 'M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-8l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5z M7.5 9h9 M7.5 12h6',
    alerts: 'M6 16.5v-5a6 6 0 0 1 12 0v5l1.5 2h-15z M10 21h4 M12 3.5v2',
    goal: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0 M16.5 12a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0 M12.75 12a.75.75 0 1 1-1.5 0a.75.75 0 1 1 1.5 0',
    ticker: 'M2.5 6.5h19 M2.5 17.5h19 M3 12h3.5 M9.5 12h5 M17.5 12h3.5',
    shape: 'M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4z',
    particles: 'M11 3l1.6 4.6L17 9.2l-4.4 1.6L11 15.4l-1.6-4.6L5 9.2l4.4-1.6z M18 14l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z M5.5 16.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z',
    color: 'M4.5 3.5h15a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z M3.5 15.5c5-.5 8-6 17-6.5 M3.5 20c6-1 9-5 17-5',
    video: 'M4.5 4.5h15a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z M3.5 8.5h17 M3.5 15.5h17 M7.5 4.5v4 M12 4.5v4 M16.5 4.5v4 M7.5 15.5v4 M12 15.5v4 M16.5 15.5v4',
    browser: 'M4.5 4.5h15a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z M3.5 8.5h17 M6.5 6.5h.01 M9 6.5h.01 M12 13.5a3 3 0 1 0 0 .01 M12 10.5c1 1 1.2 5 0 6 M12 10.5c-1 1-1.2 5 0 6 M9 13.5h6',
    slideshow: 'M6.5 6.5h13a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z M3.5 9.5v8a2 2 0 0 0 2 2h11 M5.5 14.5l3.5-3.5 3 3 2-2 4.5 4.5 M16.5 9.5h.01',
    lowerthird: 'M3.5 5.5h17 M3.5 9.5h9 M4.5 14.5h15a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z M6.5 16v2 M9 17h7',
    social: 'M8 12a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0 M21 6a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0 M21 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0 M7.8 10.9l8.4-3.8 M7.8 13.1l8.4 3.8',
    rotating: 'M4.5 9.5a8 8 0 0 1 14.5-3 M19.5 3.5v3.5H16 M19.5 14.5a8 8 0 0 1-14.5 3 M4.5 20.5V17H8 M8.5 12h7',
    qr: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h2.5v2.5H14z M17.5 17.5H20V20h-2.5z M17.5 14H20 M14 20h2 M6.5 6.5h1v1h-1z M16.5 6.5h1v1h-1z M6.5 16.5h1v1h-1z',
    follower: 'M10 8a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0 M2.5 20a6 6 0 0 1 9.5-4.9 M18 20s-4.5-2.7-4.5-6a2.4 2.4 0 0 1 4.5-1.2a2.4 2.4 0 0 1 4.5 1.2c0 3.3-4.5 6-4.5 6z',
    poll: 'M4.5 4.5h15a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1z M7 9h7 M7 12.5h10 M7 16h4',
    hype: 'M13 2.5L5 13.5h6l-1 8 8-11h-6z',
    reactions: 'M9 14s-4.5-2.8-4.5-6.2A2.5 2.5 0 0 1 9 6.3a2.5 2.5 0 0 1 4.5 1.5c0 3.4-4.5 6.2-4.5 6.2z M17 20.5s-3-1.8-3-4a1.7 1.7 0 0 1 3-1a1.7 1.7 0 0 1 3 1c0 2.2-3 4-3 4z M18 4.5v3 M16.5 6h3',
    visualizer: 'M4 10v4 M7.5 7v10 M11 4.5v15 M14.5 8v8 M18 6v12 M21 10.5v3',
    // element pack icons
    clock: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0 M12 7v5l3.5 2',
    frame: 'M3.5 3.5h17v17h-17z M7 7h10v10H7z',
    wave: 'M2.5 12c2.5-5 4.5-5 7 0s4.5 5 7 0 3.5-3 5-3 M2.5 17c2.5-3 4.5-3 7 0s4.5 3 7 0',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    tag: 'M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.3 7.3a1 1 0 0 1-1.4 0z M8.5 8.5h.01',
    screen: 'M3.5 5.5h17a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z M9 9.5l5 2.5-5 2.5z',
    stats: 'M4 20.5h16 M6.5 16.5v-5 M11 16.5v-9 M15.5 16.5v-6 M20 16.5V5',
    cloud: 'M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 10a4.3 4.3 0 0 1-.5 8.5z',
    grid: 'M3.5 3.5h17v17h-17z M3.5 9.2h17 M3.5 14.8h17 M9.2 3.5v17 M14.8 3.5v17',
    music: 'M9 18.5V6l11-2v12.5 M9 18.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0 M20 16.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0',
    drop: 'M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z',
    gamepad: 'M7 8.5h10a4.5 4.5 0 0 1 4.3 5.8l-.9 3a2 2 0 0 1-3.5.6L15 15.5H9l-1.9 2.4a2 2 0 0 1-3.5-.6l-.9-3A4.5 4.5 0 0 1 7 8.5z M7.5 11v3 M6 12.5h3 M16 12h.01 M17.5 13.5h.01',
    trophy: 'M7.5 4.5h9v5a4.5 4.5 0 0 1-9 0z M7.5 6.5H4.5a3 3 0 0 0 3 4 M16.5 6.5h3a3 3 0 0 1-3 4 M12 14v3.5 M8.5 20.5h7 M9.5 17.5h5v3h-5z',
    // ui
    plus: 'M12 5v14 M5 12h14',
    close: 'M6.5 6.5l11 11 M17.5 6.5l-11 11',
    copy: 'M9 8.5h10a.5.5 0 0 1 .5.5v10a.5.5 0 0 1-.5.5H9a.5.5 0 0 1-.5-.5V9a.5.5 0 0 1 .5-.5z M15.5 8.5v-3a.5.5 0 0 0-.5-.5H5a.5.5 0 0 0-.5.5v10a.5.5 0 0 0 .5.5h3.5',
    trash: 'M4 7h16 M9.5 7V4.5h5V7 M6 7l1 12.5a1 1 0 0 0 1 .9h8a1 1 0 0 0 1-.9L18 7 M10 11v5.5 M14 11v5.5',
    eye: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z M14.75 12a2.75 2.75 0 1 1-5.5 0a2.75 2.75 0 1 1 5.5 0',
    eyeOff: 'M3.5 3.5l17 17 M9.8 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.6 M6.3 7.3C3.9 9 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9 9 0 0 0 4.4-1.1 M10 10.1a2.75 2.75 0 0 0 3.9 3.9',
    lock: 'M6 11h12a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V12a1 1 0 0 1 1-1z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    unlock: 'M6 11h12a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V12a1 1 0 0 1 1-1z M8.5 11V8a3.5 3.5 0 0 1 6.6-1.6',
    sliders: 'M4 6.5h9 M17 6.5h3 M4 12h3 M11 12h9 M4 17.5h11 M19 17.5h1 M15 4.5v4 M9 10v4 M17 15.5v4',
    mic: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3z M5.5 11a6.5 6.5 0 0 0 13 0 M12 17.5v3',
    micOff: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3z M5.5 11a6.5 6.5 0 0 0 13 0 M12 17.5v3 M4 4l16 16',
    speaker: 'M4 9.5h3.5l5-4v13l-5-4H4a.5.5 0 0 1-.5-.5v-4a.5.5 0 0 1 .5-.5z M16 9a4 4 0 0 1 0 6 M18.5 6.5a7.5 7.5 0 0 1 0 11',
    speakerOff: 'M4 9.5h3.5l5-4v13l-5-4H4a.5.5 0 0 1-.5-.5v-4a.5.5 0 0 1 .5-.5z M16.5 9.5l5 5 M21.5 9.5l-5 5',
    up: 'M6.5 14.5l5.5-5.5 5.5 5.5',
    down: 'M6.5 9.5l5.5 5.5 5.5-5.5',
    scenes: 'M3.5 7.5h17v12a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z M3.5 7.5l1.2-3.2a1 1 0 0 1 1.2-.6l14 3.8 M8 5l2 3 M13 6.3l2 3',
    layers: 'M12 3.5l9 4.8-9 4.8-9-4.8z M3 12.5l9 4.8 9-4.8 M3 16.7l9 4.8 9-4.8',
    log: 'M5 4.5h14v15H5z M8.5 9h7 M8.5 12.5h7 M8.5 16h4',
    send: 'M4 12l16-7.5-5 16-3-6.5z M12 14l8-9.5',
    broadcast: 'M13.25 12a1.25 1.25 0 1 1-2.5 0a1.25 1.25 0 1 1 2.5 0 M8.6 8.6a4.8 4.8 0 0 0 0 6.8 M15.4 8.6a4.8 4.8 0 0 1 0 6.8 M5.8 5.8a8.8 8.8 0 0 0 0 12.4 M18.2 5.8a8.8 8.8 0 0 1 0 12.4',
    fill: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
    center: 'M12 3v4 M12 17v4 M3 12h4 M17 12h4 M14.5 12a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0',
    folder: 'M3.5 6.5a1 1 0 0 1 1-1h4.6l2 2h8.4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z',
    play: 'M8 5.5v13l10.5-6.5z',
    edit: 'M4.5 19.5l1-4.5L16 4.5a1.4 1.4 0 0 1 2 0l1.5 1.5a1.4 1.4 0 0 1 0 2L9 18.5z M14 6.5l3.5 3.5',
    key: 'M15.5 3.5a5 5 0 1 1-4.2 7.7L4 18.5v2h3v-2h2v-2h2l1.3-1.3A5 5 0 0 1 15.5 3.5z M17 7.5h.01',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    record: 'M12 12m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0',
    heart: 'M12 20s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L11.5 6.8 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5',
  };
  const FILLED = new Set(['record', 'play']);

  function el(name, size = 16, cls = '') {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', size); svg.setAttribute('height', size);
    svg.setAttribute('class', 'ico ' + cls);
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', P[name] || P.shape);
    if (FILLED.has(name)) { path.setAttribute('fill', 'currentColor'); path.setAttribute('stroke', 'none'); }
    else { path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'currentColor'); path.setAttribute('stroke-width', '1.75'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round'); }
    svg.appendChild(path);
    return svg;
  }

  const cache = {};
  function draw(ctx, name, x, y, size, color) {
    const p = cache[name] || (cache[name] = new Path2D(P[name] || P.shape));
    ctx.save();
    ctx.translate(x, y); ctx.scale(size / 24, size / 24);
    ctx.lineWidth = 1.75; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (FILLED.has(name)) { ctx.fillStyle = color; ctx.fill(p); } else { ctx.strokeStyle = color; ctx.stroke(p); }
    ctx.restore();
  }

  window.Icons = { el, draw, paths: P };
})();
