import { glaze } from './glass.js';
import { el, hint, legend, spark, table, trend, weekBars } from './charts.js';
import { KINDS, fmt, hm, lifts, mean, muscleSets, norm, num, plural, prepare, sentence, weeks } from './model.js';
import * as scene from './scene.js';
import { forget, openRemembered, openWith } from './vault.js';

const $ = (id) => document.getElementById(id);
const lens = $('lens'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let data, sel, raf;

// ---------- dzień ----------
const SOURCE = { garmin: 'Garmin', strava: 'Strava', hevy: 'Hevy' };

function workout(a) {
  const facts = [a.km && `${num(a.km, 1)} km`, hm(a.min),
    a.kind === 'run' && a.km && a.min && `${Math.floor(a.min / a.km)}:${String(Math.floor((a.min / a.km % 1) * 60)).padStart(2, '0')} min/km`,
    a.volume > 0 && `${num(a.volume / 1000, 1)} t`,
    a.elev > 0 && `${num(a.elev)} m w górę`, a.hr && `tętno ${a.hr}`].filter(Boolean);
  return el('article', {}, el('h3', {}, el('i', { style: `background:${KINDS[a.kind].color}`, title: KINDS[a.kind].label }), a.name),
    el('p', { class: 'facts' }, facts.map((f) => el('span', {}, f))),
    a.exercises?.length && el('ul', { class: 'sets' }, a.exercises.map((e) => {
      const top = e.sets.reduce((b, s) => (s[0] > b[0] || (s[0] === b[0] && s[1] > b[1]) ? s : b));
      return el('li', {}, el('span', {}, e.title), el('span', {}, `${e.sets.length} × ${top[0] ? `${num(top[0], top[0] % 1 ? 1 : 0)} kg` : `${top[1]} powt.`}`));
    })),
    el('p', { class: 'from' }, `Z ${a.sources.map((s) => ({ garmin: 'Garmina', strava: 'Stravy', hevy: 'Hevy' })[s]).join(' i ')}`));
}

function gauge(label, key, show, d, own) {
  const v = d[key], n = norm(data.days, d.i, key);
  if (v == null) return null;
  const row = el('div', { class: 'gauge' }, el('span', {}, label), el('strong', {}, show(v)));
  if (!n) return row;
  const [lo, hi] = own ?? [n.lo, n.hi], min = Math.min(n.min, v, lo), max = Math.max(n.max, v, hi), at = (x) => ((x - min) / (max - min || 1)) * 100;
  const word = v < lo ? 'poniżej normy' : v > hi ? 'powyżej normy' : 'w normie';
  const track = el('div', { class: 'track' }, el('i', { style: `left:${at(lo)}%;width:${at(hi) - at(lo)}%` }), el('b', { style: `left:${at(v)}%` }));
  hint(track, `Twoja norma: od ${show(lo)} do ${show(hi)}`);
  row.append(track, el('small', {}, word));
  return row;
}

function sleepBar(d) {
  const parts = [['deep', 'głęboki'], ['rem', 'REM'], ['light', 'lekki']].filter(([k]) => d[k] > 0);
  if (!d.sleep || parts.length < 3) return null;
  return el('div', { class: 'sleep' }, parts.map(([k, name]) => el('div', { class: k, style: `flex:${d[k]}` }, el('i'), el('span', {}, name), el('span', {}, `${Math.floor(d[k] / 60)}:${String(d[k] % 60).padStart(2, '0')}`))));
}

function renderDay() {
  const d = data.days[sel];
  $('date').textContent = fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' });
  $('sentence').textContent = sentence(data.days, sel);
  lens.setAttribute('aria-valuemin', 0);
  lens.setAttribute('aria-valuemax', data.days.length - 1 - scene.first());
  lens.setAttribute('aria-valuenow', sel - scene.first());
  lens.setAttribute('aria-valuetext', fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' }));
  const body = [gauge('Sen', 'sleep', hm, d), sleepBar(d),
    gauge('HRV', 'hrv', (v) => `${num(v)} ms`, d, d.hrv_low && [d.hrv_low, d.hrv_high]),
    gauge('Tętno spoczynkowe', 'rhr', (v) => num(v), d),
    gauge('Body Battery', 'bb_high', (v) => num(v), d)].filter(Boolean);
  $('detail').replaceChildren(
    el('div', { class: 'work' }, d.acts.length ? d.acts.map(workout) : el('p', { class: 'empty' }, 'Tego dnia nie ma treningu.')),
    el('div', { class: 'body' }, body.length ? body : el('p', { class: 'empty' }, 'Garmin nie ma pomiarów z tego dnia.')));
}

function place(x) {
  const lo = scene.xOf(scene.first()), hi = scene.xOf(data.days.length - 1);
  x = Math.max(lo, Math.min(hi, x));
  const i = scene.indexAt(x), y = Math.min(scene.yOf(i) - scene.state.r * 0.12, scene.floor());
  const prev = scene.state.lens;
  scene.state.lens = { x, y: prev && !calm ? prev.y + (y - prev.y) * 0.35 : y, to: y };
  lens.style.transform = `translate(${x - scene.state.r}px, ${scene.state.lens.y - scene.state.r}px)`;
  if (i !== sel) { sel = i; renderDay(); }
  scene.draw();
  cancelAnimationFrame(raf);
  if (Math.abs(scene.state.lens.y - y) > 0.5) raf = requestAnimationFrame(() => place(x));
}
const snap = () => place(scene.xOf(sel));

function glide(from, to) {
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - k, 3);
    if (drag) return;
    place(scene.xOf(from) + (scene.xOf(to) - scene.xOf(from)) * e);
    if (k < 1) requestAnimationFrame(step); else snap();
  };
  requestAnimationFrame(step);
}

