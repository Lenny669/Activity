import { hideTip } from './charts.js';
import './activity.js';
import { glaze, setHaze } from './glass.js';
import { sweep } from './map.js';
import { prepare } from './model.js';
import { paint } from './themes.js';
import { $, S } from './ui.js';
import { openRemembered, openWith } from './vault.js';
import { calendar } from './views/calendar.js';
import { finds } from './views/finds.js';
import { goals } from './views/goals.js';
import { health } from './views/health.js';
import { settings } from './views/settings.js';
import { today } from './views/today.js';
import { workouts } from './views/workouts.js';

const VIEWS = { today, health, workouts, calendar, goals, finds, settings }, repaint = () => paint(setHaze);
S.render = () => {
  hideTip();
  $('grid').className = S.view;
  $('grid').replaceChildren(...VIEWS[S.view](repaint));
  for (const b of document.querySelectorAll('[data-go]')) b.dataset.go === S.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  $('more').classList.toggle('on', ['goals', 'finds', 'settings'].includes(S.view));
  sweep(); glaze();
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (!b) return;
  if ($('menu').matches(':popover-open')) $('menu').hidePopover();
  S.view = b.dataset.go; scrollTo(0, 0); intro(); S.render();
});
let timer;
function intro() { document.body.classList.add('intro'); clearTimeout(timer); timer = setTimeout(() => document.body.classList.remove('intro'), 1300); }

function start(raw) {
  S.data = prepare(raw);
  S.sel = S.data.days.length - 1;
  const bad = Object.values(S.data.sources).some((s) => s.state === 'error');
  $('dot').className = bad ? 'bad' : ''; $('dot').title = bad ? 'Jedno ze źródeł ma problem' : 'Dane są aktualne';
  $('lock').hidden = true; $('app').hidden = $('rail').hidden = false;
  intro(); S.render();
}
repaint();
matchMedia('(max-width: 699px) and (orientation: portrait)').addEventListener('change', repaint);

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
