import { bars, bubbles, el, lines, ring } from '../charts.js';
import { fmt, hm, level, norm, num, plural } from '../model.js';
import { S, avg, big, cap, clean, clock, dayLabel, empty, full, head, latest, note, period, periodControls, short, tile } from '../ui.js';

// Dzień pokazuje pomiar z wybranego dnia na tle 28 dni, tydzień i miesiąc pokazują średnie.
export function health() {
  const D = S.data.days, P = period(), one = P.n === 1, span = one ? D.slice(Math.max(0, S.sel - 27), S.sel + 1) : P.days, values = (key) => span.map((d) => d[key] ?? null);
  const at = (i) => cap(full(span[i].date)), value = (key) => (one ? latest(key, S.sel)?.[key] : avg(P.days, key)), date = (key) => { const l = latest(key, S.sel); return l && short(l.date); };
  const nights = clean(values('sleep')).length, sleep = value('sleep'), vo = latest('vo2max', S.sel), kg = latest('weight', S.sel), deep = avg(one ? clean([latest('sleep', S.sel)]) : P.days, 'deep');
  head(P.title, [sleep == null ? 'Brak danych o śnie' : one ? 'Ostatni sen:' : 'Śpisz średnio'], [sleep == null ? 'z tego okresu.' : `${hm(sleep)}.`],
    [vo && `VO₂ max ${num(vo.vo2max, 1)}`, kg && `waga ${num(kg.weight, 1)} kg (${short(kg.date)})`, !one && nights && `${nights} ${plural(nights, 'zmierzona noc', 'zmierzone noce', 'zmierzonych nocy')}`], periodControls());
  const ends = span.length > 1 ? [short(span[0].date), short(span.at(-1).date)] : undefined;
  const chip = (key) => (one ? date(key) : 'średnio');
  const metric = (label, hue, key, unit, sub, opts = {}) => {
    const v = value(key), q = values(key);
    return tile(label, v == null ? null : opts.chip?.(v) ?? chip(key), hue, v == null ? empty('Brak danych.') : big(num(v), unit), v != null && note(sub(v)), v != null && lines([{ values: q, cls: opts.cls }, ...(opts.extra ? [{ values: values(opts.extra), cls: 'faint' }] : [])],
      (i) => (q[i] == null ? `${at(i)}: brak pomiaru` : `${at(i)}: ${num(q[i])}${unit ? ` ${unit}` : ''}`), { ...opts, ends }));
  };
  const h = latest('hrv_low', S.sel), rn = norm(D, S.sel, 'rhr'), stress = value('stress'), bars7 = one ? D.slice(Math.max(0, S.sel - 6), S.sel + 1) : P.days, low = value('bb_low');
  const src = one ? clean([latest('sleep', S.sel)]) : P.days, stage = [['deep', 'głęboki'], ['rem', 'REM'], ['light', 'lekki']].map(([k, n]) => [n, avg(src, k)]).filter(([, v]) => v != null), points = avg(src, 'sleep_score');
  const trend = D.slice(0, S.sel + 1).filter((x) => x.vo2max != null).slice(-24);
  return [
    tile('Sen', points && `wynik ${num(points)}`, 'cb', sleep == null ? empty('Brak danych.') : ring(sleep / 480, clock(sleep), one ? date('sleep') : 'średnio', `${hm(sleep)} snu`), sleep != null && note(deep ? `Pełny okrąg to 8 godzin. Głęboki sen: ${num((deep / sleep) * 100)}%.` : 'Pełny okrąg to 8 godzin.'),
      stage.length > 0 && el('div', { class: 'keys three' }, stage.map(([n, v]) => el('p', {}, el('span', {}, n), el('b', {}, hm(v)))))),
    metric('HRV', 'cd', 'hrv', 'ms', () => (h ? `Twoja norma: ${h.hrv_low}–${h.hrv_high} ms` : 'Średnia z nocy'), { band: h && [h.hrv_low, h.hrv_high], fill: false, chip: (v) => h && level(v, h.hrv_low, h.hrv_high) }),
    tile(`Stres, ${span.length} dni`, stress == null ? null : `${one ? '' : 'śr. '}${num(stress)}`, '', bubbles(span.map((x) => ({ v: x.stress, cls: x.stress < 26 ? 'cb' : x.stress < 36 ? 'cd' : 'cc' })), (i) => `${at(i)}: stres ${span[i].stress}`, ends),
      stress != null && el('div', { class: 'legend' }, [['cb', 'spokój, do 25'], ['cd', '26–35'], ['cc', 'powyżej 35']].map(([c, t]) => el('span', {}, el('i', { class: c }), t)))),
    metric('Body Battery', 'ce', 'bb_high', '', () => `Szczyt dnia, minimum ${low == null ? '–' : num(low)}`, { extra: 'bb_low', fill: false }),
    tile(P.n === 30 ? 'Sen, 30 nocy' : 'Sen, 7 nocy', avg(bars7, 'sleep') == null ? null : `śr. ${hm(avg(bars7, 'sleep'))}`, 'cb', bars(bars7.map((x) => ({ v: x.sleep, now: one && x.i === S.sel, label: dayLabel(x, P.n), text: `${cap(fmt(x.date, { weekday: 'long', day: 'numeric', month: 'short' }))}: ${x.sleep ? hm(x.sleep) : 'brak pomiaru'}` })), 'min')),
    metric('Tętno spoczynkowe', 'cc', 'rhr', 'ud./min', () => (rn ? `Zwykle ${num(rn.lo)}–${num(rn.hi)}` : 'Ostatni pomiar'), { chip: (v) => rn && level(Math.round(v), rn.lo, rn.hi) }),
    metric('Kroki', 'ce', 'steps', '', () => (one ? `Średnio ${num(avg(span, 'steps'))} dziennie` : 'Średnio dziennie')),
    tile('VO₂ max', vo ? short(vo.date) : null, 'cd', vo ? big(num(vo.vo2max, 1)) : empty('Garmin nie ma jeszcze pomiaru.'), vo && note('Im wyżej, tym lepsza wydolność.'), trend.length > 1 && lines([{ values: trend.map((x) => x.vo2max) }], (i) => `${short(trend[i].date)}: ${num(trend[i].vo2max, 1)}`, { fill: false, ends: [short(trend[0].date), short(trend.at(-1).date)] })),
  ];
}
