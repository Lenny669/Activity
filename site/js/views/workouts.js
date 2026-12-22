import { donut, el, hint, icon, stacked } from '../charts.js';
import { KINDS, fmt, hm, lifts, mean, muscleSets, num, plural, weeks } from '../model.js';
import { opens } from '../activity.js';
import { GLYPH, NAME, S, big, clean, empty, head, note, period, periodControls, says, sessions, short, tile } from '../ui.js';

export function workouts() {
  const P = period(), span = P.acts, past = S.data.days.slice(0, S.sel + 1), ws = weeks(past), keys = Object.keys(KINDS).filter((k) => ws.some((w) => w[k] > 0));
  const total = span.reduce((s, a) => s + a.min, 0), kmRun = span.filter((a) => a.kind === 'run').reduce((s, a) => s + (a.km ?? 0), 0);
  const mix = Object.keys(KINDS).map((k) => ({ k, color: KINDS[k].color, v: span.filter((a) => a.kind === k).reduce((s, a) => s + a.min, 0) })).filter((p) => p.v);
  head(P.title, [`${span.length} ${sessions(span.length)}.`], [span.length ? `Razem ${hm(total)}.` : P.n === 1 ? 'Dzień na odpoczynek.' : 'Czas na pierwszy.'],
    [kmRun && `${num(kmRun, 1)} km biegu`, [...new Set(span.flatMap((a) => a.sources))].map((s) => NAME[s]).join(' + ') || null], periodControls());
  const hours = (w) => keys.reduce((s, k) => s + w[k], 0), ls = lifts(past).slice(0, 6), ms = muscleSets(past).slice(0, 7), top = Math.max(...ms.map((m) => Math.max(m.now, m.avg)), 1);
  const strength = past.slice(-84).some((d) => d.acts.some((a) => a.exercises?.length));
  const lift = ({ title, pts }) => {
    const p = pts.at(-1), e = S.data.days[p.i].acts.flatMap((a) => a.exercises ?? []).find((x) => x.title === title), best = e.sets.reduce((b, s) => (s[0] > b[0] ? s : b)), diff = p.v - pts[0].v;
    return hint(el('li', {}, el('div', {}, el('b', {}, title), el('small', {}, `${e.sets.length} × ${best[1]}, ${short(p.date)}`), el('span', { class: 'dashes' }, e.sets.map(() => el('i')))), el('p', { class: 'big' }, num(best[0], best[0] % 1 ? 1 : 0), el('small', {}, 'kg'))),
      `Szacowany maks: ${num(p.v)} kg (${diff >= 0 ? '+' : '−'}${num(Math.abs(diff), 1)} kg w 12 tygodni)`);
  };
  const item = (a) => opens(el('li', { style: `--s:${KINDS[a.kind].color}` }, el('span', { class: 'glyph' }, icon(GLYPH[a.kind])),
    el('div', {}, el('b', {}, a.name), el('small', {}, `${short(a.date)}, ${a.sources.map((s) => NAME[s]).join(' + ')}`)),
    el('div', {}, el('b', {}, a.km ? `${num(a.km, 1)} km` : hm(a.min)), el('small', {}, says([a.km && hm(a.min), a.sets && `${a.sets} ${plural(a.sets, 'seria', 'serie', 'serii')}`, a.hr && `tętno ${a.hr}`]).join(', ')))), a);
  // Krótki okres dopełniają wcześniejsze treningi, żeby lista nie świeciła pustką.
  const before = past.slice(0, past.length - P.n).flatMap((d) => d.acts), earlier = span.length < 10 ? before.slice(-(11 - span.length)).reverse() : [];
  return [
    tile('Lista', span.length > 12 ? `12 z ${span.length}` : null, 'list', span.length ? el('ul', {}, span.slice(-12).reverse().map(item)) : note(P.n === 1 ? 'Tego dnia nie było treningu.' : 'Bez treningów w tym okresie.'),
      earlier.length > 0 && el('h3', {}, 'Wcześniej'), earlier.length > 0 && el('ul', {}, earlier.map(item))),
    tile('Godziny tygodniowo', '12 tygodni', 'wide', big(num(mean(ws.map(hours)), 1), 'godz. średnio'), stacked(ws, keys, (w) => `${short(w.from)} – ${short(w.to)}: ${hours(w) ? keys.filter((k) => w[k]).map((k) => `${KINDS[k].label.toLowerCase()} ${hm(w[k] * 60)}`).join(', ') : 'bez treningu'}`, (w, i) => (i % 2 ? fmt(w.to, { day: 'numeric', month: 'numeric' }) : '')),
      keys.length > 1 && el('div', { class: 'legend' }, keys.map((k) => el('span', {}, el('i', { style: `background:${KINDS[k].color}` }), KINDS[k].label)))),
    tile('Podział czasu', P.n === 1 ? 'ten dzień' : `${P.n} dni`, 'mix', mix.length ? el('div', {}, donut(mix), el('ul', {}, mix.map((p) => el('li', {}, el('i', { style: `background:${p.color}` }), KINDS[p.k].label, el('b', {}, `${Math.round((p.v / total) * 100)}%`))))) : empty('Brak treningów w tym okresie.')),
    tile('Siła', strength ? 'Hevy' : null, 'strength ce', strength
      ? el('div', {}, el('ul', { class: 'lifts' }, ls.map(lift)), el('div', { class: 'muscles' }, el('small', {}, 'Serie w 7 dniach. Kreska to średnia z 4 tygodni.'), el('ul', {}, ms.map((m) => el('li', {}, el('span', {}, m.label), el('div', {}, el('i', { style: `width:${(m.now / top) * 100}%` }), el('u', { style: `left:${(m.avg / top) * 100}%` })), el('b', {}, String(m.now)))))))
      : empty('Tu pojawią się ćwiczenia, ciężary i serie, gdy podłączysz Hevy.')),
  ];
}
