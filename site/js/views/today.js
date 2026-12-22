import { bars, el, icon, lines, ring, route } from '../charts.js';
import { KINDS, decodeRoute, fmt, hm, level, mean, norm, num, readiness, rolling, week } from '../model.js';
import { opens } from '../activity.js';
import { mapBox } from '../map.js';
import { GLYPH, S, avg, big, cap, clean, dayLabel, empty, from, head, kmOf, latest, note, pace, period, periodControls, says, sessions, short, tile } from '../ui.js';

// ---------- dziś ----------
function day() {
  const D = S.data.days, sel = S.sel, d = D[sel], score = readiness(D, sel), known = norm(D, sel, 'sleep') || norm(D, sel, 'hrv');
  const ago = (() => { for (let i = sel; i >= 0; i--) if (D[i].acts.length) return sel - i; })();
  const band = d.hrv_low ? [d.hrv_low, d.hrv_high] : (() => { const n = norm(D, sel, 'hrv'); return n && [n.lo, n.hi]; })();
  head(cap(fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })),
    score == null ? [known ? 'Brak pomiarów' : 'Za mało danych,'] : ['Regeneracja', `Gotowość ${score}.`],
    [score == null ? (known ? 'z tej nocy.' : 'żeby ocenić ten dzień.') : `${level(score, 40, 60)}.`],
    [d.hrv && `HRV ${num(d.hrv)} ms${band ? `, ${level(d.hrv, ...band)}` : ''}`, d.sleep && `${hm(d.sleep)} snu`,
      ago === 0 ? `${d.acts.length} ${sessions(d.acts.length)} tego dnia` : ago && `ostatni trening ${ago === 1 ? 'dzień' : `${ago} dni`} wcześniej`],
    periodControls());

  const row = (label, key, show) => {
    if (d[key] == null) return null;
    const n = norm(D, sel, key), diff = n && Math.round(d[key] - n.mid);
    return el('li', {}, el('span', {}, label), el('b', {}, show(d[key]), n && el('small', {}, diff ? ` ${diff > 0 ? '↑' : '↓'} ${show(Math.abs(diff)).replace(/\u00a0ms$/, '')}` : ' =')));
  };
  const vitals = clean([row('HRV', 'hrv', (v) => `${num(v)}\u00a0ms`), row('Tętno spoczynkowe', 'rhr', num), row('Sen', 'sleep', hm), row('Body Battery', 'bb_high', num), row('Stres', 'stress', num)]);
  const wk = week(D, sel), wl = wk.map((x) => x?.load ?? 0), sum = wl.reduce((a, b) => a + b, 0), wa = wk.flatMap((x) => x?.acts ?? []);
  const past = D.slice(0, sel + 1).flatMap((x) => x.acts), run = past.findLast((a) => a.route) ?? past.findLast((a) => a.km) ?? past.at(-1);
  const D14 = D.slice(0, sel + 1), short7 = rolling(D14.slice(-70), 'load', 7).slice(-28), long = rolling(D14.slice(-70), 'load', 28).slice(-28), d28 = D14.slice(-28);
  const steps = d.steps ?? null, sn = clean(D.slice(Math.max(0, sel - 7), sel).map((x) => x.steps));
  const vo = latest('vo2max', sel), voDays = D14.filter((x) => x.vo2max != null).slice(-24), voLine = voDays.map((x) => x.vo2max);
  const recent = past.slice(-4).reverse();

  return [
    tile('Gotowość', score == null ? null : level(score, 40, 60), 'tall ca',
      score == null ? empty(known ? 'Gotowość pojawi się, gdy zegarek zsynchronizuje sen i HRV z tej nocy.' : 'Potrzeba przynajmniej 14 dni z pomiarami z zegarka.') : ring(score / 100, String(score), 'na 100', `Gotowość ${score} na 100`),
      score != null && note('Wyliczona z HRV, tętna i snu na tle Twoich 60 dni. 50 to typowy dzień.'), vitals.length > 0 && el('ul', { class: 'vitals' }, vitals), vitals.length > 0 && note('Strzałka pokazuje różnicę od Twojej mediany.')),
    tile('Ten tydzień', `${wa.length} ${sessions(wa.length)}`, 'ca', big(num(sum / 60, 1), 'godz.'), note(says([kmOf(wa, 'run'), kmOf(wa, 'ride')]).join(', ') || 'Od poniedziałku do niedzieli'),
      bars(wk.map((x, i) => ({ v: wl[i], now: x === d, label: 'PWŚCPSN'[i], text: x ? `${cap(fmt(x.date, { weekday: 'long' }))}: ${x.load ? hm(x.load) : 'bez treningu'}` : 'Jeszcze przed Tobą' })), 'min')),
    run ? opens(tile(run.route || run.km ? 'Ostatnia trasa' : 'Ostatni trening', short(run.date), 'latest', (run.route && mapBox([decodeRoute(run.route)], route(run.route))) || el('div', { class: 'noroute' }, icon(GLYPH[run.kind])),
      el('p', { class: 'pair' }, el('b', {}, run.km ? `${num(run.km, 1)} km` : hm(run.min)), el('span', {}, says([run.km && run.kind === 'run' && pace(run), run.hr && `tętno ${run.hr}`]).join(', '))), from(run.name)), run)
      : tile('Ostatni trening', null, '', empty('Tu pojawi się Twój pierwszy trening.')),
    tile('Kroki', sn.length ? `śr. ${num(mean(sn))}` : null, 'ce', steps == null ? empty('Brak danych z tego dnia.') : big(num(steps)), steps != null && el('p', { class: 'pair' }, el('b', {}, !sn.length ? 'Tego dnia' : steps >= mean(sn) ? 'Powyżej średniej' : `${num(mean(sn) - steps)} do średniej`)), note('Średnia z 7 poprzednich dni'),
      bars(D.slice(Math.max(0, sel - 6), sel + 1).map((x) => ({ v: x.steps, now: x === d, label: dayLabel(x, 7), text: `${cap(fmt(x.date, { weekday: 'long' }))}: ${x.steps ? num(x.steps) : 'brak pomiaru'}` })))),
    tile('Obciążenie', '28 dni', 'ca', lines([{ values: short7 }, { values: long, cls: 'cb' }], (i) => `${short(d28[i].date)}: ostatnio ${num(short7[i])} min dziennie, zwykle ${num(long[i])}`, { dot: false, kind: 'min', ends: [short(d28[0].date), short(d28.at(-1).date)] }),
      el('div', { class: 'keys' }, el('p', {}, el('span', {}, el('i'), 'Ostatnie 7 dni'), el('b', {}, `${num(short7.at(-1))} min`)), el('p', {}, el('span', {}, el('i', { class: 'cb' }), 'Zwykle'), el('b', {}, `${num(long.at(-1))} min`))), note('Średnia dzienna')),
    tile('VO₂ max', vo ? short(vo.date) : null, 'cd', vo ? big(num(vo.vo2max, 1)) : empty('Garmin nie ma jeszcze pomiaru.'), vo && note('Ostatnie pomiary Garmina'), voLine.length > 1 && lines([{ values: voLine }], (i) => `${short(voDays[i].date)}: ${num(voLine[i], 1)}`, { fill: false, ends: [short(voDays[0].date), short(voDays.at(-1).date)] })),
    tile('Ostatnio', null, 'rhythm', recent.length ? el('ul', {}, recent.map((a) => opens(el('li', { class: a.date === d.date && 'on' }, el('small', {}, short(a.date)), el('i', { style: `--k:${KINDS[a.kind].color}` }), el('span', {}, a.name), el('small', {}, hm(a.min))), a))) : empty('Jeszcze nic tu nie ma.')),
  ];
}

