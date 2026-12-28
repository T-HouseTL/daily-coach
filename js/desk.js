// Computer breaks on screen: the panel on Today and the break card. On a computer it runs by itself whenever the app is open.
import { h, button, icon, toast, hhmm } from './ui.js';
import { createNudge, notify } from './nudge.js';
import { dateKey } from './core.js';
import { ofKind, settingsOf } from './data.js';
import { beep, say, signal } from './sound.js';

const KEY = 'daily-coach-desk'; // this device only, never synced
export const isComputer = () => !/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)) && window.matchMedia('(pointer: fine)').matches;

export function createDesk({ store, go, changed, read, write }) {
  let turn = Math.floor(Date.now() / 3600000) % 10;
  let overlay = null, elsewhere = false;
  const settings = () => settingsOf(store.state);
  const close = () => { overlay?.remove(); overlay = null; };
  const saved = () => { try { return JSON.parse(read(KEY)); } catch { return null; } };

  function breakCard(unanswered) {
    close();
    // After three alerts without an answer only the message comes, without sound.
    if (unanswered <= 3) { signal(); setTimeout(() => say('Get up from the computer.'), 700); }
    notify('Get up from the computer', 'Then do the eye exercises. It takes about three minutes.');
    if (/^#\/?(do|eyes|breathe)/.test(location.hash)) return; // never cover a running exercise
    const mine = turn++;
    const answer = (event, then) => () => { nudge.send(event); close(); then?.(); };
    overlay = h('div', { class: 'overlay', role: 'alertdialog', 'aria-label': 'Break' },
      h('div', { class: 'sheet' },
        icon('eyes', 56), h('h2', null, 'Get up from the computer'),
        h('p', null, 'Eye exercises first, then one minute of movement.'),
        button('Start the eye exercises', answer('answer', () => go(`#/eyes/${mine}`)), 'primary big'),
        button('Only the movement', answer('answer', () => go(`#/do/break/${mine}`)), 'big'),
        h('div', { class: 'row' }, button('I did it', answer('answer', () => store.put(dateKey(new Date()), `eyes-${Date.now()}`, { n: 0 })), 'plain'), button('Snooze 10 min', answer('snooze'), 'plain'), button('In a meeting 1 h', answer('meeting'), 'plain'))));
    document.body.append(overlay);
    overlay.querySelector('button').focus();
  }

  const nudge = createNudge({
    every: () => settings().deskEvery,
    eyes: () => settings().eyeAlerts,
    keep: (state) => write(KEY, JSON.stringify(state)),
    onWarn: () => toast('Break in 30 seconds'),
    onDue: breakCard,
    onEye: () => { beep(520, 0.3); toast('Look 6 metres away for 20 seconds'); notify('Rest your eyes', 'Look 6 metres away for 20 seconds.'); },
    onChange: changed,
  });

  // With two windows open only the first one reminds.
  function begin(state) {
    if (!navigator.locks) { nudge.start(state); return; }
    navigator.locks.request(KEY, { ifAvailable: true }, (lock) => {
      elsewhere = !lock;
      if (!lock) { changed(); return undefined; }
      nudge.start(state);
      return new Promise(() => {}); // held until this window closes
    });
  }
  let begun = false;
  const start = (state) => { if (begun && !elsewhere) nudge.start(state); else { begun = true; begin(state); } };

  return {
    back: () => nudge.back(),
    auto() {
      const was = saved();
      if (isComputer() && was?.mode !== 'off' && settings().setupDone) start(was);
    },
    panel() {
      const { mode, at } = nudge.state, done = ofKind(store.state, dateKey(new Date()), 'eyes-').length;
      const now = button('Eye exercises now', () => go(`#/eyes/${turn++}`));
      if (!isComputer()) {
        return h('section', { class: 'desk' }, h('h2', { class: 'with-icon' }, icon('desk'), 'Computer breaks'),
          h('p', null, 'Open Daily Coach on your computer: it reminds you there. For alerts on this phone, add the breaks to your calendar.'),
          h('div', { class: 'row wrap' }, now, button('Calendar reminders', () => go('#/settings'))));
      }
      const text = elsewhere ? 'Running in another window.' : {
        off: 'Off on this computer.', running: `Next: ${hhmm(new Date(at))}, get up and do the eye exercises.`, paused: 'Paused',
        meeting: `In a meeting until ${hhmm(new Date(at))}`,
      }[mode];
      const act = (event) => () => { close(); nudge.send(event); };
      const alerts = window.Notification?.permission;
      return h('section', { class: 'desk' }, h('h2', { class: 'with-icon' }, icon('desk'), 'Computer breaks'),
        h('p', { role: 'status' }, text),
        elsewhere || mode === 'off' || alerts !== 'default' ? null : h('div', null, h('p', { class: 'warn' }, 'Alerts are not allowed yet, so you would only hear a sound.'),
          button('Allow alerts', () => Notification.requestPermission().then(() => changed()), 'primary')),
        alerts === 'denied' && mode !== 'off' ? h('p', { class: 'warn' }, 'The browser blocks alerts from this page. Allow them in the browser settings for this site.') : null,
        h('div', { class: 'row wrap' }, now, ...(elsewhere ? [] : mode === 'off'
          ? [button('Turn on', () => { start(); if (alerts === 'default') Notification.requestPermission().then(() => changed()); }, 'primary')]
          : [mode === 'paused' ? button('Resume', act('resume')) : button('Pause', act('pause')),
            button('In a meeting 1 h', act('meeting')), button('Turn off', act('stop'), 'plain')])),
        h('p', { class: 'quiet' }, `${done ? `Eye exercises today: ${done}. ` : ''}Keep this app open, it may stay behind other windows.`));
    },
  };
}
