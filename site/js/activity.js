// Okno ze szczegółami jednego treningu.
import { bars, el, hideTip, icon, lines, paceTicks, route } from './charts.js';
import { flight } from './flight.js';
import { color, mapBox, sweep } from './map.js';
import { decodeRoute, fmt, hm, mean, num, plural } from './model.js';
import { $, GLYPH, NAME, S, cap, clean, clock, empty, note, says } from './ui.js';

const perKm = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`.replace(/:60$/, ':59');
const speed = (a, mps) => (!(mps > 0.3) ? 'postój' : a.kind === 'run' ? `${perKm(1000 / mps)} min/km` : `${num(mps * 3.6, 1)} km/h`);
const smooth = (v, n = 4) => v.map((_, i) => { const w = v.slice(Math.max(0, i - n), i + n + 1).filter((x) => x != null); return w.length ? mean(w) : null; });

// Średnie z wcześniejszych treningów o podobnym dystansie.
function similar(a) {
  if (!a.km || !['run', 'ride'].includes(a.kind)) return null;
  const all = S.data.days.flatMap((d) => d.acts), past = all.filter((b) => b.start < a.start && b.kind === a.kind && b.km && Math.abs(b.km / a.km - 1) < 0.25).slice(-12);
  if (past.length < 3) return null;
  const v = (b) => (b.km * 1000) / (b.min * 60), dv = a.kind === 'run' ? Math.round(1000 / mean(past.map(v)) - 1000 / v(a)) : null, dk = a.kind === 'ride' ? (v(a) - mean(past.map(v))) * 3.6 : null;
  const hr = past.map((b) => b.hr).filter(Boolean), dh = a.hr && hr.length > 2 ? Math.round(a.hr - mean(hr)) : null;
  const pace = dv != null ? (Math.abs(dv) < 3 ? 'tempo takie samo' : `tempo o ${Math.abs(dv)} s/km ${dv > 0 ? 'szybsze' : 'wolniejsze'}`) : Math.abs(dk) < 0.3 ? 'prędkość taka sama' : `prędkość o ${num(Math.abs(dk), 1)} km/h ${dk > 0 ? 'większa' : 'mniejsza'}`;
  return `Na tle ${past.length} podobnych ${a.kind === 'run' ? 'biegów' : 'jazd'}: ${pace}${dh == null ? '' : dh ? `, tętno o ${Math.abs(dh)} ${dh > 0 ? 'wyższe' : 'niższe'}` : ', tętno takie samo'}.`;
}

function body(a) {
  const t = a.track, pts = t?.line ? decodeRoute(t.line) : a.route ? decodeRoute(a.route) : null, secs = a.min * 60;
  const facts = clean([a.km && ['Dystans', `${num(a.km, 2)} km`], ['Czas', hm(a.min)], a.km && [a.kind === 'run' ? 'Średnie tempo' : 'Średnia prędkość', speed(a, (a.km * 1000) / secs)],
    a.hr && ['Średnie tętno', String(a.hr)], a.hr_max && ['Maks. tętno', String(a.hr_max)], a.elev && ['Podejścia', `${num(a.elev)} m`], a.kcal && ['Kalorie', num(a.kcal)], a.cadence && ['Kadencja', `${a.cadence}/min`],
    a.effect && ['Efekt aerobowy', `${num(a.effect, 1)} z 5`], a.sets && ['Serie', String(a.sets)], a.volume && ['Podniesione', `${num(a.volume)} kg`]].map((f) => f || null));
  let map = null, run = null;
  if (pts?.length > 1) {
    let gradient, tone, soft;
    if (t?.v && t.line && pts.length === t.v.length) {
      const v = smooth(t.v, 3).map((x) => x ?? 0), order = v.toSorted((x, y) => x - y), lo = order[Math.floor(v.length * 0.1)], hi = order[Math.floor(v.length * 0.9)], tones = ['--mb', '--ma', '--me'].map(color);
      soft = v; tone = v.map((x) => (x <= lo + (hi - lo) / 3 ? 0 : x <= lo + ((hi - lo) * 2) / 3 ? 1 : 2)); gradient = [];
      t.km.forEach((k, i) => { const at = k / t.km.at(-1); if (at <= 1 && !(gradient.length && at <= gradient.at(-2))) gradient.push(at, tones[tone[i]]); });
      if (gradient.length < 4) gradient = undefined;
    }
    if (gradient && t.t?.length === pts.length) {
      const read = (i) => clean([t.km && `${num(t.km[i], 2)} km`, speed(a, soft[i]), t.hr?.[i] && `${t.hr[i]} ud./min`, t.alt && `${num(t.alt[i])} m n.p.m.`].map((x) => x || null)).join(', ');
      run = flight({ pts, track: t, tones: tone, read, km: a.km ?? 0 });
    }
    map = mapBox([pts], a.route ? route(a.route) : null, { interactive: true, gradient, onMap: run?.onMap, onPlain: run?.onCanvas });
    run?.attach(map);
    map.colored = !!gradient;
  }
  const xs = t?.km?.at(-1) > 0 ? t.km : t?.t, at = (i) => (t.km ? `${num(t.km[i], 1)} km` : clock(t.t[i] / 60));
  const chart = (label, hue, values, text, opts) => el('section', { class: `chart ${hue}` }, el('h3', {}, label), lines([{ values }], (i) => `${at(i)}: ${text(values[i])}`, { xs, dot: false, onMove: (i) => map?.mark?.(i == null || !t.line ? null : pts[i]), ...opts }));
  const charts = t ? clean([t.v && chart(a.kind === 'run' ? 'Tempo' : 'Prędkość', 'ca', smooth(t.v), (v) => speed(a, v), { kind: a.kind === 'run' ? paceTicks() : (lo, hi) => [10, 15, 20, 25, 30, 35, 40, 50].filter((x) => x / 3.6 > lo && x / 3.6 < hi).slice(0, 5).filter((x, i, l) => l.length < 4 || i % 2 === 0).map((x) => [x / 3.6, String(x)]) }), t.hr && chart('Tętno', 'cc', t.hr, (v) => `${v} ud./min`), t.alt && chart('Wysokość', 'cd', t.alt, (v) => `${num(v)} m n.p.m.`)].map((x) => x || null)) : [];
  const zones = a.zones && a.zones.reduce((s, v) => s + v, 0), like = similar(a);
  return el('div', { class: `detail-body ${map ? '' : 'nomap'}` },
    el('div', { class: 'left' }, map, map?.colored && el('div', { class: 'legend tempo' }, [['cb', 'wolniej'], ['ca', 'średnio'], ['ce', 'szybciej']].map(([c, n]) => el('span', {}, el('i', { class: c }), n))), run?.panel,
      a.exercises?.length > 0 && el('ul', { class: 'exercises' }, a.exercises.map((e) => el('li', {}, el('b', {}, e.title), el('p', {}, e.sets.map(([kg, r]) => el('span', { class: 'chip' }, kg ? `${num(kg, kg % 1 ? 1 : 0)} kg × ${r}` : `${r} powt.`))))))),
    el('div', { class: 'right' }, el('dl', { class: 'facts' }, facts.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))), like && el('p', { class: 'like' }, like), charts,
      t?.splits?.length > 1 && el('section', { class: 'chart splits ca' }, el('h3', {}, a.kind === 'run' ? 'Kilometr po kilometrze' : 'Kilometry'), (() => {
        const v = t.splits.map(([km, s]) => (s ? (km * 1000) / s : 0)), lo = Math.min(...v.filter(Boolean)) * 0.75, best = Math.max(...v.filter((_, i) => t.splits[i][0] > 0.9));
        return bars(t.splits.map(([km, s, hr], i) => ({ v: Math.max(0.01, v[i] - lo), now: v[i] === best, label: t.splits.length > 14 && (i + 1) % 5 ? '' : String(i + 1), text: `${km < 0.9 ? `Ostatnie ${num(km * 1000)} m` : `Kilometr ${i + 1}`}: ${speed(a, v[i])}${hr ? `, tętno ${hr}` : ''}${v[i] === best ? ', najszybszy' : ''}` })), a.kind === 'run' ? paceTicks(lo) : () => []);
      })()),
      zones > 0 && el('section', { class: 'chart zones' }, el('h3', {}, 'Strefy tętna'), el('ul', {}, a.zones.map((m, i) => el('li', {}, el('span', {}, `Strefa ${i + 1}`), el('div', {}, el('i', { style: `width:${(m / Math.max(...a.zones)) * 100}%` })), el('b', {}, m ? hm(m) : '–'))))),
      !t && a.km && note('Wykresy i kilometry mają treningi zapisane w Stravie, około 60 najnowszych.')));
}

const box = $('detail');
let back;
export function openActivity(a) {
  hideTip();
  const all = S.data.days.flatMap((d) => d.acts), i = all.indexOf(a), first = !box.open;
  const go = (glyph, label, b) => { const e = el('button', { class: 'pill round', 'aria-label': label, disabled: !b }, icon(glyph)); e.onclick = () => { openActivity(b); box.querySelector(`[aria-label="${label}"]`).focus(); }; return e; };
  const close = el('button', { class: 'pill round white', 'aria-label': 'Zamknij' }, icon('x'));
  close.onclick = () => box.close();
  box.replaceChildren(el('header', {}, el('span', { class: 'glyph' }, icon(GLYPH[a.kind])), el('div', {}, el('h2', { id: 'detail-title' }, a.name),
    el('p', {}, `${cap(fmt(a.date, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${a.start.slice(11, 16)}. ${a.sources.map((s) => NAME[s]).join(' + ')}`)),
    el('div', { class: 'tools' }, go('chevron-left', 'Wcześniejszy trening', all[i - 1]), go('chevron-right', 'Późniejszy trening', all[i + 1]), close)));
  if (first) { back = document.activeElement; box.showModal(); }
  box.append(body(a)); box.scrollTop = 0; sweep();
}
box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
box.addEventListener('close', () => { hideTip(); box.replaceChildren(); sweep(); back?.focus?.({ preventScroll: true }); });

// Zamienia element listy w przycisk otwierający szczegóły.
export function opens(node, a) {
  node.classList.add('opens'); node.tabIndex = 0; node.setAttribute('role', 'button'); node.setAttribute('aria-label', `${a.name}, szczegóły`);
  node.addEventListener('click', () => openActivity(a));
  node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openActivity(a); } });
  return node;
}
