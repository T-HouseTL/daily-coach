// While the app is open, a medicine or reminder time also rings here and stays on the screen until it is answered.
// On a closed phone the calendar does it.
import { dateKey, schedule } from './core.js';
import { settingsOf, statusOf, dayRecord } from './data.js';
import { openReminders, markId } from './reminders.js';
import { notify } from './nudge.js';
import { signal } from './sound.js';
import { h, hhmm } from './ui.js';

// items(day): what is still open on that day, each {id, time, title}.
function watch(store, main, { items, label, link, notice }) {
  const told = new Map(); // day, item and time that rang here, so a dose moved to a later time rings again
  const bar = h('div', { class: 'medbar', role: 'alert', hidden: true });
  main.before(bar);
  let from = hhmm(new Date()), last = dateKey(new Date()), shown = '';
  const key = (day) => (i) => `${day} ${i.time} ${i.id}`;
  // Home lists every open item itself, so the bar is for the other screens.
  function draw() {
    const day = dateKey(new Date()), here = new Set(items(day).map(key(day)));
    const open = [...told].filter(([k]) => here.has(k)).map(([, i]) => i.title);
    const text = /^#?\/?$/.test(location.hash) ? '' : open.join('. ');
    bar.hidden = !text;
    if (text === shown) return;
    shown = text;
    bar.replaceChildren(h('span', { class: 'grow' }, `${label}: ${text}`), h('a', { href: link }, 'Answer on Home'));
  }
  setInterval(() => {
    const now = new Date(), day = dateKey(now), at = hhmm(now);
    if (day !== last) { last = day; from = '00:00'; }
    const due = items(day).filter((i) => i.time >= from && i.time <= at && !told.has(key(day)(i)));
    if (at > from) from = at;
    if (due.length) {
      for (const i of due) told.set(key(day)(i), i);
      signal();
      notify('Daily Coach', notice); // no name on a screen others may see
      window.dispatchEvent(new Event('medicine'));
    }
    draw();
  }, 15000);
  store.onChange(draw);
  window.addEventListener('hashchange', draw);
}

export function watchMeds(store, main) {
  watch(store, main, {
    label: 'Medicine time', link: '#/', notice: 'It is time for your medicine.',
    items: (day) => {
      const status = statusOf(store.state, day);
      return schedule(settingsOf(store.state), day, dayRecord(store.state, day)).filter((i) => i.kind === 'med' && !status[i.id]);
    },
  });
  watch(store, main, {
    label: 'Reminder', link: '#/', notice: 'You have a reminder.',
    items: (day) => openReminders(store.state, settingsOf(store.state), day)
      .filter((r) => (r.moved > r.occ ? r.moved : r.occ) === day).map((r) => ({ id: markId(r.id, r.occ), time: r.time, title: r.name })),
  });
}
