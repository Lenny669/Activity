import { bars, el, icon, lines } from '../charts.js';
import { openActivity } from '../activity.js';
import { fmt, hm, lifts, mean, num, oneRm, weeks } from '../model.js';
import { S, avg, cap, clean, empty, full, head, note, openDay, pace, short, tile } from '../ui.js';

const top = (list, f) => list.reduce((b, x) => (f(x) != null && (b == null || f(x) > f(b)) ? x : b), null);
const sd = (v) => { const m = mean(v); return Math.sqrt(mean(v.map((x) => (x - m) ** 2))); };

// Porównuje dwie grupy dni. Różnicę podaje tylko wtedy, gdy wystaje ponad zwykłe wahania.
function compare(label, hue, [na, a], [nb, b], show, says) {
  if (a.length < 10 || b.length < 10) return tile(label, null, hue, empty('Za mało dni, żeby coś porównać. Potrzeba po 10 z każdej grupy.'));
  const x = mean(a), y = mean(b), error = Math.sqrt(sd(a) ** 2 / a.length + sd(b) ** 2 / b.length), clear = Math.abs(x - y) > 2 * error, hi = Math.max(x, y), lo = Math.min(x, y), base = lo - (hi - lo || 1) * 1.6 - hi * 0.02;
  const row = (n, v, c) => el('li', {}, el('span', {}, n), el('b', {}, show(v)), el('div', {}, el('i', { style: `width:${Math.max(6, ((v - base) / (hi - base)) * 100)}%` })), el('small', {}, `${c} dni`));
  return tile(label, clear ? 'widoczna różnica' : 'bez różnicy', `compare ${hue}`, el('p', { class: 'say' }, clear ? says(x > y, show(Math.abs(x - y))) : 'U Ciebie to nie robi wyraźnej różnicy.'), el('ul', {}, row(na, x, a.length), row(nb, y, b.length)));
}

