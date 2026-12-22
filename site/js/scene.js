// Krajobraz z treningów: pierwszy grzbiet to ostatnie tygodnie, dalsze grzbiety to wcześniejsze miesiące.
import { KINDS, fmt } from './model.js';

const canvas = document.getElementById('scene'), ctx = canvas.getContext('2d');
let W = 0, H = 0, days = [], span = 84, ridge = [], before = [], far = [], peak = 1;
export const state = { lens: null, r: 66 };

function smooth(src, sigma) {
  const k = Math.ceil(sigma * 3);
  return src.map((_, i) => {
    let s = 0;
    for (let j = -k; j <= k; j++) s += (src[i + j] ?? 0) * Math.exp(-(j * j) / (2 * sigma * sigma));
    return s;
  });
}

export function setDays(d) { days = d; layout(); }

export function layout() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = canvas.clientWidth; H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  span = W < 700 ? 42 : 84;
  state.r = W < 700 ? 52 : 66;
  const load = days.map((d) => d.load), n = load.length;
  const near = smooth(load, 1.25);
  ridge = near.slice(n - span);
  before = near.slice(0, n - span);
  peak = Math.max(...ridge, 1);
  const soft = smooth(load, 2.4);
  far = [3, 2, 1].map((k) => soft.slice(Math.max(0, n - span * (k + 1)), Math.max(1, n - span * k)));
  draw();
}

const padX = () => Math.max(state.r + 8, W * 0.06);
const base = () => H * (W < 700 ? 0.55 : 0.565);
// Najniższe miejsce soczewki, żeby nie wchodziła na panel ze szczegółami.
export const floor = () => H * 0.615 - state.r - 12;
export const first = () => days.length - span;
export const xOf = (i) => padX() + ((i - first()) / (span - 1)) * (W - 2 * padX());
export const indexAt = (x) => Math.max(first(), Math.min(days.length - 1, Math.round(first() + ((x - padX()) / (W - 2 * padX())) * (span - 1))));
const amp = () => H * (W < 700 ? 0.17 : 0.21);

// Gładka krzywa przechodząca dokładnie przez każdy dzień.
function heightAt(f) {
  const i = Math.floor(f), t = f - i, p = (k) => (k < 0 ? before.at(k) : k < span ? ridge[k] : ridge[span - 1] * Math.pow(0.86, k - span + 1)) ?? 0;
  const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
  return Math.max(0, b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))));
}
const yAt = (x) => base() - (heightAt(((x - padX()) / (W - 2 * padX())) * (span - 1)) / peak) * amp();
export const yOf = (i) => yAt(xOf(i));

function front() {
  const line = (dy, k) => {
    ctx.beginPath();
    for (let x = -4; x <= W + 4; x += 2) {
      const y = base() - (base() - yAt(x)) * k + dy;
      x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
  };
  line(0, 1);
  ctx.lineTo(W + 4, H); ctx.lineTo(-4, H); ctx.closePath();
  const g = ctx.createLinearGradient(0, base() - amp(), 0, H);
  g.addColorStop(0, '#1c3547'); g.addColorStop(0.5, '#122532'); g.addColorStop(1, '#0c1a25');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 1;
  for (let j = 1; j < 16; j++) { // poziomice
    line(j * H * 0.027, Math.pow(0.84, j));
    ctx.strokeStyle = `rgba(172,205,222,${0.2 - j * 0.009})`;
    ctx.stroke();
  }
  line(0, 1);
  ctx.strokeStyle = 'rgba(255,214,184,.75)'; ctx.lineWidth = 1.5; ctx.stroke();
  for (let i = first(); i < days.length; i++) {
    if (i < 0) continue;
    days[i].acts.forEach((a, k) => {
      ctx.beginPath();
      ctx.arc(xOf(i), yOf(i) - 9 - k * 10, 3.6, 0, 7);
      ctx.fillStyle = KINDS[a.kind].color; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#10202e'; ctx.stroke();
    });
  }
}

function months() {
  ctx.font = '500 13px "Mona Sans", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(214,228,238,.82)'; ctx.textAlign = 'center';
  let last = -99;
  for (let i = Math.max(0, first()); i < days.length; i++) {
    if (!days[i].date.endsWith('-01') || xOf(i) - last < 60) continue;
    last = xOf(i);
    ctx.fillText(fmt(days[i].date, { month: 'long' }), last, base() + 24);
  }
}

export function draw() {
  if (!W) return;
  ctx.clearRect(0, 0, W, H);
  const sky = ctx.createLinearGradient(0, 0, 0, base());
  sky.addColorStop(0, '#132c46'); sky.addColorStop(0.45, '#31597a'); sky.addColorStop(0.78, '#8d8791'); sky.addColorStop(1, '#e0a27a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ['#7f8c9b', '#577087', '#37546b'].forEach((c, k) => {
    const v = far[k];
    if (!v?.length) return;
    const top = Math.max(...v, 1);
    ctx.beginPath(); ctx.moveTo(0, H);
    v.forEach((h, i) => ctx.lineTo((i / Math.max(1, v.length - 1)) * W, base() - amp() * (0.72 - k * 0.2) - (h / top) * amp() * 0.42));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = c; ctx.fill();
  });
  if (!days.length) { // ekran hasła: sam zarys gór, bez danych
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) ctx.lineTo(x, base() - amp() * (0.32 + 0.2 * Math.sin(x / 97) + 0.11 * Math.sin(x / 41 + 2)));
    ctx.lineTo(W, H); ctx.fillStyle = '#122532'; ctx.fill();
    return;
  }
  front();
  if (document.body.dataset.view !== 'day' || !state.lens) return;
  months();
  // Powiększenie pod soczewką rysujemy ostro, zamiast skalować piksele.
  const { x, y } = state.lens;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, state.r - 1, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.scale(1.9, 1.9); ctx.translate(-x, -y);
  ctx.fillStyle = sky; ctx.fillRect(x - 99, y - 99, 198, 198);
  front();
  ctx.restore();
}
