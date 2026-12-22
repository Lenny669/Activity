export const KINDS = {
  run: { label: 'Bieg', color: '#e76624' },
  ride: { label: 'Rower', color: '#338ced' },
  strength: { label: 'Siłownia', color: '#00a888' },
  other: { label: 'Inne', color: '#b4bec7' },
};
export const MUSCLES = {
  chest: 'Klatka', shoulders: 'Barki', triceps: 'Triceps', biceps: 'Biceps', lats: 'Najszerszy grzbietu', upper_back: 'Górne plecy',
  lower_back: 'Dolne plecy', traps: 'Kaptury', quadriceps: 'Czworogłowe', hamstrings: 'Dwugłowe uda', glutes: 'Pośladki',
  calves: 'Łydki', abdominals: 'Brzuch', forearms: 'Przedramiona', adductors: 'Przywodziciele', abductors: 'Odwodziciele',
  neck: 'Szyja', cardio: 'Cardio', full_body: 'Całe ciało', other: 'Inne',
};

export const num = (v, d = 0) => v.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
export const hm = (m) => { m = Math.round(m); const h = Math.floor(m / 60); return h ? `${h}\u00a0h${m % 60 ? `\u00a0${m % 60}\u00a0min` : ''}` : `${m}\u00a0min`; };
export const asDate = (iso) => new Date(`${iso}T12:00:00`);
export const fmt = (iso, o) => asDate(iso).toLocaleDateString('pl-PL', o);
export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const plural = (n, one, few, many) => {
  if (n === 1) return one;
  const t = n % 10, h = n % 100;
  return t >= 2 && t <= 4 && (h < 12 || h > 14) ? few : many;
};
const quant = (s, p) => s[Math.round((s.length - 1) * p)];

export function prepare(raw) {
  const byDate = new Map();
  for (const a of raw.activities) (byDate.get(a.date) ?? byDate.set(a.date, []).get(a.date)).push(a);
  const days = raw.days.map((d, i) => {
    const acts = byDate.get(d.date) ?? [];
    return { ...d, i, acts, load: acts.reduce((s, a) => s + a.min, 0) };
  });
  return { ...raw, days };
}

// Twoja norma: środkowe 60% wartości z 60 dni przed wybranym dniem.
export function norm(days, i, key) {
  const v = days.slice(Math.max(0, i - 60), i).map((d) => d[key]).filter((x) => x != null).sort((a, b) => a - b);
  if (v.length < 14) return null;
  return { min: v[0], max: v.at(-1), lo: quant(v, 0.2), hi: quant(v, 0.8), mid: quant(v, 0.5) };
}

const acc = { run: 'biegu', ride: 'na rowerze' };
function training(acts) {
  const parts = [];
  for (const k of ['run', 'ride']) {
    const km = acts.filter((a) => a.kind === k).reduce((s, a) => s + (a.km ?? 0), 0);
    if (km) parts.push(`${num(km, 1)}\u00a0km ${acc[k]}`);
  }
  const rest = acts.filter((a) => a.kind === 'strength' || a.kind === 'other' || !a.km);
  for (const a of rest) parts.push(a.sets ? `${a.sets} ${plural(a.sets, 'seria', 'serie', 'serii')} na siłowni` : `${hm(a.min)}: ${a.name}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} i ${parts.at(-1)}` : parts[0];
}

export function sentence(days, i) {
  const d = days[i], out = [];
  if (d.sleep) {
    const n = norm(days, i, 'sleep');
    const word = !n ? 'Sen' : d.sleep < n.lo ? 'Krótka noc' : d.sleep > n.hi ? 'Długa noc' : 'Zwykła noc';
    out.push(`${word}: ${hm(d.sleep)}.`);
  }
  if (d.hrv) {
    const n = d.hrv_low ? { lo: d.hrv_low, hi: d.hrv_high } : norm(days, i, 'hrv');
    if (n) out.push(d.hrv < n.lo ? 'HRV poniżej normy.' : d.hrv > n.hi ? 'HRV powyżej normy.' : 'HRV w\u00a0normie.');
  }
  if (d.acts.length) {
    const t = training(d.acts);
    out.push(`${t[0].toUpperCase()}${t.slice(1)}.`);
  } else out.push(i === days.length - 1 ? 'Dziś jeszcze bez treningu.' : 'Dzień bez treningu.');
  return out.join(' ');
}

export function weeks(days, n = 12) {
  const out = [];
  for (let end = days.length; end > 0 && out.length < n; end -= 7) {
    const span = days.slice(Math.max(0, end - 7), end), w = { from: span[0].date, to: span.at(-1).date, run: 0, ride: 0, strength: 0, other: 0 };
    for (const d of span) for (const a of d.acts) w[a.kind] += a.min / 60;
    out.unshift(w);
  }
  return out;
}

export const oneRm = ([kg, reps]) => (reps > 0 && reps <= 12 ? (reps === 1 ? kg : kg * (1 + reps / 30)) : 0);

export function lifts(days, n = 84) {
  const m = new Map();
  for (const d of days.slice(-n)) for (const a of d.acts) for (const e of a.exercises ?? []) {
    const best = Math.max(...e.sets.map(oneRm));
    if (best > 0) (m.get(e.title) ?? m.set(e.title, []).get(e.title)).push({ date: d.date, i: d.i, v: best });
  }
  return [...m].map(([title, pts]) => ({ title, pts })).filter((l) => l.pts.length > 2).sort((a, b) => b.pts.length - a.pts.length || b.pts.at(-1).v - a.pts.at(-1).v);
}

export function muscleSets(days) {
  const sum = (span) => {
    const o = {};
    for (const d of span) for (const a of d.acts) for (const e of a.exercises ?? []) o[e.muscle] = (o[e.muscle] ?? 0) + e.sets.length;
    return o;
  };
  const now = sum(days.slice(-7)), before = sum(days.slice(-35, -7));
  return [...new Set([...Object.keys(now), ...Object.keys(before)])]
    .map((k) => ({ label: MUSCLES[k] ?? k, now: now[k] ?? 0, avg: (before[k] ?? 0) / 4 }))
    .sort((a, b) => b.now - a.now || b.avg - a.avg);
}
