import { dateKey } from './core.js';
// Start, hash router and what connects the parts.
import { h, icon, toast, cheer } from './ui.js';
import { createStore, keepStorage } from './store.js';
import { createSync } from './sync.js';
import { configure, unlock } from './sound.js';
import { settingsOf } from './data.js';
import { createDesk } from './desk.js';
import { createPraise } from './praise.js';
import { today } from './screens/today.js';
import { player } from './screens/player.js';
import { breathe } from './screens/breathe.js';
import { fast } from './screens/fast.js';
import { moves } from './screens/moves.js';
import { plan } from './screens/plan.js';
import { quit } from './screens/quit.js';
import { habits } from './screens/habits.js';
import { meditate } from './screens/meditate.js';
import { meds } from './screens/meds.js';
import { cycle } from './screens/cycle.js';
import { reminders } from './screens/reminders.js';
import { pressure } from './screens/pressure.js';
import { doctor } from './screens/doctor.js';
import { weekLetter } from './screens/letter.js';
import { friends } from './screens/friends.js';
import { watchMeds } from './medalert.js';
import { body } from './screens/body.js';
import { eyes } from './screens/eyes.js';
import { food } from './screens/food.js';
import { progress } from './screens/progress.js';
import { weight } from './screens/weight.js';
import { settings } from './screens/settings.js';
import { firstrun } from './screens/firstrun.js';

// Private windows may refuse storage; the app then says that nothing is saved.
const storage = (() => {
  try { return window.localStorage; } catch {
    return { getItem: () => null, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} };
  }
})();

const store = createStore(storage);
const sync = createSync(store, storage);
const main = document.getElementById('main');
const nav = document.getElementById('nav');
// live screens redraw when data changes; the others run their own timers
const ROUTES = { '': [today, true], do: [player, false], breathe: [breathe, false], fast: [fast, true], moves: [moves, false], plan: [plan, false], quit: [quit, false], habits: [habits, false], meditate: [meditate, false], meds: [meds, false], reminders: [reminders, false], pressure: [pressure, false], doctor: [doctor, false], letter: [weekLetter, false], friends: [friends, false], period: [cycle, false], body: [body, true], food: [food, false], eyes: [eyes, false], progress: [progress, true], weight: [weight, true], settings: [settings, false] };
let cleanup = null;
let drawn = ''; // the day the page was drawn on

const ctx = {
  store, sync,
  go: (hash) => { if (location.hash === hash) render(); else location.hash = hash; },
  rerender: () => render(true),
  read: (k) => { try { return storage.getItem(k); } catch { return null; } },
  write: (k, v) => { try { storage.setItem(k, v); } catch { /* the backup file itself was still made */ } },
};
ctx.praise = createPraise({ store, read: ctx.read, write: ctx.write, show: cheer });
const route = () => location.hash.replace(/^#\/?/, '').split('/');
ctx.desk = createDesk({ store, go: ctx.go, changed: () => refresh(), read: ctx.read, write: ctx.write });

function render(keepPlace = false) {
  const [name, ...params] = route();
  const first = !settingsOf(store.state).setupDone;
  const [screen] = first ? [firstrun] : ROUTES[name] || ROUTES[''];
  const y = window.scrollY;
  drawn = dateKey(new Date());
  ctx.fresh = !keepPlace; // opened anew, not redrawn
  cleanup?.();
  cleanup = null;
  main.replaceChildren();
  cleanup = screen(main, ctx, params) || null;
  nav.hidden = first;
  document.getElementById('gear').hidden = first;
  for (const a of nav.querySelectorAll('a')) {
    const here = a.dataset.route === name;
    if (here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, keepPlace ? y : 0);
}

// These pages write to the day they were drawn on. Left open past midnight, the first tap only brings them to the new day.
const DATED = ['friends', 'pressure', 'reminders', 'meds', 'habits', 'period', 'quit'];
main.addEventListener('click', (e) => {
  if (drawn === dateKey(new Date()) || !DATED.includes(route()[0])) return;
  e.preventDefault();
  e.stopPropagation();
  toast('A new day has begun. Please tap again.');
  render(true);
}, true);

function refresh() {
  const [name] = route();
  if (!settingsOf(store.state).setupDone) return;
  const live = (ROUTES[name] || ROUTES[''])[1];
  if (live && !main.contains(document.activeElement?.closest('input[type="number"], input[type="time"], input[type="datetime-local"], select'))) render(true);
}

nav.append(...[['', 'today', 'Home'], ['breathe', 'breathe', 'Breathe'], ['fast', 'fast', 'Fast'], ['moves', 'moves', 'Moves'], ['progress', 'progress', 'Progress']]
  .map(([r, i, label]) => h('a', { href: `#/${r}`, 'data-route': r }, icon(i), h('span', null, label))));
document.getElementById('gear').append(icon('settings'), h('span', null, 'Settings'));

watchMeds(store, main);
window.addEventListener('medicine', () => refresh());
const applySettings = () => {
  const set = settingsOf(store.state);
  configure(set);
  document.documentElement.toggleAttribute('data-gentle', !!set.gentle);
};
applySettings();
document.addEventListener('pointerdown', () => { unlock(); ctx.desk.back(); });
document.addEventListener('keydown', () => { unlock(); ctx.desk.back(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  ctx.desk.back();
  sync.run();
  refresh();
});
window.addEventListener('hashchange', () => render());
window.addEventListener('storage', () => { store.reload(); refresh(); });
store.onChange(({ local }) => {
  applySettings();
  if (local) sync.soon();
  // after the current click handler has finished with the page
  queueMicrotask(refresh);
});
sync.onStatus(() => { if (route()[0] === 'settings') render(true); else refresh(); });
setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('.overlay')) refresh(); }, 30000);

ctx.desk.auto();
render();
keepStorage();
sync.run();

if ('serviceWorker' in navigator && window.isSecureContext) {
  const hadWorker = !!navigator.serviceWorker.controller;
  let asked = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (worker) => {
      const bar = document.getElementById('update');
      bar.hidden = false;
      bar.querySelector('button').onclick = () => { asked = true; worker.postMessage('skipWaiting'); };
    };
    if (reg.waiting && hadWorker) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
  }).catch(() => { /* the app still works online */ });
}
