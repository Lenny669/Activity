import { KINDS, fmt, hm, mean, num } from './model.js';

const NS = 'http://www.w3.org/2000/svg';
export function el(tag, attrs = {}, ...kids) {
  const svg = ['svg', 'path', 'rect', 'circle', 'line', 'text', 'g'].includes(tag);
  const e = svg ? document.createElementNS(NS, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v);
  e.append(...kids.flat().filter((k) => k != null && k !== false));
  return e;
}

const tip = document.getElementById('tip');
export function hint(target, text) {
  const show = (e) => {
    tip.textContent = text; tip.hidden = false;
    const r = target.getBoundingClientRect(), x = e.clientX || r.x + r.width / 2, y = e.clientY || r.y;
    tip.style.left = `${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, x - tip.offsetWidth / 2))}px`;
    tip.style.top = `${Math.max(8, y - tip.offsetHeight - 14)}px`;
  };
  target.addEventListener('pointerenter', show);
  target.addEventListener('pointermove', show);
  target.addEventListener('focus', show);
  for (const ev of ['pointerleave', 'blur']) target.addEventListener(ev, () => { tip.hidden = true; });
}

export const table = (head, rows) => el('details', { class: 'data' }, el('summary', {}, 'Pokaż liczby'),
  el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, head.map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, rows.map((r) => el('tr', {}, r.map((c, i) => el(i ? 'td' : 'th', i ? {} : { scope: 'row' }, c))))))));

export const legend = (keys) => el('ul', { class: 'legend' }, keys.map((k) => el('li', {}, el('i', { style: `background:${KINDS[k].color}` }), KINDS[k].label)));

export function weekBars(ws, width) {
  const H = 240, L = 34, B = 26, keys = Object.keys(KINDS).filter((k) => ws.some((w) => w[k] > 0));
  const total = (w) => keys.reduce((s, k) => s + w[k], 0);
  const top = Math.max(2, Math.ceil(Math.max(...ws.map(total)) / 2) * 2), y = (v) => H - B - (v / top) * (H - B - 12);
  const step = (width - L) / ws.length, bw = Math.min(26, step * 0.56);
  const svg = el('svg', { viewBox: `0 0 ${width} ${H}`, width, height: H, role: 'group', 'aria-label': 'Godziny treningu w kolejnych tygodniach' });
  for (const v of [0, top / 2, top]) svg.append(el('line', { x1: L, x2: width, y1: y(v), y2: y(v), class: 'grid' }), el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, v ? `${num(v)} h` : '0'));
  ws.forEach((w, i) => {
    const x = L + step * (i + 0.5) - bw / 2, g = el('g', { tabindex: 0, class: 'hit' });
    g.append(el('rect', { x: L + step * i, y: 0, width: step, height: H - B, fill: 'transparent' }));
    let acc = 0;
    const live = keys.filter((k) => w[k] > 0);
    live.forEach((k, j) => {
      const y1 = y(acc + w[k]), h = y(acc) - y1 - (j ? 2 : 0), r = j === live.length - 1 ? Math.min(4, h / 2) : 0;
      if (h > 0) g.append(el('path', { fill: KINDS[k].color, d: `M${x} ${y1 + h}V${y1 + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y1 + h}z` }));
      acc += w[k];
    });
    const text = `${fmt(w.from, { day: 'numeric', month: 'short' })} – ${fmt(w.to, { day: 'numeric', month: 'short' })}: ${hm(total(w) * 60)}${live.length ? ` (${live.map((k) => `${KINDS[k].label.toLowerCase()} ${hm(w[k] * 60)}`).join(', ')})` : ''}`;
    g.setAttribute('aria-label', text); g.setAttribute('role', 'img'); hint(g, text);
    svg.append(g);
    if ((ws.length - 1 - i) % (width < 480 ? 4 : 2) === 0) svg.append(el('text', { x: x + bw / 2, y: H - 6, 'text-anchor': 'middle' }, fmt(w.to, { day: 'numeric', month: 'numeric' })));
  });
  return { svg, keys };
}

// Dni jako kropki, średnia z 7 dni jako linia.
export function trend(days, key, width, show, band) {
  const H = 104, R = 6, pts = days.map((d, i) => ({ d, i, v: d[key] })).filter((p) => p.v != null);
  if (pts.length < 2) return el('p', { class: 'empty' }, 'Brak danych z tego okresu.');
  const avg = days.map((_, i) => { const v = days.slice(Math.max(0, i - 6), i + 1).map((d) => d[key]).filter((x) => x != null); return v.length > 2 ? mean(v) : null; });
  const lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
  const x = (i) => R + (i / (days.length - 1)) * (width - 2 * R), y = (v) => H - 8 - ((v - lo) / (hi - lo || 1)) * (H - 16);
  const svg = el('svg', { viewBox: `0 0 ${width} ${H}`, width, height: H, role: 'img', 'aria-label': `Od ${show(lo)} do ${show(hi)} w ostatnich 12 tygodniach` });
  if (band) svg.append(el('rect', { x: 0, width, y: y(Math.min(hi, band[1])), height: Math.max(2, y(Math.max(lo, band[0])) - y(Math.min(hi, band[1]))), rx: 6, class: 'band' }));
  for (const p of pts) svg.append(el('circle', { cx: x(p.i), cy: y(p.v), r: 1.8, class: 'dot' }));
  let d = '', pen = false;
  avg.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; });
  svg.append(el('path', { d, class: 'line' }));
  const cur = el('g', { visibility: 'hidden' }, el('line', { y1: 0, y2: H, class: 'cross' }), el('circle', { r: 4.5, class: 'mark' }));
  svg.append(cur);
  const move = (e) => {
    const b = svg.getBoundingClientRect(), i = ((e.clientX - b.x) / b.width) * (days.length - 1);
    const p = pts.reduce((a, c) => (Math.abs(c.i - i) < Math.abs(a.i - i) ? c : a));
    cur.setAttribute('visibility', 'visible');
    cur.firstChild.setAttribute('x1', x(p.i)); cur.firstChild.setAttribute('x2', x(p.i));
    cur.lastChild.setAttribute('cx', x(p.i)); cur.lastChild.setAttribute('cy', y(p.v));
    tip.textContent = `${fmt(p.d.date, { day: 'numeric', month: 'long' })}: ${show(p.v)}`;
    tip.hidden = false;
    tip.style.left = `${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, b.x + x(p.i) - tip.offsetWidth / 2))}px`;
    tip.style.top = `${b.y - tip.offsetHeight - 6}px`;
  };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); });
  return svg;
}

export function spark(pts, from, to, width = 150) {
  const H = 38, vs = pts.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs);
  const x = (i) => 5 + ((i - from) / (to - from || 1)) * (width - 10), y = (v) => H - 6 - ((v - lo) / (hi - lo || 1)) * (H - 12);
  return el('svg', { viewBox: `0 0 ${width} ${H}`, width, height: H, 'aria-hidden': 'true' },
    el('path', { class: 'line', d: pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join('') }),
    el('circle', { cx: x(pts.at(-1).i), cy: y(vs.at(-1)), r: 4, class: 'mark' }));
}
