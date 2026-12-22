// Przebieg trasy: animacja w rytmie tempa, na mapie z góry albo w 3D.
// Punkty śladu są równo rozłożone w czasie, więc wolniejszy odcinek trwa dłużej. Różnice są podkreślone, żeby było je widać.
import { el, icon } from './charts.js';
import { color } from './map.js';
import { num } from './model.js';
import { THEMES, options } from './themes.js';

// Wysokości terenu z otwartego zbioru AWS Terrain Tiles, bez klucza.
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const EVEN = 'Różnice tempa w animacji są podkreślone.', TURN = matchMedia('(pointer: coarse)').matches ? 'Obracasz dwoma palcami.' : 'Obracasz prawym przyciskiem myszy.';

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
  let pos = n - 1, clock = total, playing = false, deep = false, near = true, last = 0, bearing = -20, driver = null, raf = 0;

  const seek = (c) => { clock = clamp(c, 0, total); let i = 0, j = n - 1; while (j - i > 1) { const m = (i + j) >> 1; if (at[m] <= clock) i = m; else j = m; } pos = clock >= total ? n - 1 : i + (clock - at[i]) / (at[j] - at[i]); };
  const place = (p = pos) => { const i = Math.min(n - 2, Math.floor(p)), f = p - i; return { i, f, ll: [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)], xy: [lerp(xy[i][0], xy[i + 1][0], f), lerp(xy[i][1], xy[i + 1][1], f)], h: lerp(high[i], high[i + 1], f) }; };

  const play = el('button', { class: 'pill round white', 'aria-label': 'Odtwórz przebieg trasy' }), bar = el('input', { type: 'range', min: 0, max: 1000, value: 1000, 'aria-label': 'Miejsce na trasie' }), text = el('p', { class: 'readout' });
  const face = () => { play.replaceChildren(icon(playing ? 'pause' : 'play')); play.setAttribute('aria-label', playing ? 'Zatrzymaj' : 'Odtwórz przebieg trasy'); };
  const show = () => { bar.value = Math.round((clock / total) * 1000); text.textContent = read(Math.round(pos)); driver?.draw(); };
  const tick = (now) => {
    raf = 0;
    if (!panel.isConnected) return;
    const dt = Math.min(200, now - last); last = now;
    if (playing && driver?.hold?.()) { text.textContent = 'Wczytuję teren…'; raf = requestAnimationFrame(tick); return; }
    if (playing) { driver?.pace?.(dt); seek(clock + (dt / (length * (deep && near && !panel.classList.contains('flat') ? 1.8 : 1))) * total); if (deep && (!near || panel.classList.contains('flat')) && !calm.matches) bearing += dt * 0.0035; if (clock >= total) { playing = false; face(); } show(); }
    if (playing) raf = requestAnimationFrame(tick);
  };
  const go = (on, still) => { playing = on; if (on && clock >= total) seek(0); face(); last = performance.now(); if (on && !raf) raf = requestAnimationFrame(tick); if (!still) show(); };
  play.onclick = () => go(!playing);
  bar.oninput = () => { playing = false; face(); seek((bar.value / 1000) * total); show(); };
  const modes = ['Z góry', '3D'].map((t, i) => { const b = el('button', { 'aria-pressed': String(!i) }, t); b.onclick = () => { deep = !!i; if (deep) seek(0); modes.forEach((m, j) => m.setAttribute('aria-pressed', String(j === i))); box?.classList.toggle('deep', deep); panel.classList.toggle('deep', deep); driver?.mode(); if (deep) go(true); else show(); }; return b; });
  const views = ['Z bliska', 'Cała trasa'].map((t, i) => { const b = el('button', { 'aria-pressed': String(!i) }, t); b.onclick = () => { near = !i; if (!near) bearing = -20; views.forEach((m, j) => m.setAttribute('aria-pressed', String(j === i))); if (clock >= total) { seek(0); driver?.mode(); go(true); } else driver?.mode(); }; return b; });
  // Pełny ekran obejmuje mapę razem ze sterowaniem.
  const full = document.fullscreenEnabled && el('button', { class: 'pill round', 'aria-label': 'Pełny ekran' }, icon('expand'));
  if (full) full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : panel.parentElement.requestFullscreen());
  const scale = el('p', { class: 'note' }, EVEN);
  const panel = el('div', { class: 'player' }, el('div', { class: 'row' }, play, bar, full), el('div', { class: 'row' }, el('div', { class: 'segments', role: 'group', 'aria-label': 'Widok trasy' }, modes), el('div', { class: 'segments near', role: 'group', 'aria-label': 'Kamera' }, views)), text, scale);
  let box; face(); text.textContent = read(n - 1);

  // ---------- na mapie ----------
  function onMap(map, gl) {
    panel.classList.remove('flat');
    const theme = THEMES[options.theme], light = theme.light, paint = ['--mb', '--ma', '--me'].map(color), bounds = [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
    const home = () => map.cameraForBounds(bounds, { padding: 48, bearing: 0, pitch: 0 }), none = { type: 'FeatureCollection', features: [] };
    const [base, dark] = theme.tint.map((x) => x.split(' ').map(Number)), mix = (w, white) => `rgb(${base.map((v, i) => Math.round((v * w + dark[i] * (1 - w)) * (1 - white) + 255 * white)).join(',')})`;
    map.addSource('slad', { type: 'geojson', data: none }); map.addSource('mur', { type: 'geojson', data: none });
    const layers = map.getStyle().layers, first = layers.find((l) => l.type === 'symbol')?.id;
    // Ślad jest pod budynkami, a one są lekko przezroczyste, więc trasa między blokami nie znika.
    map.addLayer({ id: 'mur', type: 'fill-extrusion', source: 'mur', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': false } }, first);
    if (map.getSource('openmaptiles')) map.addLayer({ id: 'domy', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 13, filter: ['!=', ['get', 'hide_3d'], true], layout: { visibility: 'none' }, paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, light ? '#cfd4d8' : mix(0.9, 0.32), 25, light ? '#e4e4e2' : mix(0.9, 0.46), 80, light ? '#fbf8f2' : mix(0.9, 0.66)],
      'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.82 } }, first);
    map.addLayer({ id: 'slad', type: 'line', source: 'slad', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 5, 'line-color': ['get', 'c'] } });
    const runner = new gl.Marker({ element: el('i', { class: 'pin dot-pin' }) }).setLngLat([lons[0], lats[0]]).addTo(map), compass = new gl.NavigationControl({ showZoom: false, visualizePitch: true });

    // Prawdziwe ukształtowanie terenu. Pobiera się dopiero po wejściu w 3D. Bez niego wysokość pokazuje ściana wzdłuż trasy.
    const lift = range > 3 ? clamp((span * 0.07) / range, 1.3, 2.2) : 1.5;
    let ground = null, got = 0, lost = 0;
    const label = () => { scale.textContent = !deep ? EVEN : ground ? `Teren jest uwypuklony ${num(lift, 1)}×, budynki mają prawdziwą wysokość. ${TURN}` : boost > 1.2 && track.alt ? `Wysokość jest powiększona ${Math.round(boost)}×. ${TURN}` : TURN; };
    const terrain = (on) => {
      if (on && ground === null) {
        ground = true;
        const dem = { type: 'raster-dem', tiles: [DEM], tileSize: 256, maxzoom: 14, encoding: 'terrarium' };
        map.addSource('teren', dem); map.addSource('cien', dem);
        const under = layers.find((l) => (l.type === 'line' && l['source-layer'] !== 'waterway') || l['source-layer'] === 'building')?.id ?? 'mur';
        map.addLayer({ id: 'cien', type: 'hillshade', source: 'cien', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': light ? 0.45 : 0.6, 'hillshade-shadow-color': light ? '#5b6672' : '#02060a', 'hillshade-highlight-color': light ? '#ffffff' : mix(0.9, 0.5), 'hillshade-accent-color': light ? '#8b949c' : mix(0.2, 0) } }, under);
        // Barwa wysokości: niżej zieleń, wyżej ciepły piasek. Zakres dobrany do okolicy trasy.
        const lo = low - 40, up = Math.max(range + 90, 140), shades = light ? ['#bcd6c4', '#d3e2c0', '#efe7c4', '#e8cfa8', '#d9b48c'] : ['#1b4148', '#2a5a4b', '#56704c', '#8c8355', '#b39a72'];
        map.addLayer({ id: 'barwa', type: 'color-relief', source: 'cien', layout: { visibility: 'none' }, paint: { 'color-relief-opacity': light ? 0.6 : 0.55, 'color-relief-color': ['interpolate', ['linear'], ['elevation'], ...shades.flatMap((c, i) => [lo + (up * i) / 4, c])] } }, 'cien');
        map.on('data', (e) => { if (e.sourceId === 'teren' && e.tile) got++; });
        map.on('error', (e) => { if (e.sourceId === 'teren' && ground && ++lost > 3 && !got) { ground = false; since = 0; driver.mode(); } });
        map.getContainer().parentElement.querySelector('.credit')?.append(el('span', { class: 'dem' }, ' © ', el('a', { href: 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', target: '_blank', rel: 'noopener' }, 'Mapzen')));
      }
      const show = !!(on && ground);
      map.setTerrain(show ? { source: 'teren', exaggeration: lift } : null);
      for (const id of ['cien', 'barwa']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', show ? 'visible' : 'none');
      map.setSky(on ? (light ? { 'sky-color': '#8fbfe6', 'horizon-color': '#e9f1f6', 'fog-color': '#e9eef1', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.75 } : { 'sky-color': mix(0, 0.03), 'horizon-color': mix(0.9, 0.3), 'fog-color': mix(0.7, 0.14), 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.7 }) : undefined);
    };

    const toLL = ([x, y]) => [mid[1] + x / (111320 * k), mid[0] + y / 110540], wall = Array.from({ length: n - 1 }, (_, i) => i);
    const quad = (a, b, half) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, ox = (-dy / d) * half, oy = (dx / d) * half, q = [[a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy], [b[0] - ox, b[1] - oy], [a[0] - ox, a[1] - oy]].map(toLL); return [[...q, q[0]]]; };
    // Krótkie klocki, żeby ślad płynnie układał się na terenie. at: miejsce końca klocka na trasie.
    let half = 4, bricks = [];
    const build = () => {
      half = near ? 3.5 : span * 0.0032; const tall = near ? 5 : span * 0.006, unit = near ? 8 : span / 120; bricks = [];
      for (const i of wall) {
        const m = Math.max(1, Math.ceil(Math.hypot(xy[i + 1][0] - xy[i][0], xy[i + 1][1] - xy[i][1]) / unit));
        for (let q = 0; q < m; q++) { const a = place(i + q / m), b = place(Math.min(n - 1, i + (q + 1) / m)); bricks.push({ type: 'Feature', at: i + (q + 1) / m, from: a.xy, properties: { c: paint[tones[i + 1]], h: ground ? tall : ((a.h + b.h) / 2) * (near ? 0.5 : 1) }, geometry: { type: 'Polygon', coordinates: quad(a.xy, b.xy, half) } }); }
      }
    };
    const steps = wall.map((i) => ({ type: 'Feature', properties: { c: paint[tones[i + 1]] }, geometry: { type: 'LineString', coordinates: [[lons[i], lats[i]], [lons[i + 1], lats[i + 1]]] } }));
    const laid = (p) => { const at = p.i + p.f, j = bricks.findIndex((b) => b.at > at); if (j < 0) return bricks; return [...bricks.slice(0, j), { ...bricks[j], geometry: { type: 'Polygon', coordinates: quad(bricks[j].from, p.xy, half) } }]; };
    let sent = 0, height = null, course = null, seen = 0;
    // Kierunek biegu z szerszego odcinka, żeby kamera nie szarpała na zakrętach.
    const heading = () => { const s = clamp(350 / ((km * 1000) / n || 50), 2, n / 4), a = place(Math.max(0, pos - s)).xy, b = place(Math.min(n - 1, pos + s)).xy; return Math.atan2(b[0] - a[0], b[1] - a[1]) / rad; };
    const floor = (c) => (ground ? map.queryTerrainElevation(c) ?? height ?? 0 : 0), turn = (from, to) => ((to - from + 540) % 360) - 180;
    // Wysokość kamery prowadzimy sami: płynnie w ruchu, a po zatrzymaniu trzyma się terenu.
    let glide = 0, since = 0, slow = 0;
    const settle = (to) => {
      const c0 = map.getCenter(), z0 = map.getZoom(), b0 = map.getBearing(), p0 = map.getPitch(), e0 = map.getCenterElevation(), start = performance.now(), id = ++glide, ms = calm.matches ? 1 : 2600;
      const step = (now) => {
        if (id !== glide || !panel.isConnected) return;
        const f = clamp((now - start) / ms, 0, 1), q = f * f * (3 - 2 * f), center = [lerp(c0.lng, to.center[0], q), lerp(c0.lat, to.center[1], q)];
        map.jumpTo({ center, zoom: lerp(z0, to.zoom, q), bearing: b0 + turn(b0, to.bearing) * q, pitch: lerp(p0, to.pitch, q), elevation: lerp(e0, floor(to.center), q) });
        if (f < 1) requestAnimationFrame(step); else map.setCenterClampedToGround(true);
      };
      map.setCenterClampedToGround(false); requestAnimationFrame(step);
    };
    const camera = (p) => {
      const z = home().zoom, now = performance.now(), dt = Math.min(200, now - seen), jump = !playing || now - seen > 400; seen = now; glide++;
      if (clock >= total) { height = course = null; bearing = -20; return settle({ center: [mid[1], mid[0]], bearing, pitch: 58, zoom: z + 0.1 }); }
      map.setCenterClampedToGround(!playing);
      const c = near ? [p.ll[1], p.ll[0]] : [lerp(mid[1], p.ll[1], 0.5), lerp(mid[0], p.ll[0], 0.5)];
      if (near) { const to = heading(); course = course == null || jump ? to : course + turn(course, to) * Math.min(1, dt / 900); bearing = course; }
      height = height == null || jump ? floor(c) : lerp(height, floor(c), Math.min(1, dt / 500));
      map.jumpTo({ center: c, bearing, pitch: near ? 66 : 62, zoom: near ? 15.9 : z + 0.35, elevation: height });
    };
    driver = {
      // Animacja rusza, gdy teren pod startem jest już wczytany, najpóźniej po 8 sekundach.
      hold() { if (!since) return false; if (performance.now() - since < 8000 && !(got && map.isSourceLoaded('teren'))) return true; since = 0; height = null; return false; },
      // Na słabszej karcie graficznej mapa rysuje się w niższej rozdzielczości, zamiast się zacinać.
      pace(dt) { if (!deep || slow < 0) return; slow = dt > 55 ? slow + 1 : Math.max(0, slow - 1); if (slow > 25) { slow = -1; map.setPixelRatio(Math.min(devicePixelRatio, 1) * 0.75); } },
      mode() {
        if (deep && ground === null) since = performance.now();
        terrain(deep); build(); height = course = null;
        for (const [id, on] of [['mur', deep], ['domy', deep], ['slad', !deep]]) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
        if (deep !== map.hasControl(compass)) map[deep ? 'addControl' : 'removeControl'](compass, 'top-right');
        if (!deep) map.jumpTo({ ...home(), bearing: 0, pitch: 0 });
        label(); sent = 0; this.draw();
      },
      draw() {
        const p = place(), done = clock >= total && !playing;
        runner.getElement().hidden = done && !deep; runner.setLngLat([p.ll[1], p.ll[0]]);
        map.setPaintProperty('linia', 'line-opacity', done && !deep ? 1 : deep ? 0.5 : 0.28); if (map.getLayer('obrys')) map.setPaintProperty('obrys', 'line-opacity', done && !deep ? 0.75 : 0);
        const now = performance.now();
        if (now - sent > (deep && near ? 80 : 40) || !playing) {
          sent = now;
          if (deep) map.getSource('mur').setData({ type: 'FeatureCollection', features: laid(p) });
          else map.getSource('slad').setData(done ? none : { type: 'FeatureCollection', features: [...steps.slice(0, p.i), { ...steps[p.i], geometry: { type: 'LineString', coordinates: [[lons[p.i], lats[p.i]], [p.ll[1], p.ll[0]]] } }] });
        }
        if (playing || deep) camera(p);
      },
    };
    for (const e of ['mousedown', 'touchstart', 'wheel']) map.on(e, () => { if (glide) { glide++; map.setCenterClampedToGround(true); } });
    map.on('dragstart', () => { if (playing) go(false, true); }); map.on('rotatestart', (e) => { if (e.originalEvent && playing) go(false, true); }); map.on('rotateend', (e) => { if (e.originalEvent) bearing = map.getBearing(); });
    map.on('resize', () => { if (!playing && !deep) map.jumpTo({ ...home(), bearing: 0, pitch: 0 }); });
    driver.mode();
  }

  // ---------- bez mapy: ten sam ślad na zwykłym płótnie ----------
  function onCanvas(host) {
    host.querySelector('.plain')?.remove();
    const cv = el('canvas', { class: 'plain' }), g = cv.getContext('2d'), paint = ['--mb', '--ma', '--me'].map(color), ink = color('--ink');
    host.append(cv); host.classList.add('drawn'); panel.classList.add('flat'); scale.textContent = boost > 1.2 && track.alt ? `W 3D wysokość jest powiększona ${Math.round(boost)}×. ${EVEN}` : EVEN;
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
