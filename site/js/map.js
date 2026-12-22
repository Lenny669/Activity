// Prawdziwa mapa pod trasą: MapLibre GL (BSD) i kafelki OpenFreeMap z danymi OpenStreetMap.
// Trasa zostaje w przeglądarce. Dostawca widzi tylko, o jaki fragment mapy prosi przeglądarka.
import { el } from './charts.js';
import { THEMES, options } from './themes.js';

const HOST = 'https://tiles.openfreemap.org/styles/', live = new Set();
// [na małym kafelku, w oknie treningu]
const WHY = {
  gl: ['Przeglądarka blokuje mapę. Kliknij, żeby zobaczyć dlaczego.', 'Mapa potrzebuje akceleracji grafiki (WebGL), a w tej przeglądarce jest wyłączona. W Chrome i Edge włączysz ją tak: Ustawienia, System, „Użyj akceleracji graficznej”, potem uruchom przeglądarkę ponownie.'],
  net: ['Mapa się nie wczytała.', 'Nie udało się połączyć z tiles.openfreemap.org. Najczęściej blokuje to dodatek do blokowania reklam, VPN albo sieć.'],
};
let ready;
function library() {
  ready ??= new Promise((ok, fail) => {
    document.head.append(el('link', { rel: 'stylesheet', href: 'vendor/maplibre/maplibre-gl.css' }));
    const s = el('script', { src: 'vendor/maplibre/maplibre-gl-csp.js' });
    s.onload = () => { globalThis.maplibregl.setWorkerUrl('vendor/maplibre/maplibre-gl-csp-worker.js'); ok(globalThis.maplibregl); };
    s.onerror = () => { ready = null; fail(new Error('mapa')); };
    document.head.append(s);
  });
  return ready;
}
// Kolor z motywu jako rgb, bo MapLibre nie zna zmiennych CSS.
export function color(name) {
  const probe = el('i', { style: `color:var(${name})`, hidden: '' });
  document.body.append(probe);
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  c.fillStyle = getComputedStyle(probe).color; c.fillRect(0, 0, 1, 1); probe.remove();
  return `rgb(${[...c.getImageData(0, 0, 1, 1).data].slice(0, 3).join(',')})`;
}

// Ciemne mapy biorą kolory z motywu, żeby nie były czarną dziurą w kafelku.
function tone(map) {
  const t = THEMES[options.theme];
  if (t.light) return;
  const [a, b] = t.tint.map((x) => x.split(' ').map(Number)), mix = (w, white = 0) => `rgb(${a.map((v, i) => Math.round((v * w + b[i] * (1 - w)) * (1 - white) + 255 * white)).join(',')})`;
  for (const l of map.getStyle().layers) {
    const set = (k, v) => map.setPaintProperty(l.id, k, v), from = l['source-layer'] ?? '';
    if (l.type === 'background') set('background-color', mix(0.45));
    else if (l.type === 'fill' && !l.paint?.['fill-pattern']) { set('fill-color', from === 'water' ? mix(0, 0.02) : from === 'building' ? mix(0.6, 0.1) : mix(1, 0.05)); if (from !== 'water') set('fill-opacity', 0.6); }
    else if (l.type === 'line') set('line-color', from.startsWith('water') ? mix(0, 0.02) : from === 'boundary' ? mix(0.5, 0.2) : mix(0.6, /motorway|major|primary|trunk/.test(l.id) ? 0.34 : 0.22));
    else if (l.type === 'symbol' && l.layout?.['text-field']) { set('text-color', mix(0.5, 0.78)); set('text-halo-color', mix(0.2)); set('text-halo-width', 1.2); }
  }
}
// Podpis wymagany przez dostawcę mapy, w jednej linijce zamiast białej ramki.
function credit() {
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text), p = el('p', { class: 'credit' }, link('https://openfreemap.org', 'OpenFreeMap'), ' © ', link('https://www.openmaptiles.org/', 'OpenMapTiles'), ' © ', link('https://www.openstreetmap.org/copyright', 'OpenStreetMap'));
  p.onclick = p.onkeydown = (e) => e.stopPropagation();
  return p;
}

export function sweep() { for (const m of live) if (!m.getContainer().isConnected) { m.remove(); live.delete(m); } }

