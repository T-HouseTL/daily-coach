// While the app is open, a medicine time also rings here and stays on the screen until it is answered.
// On a closed phone the calendar does it.
import { dateKey, schedule } from './core.js';
import { settingsOf, statusOf, dayRecord } from './data.js';
import { notify } from './nudge.js';
import { signal } from './sound.js';
import { h, hhmm } from './ui.js';

export function watchMeds(store, main) {
  const told = new Map(); // day, dose and time that rang here, so a dose moved to a later time rings again
  const bar = h('div', { class: 'medbar', role: 'alert', hidden: true });
  main.before(bar);
  let from = hhmm(new Date()), last = dateKey(new Date()), shown = '';
  const key = (day) => (i) => `${day} ${i.time} ${i.id}`;
  const items = (day) => schedule(settingsOf(store.state), day, dayRecord(store.state, day)).filter((i) => i.kind === 'med');
  // Home lists every open dose itself, so the bar is for the other screens.
  function draw() {
    const day = dateKey(new Date()), status = statusOf(store.state, day), here = new Set(items(day).map(key(day)));
    const open = [...told].filter(([k, i]) => here.has(k) && !status[i.id]).map(([, i]) => i.title);
    const text = /^#?\/?$/.test(location.hash) ? '' : open.join('. ');
    bar.hidden = !text;
    if (text === shown) return;
    shown = text;
    bar.replaceChildren(h('span', { class: 'grow' }, `Medicine time: ${text}`), h('a', { href: '#/' }, 'Answer on Home'));
  }
  setInterval(() => {
    const now = new Date(), day = dateKey(now), at = hhmm(now);
    if (day !== last) { last = day; from = '00:00'; }
    const status = statusOf(store.state, day);
    const due = items(day).filter((i) => i.time >= from && i.time <= at && !status[i.id] && !told.has(key(day)(i)));
    if (at > from) from = at;
    if (due.length) {
      for (const i of due) told.set(key(day)(i), i);
      signal();
      notify('Daily Coach', 'It is time for your medicine.'); // no name on a screen others may see
      window.dispatchEvent(new Event('medicine'));
    }
    draw();
  }, 15000);
  store.onChange(draw);
  window.addEventListener('hashchange', draw);
}
