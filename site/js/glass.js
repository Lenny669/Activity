// Załamanie światła na krawędzi szkła.
// Mapa przemieszczeń według https://github.com/archisvaze/liquid-glass (MIT, (c) 2026 Archis Vaze).
// Filtr SVG w backdrop-filter działa w przeglądarkach Chromium. Pozostałe dostają rozmyte szkło z CSS.
const REFRACTS = /\bChrome\//.test(navigator.userAgent) && !matchMedia('(prefers-reduced-transparency: reduce)').matches;
const defs = document.getElementById('filters');
let seq = 0, haze = 9;

// Rozmycie szkła w pikselach, wspólne dla wszystkich kafelków.
export function setHaze(px) {
  haze = px;
  for (const b of defs.querySelectorAll('feGaussianBlur')) b.setAttribute('stdDeviation', px);
}

function profile(thickness, bezel, ior, n = 96) {
  const h = (x) => Math.pow(1 - Math.pow(1 - x, 4), 0.25);
  const eta = 1 / ior;
  return Array.from({ length: n }, (_, i) => {
    const x = i / n, y = h(x), slope = (h(x + 1e-4) - y) / 1e-4, m = Math.hypot(slope, 1);
    const nx = -slope / m, ny = -1 / m, k = 1 - eta * eta * (1 - ny * ny);
    if (k < 0) return 0;
    const s = eta * ny + Math.sqrt(k);
    return (-s * nx * (y * bezel + thickness)) / (eta - s * ny);
  });
}

function map(w, h, r, bezel, prof, max) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  const inner = Math.max(r - bezel, 0) ** 2;
  for (let y = 0, i = 0; y < h; y++) {
    const dy = y < r ? y - r : y >= h - r ? y - h + r : 0;
    for (let x = 0; x < w; x++, i += 4) {
      d[i] = d[i + 1] = 128; d[i + 3] = 255;
      const dx = x < r ? x - r : x >= w - r ? x - w + r : 0, sq = dx * dx + dy * dy;
      if (sq < inner || sq > r * r || !sq) continue;
      const dist = Math.sqrt(sq), p = prof[Math.min(((r - dist) / bezel * prof.length) | 0, prof.length - 1)] / max;
      d[i] = 128 - (dx / dist) * p * 127;
      d[i + 1] = 128 - (dy / dist) * p * 127;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

function build(el, id) {
  const w = el.offsetWidth, h = el.offsetHeight;
  if (w < 8 || h < 8) return;
  const r = Math.floor(Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2));
  const bezel = Math.max(2, Math.min(+el.dataset.bezel || 26, r - 1));
  const prof = profile(+el.dataset.depth || 60, bezel, 1.5);
  const max = Math.max(...prof.map(Math.abs)) || 1;
  document.getElementById(id)?.remove();
  defs.insertAdjacentHTML('beforeend', `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse">
    <feGaussianBlur in="SourceGraphic" stdDeviation="${haze}" result="b"/>
    <feImage href="${map(w, h, r, bezel, prof, max)}" x="0" y="0" width="${w}" height="${h}" result="m"/>
    <feDisplacementMap in="b" in2="m" scale="${max}" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feColorMatrix in="d" type="saturate" values="1.35"/></filter>`);
  el.style.backdropFilter = `url(#${id})`;
}

export function glaze(root = document) {
  if (!REFRACTS) return;
  for (const el of root.querySelectorAll('.glass:not([data-glazed])')) {
    const id = `lg${++seq}`;
    el.dataset.glazed = id;
    let t;
    new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => build(el, id), 60); }).observe(el);
  }
}
