import { el, hint, icon, ring } from '../charts.js';
import { fmt, hm, mean, num, plural, week } from '../model.js';
import { S, act, avg, clean, head, note, short, tile } from '../ui.js';

const sum = (days, f) => days.reduce((s, d) => s + f(d), 0);
const GOALS = {
  hours: { name: 'Trening', hue: 'ca', unit: 'w tygodniu', step: 30, min: 30, max: 1800, value: (w) => sum(w, (d) => d.load), show: hm, total: true },
  run: { name: 'Bieganie', hue: 'ca', unit: 'w tygodniu', step: 1, min: 1, max: 200, value: (w) => sum(w, (d) => sum(d.acts, (a) => (a.kind === 'run' ? a.km ?? 0 : 0))), show: (v) => `${num(v, v % 1 ? 1 : 0)}\u00a0km`, total: true },
  sleep: { name: 'Sen', hue: 'cb', unit: 'średnio na noc', step: 15, min: 240, max: 660, start: 480, value: (w) => avg(w, 'sleep') ?? 0, show: hm },
  steps: { name: 'Kroki', hue: 'ce', unit: 'średnio dziennie', step: 500, min: 1000, max: 40000, value: (w) => avg(w, 'steps') ?? 0, show: (v) => num(v) },
};
let saved = {};
try { saved = JSON.parse(localStorage.getItem('cele')) ?? {}; } catch { /* prywatne okno */ }
const store = () => { try { localStorage.setItem('cele', JSON.stringify(saved)); } catch { /* prywatne okno */ } };

export function goals() {
  const D = S.data.days, now = week(D, D.length - 1).filter(Boolean), left = 7 - now.length;
  const past = Array.from({ length: 8 }, (_, k) => week(D, Math.max(0, D.length - 1 - 7 * (8 - k))).filter(Boolean));
  // Na start cel to mediana z ostatnich 8 pełnych tygodni, zaokrąglona do kroku.
  const target = (k) => { const g = GOALS[k]; if (saved[k] >= g.min && saved[k] <= g.max) return saved[k]; const v = past.map(g.value).filter(Boolean).sort((a, b) => a - b), m = v[Math.floor(v.length / 2)] ?? g.start ?? g.min * 4; return Math.max(g.min, Math.min(g.max, Math.round(m / g.step) * g.step)); };
  const keys = Object.keys(GOALS), done = keys.filter((k) => GOALS[k].value(now) >= target(k)).length;
  head('Cele, ten tydzień', [`${done} z ${keys.length} celów.`], [left ? `${left === 1 ? 'Został' : left < 5 ? 'Zostały' : 'Zostało'} ${left} ${plural(left, 'dzień', 'dni', 'dni')}.` : 'Ostatni dzień tygodnia.'],
    [`od ${short(now[0].date)}`, 'cele zapisują się na tym urządzeniu']);
  const change = (k, d) => { const g = GOALS[k]; saved[k] = Math.max(g.min, Math.min(g.max, target(k) + d * g.step)); store(); };
  const missing = (k) => {
    const g = GOALS[k], v = g.value(now), t = target(k);
    if (v >= t) return g.total ? 'Cel osiągnięty.' : 'Na razie powyżej celu.';
    if (g.total) return `Brakuje ${g.show(t - v)}${left ? `, czyli ${g.show(k === 'run' ? Math.ceil(((t - v) / (left + 1)) * 10) / 10 : Math.ceil((t - v) / (left + 1)))} dziennie z dzisiaj włącznie` : ''}.`;
    return `Średnio brakuje ${g.show(t - v)}.`;
  };
  return [
    ...keys.map((k) => {
      const g = GOALS[k], v = g.value(now), t = target(k), big = k === 'sleep' ? `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}` : k === 'hours' ? num(v / 60, 1) : num(v, k === 'run' && v % 1 ? 1 : 0);
      return tile(g.name, v >= t ? 'zrobione' : `${Math.round((v / t) * 100)}%`, `goal ${g.hue}`, ring(v / t, big, k === 'hours' ? 'godzin' : k === 'run' ? 'km' : g.unit, `${g.name}: ${g.show(v)} z ${g.show(t)}`), note(missing(k)),
        el('div', { class: 'stepper' }, act(`${k}-`, { class: 'pill round', 'aria-label': `${g.name}: zmniejsz cel`, disabled: t <= g.min }, icon('minus'), () => change(k, -1)), el('p', {}, el('b', {}, g.show(t)), el('small', {}, g.unit)),
          act(`${k}+`, { class: 'pill round', 'aria-label': `${g.name}: zwiększ cel`, disabled: t >= g.max }, icon('plus'), () => change(k, 1))));
    }),
    tile('Ostatnie 8 tygodni', 'przy obecnych celach', 'full history', el('table', {}, el('thead', {}, el('tr', {}, el('td'), past.map((w) => el('th', { scope: 'col' }, fmt(w[0].date, { day: 'numeric', month: 'numeric' }))), el('th', { scope: 'col' }, 'teraz'))),
      el('tbody', {}, keys.map((k) => el('tr', { class: GOALS[k].hue }, el('th', { scope: 'row' }, GOALS[k].name), [...past, now].map((w) => { const v = GOALS[k].value(w), ok = v >= target(k); return el('td', {}, hint(el('i', { class: ok ? 'hit' : '', role: 'img', 'aria-label': ok ? 'cel osiągnięty' : 'cel nieosiągnięty', style: `--p:${Math.min(100, (v / target(k)) * 100)}%` }, ok && icon('check')), `Tydzień od ${short(w[0].date)}: ${GOALS[k].show(k === 'run' ? Math.round(v * 10) / 10 : v)}`)); })))))),
  ];
}
