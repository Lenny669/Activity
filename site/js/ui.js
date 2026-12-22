// Wspólne klocki widoków i stan strony.
import { el, hoverTips, icon } from './charts.js';
import { fmt, mean, num, plural } from './model.js';

export const $ = (id) => document.getElementById(id);
// span: okres osobno dla każdego widoku, sel: ostatni dzień okresu (indeks w data.days)
export const S = { data: null, sel: 0, view: 'today', span: { today: 'day', health: 'month', workouts: 'month' }, metric: 'load', render() {} };
export const LENGTH = { day: 1, week: 7, month: 30 };

export const short = (iso) => fmt(iso, { day: 'numeric', month: 'short' });
export const full = (iso) => fmt(iso, { day: 'numeric', month: 'long' });
export const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const clean = (a) => a.filter((x) => x != null);
export const says = (a) => a.filter(Boolean);
export const latest = (key, i = S.data.days.length - 1) => { while (i >= 0 && S.data.days[i][key] == null) i--; return S.data.days[i]; };
export const avg = (days, key) => { const v = clean(days.map((d) => d[key])); return v.length ? mean(v) : null; };
export const sessions = (n) => plural(n, 'trening', 'treningi', 'treningów');
export const pace = (a) => { const s = Math.round((a.min / a.km) * 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min/km`; };
export const clock = (m) => { m = Math.round(m); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const GLYPH = { run: 'footprints', ride: 'bike', strength: 'dumbbell', other: 'activity' };
export const NAME = { garmin: 'Garmin', strava: 'Strava', hevy: 'Hevy' };

export const tile = (label, chip, cls, ...body) => el('section', { class: `tile glass ${cls ?? ''}`, 'data-bezel': 12, 'data-depth': 24 },
  el('header', {}, el('h2', {}, label), chip && el('span', { class: 'chip' }, chip)), ...body);
export const big = (v, unit) => el('p', { class: 'big' }, v, unit && el('small', {}, unit));
export const note = (t) => el('p', { class: 'note' }, t);
export const from = (t) => el('p', { class: 'from' }, el('i'), t);
export const empty = (t) => el('p', { class: 'empty' }, t);
export const when = (iso) => new Date(iso).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const synced = () => (S.data.demo ? 'Dane przykładowe' : `Pobrano ${when(S.data.generated_at)}`);
export const status = () => el('p', { class: 'sync' }, el('i'), synced());

// Przycisk, który zmienia stan i odświeża widok, a potem odzyskuje fokus.
export function act(key, attrs, kids, change) {
  const b = el('button', { 'data-k': key, ...attrs }, ...[kids].flat());
  b.addEventListener('click', () => { change(); S.render(); document.querySelector(`[data-k="${key}"]:enabled`)?.focus({ preventScroll: true }); });
  return b;
}
export const segments = (name, options, value, change) => el('div', { class: 'segments', role: 'group', 'aria-label': name },
  Object.entries(options).map(([k, label]) => act(`${name}-${k}`, { 'aria-pressed': String(k === value) }, label, () => change(k))));

// Podpowiedzi z aria-label dla wielu drobnych elementów naraz.
export const plain = hoverTips;

export function openDay(i) { S.sel = i; S.span.today = 'day'; S.view = 'today'; scrollTo(0, 0); S.render(); }

// Okres kończy się w wybranym dniu, więc zawsze jest pełny i da się go porównać z poprzednim.
export function period() {
  const D = S.data.days, span = S.span[S.view], n = LENGTH[span], a = Math.max(0, S.sel - n + 1), days = D.slice(a, S.sel + 1);
  const x = days[0].date, y = days.at(-1).date;
  return { span, n, days, before: D.slice(Math.max(0, a - n), a), acts: days.flatMap((d) => d.acts),
    title: n === 1 ? cap(fmt(y, { weekday: 'long', day: 'numeric', month: 'long' })) : `${x.slice(0, 7) === y.slice(0, 7) ? fmt(x, { day: 'numeric' }) : full(x)} – ${full(y)}`,
    prevName: span === 'week' ? 'poprzednie 7 dni' : 'poprzednie 30 dni' };
}
export function periodControls() {
  const end = S.data.days.length - 1, n = LENGTH[S.span[S.view]];
  const step = (glyph, label, d, off) => act(glyph, { class: 'pill round', 'aria-label': label, disabled: off }, icon(glyph), () => { S.sel = Math.max(0, Math.min(end, S.sel + d * n)); });
  return [segments('Okres', { day: 'Dzień', week: 'Tydzień', month: 'Miesiąc' }, S.span[S.view], (k) => { S.span[S.view] = k; }),
    step('chevron-left', 'Wcześniej', -1, S.sel - n < 0), step('chevron-right', 'Później', 1, S.sel === end),
    S.sel !== end && act('now', { class: 'pill white' }, 'Dziś', () => { S.sel = end; })];
}
// Słupki dzień po dniu, w tygodniu i w miesiącu.
export const dayLabel = (d, n) => (n > 10 ? (['01', '08', '15', '22'].includes(d.date.slice(8)) ? fmt(d.date, { day: 'numeric', month: 'numeric' }) : '') : fmt(d.date, { weekday: 'short' }).replace('.', '').replace('niedz', 'nd'));

export function head(eyebrow, strong, dim, meta, ...actions) {
  $('eyebrow').textContent = eyebrow;
  $('title').replaceChildren(...strong.flatMap((s, i) => [...(i ? [' ', el('br')] : []), s, dim[i] ? el('span', {}, ` ${dim[i].replace(/\b([wzio]) /g, '$1\u00a0')}`) : '']));
  $('meta').replaceChildren(...says(meta).map((m) => el('span', {}, m)));
  $('actions').replaceChildren(...says(actions.flat()));
}
export const kmOf = (acts, kind) => { const v = acts.filter((a) => a.kind === kind).reduce((s, a) => s + (a.km ?? 0), 0); return v ? `${num(v, 1)} km ${kind === 'run' ? 'biegu' : 'rowerem'}` : null; };
