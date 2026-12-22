// Przebieg trasy: animacja w rytmie tempa, na mapie z góry albo w 3D.
// Punkty śladu są równo rozłożone w czasie, więc wolniejszy odcinek trwa dłużej. Różnice są podkreślone, żeby było je widać.
import { el, icon } from './charts.js';
import { color } from './map.js';
import { THEMES, options } from './themes.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const rad = Math.PI / 180, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// pts: [[szer, dł]], tones: numer koloru dla punktu (0 wolniej, 1 średnio, 2 szybciej), read: opis punktu
export function flight({ pts, track, tones, read, km }) {
  const n = pts.length, k = Math.cos(pts[0][0] * rad), lats = pts.map((p) => p[0]), lons = pts.map((p) => p[1]);
  const mid = [(Math.min(...lats) + Math.max(...lats)) / 2, (Math.min(...lons) + Math.max(...lons)) / 2];
  // metry względem środka trasy
  const xy = pts.map((p) => [(p[1] - mid[1]) * 111320 * k, (p[0] - mid[0]) * 110540]), span = Math.max(200, ...xy.map(([x, y]) => 2 * Math.hypot(x, y)));
  const alt = track.alt ?? pts.map(() => 0), low = Math.min(...alt), range = Math.max(...alt) - low;
  const boost = range > 3 ? clamp((span * 0.11) / range, 1, 12) : 1, high = alt.map((a) => span * 0.018 + (a - low) * boost);
  const v = track.v.map((x) => x ?? 0), avg = v.reduce((a, b) => a + b, 0) / n || 1, soft = v.map((_, i) => { const w = v.slice(Math.max(0, i - 2), i + 3); return w.reduce((a, b) => a + b, 0) / w.length; });
  const at = [0];
  for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.max(0.001, track.t[i] - track.t[i - 1]) / clamp(soft[i] / avg, 0.4, 2) ** 1.7);
  const total = at.at(-1), length = clamp(13 + km * 1.3, 14, 34) * 1000;
  let pos = n - 1, clock = total, playing = false, deep = false, last = 0, bearing = -20, driver = null, raf = 0;

  const seek = (c) => { clock = clamp(c, 0, total); let i = 0, j = n - 1; while (j - i > 1) { const m = (i + j) >> 1; if (at[m] <= clock) i = m; else j = m; } pos = clock >= total ? n - 1 : i + (clock - at[i]) / (at[j] - at[i]); };
  const place = (p = pos) => { const i = Math.min(n - 2, Math.floor(p)), f = p - i; return { i, f, ll: [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)], xy: [lerp(xy[i][0], xy[i + 1][0], f), lerp(xy[i][1], xy[i + 1][1], f)], h: lerp(high[i], high[i + 1], f) }; };

  const play = el('button', { class: 'pill round white', 'aria-label': 'Odtwórz przebieg trasy' }), bar = el('input', { type: 'range', min: 0, max: 1000, value: 1000, 'aria-label': 'Miejsce na trasie' }), text = el('p', { class: 'readout' });
  const face = () => { play.replaceChildren(icon(playing ? 'pause' : 'play')); play.setAttribute('aria-label', playing ? 'Zatrzymaj' : 'Odtwórz przebieg trasy'); };
  const show = () => { bar.value = Math.round((clock / total) * 1000); text.textContent = read(Math.round(pos)); driver?.draw(); };
  const tick = (now) => {
    raf = 0;
    if (!panel.isConnected) return;
    const dt = Math.min(200, now - last); last = now;
    if (playing) { seek(clock + (dt / length) * total); if (deep && !calm.matches) bearing += dt * 0.0035; if (clock >= total) { playing = false; face(); } show(); }
    if (playing) raf = requestAnimationFrame(tick);
  };
  const go = (on) => { playing = on; if (on && clock >= total) seek(0); face(); last = performance.now(); if (on && !raf) raf = requestAnimationFrame(tick); show(); };
  play.onclick = () => go(!playing);
  bar.oninput = () => { playing = false; face(); seek((bar.value / 1000) * total); show(); };
  const modes = ['Z góry', '3D'].map((t, i) => { const b = el('button', { 'aria-pressed': String(!i) }, t); b.onclick = () => { deep = !!i; modes.forEach((m, j) => m.setAttribute('aria-pressed', String(j === i))); box?.classList.toggle('deep', deep); driver?.mode(); if (deep) { seek(0); go(true); } else show(); }; return b; });
  const scale = el('p', { class: 'note' }, boost > 1.2 && track.alt ? `W 3D wysokość jest powiększona ${Math.round(boost)}×. Różnice tempa w animacji są podkreślone.` : 'Różnice tempa w animacji są podkreślone.');
  const panel = el('div', { class: 'player' }, el('div', { class: 'row' }, play, bar, el('div', { class: 'segments', role: 'group', 'aria-label': 'Widok trasy' }, modes)), text, scale);
  let box; face(); text.textContent = read(n - 1);

  // ---------- na mapie ----------
  function onMap(map, gl) {
    const paint = ['--mb', '--ma', '--me'].map(color), light = THEMES[options.theme].light, home = map.cameraForBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 48 });
    const none = { type: 'FeatureCollection', features: [] };
    map.addSource('slad', { type: 'geojson', data: none }); map.addSource('mur', { type: 'geojson', data: none });
    const first = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    if (map.getSource('openmaptiles')) map.addLayer({ id: 'domy', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 13, layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': light ? '#d9dde0' : `rgb(${THEMES[options.theme].tint[0].split(' ').map((c) => Math.min(255, +c + 26)).join(',')})`, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-opacity': 0.55 } }, first);
    map.addLayer({ id: 'mur', type: 'fill-extrusion', source: 'mur', paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.88 } });
    map.addLayer({ id: 'slad', type: 'line', source: 'slad', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 5, 'line-color': ['get', 'c'] } });
    const runner = new gl.Marker({ element: el('i', { class: 'pin dot-pin' }) }).setLngLat([lons[0], lats[0]]).addTo(map), half = span * 0.0032;
    const toLL = ([x, y]) => [mid[1] + x / (111320 * k), mid[0] + y / 110540];
    const wall = Array.from({ length: n - 1 }, (_, i) => i);
    const quad = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, ox = (-dy / d) * half, oy = (dx / d) * half, q = [[a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy], [b[0] - ox, b[1] - oy], [a[0] - ox, a[1] - oy]].map(toLL); return [[...q, q[0]]]; };
    const bricks = wall.map((i) => ({ type: 'Feature', properties: { c: paint[tones[i + 1]], h: (high[i] + high[i + 1]) / 2 }, geometry: { type: 'Polygon', coordinates: quad(xy[i], xy[i + 1]) } }));
    const steps = wall.map((i) => ({ type: 'Feature', properties: { c: paint[tones[i + 1]] }, geometry: { type: 'LineString', coordinates: [[lons[i], lats[i]], [lons[i + 1], lats[i + 1]]] } }));
    let sent = 0;
    const camera = (p) => { if (deep && clock >= total) return map.easeTo({ center: [mid[1], mid[0]], bearing, pitch: 55, zoom: home.zoom - 0.1, duration: calm.matches ? 0 : 1400 }); const c = deep ? [lerp(mid[1], p.ll[1], 0.5), lerp(mid[0], p.ll[0], 0.5)] : null; if (c) map.jumpTo({ center: c, bearing, pitch: 60, zoom: home.zoom + 0.25 }); };
    driver = {
      mode() {
        map.setLayoutProperty('mur', 'visibility', deep ? 'visible' : 'none'); map.setLayoutProperty('slad', 'visibility', deep ? 'none' : 'visible');
        if (map.getLayer('domy')) map.setLayoutProperty('domy', 'visibility', deep ? 'visible' : 'none');
        if (!deep) map.jumpTo({ ...home, bearing: 0, pitch: 0 });
        sent = 0; this.draw();
      },
      draw() {
        const p = place(), done = clock >= total && !playing;
        runner.getElement().hidden = done && !deep; runner.setLngLat([p.ll[1], p.ll[0]]);
        map.setPaintProperty('linia', 'line-opacity', done && !deep ? 1 : 0.28); if (map.getLayer('obrys')) map.setPaintProperty('obrys', 'line-opacity', done && !deep ? 0.75 : 0);
        const now = performance.now();
        if (now - sent > 40 || !playing) {
          sent = now;
          if (deep) map.getSource('mur').setData({ type: 'FeatureCollection', features: [...bricks.slice(0, p.i), { ...bricks[p.i], geometry: { type: 'Polygon', coordinates: quad(xy[p.i], p.xy) } }] });
          else map.getSource('slad').setData(done ? none : { type: 'FeatureCollection', features: [...steps.slice(0, p.i), { ...steps[p.i], geometry: { type: 'LineString', coordinates: [[lons[p.i], lats[p.i]], [p.ll[1], p.ll[0]]] } }] });
        }
        if (playing || deep) camera(p);
      },
    };
    map.on('dragstart', () => { if (playing) go(false); }); map.on('rotateend', (e) => { if (e.originalEvent) bearing = map.getBearing(); });
    driver.mode();
  }

  // ---------- bez mapy: ten sam ślad na zwykłym płótnie ----------
  function onCanvas(host) {
    host.querySelector('.plain')?.remove();
    const cv = el('canvas', { class: 'plain' }), g = cv.getContext('2d'), paint = ['--mb', '--ma', '--me'].map(color), ink = color('--ink');
    host.append(cv); host.classList.add('drawn');
    let W = 0, H = 0, drag = null;
    driver = {
      mode() { this.draw(); },
      draw() {
        if (!W) return;
        const p = place(), done = clock >= total && !playing, tilt = deep ? 0.5 : 1, a = deep ? bearing * rad : 0, s = (Math.min(W, H) * (deep ? 0.86 : 0.8)) / span, c = Math.cos(a), q = Math.sin(a), up = deep ? 0.87 * s : 0;
        const to = ([x, y], h = 0) => [W / 2 + (x * c - y * q) * s, H * (deep ? 0.58 : 0.47) - (x * q + y * c) * s * tilt - h * up], depth = ([x, y]) => x * q + y * c;
        g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
        const path = (list) => { g.beginPath(); list.forEach((e, i) => g[i ? 'lineTo' : 'moveTo'](...e)); };
        if (deep) { g.strokeStyle = ink; g.globalAlpha = 0.1; g.lineWidth = 1; for (let i = -4; i <= 4; i++) { const r = span * 0.6, o = (i / 4) * r; path([to([o, -r]), to([o, r])]); g.stroke(); path([to([-r, o]), to([r, o])]); g.stroke(); } }
        g.globalAlpha = 0.28; g.strokeStyle = ink; g.lineWidth = 3; path(xy.map((e) => to(e))); g.stroke();
        const parts = Array.from({ length: p.i + 1 }, (_, i) => [xy[i], i === p.i ? p.xy : xy[i + 1], high[i], i === p.i ? p.h : high[i + 1], paint[tones[i + 1]]]);
        if (deep) parts.sort((e, f) => depth(f[0]) - depth(e[0]));
        for (const [e, f, h1, h2, tone] of parts) {
          g.strokeStyle = g.fillStyle = tone;
          if (deep) { g.globalAlpha = 0.45; path([to(e), to(f), to(f, h2), to(e, h1)]); g.fill(); }
          g.globalAlpha = 1; g.lineWidth = deep ? 3 : 5; path([to(e, deep ? h1 : 0), to(f, deep ? h2 : 0)]); g.stroke();
        }
        g.globalAlpha = 1;
        const dot = done && !deep ? to(xy[0]) : to(p.xy, deep ? p.h : 0);
        g.beginPath(); g.arc(...dot, 7, 0, 7); g.fillStyle = done && !deep ? '#fff' : color('--mc'); g.fill(); g.lineWidth = 3; g.strokeStyle = done && !deep ? '#14202b' : '#fff'; g.stroke();
      },
    };
    new ResizeObserver(() => { const d = devicePixelRatio || 1; W = host.clientWidth; H = host.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); driver?.draw(); }).observe(host);
    cv.onpointerdown = (e) => { if (!deep) return; drag = [e.clientX, bearing]; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = (e) => { if (drag) { bearing = drag[1] - (e.clientX - drag[0]) * 0.4; driver.draw(); } };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; };
  }
  return { panel, onMap, onCanvas, attach: (b) => { box = b; } };
}