let drag = false;
lens.addEventListener('pointerdown', (e) => { drag = true; lens.setPointerCapture(e.pointerId); });
lens.addEventListener('pointermove', (e) => drag && place(e.clientX));
for (const ev of ['pointerup', 'pointercancel']) lens.addEventListener(ev, () => { drag = false; snap(); });
lens.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7, Home: -1e4, End: 1e4 }[e.key];
  if (!step) return;
  e.preventDefault();
  const i = Math.max(scene.first(), Math.min(data.days.length - 1, sel + step));
  scene.state.lens = null;
  place(scene.xOf(i));
});
$('day').addEventListener('click', (e) => { // kliknięcie grzbietu przenosi soczewkę
  if (e.target === $('day') && Math.abs(e.clientY + scrollY - scene.state.lens.y) < 160) place(scene.xOf(scene.indexAt(e.clientX)));
});

// ---------- trendy ----------
const inner = (node) => { const s = getComputedStyle(node); return node.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); };

function renderTrends() {
  const root = $('trends'), ws = weeks(data.days), last = data.days.slice(-84);
  const main = el('div', { class: 'glass sheet' }), side = el('div', { class: 'glass sheet trio' });
  root.replaceChildren(main, side);
  const { svg, keys } = weekBars(ws, inner(main));
  const tot = ws.map((w) => keys.reduce((s, k) => s + w[k], 0));
  main.append(el('h2', {}, `${hm(tot.at(-1) * 60)} treningu w ostatnich 7 dniach`),
    el('p', { class: 'sub' }, `Średnia z 12 tygodni to ${hm(mean(tot) * 60)}.`), legend(keys), svg,
    table(['Tydzień do', ...keys.map((k) => KINDS[k].label)], ws.map((w) => [fmt(w.to, { day: 'numeric', month: 'short' }), ...keys.map((k) => hm(w[k] * 60))])));
  const latest = last.findLast((d) => d.hrv_low);
  for (const [label, key, show, band] of [
    ['HRV', 'hrv', (v) => `${num(v)} ms`, latest && [latest.hrv_low, latest.hrv_high]],
    ['Sen', 'sleep', hm], ['Tętno spoczynkowe', 'rhr', (v) => num(v)]]) {
    const v = last.slice(-7).map((d) => d[key]).filter((x) => x != null), box = el('div');
    side.append(box);
    box.append(el('h3', {}, label, v.length ? el('strong', {}, show(mean(v))) : null), trend(last, key, box.clientWidth, show, band));
  }
  side.append(el('p', { class: 'sub' }, `Liczba i linia to średnia z 7 dni, kropki to pojedyncze dni.${latest ? ' Pas przy HRV to Twoja norma według Garmina.' : ''}`));
}

// ---------- siła ----------
function renderStrength() {
  const root = $('strength'), ls = lifts(data.days).slice(0, 7), ms = muscleSets(data.days).slice(0, 10);
  if (!ls.length && !ms.length) {
    root.replaceChildren(el('div', { class: 'glass sheet' }, el('h2', {}, 'Tu pojawią się treningi siłowe z Hevy'), el('p', { class: 'sub' }, 'Dodaj klucz Hevy w ustawieniach repozytorium, a dane dojdą przy następnym odświeżeniu.')));
    return;
  }
  const from = data.days.length - 84, to = data.days.length - 1, top = Math.max(...ms.map((m) => Math.max(m.now, m.avg)), 1);
  root.replaceChildren(
    el('div', { class: 'glass sheet' }, el('h2', {}, 'Szacowany maks na jedno powtórzenie'), el('p', { class: 'sub' }, 'Ostatnie 12 tygodni. Zmiana liczona od pierwszego treningu w tym okresie.'),
      el('ul', { class: 'lifts' }, ls.map(({ title, pts }) => {
        const diff = pts.at(-1).v - pts[0].v;
        return el('li', {}, el('span', {}, title), spark(pts, from, to), el('strong', {}, `${num(pts.at(-1).v)} kg`), el('small', {}, Math.abs(diff) < 0.5 ? 'bez zmian' : `${diff > 0 ? '+' : '−'}${num(Math.abs(diff), 1)} kg`));
      }))),
    el('div', { class: 'glass sheet' }, el('h2', {}, 'Serie w ostatnich 7 dniach'), el('p', { class: 'sub' }, 'Kreska to Twoja średnia tygodniowa z poprzednich 4 tygodni.'),
      el('ul', { class: 'muscles' }, ms.map((m) => {
        const li = el('li', {}, el('span', {}, m.label), el('div', {}, el('i', { style: `width:${(m.now / top) * 100}%` }), el('b', { style: `left:${(m.avg / top) * 100}%` })), el('strong', {}, String(m.now)));
        hint(li, `${m.label}: ${m.now} ${plural(m.now, 'seria', 'serie', 'serii')}, średnio ${num(m.avg, 1)}`);
        return li;
      }))));
}