// lines: [[ [szer, dł], ... ], ...]. fallback: rysunek trasy, który zostaje, gdy mapy nie da się wczytać.
export function mapBox(lines, fallback, { interactive = false, gradient, label = 'Mapa trasy', onMap, onPlain } = {}) {
  const box = el('div', { class: 'map', role: 'group', 'aria-label': label }, fallback);
  let dot;
  box.mark = (p) => { if (dot) { dot.getElement().hidden = !p; if (p) dot.setLngLat([p[1], p[0]]); } };
  if (!options.map) { onPlain?.(box); return box; }
  // Gdy mapy nie da się pokazać, zostaje rysunek trasy i jedno zdanie, dlaczego.
  const fail = (why) => {
    box.classList.remove('ready'); box.querySelectorAll('.canvas, .credit, .map-note').forEach((e) => e.remove());
    const again = el('button', { class: 'pill' }, 'Spróbuj ponownie');
    again.onclick = (e) => { e.stopPropagation(); tries = 0; box.querySelector('.map-note').remove(); box.querySelector('.plain')?.remove(); box.classList.remove('drawn'); begin(); };
    again.onkeydown = (e) => e.stopPropagation();
    onPlain?.(box);
    box.append(el('div', { class: 'map-note' }, el('p', {}, WHY[why][interactive ? 1 : 0]), interactive && again));
  };
  let tries = 0;
  const begin = async () => {
    let map, gl;
    try { gl = await library(); } catch { return fail('net'); }
    if (!box.isConnected) return;
    const pts = lines.flat(), xs = pts.map((p) => p[1]), ys = pts.map((p) => p[0]), holder = el('div', { class: 'canvas' });
    box.append(holder);
    const quit = (why) => {
      clearTimeout(late);
      if (map && !live.has(map)) return; // okno już zamknięte
      if (map) { live.delete(map); map.remove(); }
      holder.remove(); dot = null;
      if (why === 'net' && ++tries < 3) setTimeout(() => box.isConnected && begin(), tries * 1500); else fail(why);
    };
    const late = setTimeout(() => quit('net'), 20000);
    try {
      map = new gl.Map({ container: holder, style: HOST + THEMES[options.theme].map, interactive, attributionControl: false, maxPitch: 78, cooperativeGestures: false,
        bounds: [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], fitBoundsOptions: { padding: { top: interactive ? 44 : 20, left: interactive ? 44 : 22, right: interactive ? 52 : 22, bottom: interactive ? 48 : 34 }, maxZoom: 16 } });
    } catch { return quit('gl'); }
    live.add(map);
    let missing = 0;
    // Pojedynczy nieudany kafelek nie wyłącza mapy. Bez stylu i spisu kafelków nie ma jednak czego rysować.
    map.on('error', (e) => {
      const url = e.error?.url ?? e.error?.message ?? '';
      if (/\/(styles\/\w+|planet)\/?$/.test(url.trim())) quit('net'); else if (/\.pbf/.test(url) && /planet/.test(url) && ++missing === 4) quit('net');
    });
    map.on('style.load', () => {
      clearTimeout(late);
      try { tone(map); } catch { /* mapa zostaje w kolorach dostawcy */ }
      box.append(credit());
      const ink = color('--ma'), many = lines.length > 1;
      map.addSource('trasa', { type: 'geojson', lineMetrics: true, data: { type: 'FeatureCollection', features: lines.map((l) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l.map((p) => [p[1], p[0]]) } })) } });
      const layer = (id, paint) => map.addLayer({ id, type: 'line', source: 'trasa', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint });
      if (!many) layer('obrys', { 'line-color': THEMES[options.theme].light ? '#fff' : '#0b1622', 'line-width': 8, 'line-opacity': 0.75 });
      layer('linia', { 'line-width': many ? 2.5 : 4.5, 'line-opacity': many ? 0.7 : 1, ...(gradient ? { 'line-gradient': ['interpolate', ['linear'], ['line-progress'], ...gradient] } : { 'line-color': ink }) });
      if (!many) {
        const pin = (cls, p) => new gl.Marker({ element: el('i', { class: `pin ${cls}` }) }).setLngLat([p[1], p[0]]).addTo(map);
        pin('end-pin', lines[0].at(-1)); pin('start-pin', lines[0][0]);
        if (interactive) { dot = pin('dot-pin', lines[0][0]); dot.getElement().hidden = true; }
      }
      if (interactive) map.addControl(new gl.NavigationControl({ showCompass: false }), 'top-right');
      onMap?.(map, gl);
      box.classList.add('ready');
    });
  };
  // Mapa wczytuje się dopiero, gdy ją widać.
  const watch = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { watch.disconnect(); begin(); } }, { rootMargin: '200px' });
  watch.observe(box);
  return box;
}
