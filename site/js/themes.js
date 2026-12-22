// Gotowe style: tło, odcień szkła i pięć kolorów wykresów. Kolory a–e muszą się od siebie odróżniać.
// a: gotowość i trening, b: sen, c: tętno i stres, d: HRV i rower, e: kroki i siłownia
export const THEMES = {
  jezioro: { name: 'Jezioro', map: 'dark', light: false, photo: true, tint: ['38 66 94', '24 38 52'], active: '#14235f', logo: '#5b83ff', colors: ['#56c2ff', '#b9a5ff', '#ff8a70', '#7be8a8', '#ffd166'],
    wash: 'linear-gradient(rgba(26,60,96,.68),rgba(30,64,98,.54) 45%,rgba(12,24,34,.5) 72%,rgba(8,14,20,.82))' },
  dolina: { name: 'Dolina', map: 'dark', light: false, photo: true, tint: ['58 52 46', '28 30 28'], active: '#5a2f1c', logo: '#c8792e', colors: ['#ffb657', '#b4a8ff', '#ff7f78', '#7cc8ff', '#d5f09a'],
    wash: 'linear-gradient(rgba(24,30,38,.5),rgba(40,34,30,.38) 50%,rgba(16,16,14,.78))' },
  noc: { name: 'Noc', map: 'dark', light: false, photo: true, tint: ['32 48 68', '14 22 34'], active: '#1c2f63', logo: '#4f74d8', colors: ['#8fb8ff', '#c9a8ff', '#ff9a94', '#7fe8c8', '#ffdf8c'],
    wash: 'linear-gradient(rgba(10,20,36,.5),rgba(14,24,40,.4) 50%,rgba(6,10,18,.75))' },
  paproc: { name: 'Paproć', map: 'dark', light: false, photo: true, tint: ['24 52 38', '10 24 18'], active: '#0d4a2c', logo: '#2f9a5a', colors: ['#8fe388', '#c0b4ff', '#ff9b7a', '#79c4ff', '#ffd76a'],
    wash: 'linear-gradient(rgba(6,24,16,.5),rgba(8,26,18,.35) 50%,rgba(4,12,8,.7))' },
  fala: { name: 'Fala', map: 'dark', light: false, photo: true, tint: ['18 78 106', '12 48 70'], active: '#083a5c', logo: '#1693b8', colors: ['#6fe6f0', '#c8b4ff', '#ff9a5c', '#f7f0a0', '#ff9fd0'],
    wash: 'linear-gradient(rgba(6,60,92,.55),rgba(12,70,100,.62) 50%,rgba(8,40,62,.86))' },
  kanion: { name: 'Kanion', map: 'dark', light: false, photo: true, tint: ['84 40 48', '44 20 40'], active: '#6b1f3a', logo: '#d9623a', colors: ['#ffae57', '#c9a2ff', '#ff7d8c', '#5fd4d8', '#fff0a8'],
    wash: 'linear-gradient(rgba(46,14,34,.52),rgba(60,20,34,.42) 50%,rgba(26,8,22,.76))' },
  pomost: { name: 'Pomost', map: 'dark', light: false, photo: true, tint: ['70 54 92', '26 34 58'], active: '#4a2566', logo: '#c45f86', colors: ['#ff9d7a', '#b9a5ff', '#ff6f9c', '#7fd8e8', '#ffe08a'],
    wash: 'linear-gradient(rgba(44,26,66,.45),rgba(50,36,68,.3) 50%,rgba(12,18,32,.72))' },
  dalia: { name: 'Dalia', map: 'dark', light: false, photo: true, tint: ['58 40 104', '30 20 66'], active: '#5c1d6a', logo: '#c94a96', colors: ['#ff86c0', '#a99bff', '#ffa370', '#6fd6ff', '#ffe68a'],
    wash: 'linear-gradient(rgba(26,14,64,.5),rgba(34,18,76,.38) 50%,rgba(16,8,40,.7))' },
  zorza: { name: 'Zorza', map: 'dark', light: false, photo: false, tint: ['26 50 84', '14 26 52'], active: '#123a5e', logo: '#2bb58a', colors: ['#6ff0b8', '#b79cff', '#ff8f9c', '#6fc9ff', '#f7e27a'] },
  grafit: { name: 'Grafit', map: 'dark', light: false, photo: false, tint: ['44 47 54', '28 30 35'], active: '#2f4f8f', logo: '#4a78d0', colors: ['#6ea8ff', '#c0a6ff', '#ff8b78', '#5fd0c8', '#f5cf7a'] },
  platki: { name: 'Płatki', map: 'positron', light: true, photo: true, tint: ['255 255 255', '255 255 255'], active: '#7a3c00', logo: '#e08a1e', colors: ['#d96a00', '#5b50c8', '#c2304e', '#00877f', '#a98500'],
    wash: 'linear-gradient(rgba(240,246,247,.5),rgba(240,246,247,.35))' },
  pastel: { name: 'Pastel', map: 'positron', light: true, photo: true, tint: ['255 255 255', '255 252 254'], active: '#4a2a86', logo: '#8a5fd0', colors: ['#7a4fc4', '#0b7fa6', '#cf3f6e', '#00877f', '#c26a00'],
    wash: 'linear-gradient(rgba(235,246,248,.45),rgba(250,238,244,.4))' },
};
// Kolory można dobrać osobno od tła. „auto” bierze je z tła.
export const PALETTES = { auto: 'Jak tło', jezioro: 'Lazur', dolina: 'Miód', noc: 'Szafir', paproc: 'Zieleń', fala: 'Laguna', kanion: 'Ogień', pomost: 'Koral', dalia: 'Fuksja', zorza: 'Mięta', grafit: 'Stal', platki: 'Pomarańcza', pastel: 'Fiolet' };
// Style kafelków. Wygląd każdego jest w style.css pod [data-tile="…"].
export const TILES = { szklo: 'Szkło', krople: 'Krople', kanty: 'Kanty', kontur: 'Kontur', neon: 'Neon', karty: 'Karty', barwne: 'Barwne', plaskie: 'Płaskie' };
// Paleta z ciemnego tła na jasnym byłaby nieczytelna (i odwrotnie), więc zmienia się jej jasność, a odcień zostaje.
export function hues(palette = options.palette) {
  const t = THEMES[options.theme], p = THEMES[palette] ?? t;
  return p.light === t.light ? p.colors : p.colors.map((c) => `oklch(from ${c} ${t.light ? 0.54 : 0.79} ${t.light ? 'c' : 'calc(c * .85)'} h)`);
}
export const VIVID = { white: ['Białe', 0], soft: ['Stonowane', 0.5], full: ['Żywe', 1] };