// ---------- nawigacja ----------
const RENDER = { day: () => { scene.state.lens = null; snap(); }, trends: renderTrends, strength: renderStrength };
function go(view) {
  document.body.dataset.view = view;
  for (const v of Object.keys(RENDER)) $(v).hidden = v !== view;
  for (const b of $('tabs').children) b.dataset.go === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  $('date').textContent = view === 'day' ? fmt(data.days[sel].date, { weekday: 'long', day: 'numeric', month: 'long' }) : view === 'trends' ? 'Trendy' : 'Siła';
  scrollTo(0, 0);
  scene.layout();
  RENDER[view]();
  glaze();
}
$('tabs').addEventListener('click', (e) => e.target.dataset.go && go(e.target.dataset.go));

function renderStatus() {
  const bad = Object.values(data.sources).some((s) => s.state === 'error');
  const at = new Date(data.generated_at), today = at.toDateString() === new Date().toDateString();
  $('status').textContent = data.demo ? 'Dane przykładowe' : bad ? 'Problem z danymi' : today ? `Dziś ${at.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}` : at.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
  const when = (s) => s.at ? new Date(s.at).toLocaleString('pl-PL', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
  const lock = el('button', { class: 'quiet' }, 'Zablokuj na tym urządzeniu'), close = el('button', { class: 'primary' }, 'Zamknij');
  lock.onclick = async () => { await forget(); location.reload(); };
  close.onclick = () => $('sources').close();
  $('sources').replaceChildren(el('h2', { id: 'sources-title' }, data.demo ? 'To są dane przykładowe' : 'Źródła danych'),
    data.demo ? el('p', {}, 'Liczby są wymyślone. Zastąpią je Twoje dane, gdy klucze i hasło trafią do sekretów repozytorium.')
      : el('ul', {}, Object.entries(data.sources).map(([k, s]) => el('li', {}, el('strong', {}, SOURCE[k]),
        el('span', {}, s.state === 'ok' ? `Pobrano ${when(s)}` : s.state === 'off' ? 'Niepodłączone' : `${s.message}${s.at ? ` Ostatnie dane: ${when(s)}.` : ''}`),
        s.state === 'ok' && s.message && el('span', {}, s.message)))),
    el('div', { class: 'row' }, !data.demo && lock, close));
}
$('status').onclick = () => $('sources').showModal();
$('sources').addEventListener('click', (e) => e.target === $('sources') && $('sources').close());

function start(raw) {
  data = prepare(raw);
  $('lock').hidden = true; $('app').hidden = $('tabs').hidden = false;
  scene.setDays(data.days);
  sel = data.days.length - 1;
  renderStatus(); renderDay(); go('day');
  if (!calm) { scene.state.lens = null; glide(Math.max(scene.first(), sel - 24), sel); }
}

let rs;
addEventListener('resize', () => {
  clearTimeout(rs);
  rs = setTimeout(() => {
    scene.layout();
    if (!data) return;
    sel = Math.max(sel, scene.first());
    RENDER[document.body.dataset.view](); glaze();
  }, 80);
});

const get = async (url) => { const r = await fetch(url, { cache: 'no-cache' }); return r.ok ? r.json() : null; };

async function boot() {
  scene.layout(); glaze();
  const box = await get('data/data.enc.json');
  if (!box) return start(await get('data/demo.json'));
  const known = await openRemembered(box);
  if (known) return start(known);
  $('lock').hidden = false; $('password').focus();
  $('lock').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('lock').querySelector('button');
    btn.disabled = true; btn.textContent = 'Otwieram'; $('lock-error').textContent = '';
    try { start(await openWith($('password').value, box, $('remember').checked)); $('password').value = ''; }
    catch { $('lock-error').textContent = 'To hasło nie pasuje. Sprawdź wielkość liter i spróbuj ponownie.'; $('password').select(); }
    btn.disabled = false; btn.textContent = 'Otwórz';
  });
}
document.fonts.ready.then(() => scene.draw());
boot();