// ---------- tydzień i miesiąc ----------
function summary() {
  const D = S.data.days, P = period(), sum = (days) => days.reduce((s, d) => s + d.load, 0), scores = P.days.map((d) => readiness(D, d.i)), ok = clean(scores);
  const score = ok.length ? Math.round(mean(ok)) : null, was = clean(P.before.map((d) => readiness(D, d.i))), routes = P.acts.filter((a) => a.route).slice(P.n > 10 ? -12 : -6);
  head(P.title, score == null ? ['Za mało danych'] : [`Gotowość średnio ${score},`], [score == null ? 'z tego okresu.' : `${level(score, 45, 55)}.`],
    [`${P.acts.length} ${sessions(P.acts.length)}`, was.length && `gotowość wcześniej ${Math.round(mean(was))}`, `trening wcześniej ${num(sum(P.before) / 60, 1)} godz.`], periodControls());
  const row = (label, key, show) => {
    const v = avg(P.days, key), p = avg(P.before, key), diff = v != null && p != null && Math.round(v - p);
    return v == null ? null : el('li', {}, el('span', {}, label), el('b', {}, show(v), diff !== false && el('small', {}, diff ? ` ${diff > 0 ? '↑' : '↓'} ${show(Math.abs(diff)).replace(/\u00a0ms$/, '')}` : ' =')));
  };
  const vitals = clean([row('HRV', 'hrv', (v) => `${num(v)}\u00a0ms`), row('Tętno spoczynkowe', 'rhr', num), row('Sen', 'sleep', hm), row('Body Battery', 'bb_high', num), row('Stres', 'stress', num)]);
  const daily = (key, show, none, kind) => bars(P.days.map((d) => ({ v: d[key], label: dayLabel(d, P.n), text: `${cap(fmt(d.date, { weekday: 'long', day: 'numeric', month: 'short' }))}: ${d[key] ? show(d[key]) : none}` })), kind);
  const steps = avg(P.days, 'steps'), sleep = avg(P.days, 'sleep'), top = P.acts.toSorted((a, b) => b.min - a.min).slice(0, 5);
  return [
    tile('Gotowość', 'średnio', 'tall ca', score == null ? empty('Brak pomiarów z tego okresu.') : ring(score / 100, String(score), 'na 100', `Średnia gotowość ${score} na 100`),
      score != null && note('50 to Twój typowy dzień.'), vitals.length > 0 && el('ul', { class: 'vitals' }, vitals), vitals.length > 0 && note(`Średnie. Strzałka to różnica: ${P.prevName}.`)),
    tile('Trening', `${P.acts.length} ${sessions(P.acts.length)}`, 'ca', big(num(sum(P.days) / 60, 1), 'godz.'), note(says([kmOf(P.acts, 'run'), kmOf(P.acts, 'ride')]).join(', ') || 'Razem w tym okresie'), daily('load', hm, 'bez treningu', 'min')),
    tile('Trasy', routes.length ? String(P.acts.filter((a) => a.route).length) : null, '', routes.length ? mapBox(routes.map((a) => decodeRoute(a.route)), el('div', { class: `routes ${routes.length > 9 ? 'many' : ''}` }, routes.map((a) => el('figure', {}, route(a.route), el('figcaption', {}, `${num(a.km, 1)} km`)))), { label: 'Mapa tras z tego okresu' }) : empty('Tu pojawią się trasy ze Stravy.')),
    tile('Kroki', 'średnio', 'ce', steps == null ? empty('Brak danych.') : big(num(steps)), steps != null && note(`Razem ${num(steps * clean(P.days.map((d) => d.steps)).length)}`), daily('steps', num, 'brak pomiaru')),
    tile('Gotowość dzień po dniu', null, 'ca', lines([{ values: scores }], (i) => `${short(P.days[i].date)}: ${scores[i] == null ? 'brak pomiaru' : `gotowość ${scores[i]}`}`, { band: [40, 60], ends: [short(P.days[0].date), short(P.days.at(-1).date)] }), note('Jaśniejszy pas to Twoja norma.')),
    tile('Sen', 'średnio', 'cb', sleep == null ? empty('Brak danych.') : big(hm(sleep)), daily('sleep', hm, 'brak pomiaru', 'min')),
    tile('Najdłuższe treningi', null, 'rhythm', top.length ? el('ul', {}, top.map((a) => opens(el('li', {}, el('small', {}, short(a.date)), el('i', { style: `--k:${KINDS[a.kind].color}` }), el('span', {}, a.name), el('small', {}, hm(a.min))), a))) : empty('Bez treningów w tym okresie.')),
  ];
}

export const today = () => (S.span.today === 'day' ? day() : summary());