const KEY = 'ustawienia';
export const options = { theme: 'jezioro', palette: 'auto', tile: 'szklo', vivid: 'full', clear: matchMedia('(prefers-reduced-transparency: reduce)').matches ? 0 : 65, map: true };
try {
  const old = localStorage.getItem('szklo');
  if (old !== null) options.clear = +old;
  Object.assign(options, JSON.parse(localStorage.getItem(KEY)) ?? {});
} catch { /* prywatne okno */ }
if (!THEMES[options.theme]) options.theme = 'jezioro';
if (!PALETTES[options.palette]) options.palette = 'auto';
if (!TILES[options.tile]) options.tile = 'szklo';
if (!VIVID[options.vivid]) options.vivid = 'full';
if (!(options.clear >= 0 && options.clear <= 100)) options.clear = 65;

export function save(change) {
  Object.assign(options, change);
  try { localStorage.setItem(KEY, JSON.stringify(options)); } catch { /* prywatne okno */ }
}

export function paint(setHaze) {
  const t = THEMES[options.theme], accent = THEMES[options.palette] ?? t, colors = hues(), root = document.documentElement, set = (k, v) => root.style.setProperty(k, v);
  root.dataset.theme = options.theme; root.dataset.tile = options.tile; root.classList.toggle('light', t.light);
  [...'abcde'].forEach((k, i) => set(`--${k}`, colors[i]));
  set('--vivid', `${VIVID[options.vivid][1] * 100}%`); set('--clear', options.clear / 100);
  set('--t1', t.tint[0]); set('--t2', t.tint[1]); set('--active', accent.active); set('--logo', accent.logo);
  const photo = document.getElementById('photo'), narrow = matchMedia('(max-width: 699px) and (orientation: portrait)').matches;
  photo.style.backgroundImage = t.photo ? `${t.wash}, url(tla/${options.theme}${narrow ? '-telefon' : ''}.webp)` : '';
  document.querySelector('meta[name="theme-color"]').content = t.active;
  setHaze(20 - 0.19 * options.clear);
}