export function finds() {
  const D = S.data.days, acts = D.flatMap((d) => d.acts), runs = acts.filter((a) => a.kind === 'run' && a.km >= 3), next = (d) => D[d.i + 1];
  const rec = [], add = (name, hue, x, value, open) => x && rec.push({ name, hue, x, value: value(x), open: open ?? (() => openDay(x.i)) });
  const act = (name, hue, x, value) => add(name, hue, x, value, () => openActivity(x));
  act('Najdłuższy bieg', 'ca', top(runs, (a) => a.km), (a) => `${num(a.km, 1)} km`);
  act('Najszybszy bieg od 3 km', 'ca', top(runs, (a) => a.km / a.min), pace);
  act('Najdłuższa jazda', 'cd', top(acts.filter((a) => a.kind === 'ride' && a.km), (a) => a.km), (a) => `${num(a.km, 1)} km`);
  const heavy = acts.flatMap((a) => (a.exercises ?? []).flatMap((e) => e.sets.map((s) => ({ a, e, kg: s[0], r: s[1] })))), lift = top(heavy.filter((h) => h.r > 0), (h) => h.kg);
  if (lift?.kg) rec.push({ name: `Najcięższa seria: ${lift.e.title}`, hue: 'ce', x: lift.a, value: `${num(lift.kg, lift.kg % 1 ? 1 : 0)} kg`, open: () => openActivity(lift.a) });
  add('Najwięcej kroków', 'ce', top(D, (d) => d.steps), (d) => num(d.steps));
  add('Najwyższe HRV', 'cd', top(D, (d) => d.hrv), (d) => `${num(d.hrv)} ms`);
  add('Najniższe tętno spoczynkowe', 'cc', top(D, (d) => (d.rhr == null ? null : -d.rhr)), (d) => num(d.rhr));
  add('Najdłuższy sen', 'cb', top(D, (d) => d.sleep), (d) => hm(d.sleep));

  const mid = clean(D.map((d) => d.sleep)).sort((a, b) => a - b), median = mid[Math.floor(mid.length / 2)];
  const pick = (days, key) => clean(days.map((d) => d?.[key])), nights = D.filter((d) => d.sleep != null), known = D.slice(0, -1), hard = known.filter((d) => d.load >= 30), rest = known.filter((d) => !d.load);
  const byDay = [1, 2, 3, 4, 5, 6, 0].map((w) => avg(D.filter((d) => new Date(`${d.date}T12:00:00`).getDay() === w), 'sleep')), long = byDay.indexOf(Math.max(...byDay.map((v) => v ?? -1))), least = Math.min(...clean(byDay));
  // Metry na jedno uderzenie serca: im więcej, tym mniej wysiłku kosztuje ten sam bieg.
  const eff = runs.filter((a) => a.hr).slice(-40), beat = eff.map((a) => (a.km * 1000) / (a.min * a.hr)), soft = beat.map((_, i) => mean(beat.slice(Math.max(0, i - 4), i + 1))), gain = beat.length >= 16 ? (mean(beat.slice(-8)) / mean(beat.slice(0, 8)) - 1) * 100 : null;
  head('Odkrycia, ostatni rok', ['Twoje rekordy'], ['i to, co na Ciebie działa.'], [`${acts.length} treningów`, `${nights.length} nocy`, 'to zbieżności w danych, nie dowód przyczyny']);
  return [
    tile('Rekordy', 'kliknij', 'tall records', rec.length ? el('ul', {}, rec.map((r) => { const b = el('button', {}, el('span', {}, r.name, el('small', {}, full(r.x.date))), el('b', {}, r.value)); b.onclick = r.open; return el('li', { class: r.hue }, b); })) : empty('Rekordy pojawią się po pierwszych treningach.')),
    compare('Dłuższy sen a HRV', 'cd', [`Sen od ${hm(median ?? 0)}`, pick(nights.filter((d) => d.sleep >= median), 'hrv')], ['Krótszy sen', pick(nights.filter((d) => d.sleep < median), 'hrv')], (v) => `${num(v, 1)} ms`, (more, by) => `Po dłuższym śnie masz HRV o ${by} ${more ? 'wyższe' : 'niższe'}.`),
    compare('Trening a sen', 'cb', ['Po treningu', pick(hard.map(next), 'sleep')], ['Po dniu wolnym', pick(rest.map(next), 'sleep')], hm, (more, by) => `Po dniu z treningiem śpisz ${by} ${more ? 'dłużej' : 'krócej'}.`),
    compare('Trening a poranne tętno', 'cc', ['Po treningu', pick(hard.map(next), 'rhr')], ['Po dniu wolnym', pick(rest.map(next), 'rhr')], (v) => num(v, 1), (more, by) => `Rano po treningu tętno spoczynkowe jest o ${by} ${more ? 'wyższe' : 'niższe'}.`),
    tile('Kiedy śpisz najdłużej', 'średnio', 'cb', least < Infinity ? note(`Najdłużej: ${['z niedzieli na poniedziałek', 'z poniedziałku na wtorek', 'z wtorku na środę', 'ze środy na czwartek', 'z czwartku na piątek', 'z piątku na sobotę', 'z soboty na niedzielę'][long]}, ${hm(byDay[long])}.`) : empty('Brak danych o śnie.'), bars(byDay.map((v, i) => ({ v, now: i === long, label: ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'][i], text: `Poranek, ${['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'][i]}: ${v == null ? 'brak danych' : hm(v)}` })), 'min')),
    tile('Oszczędność biegu', beat.length ? `${beat.length} biegów` : null, 'ca two', beat.length > 4 ? el('p', { class: 'say' }, gain == null ? 'Metry pokonane na jedno uderzenie serca.' : Math.abs(gain) < 1.5 ? 'Biegasz tak samo oszczędnie jak wcześniej.' : `Na jedno uderzenie serca pokonujesz ${num(Math.abs(gain), 1)}% ${gain > 0 ? 'więcej' : 'mniej'} metrów niż wcześniej.`) : null,
      lines([{ values: soft }], (i) => `${short(eff[i].date)}: ${num(soft[i], 2)} m na uderzenie`, eff.length > 1 ? { ends: [short(eff[0].date), short(eff.at(-1).date)] } : {}), note('Średnia z 5 biegów. Rośnie, gdy ten sam bieg kosztuje mniej wysiłku.')),
  ];
}
