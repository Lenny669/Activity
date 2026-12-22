import { bars, el, hideTip, icon } from '../charts.js';
import { KINDS, fmt, hm, mean, num, readiness } from '../model.js';
import { S, big, cap, clean, full, head, note, openDay, plain, segments, sessions, tile, empty } from '../ui.js';

const METRICS = {
  load: { name: 'Trening', kind: 'min', hue: 'ca', get: (d) => d.load || null, show: hm, none: 'bez treningu', month: 'godziny razem' },
  score: { name: 'Gotowość', hue: 'ca', get: (d) => (d.score ??= readiness(S.data.days, d.i)), show: (v) => num(v), none: 'brak pomiaru', month: 'średnio' },
  sleep: { name: 'Sen', kind: 'min', hue: 'cb', get: (d) => d.sleep, show: hm, none: 'brak pomiaru', month: 'średnio' },
  steps: { name: 'Kroki', hue: 'ce', get: (d) => d.steps, show: (v) => num(v), none: 'brak pomiaru', month: 'średnio' },
};

export function calendar() {
  const D = S.data.days, M = METRICS[S.metric], values = D.map(M.get), sorted = clean(values).sort((a, b) => a - b);
  const rank = (v) => (sorted.length < 2 ? 1 : sorted.findIndex((x) => x >= v) / (sorted.length - 1));
  const months = Object.entries(Object.groupBy(D, (d) => d.date.slice(0, 7))).slice(-12), active = D.filter((d) => d.acts.length).length;
  let streak = 0; // tygodnie z rzędu z choć jednym treningiem, licząc od dziś wstecz
  for (let e = D.length; e >= 7 && D.slice(e - 7, e).some((d) => d.acts.length); e -= 7) streak++;
  head('Kalendarz, ostatnie 12 miesięcy', [`${num(active)} dni z treningiem.`], ['Kliknij dzień, żeby go otworzyć.'], [streak > 1 && `${streak} tygodni z rzędu bez pełnej przerwy`, `${D.flatMap((d) => d.acts).length} ${sessions(D.flatMap((d) => d.acts).length)}`],
    segments('Pokaż', Object.fromEntries(Object.entries(METRICS).map(([k, m]) => [k, m.name])), S.metric, (k) => { S.metric = k; }));

  const year = el('div', { class: 'year' }, months.map(([m, days]) => {
    const pad = (new Date(`${days[0].date}T12:00:00`).getDay() + 6) % 7;
    return el('section', {}, el('h3', {}, cap(fmt(days[0].date, { month: 'long' }))), el('div', { class: 'days' }, Array.from({ length: pad }, () => el('i')), days.map((d) => {
      const v = values[d.i], text = `${cap(fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' }))}: ${v == null ? M.none : M.show(v)}`;
      const b = el('button', { 'aria-label': text, 'data-i': d.i, tabindex: d.i === D.length - 1 ? 0 : -1, class: d.i === D.length - 1 && 'today', style: v == null ? null : `--o:${Math.round(22 + 78 * rank(v))}%${S.metric === 'load' ? `;--s:${KINDS[d.acts.toSorted((x, y) => y.min - x.min)[0].kind].color}` : ''}` });
      return b;
    })));
  }));
  plain(year, '[data-i]');
  year.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { hideTip(); openDay(+b.dataset.i); } });
  year.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], b = e.target.closest('[data-i]');
    const next = step && b && year.querySelector(`[data-i="${+b.dataset.i + step}"]`);
    if (next) { e.preventDefault(); b.tabIndex = -1; next.tabIndex = 0; next.focus(); }
  });

  const kinds = Object.keys(KINDS).filter((k) => D.some((d) => d.acts.some((a) => a.kind === k)));
  const byDay = [1, 2, 3, 4, 5, 6, 0].map((w) => { const v = D.filter((d) => new Date(`${d.date}T12:00:00`).getDay() === w).map((d) => values[d.i] ?? (S.metric === 'load' ? 0 : null)).filter((x) => x != null); return v.length ? mean(v) : null; });
  const NAMES = ['poniedziałki', 'wtorki', 'środy', 'czwartki', 'piątki', 'soboty', 'niedziele'], best = byDay.indexOf(Math.max(...byDay.map((v) => v ?? -1)));
  const byMonth = months.map(([m, days]) => { const v = clean(days.map((d) => values[d.i])); return { m, day: days[0].date, v: !v.length ? null : S.metric === 'load' ? v.reduce((a, b) => a + b, 0) : mean(v) }; });
  const top = D[values.indexOf(sorted.at(-1))];
  return [
    tile(M.name, S.metric === 'load' ? null : 'ciemniejszy: mniej, jaśniejszy: więcej', `full ${M.hue}`, year, S.metric === 'load' && el('div', { class: 'legend' }, kinds.map((k) => el('span', {}, el('i', { style: `background:${KINDS[k].color}` }), KINDS[k].label)), el('span', {}, 'Im mocniejszy kolor, tym dłuższy trening.'))),
    tile('Dni tygodnia', 'średnio', M.hue, sorted.length ? note(`Najwięcej mają ${NAMES[best]}.`) : null, bars(byDay.map((v, i) => ({ v, now: i === best, label: 'PWŚCPSN'[i], text: `${cap(NAMES[i])}: ${v == null ? 'brak danych' : M.show(v)}` })), M.kind)),
    tile('Miesiąc po miesiącu', M.month, `two ${M.hue}`, bars(byMonth.map((x) => ({ v: x.v, label: fmt(x.day, { month: 'short' }), text: `${cap(fmt(x.day, { month: 'long' }))}: ${x.v == null ? M.none : M.show(x.v)}` })), M.kind)),
    top && sorted.length ? tile('Najlepszy dzień', null, `low ${M.hue}`, big(M.show(sorted.at(-1))), note(full(top.date)), (() => { const b = el('button', { class: 'pill' }, 'Otwórz ten dzień'); b.onclick = () => openDay(top.i); return b; })()) : tile('Najlepszy dzień', null, '', empty('Pojawi się z pierwszymi danymi.')),
  ].filter(Boolean);
}
