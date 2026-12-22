import { el, icon } from '../charts.js';
import { THEMES, VIVID, options, save } from '../themes.js';
import { NAME, S, act, head, note, segments, synced, tile, when } from '../ui.js';
import { forget } from '../vault.js';

export function settings(repaint) {
  const T = THEMES[options.theme], days = S.data.days.slice(-90), acts = days.flatMap((d) => d.acts), count = (key) => days.filter((d) => d[key] != null).length;
  head('Ustawienia', [T.name], ['to Twój obecny styl.'], ['ustawienia zapisują się na tym urządzeniu'], el('p', { class: 'sync' }, el('i'), synced()));
  const themes = el('div', { class: 'themes' }, Object.entries(THEMES).map(([k, t]) => act(`styl-${k}`, { 'aria-pressed': String(k === options.theme), class: `theme ${k}` },
    [el('span', { class: 'thumb', style: t.photo ? `background-image:url(tla/${k}-mini.webp)` : null }, k === options.theme && icon('check')), el('span', {}, t.name), el('span', { class: 'dots', 'aria-hidden': 'true' }, t.colors.map((c) => el('i', { style: `background:${c}` })))], () => { save({ theme: k }); repaint(); })));
  const range = el('input', { id: 'range', type: 'range', min: 0, max: 100, value: options.clear }), out = el('output', { for: 'range' }, `${options.clear}%`);
  range.addEventListener('input', () => { save({ clear: +range.value }); out.textContent = `${range.value}%`; repaint(); });
  const lock = el('button', { class: 'pill' }, 'Zablokuj stronę');
  lock.onclick = async () => { await forget(); location.reload(); };
  const what = { garmin: () => `sen ${count('sleep')}, HRV ${count('hrv')} z 90 nocy`, strava: () => `${acts.filter((a) => a.sources.includes('strava')).length} treningów z 90 dni`, hevy: () => `${acts.filter((a) => a.sources.includes('hevy')).length} treningów z 90 dni` };
  return [
    tile('Styl', `${Object.keys(THEMES).length} do wyboru`, 'full', themes),
    tile('Kolory wykresów', null, 'ca', segments('Kolory', Object.fromEntries(Object.entries(VIVID).map(([k, [n]]) => [k, n])), options.vivid, (k) => { save({ vivid: k }); repaint(); }),
      el('div', { class: 'swatches', 'aria-hidden': 'true' }, [...'abcde'].map((c, i) => el('i', { class: `c${c}`, style: `height:${[100, 72, 88, 58, 80][i]}%` }))), note('Każda dana ma swój stały kolor: sen zawsze ten sam, tętno zawsze ten sam.')),
    tile('Szkło', null, 'cd', el('label', { for: 'range' }, 'Przezroczystość', out), range, el('p', { class: 'ends' }, el('span', {}, 'mleczne'), el('span', {}, 'przezroczyste')), note('Przesuwaj i patrz na kafelki obok.')),
    tile('Mapa', null, 'ce', segments('Mapa', { on: 'Włączona', off: 'Wyłączona' }, options.map ? 'on' : 'off', (k) => save({ map: k === 'on' })),
      note('Mapę daje OpenFreeMap. Widzi, jaki fragment mapy oglądasz, ale nie dostaje Twojej trasy ani danych. Po wyłączeniu zostaje sam kształt trasy.')),
    tile('Źródła danych', '7 razy dziennie', 'two feeds', el('ul', {}, Object.entries(S.data.sources).map(([k, s]) => el('li', { class: s.state }, el('i'), el('div', {}, el('b', {}, NAME[k]), el('small', {}, s.state === 'off' ? 'niepodłączone' : what[k]())), el('small', {}, s.state === 'error' ? 'problem' : s.at ? when(s.at) : ''), s.message && el('p', { class: 'warn' }, s.message))))),
    tile('To urządzenie', null, 'device', note(S.data.demo ? 'To dane przykładowe. Hasło nie jest potrzebne.' : 'Strona pamięta hasło tylko tutaj. Po zablokowaniu poprosi o nie ponownie.'), S.data.demo ? null : lock),
  ];
}
