import { KINDS, decodeRoute } from './model.js';

const NS = 'http://www.w3.org/2000/svg';
const SVG = new Set(['svg', 'path', 'rect', 'circle', 'line', 'use']);
export function el(tag, attrs = {}, ...kids) {
  const e = SVG.has(tag) ? document.createElementNS(NS, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v);
  e.append(...kids.flat().filter((k) => k != null && k !== false));
  return e;
}
export const icon = (name) => el('svg', { class: 'icon', 'aria-hidden': 'true' }, el('use', { href: `#i-${name}` }));

const tip = document.getElementById('tip'); // popover, więc widać go też nad otwartym oknem treningu
function showTip(text, x, y) {
  if (tip.matches(':popover-open')) tip.hidePopover();
  tip.textContent = text; tip.showPopover();
  tip.style.left = `${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, x - tip.offsetWidth / 2))}px`;
  tip.style.top = `${Math.max(8, y - tip.offsetHeight - 10)}px`;
}
export const hideTip = () => { if (tip.matches(':popover-open')) tip.hidePopover(); };
export function hint(target, text) {
  const show = () => { const r = target.getBoundingClientRect(); showTip(text, r.x + r.width / 2, r.y); };
  target.tabIndex = 0;
  for (const ev of ['pointerenter', 'focus']) target.addEventListener(ev, show);
  for (const ev of ['pointerleave', 'blur']) target.addEventListener(ev, hideTip);
  return target;
}
export function hoverTips(root, selector) {
  const show = (e) => { const b = e.target.closest(selector); if (!b) return hideTip(); const r = b.getBoundingClientRect(); showTip(b.getAttribute('aria-label'), r.x + r.width / 2, r.y); };
  root.addEventListener('pointerover', show); root.addEventListener('focusin', show);
  root.addEventListener('pointerleave', hideTip); root.addEventListener('focusout', hideTip);
}
// ---------- skala z boku ----------
// Rodzaj skali: krok i podpis. Wartości na osi są zawsze okrągłe.
const DEC = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
const pl = (v, d = 0) => v.toLocaleString('pl-PL', { maximumFractionDigits: d });
export const SCALE = {
  num: { steps: DEC, show: (v) => (v >= 1000 ? `${pl(v / 1000, 1)}k` : pl(v, v < 5 ? 2 : 1)) },
  min: { steps: [5, 10, 15, 30, 60, 120, 180, 240, 300, 600, 900, 1200, 1800, 3000, 6000], show: (v) => (v % 60 && v < 60 ? `${v}′` : `${pl(v / 60, 1)} h`) },
  hours: { steps: DEC, show: (v) => `${pl(v, 1)} h` },
};
// Od dwóch do czterech podziałek w zakresie lo–hi. Zwraca pary [wartość, podpis].
function ticks(lo, hi, kind = 'num') {
  if (typeof kind === 'function') return kind(lo, hi);
  const { steps, show } = SCALE[kind], inside = (q) => { const out = []; for (let v = Math.ceil(lo / q - 1e-9) * q; v <= hi + 1e-9; v += q) out.push(v); return out; };
  const pick = steps.map(inside).find((t) => t.length <= 4) ?? [];
  return pick.map((v) => [v, show(v)]);
}
// Podziałki tempa: pełne pół minuty na kilometr, choć wykres rośnie z prędkością.
export const paceTicks = (offset = 0) => (lo, hi) => {
  const slow = 1000 / Math.max(0.6, lo + offset), fast = 1000 / (hi + offset);
  for (const q of [10, 15, 30, 60, 120, 300]) { const out = []; for (let s = Math.ceil(fast / q) * q; s <= slow; s += q) out.push([1000 / s - offset, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`]); if (out.length <= 3) return out; }
  return [];
};
const axis = (marks, y) => { // y: wartość na procent od góry
  const seen = marks.filter(([v]) => y(v) >= -1 && y(v) <= 101);
  return seen.length ? el('p', { class: 'axis', 'aria-hidden': 'true' }, seen.map(([v, t]) => el('b', { style: `top:${y(v)}%` }, t))) : null;
};
const room = (node, a) => { if (a) { node.style.setProperty('--ax', `${Math.max(...[...a.children].map((b) => b.textContent.length)) * 6 + 7}px`); node.classList.add('scaled'); node.prepend(a); } return node; };

// Podpowiedź, pionowa linia i kropka przy najbliższym punkcie, z myszy, palca i klawiatury.
// Po dotknięciu wartość zostaje na ekranie, dopóki nie dotkniesz innego miejsca.
function explore(plot, xs, text, onMove, ys) {
  const cross = el('i', { class: 'cross', hidden: '' }), spot = ys && el('b', { class: 'spot', hidden: '' });
  plot.append(cross); if (spot) plot.append(spot);
  let at = xs.length - 1;
  const show = () => {
    const r = plot.getBoundingClientRect();
    cross.hidden = false; cross.style.left = `${xs[at]}%`;
    if (spot) { spot.hidden = false; spot.style.left = `${xs[at]}%`; spot.style.top = `${ys[at]}%`; }
    showTip(text(at), r.x + (r.width * xs[at]) / 100, r.y);
    onMove?.(at);
  };
  const move = (e) => {
    const r = plot.getBoundingClientRect(), x = ((e.clientX - r.x) / r.width) * 100;
    at = xs.reduce((b, v, i) => (Math.abs(v - x) < Math.abs(xs[b] - x) ? i : b), 0);
    show();
  };
  const hide = () => { cross.hidden = true; if (spot) spot.hidden = true; hideTip(); onMove?.(null); };
  const away = (e) => { if (!plot.contains(e.target)) { hide(); document.removeEventListener('pointerdown', away); } };
  plot.tabIndex = 0;
  plot.addEventListener('pointermove', move); plot.addEventListener('pointerdown', move);
  plot.addEventListener('pointerleave', (e) => (e.pointerType === 'mouse' ? hide() : document.addEventListener('pointerdown', away))); plot.addEventListener('blur', hide);
  plot.addEventListener('focus', () => plot.matches(':focus-visible') && show());
  plot.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); at = Math.max(0, Math.min(xs.length - 1, at + d)); show(); }
  });
  return plot;
}

export function ring(part, big, small, label) {
  const r = 44, c = 2 * Math.PI * r, p = Math.max(0.005, Math.min(1, part));
  return el('div', { class: 'ring', role: 'img', 'aria-label': label },
    el('svg', { viewBox: '0 0 100 100' }, el('circle', { cx: 50, cy: 50, r, class: 'rail' }),
      el('circle', { cx: 50, cy: 50, r, class: 'arc', 'stroke-dasharray': `${p * c} ${c}`, style: `--c:${p * c}` })),
    el('div', {}, el('b', {}, big), small && el('small', {}, small)));
}

export function bars(items, kind) {
  const top = Math.max(...items.map((i) => i.v ?? 0), 0.01);
  return room(el('div', { class: 'bars' }, items.map((i) => hint(el('div', { 'aria-label': i.text, role: 'img', class: i.now && 'now' },
    el('span', {}, el('i', { class: i.v ? '' : 'none', style: i.v ? `height:${Math.max(4, (i.v / top) * 100)}%${i.color ? `;background:${i.color}` : ''}` : null })), el('small', {}, i.label)), i.text))), top > 0.01 && axis(ticks(top * 0.12, top, kind), (v) => 100 - (v / top) * 100));
}

export function stacked(ws, keys, text, label) {
  const top = Math.max(...ws.map((w) => keys.reduce((s, k) => s + w[k], 0)), 0.01);
  return room(el('div', { class: 'bars slim' }, ws.map((w, n) => hint(el('div', { role: 'img', 'aria-label': text(w) },
    el('span', {}, keys.some((k) => w[k] > 0) ? keys.toReversed().map((k) => w[k] > 0 && el('i', { style: `height:${(w[k] / top) * 100}%;background:${KINDS[k].color}` })) : el('i', { class: 'none' })),
    el('small', {}, label(w, n))), text(w)))), top > 0.01 && axis(ticks(top * 0.12, top, 'hours'), (v) => 100 - (v / top) * 100));
}

const curve = (pts) => pts.map(([x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const [px, py] = pts[i - 1], m = (px + x) / 2;
  return `C${m} ${py} ${m} ${y} ${x} ${y}`;
}).join('');

// lines: [{ values, cls }]; brak pomiaru przerywa linię
export function lines(series, text, { band, fill = true, dot = true, xs, onMove, kind, ends } = {}) {
  const n = series[0].values.length, all = series.flatMap((s) => s.values).filter((v) => v != null);
  if (all.length < 2) return el('p', { class: 'empty' }, 'Brak danych z tego okresu.');
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo || 1) * 0.12; lo -= pad; hi += pad;
  const x = (i) => (xs ? (xs[i] / xs.at(-1)) * 100 : (i / (n - 1)) * 100), y = (v) => 100 - ((v - lo) / (hi - lo)) * 100;
  const svg = el('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  if (band) {
    const a = y(Math.min(hi, band[1])), b = y(Math.max(lo, band[0]));
    if (b > a) svg.append(el('rect', { x: 0, width: 100, y: a, height: b - a, class: 'band' }));
  }
  series.forEach(({ values, cls = '' }, k) => {
    const runs = [[]];
    values.forEach((v, i) => (v == null ? runs.at(-1).length && runs.push([]) : runs.at(-1).push([x(i), y(v)])));
    for (const r of runs.filter((q) => q.length > 1)) {
      if (fill && !k) svg.append(el('path', { d: `${curve(r)}L${r.at(-1)[0]} 100L${r[0][0]} 100Z`, class: `area ${cls}` }));
      svg.append(el('path', { d: curve(r), class: `line ${cls}` }));
    }
  });
  const plot = el('div', { class: 'plot', role: 'img', 'aria-label': text(n - 1) }, svg);
  const v = series[0].values.at(-1);
  if (dot && v != null) plot.append(el('b', { class: `end ${series[0].cls ?? ''}`, style: `top:${y(v)}%` }));
  const ok = series[0].values.map((q, i) => (q == null ? -1 : i)).filter((i) => i >= 0);
  if (ends) plot.append(el('p', { class: 'ends-x', 'aria-hidden': 'true' }, ends.map((t) => el('span', {}, t))));
  room(plot, axis(ticks(lo, hi, kind), y));
  return explore(plot, ok.map(x), (i) => text(ok[i]), onMove && ((i) => onMove(i == null ? null : ok[i])), ok.map((i) => y(series[0].values[i])));
}

export function bubbles(items, text, ends) { // items: [{ v, cls }]
  const pts = items.map((p, i) => ({ ...p, i })).filter((p) => p.v != null);
  if (pts.length < 2) return el('p', { class: 'empty' }, 'Brak danych z tego okresu.');
  const lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v)), x = (i) => 3 + (i / (items.length - 1)) * 94, y = (v) => 92 - ((v - lo) / (hi - lo || 1)) * 84;
  const plot = el('div', { class: 'plot bubbles', role: 'img', 'aria-label': text(pts.at(-1).i) }, pts.map((p) => el('b', { class: p.cls, style: `left:${x(p.i)}%;top:${y(p.v)}%` })));
  if (ends) plot.append(el('p', { class: 'ends-x', 'aria-hidden': 'true' }, ends.map((t) => el('span', {}, t))));
  room(plot, axis(ticks(lo, hi), y));
  return explore(plot, pts.map((p) => x(p.i)), (k) => text(pts[k].i));
}

export function donut(parts) { // parts: [{ v, color }]
  const total = parts.reduce((s, p) => s + p.v, 0), r = 40, c = 2 * Math.PI * r;
  let at = 0;
  return el('svg', { viewBox: '0 0 100 100', class: 'donut', 'aria-hidden': 'true' }, parts.map((p) => {
    const len = (p.v / total) * c, gap = parts.length > 1 ? 1.6 : 0;
    const e = el('circle', { cx: 50, cy: 50, r, style: `stroke:${p.color}`, 'stroke-dasharray': `${Math.max(0.5, len - gap)} ${c}`, 'stroke-dashoffset': -at });
    at += len;
    return e;
  }));
}

export function route(code) {
  const pts = decodeRoute(code);
  if (pts.length < 2) return null;
  const k = Math.cos((pts[0][0] * Math.PI) / 180), xs = pts.map((p) => p[1] * k), ys = pts.map((p) => -p[0]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, s = Math.max(w / 164, h / 84) || 1;
  const q = xs.map((x, i) => [(100 + (x - x0 - w / 2) / s).toFixed(1), (50 + (ys[i] - y0 - h / 2) / s).toFixed(1)]);
  return el('svg', { viewBox: '0 0 200 100', class: 'route', role: 'img', 'aria-label': 'Kształt trasy' },
    el('path', { d: `M${q.map((p) => p.join(' ')).join('L')}` }), el('circle', { cx: q[0][0], cy: q[0][1], r: 3 }));
}
