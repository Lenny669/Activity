import { glaze, setHaze } from './glass.js';
import { bars, bubbles, donut, el, hint, icon, lines, ring, route, stacked } from './charts.js';
import { KINDS, fmt, hm, level, lifts, mean, muscleSets, norm, num, plural, prepare, readiness, rolling, week, weeks } from './model.js';
import { forget, openRemembered, openWith } from './vault.js';

const $ = (id) => document.getElementById(id);
let data, sel, view = 'today';

const short = (iso) => fmt(iso, { day: 'numeric', month: 'short' });
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const clean = (a) => a.filter((x) => x != null);
const says = (a) => a.filter(Boolean);
const last = (key, n) => data.days.slice(-n).map((d) => d[key] ?? null);
const latest = (key, i = data.days.length - 1) => { while (i >= 0 && data.days[i][key] == null) i--; return data.days[i]; };
const sessions = (n) => plural(n, 'trening', 'treningi', 'treningów');
const pace = (a) => { const s = Math.round((a.min / a.km) * 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min/km`; };
const GLYPH = { run: 'footprints', ride: 'bike', strength: 'dumbbell', other: 'activity' };
const NAME = { garmin: 'Garmin', strava: 'Strava', hevy: 'Hevy' };

const tile = (label, chip, cls, ...body) => el('section', { class: `tile glass ${cls ?? ''}`, 'data-bezel': 12, 'data-depth': 24 },
  el('header', {}, el('h2', {}, label), chip && el('span', { class: 'chip' }, chip)), ...body);
const big = (v, unit) => el('p', { class: 'big' }, v, unit && el('small', {}, unit));
const note = (t) => el('p', { class: 'note' }, t);
const from = (t) => el('p', { class: 'from' }, el('i'), t);
const empty = (t) => el('p', { class: 'empty' }, t);

function head(eyebrow, strong, dim, meta, ...actions) {
  $('eyebrow').textContent = eyebrow;
  $('title').replaceChildren(...strong.flatMap((s, i) => [i ? el('br') : '', s, dim[i] ? el('span', {}, ` ${dim[i]}`) : '']));
  $('meta').replaceChildren(...says(meta).map((m) => el('span', {}, m)));
  $('actions').replaceChildren(...clean(actions));
}

// ---------- dziś ----------
function today() {
  const D = data.days, d = D[sel], end = sel === D.length - 1, score = readiness(D, sel), known = norm(D, sel, 'sleep') || norm(D, sel, 'hrv');
  const btn = (name, label, step, off) => { const b = el('button', { class: 'pill round', 'aria-label': label, disabled: off }, icon(name)); b.onclick = () => { sel += step; render(); $('actions').querySelector(`[aria-label="${label}"]:enabled`)?.focus({ preventScroll: true }); }; return b; };
  const back = el('button', { class: 'pill white', disabled: end }, end ? 'Dziś' : 'Wróć do dziś');
  back.onclick = () => { sel = D.length - 1; render(); };
  const ago = (() => { for (let i = sel; i >= 0; i--) if (D[i].acts.length) return sel - i; })();
  const band = d.hrv_low ? [d.hrv_low, d.hrv_high] : (() => { const n = norm(D, sel, 'hrv'); return n && [n.lo, n.hi]; })();
  head(cap(fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })),
    score == null ? [known ? 'Brak pomiarów' : 'Za mało danych,'] : ['Regeneracja', `Gotowość ${score}.`],
    [score == null ? (known ? 'z tej nocy.' : 'żeby ocenić ten dzień.') : `${level(score, 40, 60)}.`],
    [d.hrv && `HRV ${num(d.hrv)} ms${band ? `, ${level(d.hrv, ...band)}` : ''}`, d.sleep && `${hm(d.sleep)} snu`,
      ago === 0 ? `${d.acts.length} ${sessions(d.acts.length)} tego dnia` : ago && `ostatni trening ${ago === 1 ? 'dzień' : `${ago} dni`} wcześniej`],
    btn('chevron-left', 'Poprzedni dzień', -1, sel <= 60), btn('chevron-right', 'Następny dzień', 1, end), back);

  const row = (label, key, show) => {
    if (d[key] == null) return null;
    const n = norm(D, sel, key), diff = n && Math.round(d[key] - n.mid);
    return el('li', {}, el('span', {}, label), el('b', {}, show(d[key]), n && el('small', {}, diff ? ` ${diff > 0 ? '↑' : '↓'} ${show(Math.abs(diff)).replace(/\u00a0ms$/, '')}` : ' =')));
  };
  const vitals = clean([row('HRV', 'hrv', (v) => `${num(v)}\u00a0ms`), row('Tętno spoczynkowe', 'rhr', num), row('Sen', 'sleep', hm), row('Body Battery', 'bb_high', num), row('Stres', 'stress', num)]);
  const wk = week(D, sel), wl = wk.map((x) => x?.load ?? 0), sum = wl.reduce((a, b) => a + b, 0), wa = wk.flatMap((x) => x?.acts ?? []);
  const km = (k) => { const v = wa.filter((a) => a.kind === k).reduce((s, a) => s + (a.km ?? 0), 0); return v ? `${num(v, 1)} km ${k === 'run' ? 'biegu' : 'rowerem'}` : null; };
  const past = D.slice(0, sel + 1).flatMap((x) => x.acts), run = past.findLast((a) => a.route) ?? past.findLast((a) => a.km) ?? past.at(-1);
  const D14 = D.slice(0, sel + 1), short7 = rolling(D14.slice(-70), 'load', 7).slice(-28), long = rolling(D14.slice(-70), 'load', 28).slice(-28), d28 = D14.slice(-28);
  const steps = d.steps ?? null, sn = clean(D.slice(Math.max(0, sel - 7), sel).map((x) => x.steps));
  const vo = latest('vo2max', sel), voLine = clean(D14.map((x) => x.vo2max)).slice(-24);
  const recent = past.slice(-4).reverse();

  return [
    tile('Gotowość', score == null ? null : level(score, 40, 60), 'tall',
      score == null ? empty(known ? 'Gotowość pojawi się, gdy zegarek zsynchronizuje sen i HRV z tej nocy.' : 'Potrzeba przynajmniej 14 dni z pomiarami z zegarka.') : ring(score / 100, String(score), 'na 100', `Gotowość ${score} na 100`),
      score != null && note('Wyliczona z HRV, tętna i snu na tle Twoich 60 dni. 50 to typowy dzień.'), vitals.length > 0 && el('ul', { class: 'vitals' }, vitals), vitals.length > 0 && note('Strzałka pokazuje różnicę od Twojej mediany.')),
    tile('Ten tydzień', `${wa.length} ${sessions(wa.length)}`, '', big(num(sum / 60, 1), 'godz.'), note(says([km('run'), km('ride')]).join(', ') || 'Od poniedziałku do niedzieli'),
      bars(wk.map((x, i) => ({ v: wl[i], now: x === d, label: 'PWŚCPSN'[i], text: x ? `${cap(fmt(x.date, { weekday: 'long' }))}: ${x.load ? hm(x.load) : 'bez treningu'}` : 'Jeszcze przed Tobą' })))),
    run ? tile(run.route || run.km ? 'Ostatnia trasa' : 'Ostatni trening', short(run.date), 'latest', (run.route && route(run.route)) || el('div', { class: 'noroute' }, icon(GLYPH[run.kind])),
      el('p', { class: 'pair' }, el('b', {}, run.km ? `${num(run.km, 1)} km` : hm(run.min)), el('span', {}, says([run.km && run.kind === 'run' && pace(run), run.hr && `tętno ${run.hr}`]).join(', '))), from(run.name))
      : tile('Ostatni trening', null, '', empty('Tu pojawi się Twój pierwszy trening.')),
    tile('Kroki', sn.length ? `śr. ${num(mean(sn))}` : null, 'low', steps == null ? empty('Brak danych z tego dnia.') : big(num(steps)), steps != null && el('p', { class: 'pair' }, el('b', {}, !sn.length ? 'Tego dnia' : steps >= mean(sn) ? 'Powyżej średniej' : `${num(mean(sn) - steps)} do średniej`)), note('Średnia z 7 poprzednich dni')),
    tile('Obciążenie', '28 dni', '', lines([{ values: short7 }, { values: long, cls: 'peri' }], (i) => `${short(d28[i].date)}: ostatnio ${num(short7[i])} min dziennie, zwykle ${num(long[i])}`, { dot: false }),
      el('div', { class: 'keys' }, el('p', {}, el('span', {}, el('i'), 'Ostatnie 7 dni'), el('b', {}, `${num(short7.at(-1))} min`)), el('p', {}, el('span', {}, el('i', { class: 'peri' }), 'Zwykle'), el('b', {}, `${num(long.at(-1))} min`))), note('Średnia dzienna')),
    tile('VO₂ max', vo ? short(vo.date) : null, '', vo ? big(num(vo.vo2max, 1)) : empty('Garmin nie ma jeszcze pomiaru.'), vo && note('Ostatnie pomiary Garmina'), voLine.length > 1 && lines([{ values: voLine }], (i) => `VO₂ max ${num(voLine[i], 1)}`, { fill: false })),
    tile('Ostatnio', null, 'rhythm', recent.length ? el('ul', {}, recent.map((a) => el('li', { class: a.date === d.date && 'on' }, el('small', {}, a.date === d.date ? 'ten dzień' : short(a.date)), el('i', { style: `--k:${KINDS[a.kind].color}` }), el('span', {}, a.name), el('small', {}, hm(a.min))))) : empty('Jeszcze nic tu nie ma.')),
  ];
}

// ---------- zdrowie ----------
function health() {
  const span = data.days.slice(-28), s7 = data.days.slice(-7), d = latest('sleep') ?? {}, nights = clean(last('sleep', 28)), at = (i) => cap(fmt(span[i].date, { day: 'numeric', month: 'long' }));
  const vo = latest('vo2max'), kg = latest('weight');
  head('Zdrowie, ostatnie 28 dni', [nights.length ? 'Śpisz średnio' : 'Brak danych o śnie'], [nights.length ? `${hm(mean(nights))}.` : 'z tego okresu.'],
    [vo && `VO₂ max ${num(vo.vo2max, 1)}`, kg && `waga ${num(kg.weight, 1)} kg (${short(kg.date)})`, nights.length && `${nights.length} ${plural(nights.length, 'zmierzona noc', 'zmierzone noce', 'zmierzonych nocy')}`],
    el('p', { class: 'sync' }, el('i'), synced()));
  const metric = (label, key, unit, sub, opts = {}, cls) => {
    const l = latest(key), v = last(key, 28);
    return tile(label, l && opts.chip?.(l), cls, l ? big(num(l[key]), unit) : empty('Brak danych.'), l && note(sub(l)), l && lines([{ values: v, cls: opts.cls }, ...(opts.extra ? [{ values: last(opts.extra, 28), cls: 'faint' }] : [])],
      (i) => (v[i] == null ? `${at(i)}: brak pomiaru` : `${at(i)}: ${num(v[i])}${unit ? ` ${unit}` : ''}`), opts));
  };
  const h = latest('hrv'), st = clean(last('stress', 28)), rn = norm(data.days, data.days.length, 'rhr'), stage = [['deep', 'głęboki'], ['rem', 'REM'], ['light', 'lekki']].filter(([k]) => d[k] != null);
  return [
    tile('Sen', d.sleep_score && `wynik ${d.sleep_score}`, '', d.sleep ? ring(d.sleep / 480, `${Math.floor(d.sleep / 60)}:${String(d.sleep % 60).padStart(2, '0')}`, short(d.date), `${hm(d.sleep)} snu`) : empty('Brak danych.'), d.sleep && note('Pełny okrąg to 8 godzin.'),
      stage.length > 0 && el('div', { class: 'keys three' }, stage.map(([k, n]) => el('p', {}, el('span', {}, n), el('b', {}, hm(d[k])))))),
    metric('HRV', 'hrv', 'ms', (l) => (l.hrv_low ? `Twoja norma: ${l.hrv_low}–${l.hrv_high} ms` : 'Średnia z nocy'), { band: h?.hrv_low && [h.hrv_low, h.hrv_high], fill: false, chip: (l) => l.hrv_low && level(l.hrv, l.hrv_low, l.hrv_high) }),
    tile('Stres w ciągu dnia', st.length ? `śr. ${num(mean(st))}` : null, '', bubbles(span.map((x) => ({ v: x.stress, cls: x.stress < 26 ? 'peri' : x.stress < 36 ? 'sky' : 'coral' })), (i) => `${at(i)}: stres ${span[i].stress}`),
      el('div', { class: 'legend' }, [['peri', 'spokój, do 25'], ['sky', '26–35'], ['coral', 'powyżej 35']].map(([c, t]) => el('span', {}, el('i', { class: c }), t)))),
    metric('Body Battery', 'bb_high', '', (l) => `Szczyt dnia, minimum ${l.bb_low ?? '–'}`, { extra: 'bb_low', fill: false, chip: (l) => short(l.date) }),
    tile('Sen, 7 nocy', clean(last('sleep', 7)).length ? `śr. ${hm(mean(clean(last('sleep', 7))))}` : null, '', bars(s7.map((x) => ({ v: x.sleep, label: fmt(x.date, { weekday: 'short' }).replace('.', ''), text: `${cap(fmt(x.date, { weekday: 'long' }))}: ${x.sleep ? hm(x.sleep) : 'brak pomiaru'}` })))),
    metric('Tętno spoczynkowe', 'rhr', 'ud./min', () => (rn ? `Zwykle ${num(rn.lo)}–${num(rn.hi)}` : 'Ostatni pomiar'), { cls: 'coral', chip: (l) => rn && level(l.rhr, rn.lo, rn.hi) }),
    metric('Kroki', 'steps', '', () => `Średnio ${num(mean(clean(last('steps', 28)).concat(clean(last('steps', 28)).length ? [] : [0])))} dziennie`, { chip: (l) => short(l.date) }),
    tile('VO₂ max', vo ? short(vo.date) : null, 'low', vo ? big(num(vo.vo2max, 1)) : empty('Garmin nie ma jeszcze pomiaru.'), vo && note('Im wyżej, tym lepsza wydolność.')),
  ];
}

// ---------- treningi ----------
function workouts() {
  const span = data.days.slice(-28).flatMap((d) => d.acts), all = data.days.flatMap((d) => d.acts), ws = weeks(data.days), keys = Object.keys(KINDS).filter((k) => ws.some((w) => w[k] > 0));
  const total = span.reduce((s, a) => s + a.min, 0), kmRun = span.filter((a) => a.kind === 'run').reduce((s, a) => s + (a.km ?? 0), 0);
  const mix = Object.keys(KINDS).map((k) => ({ k, color: KINDS[k].color, v: span.filter((a) => a.kind === k).reduce((s, a) => s + a.min, 0) })).filter((p) => p.v);
  head('Treningi, ostatnie 28 dni', [`${span.length} ${sessions(span.length)}.`], [span.length ? `Razem ${hm(total)}.` : 'Czas na pierwszy.'],
    [kmRun && `${num(kmRun, 1)} km biegu`, [...new Set(span.flatMap((a) => a.sources))].map((s) => NAME[s]).join(' + ') || null], el('p', { class: 'sync' }, el('i'), synced()));
  const hours = (w) => keys.reduce((s, k) => s + w[k], 0), ls = lifts(data.days).slice(0, 6), ms = muscleSets(data.days).slice(0, 7), top = Math.max(...ms.map((m) => Math.max(m.now, m.avg)), 1);
  const strength = data.days.slice(-84).some((d) => d.acts.some((a) => a.exercises?.length));
  const lift = ({ title, pts }) => {
    const p = pts.at(-1), e = data.days[p.i].acts.flatMap((a) => a.exercises ?? []).find((x) => x.title === title), best = e.sets.reduce((b, s) => (s[0] > b[0] ? s : b)), diff = p.v - pts[0].v;
    return hint(el('li', {}, el('div', {}, el('b', {}, title), el('small', {}, `${e.sets.length} × ${best[1]}, ${short(p.date)}`), el('span', { class: 'dashes' }, e.sets.map(() => el('i')))), el('p', { class: 'big' }, num(best[0], best[0] % 1 ? 1 : 0), el('small', {}, 'kg'))),
      `Szacowany maks: ${num(p.v)} kg (${diff >= 0 ? '+' : '−'}${num(Math.abs(diff), 1)} kg w 12 tygodni)`);
  };
  return [
    tile('Ostatnie', '12 najnowszych', 'list', all.length ? el('ul', {}, all.slice(-12).reverse().map((a) => el('li', {}, el('span', { class: 'glyph' }, icon(GLYPH[a.kind])),
      el('div', {}, el('b', {}, a.name), el('small', {}, `${short(a.date)}, ${a.sources.map((s) => NAME[s]).join(' + ')}`)),
      el('div', {}, el('b', {}, a.km ? `${num(a.km, 1)} km` : hm(a.min)), el('small', {}, says([a.km && hm(a.min), a.sets && `${a.sets} ${plural(a.sets, 'seria', 'serie', 'serii')}`, a.hr && `tętno ${a.hr}`]).join(', ')))))) : empty('Tu pojawią się Twoje treningi.')),
    tile('Godziny tygodniowo', '12 tygodni', 'wide', big(num(mean(ws.map(hours)), 1), 'godz. średnio'), stacked(ws, keys, (w) => `${short(w.from)} – ${short(w.to)}: ${hours(w) ? keys.filter((k) => w[k]).map((k) => `${KINDS[k].label.toLowerCase()} ${hm(w[k] * 60)}`).join(', ') : 'bez treningu'}`, (w, i) => (i % 2 ? fmt(w.to, { day: 'numeric', month: 'numeric' }) : '')),
      keys.length > 1 && el('div', { class: 'legend' }, keys.map((k) => el('span', {}, el('i', { style: `background:${KINDS[k].color}` }), KINDS[k].label)))),
    tile('Podział czasu', '28 dni', 'mix', mix.length ? el('div', {}, donut(mix), el('ul', {}, mix.map((p) => el('li', {}, el('i', { style: `background:${p.color}` }), KINDS[p.k].label, el('b', {}, `${Math.round((p.v / total) * 100)}%`))))) : empty('Brak treningów w tym okresie.')),
    tile('Siła', strength ? 'Hevy' : null, 'strength', strength
      ? el('div', {}, el('ul', { class: 'lifts' }, ls.map(lift)), el('div', { class: 'muscles' }, el('small', {}, 'Serie w 7 dniach. Kreska to średnia z 4 tygodni.'), el('ul', {}, ms.map((m) => el('li', {}, el('span', {}, m.label), el('div', {}, el('i', { style: `width:${(m.now / top) * 100}%` }), el('u', { style: `left:${(m.avg / top) * 100}%` })), el('b', {}, String(m.now)))))))
      : empty('Tu pojawią się ćwiczenia, ciężary i serie, gdy podłączysz Hevy.')),
  ];
}

// ---------- źródła ----------
const when = (iso) => new Date(iso).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const synced = () => (data.demo ? 'Dane przykładowe' : `Pobrano ${when(data.generated_at)}`);
function sources() {
  const on = Object.values(data.sources).filter((s) => s.state !== 'off').length, days = data.days.slice(-90), acts = days.flatMap((d) => d.acts);
  const lock = el('button', { class: 'pill' }, 'Zablokuj na tym urządzeniu');
  lock.onclick = async () => { await forget(); location.reload(); };
  head('Źródła danych', [`${on} ${plural(on, 'źródło', 'źródła', 'źródeł')}.`], ['Jeden widok.'], [synced(), 'odświeża się samo 7 razy dziennie'], data.demo ? null : lock);
  const bar = (label, n, max) => el('li', {}, el('span', {}, label), el('div', {}, el('i', { style: `width:${max ? (n / max) * 100 : 0}%` })), el('b', {}, String(n)));
  const count = (key) => days.filter((d) => d[key] != null).length;
  const what = { garmin: 'Sen, HRV, tętno, stres, Body Battery, kroki i treningi z zegarka.', strava: 'Treningi i kształt tras.', hevy: 'Ćwiczenia, serie i ciężary z siłowni.' };
  const tiles = Object.entries(data.sources).map(([k, s]) => {
    const mine = acts.filter((a) => a.sources.includes(k)).length;
    return tile(NAME[k], { ok: 'działa', off: 'niepodłączone', error: 'problem' }[s.state], `source ${s.state}`, el('p', {}, what[k]),
      s.message && el('p', { class: 'warn' }, s.message), s.at && note(`Ostatnie pobranie: ${when(s.at)}`), s.state !== 'off' && el('ul', {}, [
        ...(k === 'garmin' ? [bar('Sen', count('sleep'), 90), bar('HRV', count('hrv'), 90), bar('Tętno', count('rhr'), 90)] : []), bar('Treningi', mine, acts.length)]),
      s.state !== 'off' && note(k === 'garmin' ? 'Dni z pomiarem i liczba treningów z 90 dni' : 'Liczba treningów z 90 dni'));
  });
  return data.demo ? [tile('Dane przykładowe', null, 'source', el('p', {}, 'Liczby są wymyślone. Zastąpią je Twoje dane, gdy klucze i hasło trafią do sekretów repozytorium.')), ...tiles] : tiles;
}

// ---------- całość ----------
const VIEWS = { today, health, workouts, sources };
function render() {
  $('tip').hidden = true;
  $('grid').className = view;
  $('grid').replaceChildren(...VIEWS[view]());
  for (const b of $('rail').querySelectorAll('button')) b.dataset.go === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  glaze();
}
$('rail').addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (!b) return;
  view = b.dataset.go; scrollTo(0, 0); intro(); render();
});
let timer;
function intro() { document.body.classList.add('intro'); clearTimeout(timer); timer = setTimeout(() => document.body.classList.remove('intro'), 1300); }

function start(raw) {
  data = prepare(raw);
  sel = data.days.length - 1;
  const bad = Object.values(data.sources).some((s) => s.state === 'error');
  $('dot').className = bad ? 'bad' : ''; $('dot').title = bad ? 'Jedno ze źródeł ma problem' : 'Dane są aktualne';
  $('lock').hidden = true; $('app').hidden = $('rail').hidden = false;
  intro(); render();
}

// ---------- przezroczystość szkła ----------
const range = $('range');
function clear(v) {
  document.documentElement.style.setProperty('--clear', v / 100);
  setHaze(20 - 0.19 * v);
  range.value = v; $('percent').textContent = `${v}%`;
}
let saved = null;
try { saved = localStorage.getItem('szklo'); } catch { /* prywatne okno */ }
clear(saved !== null && +saved >= 0 && +saved <= 100 ? +saved : matchMedia('(prefers-reduced-transparency: reduce)').matches ? 0 : 65);
range.addEventListener('input', () => clear(+range.value));
range.addEventListener('change', () => { try { localStorage.setItem('szklo', range.value); } catch { /* prywatne okno */ } });

const get = async (url) => { const r = await fetch(url, { cache: 'no-cache' }); return r.ok ? r.json() : null; };

async function boot() {
  const box = await get('data/data.enc.json');
  if (!box) return start(await get('data/demo.json'));
  const known = await openRemembered(box);
  if (known) return start(known);
  $('lock').hidden = false; glaze(); $('password').focus();
  $('lock').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('lock').querySelector('button');
    btn.disabled = true; btn.textContent = 'Otwieram'; $('lock-error').textContent = '';
    try { const raw = await openWith($('password').value, box, $('remember').checked); $('password').value = ''; start(raw); }
    catch { $('lock-error').textContent = 'To hasło nie pasuje. Sprawdź wielkość liter i spróbuj ponownie.'; $('password').select(); }
    btn.disabled = false; btn.textContent = 'Otwórz';
  });
}
boot();
