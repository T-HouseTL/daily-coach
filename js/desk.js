// Desk mode on screen: the controls on Today and the break card.
import { h, button, toast, hhmm } from './ui.js';
import { createNudge, notify } from './nudge.js';
import { BREAK_MOVES } from './sessions.js';
import { settingsOf } from './data.js';
import { LIB } from './library.js';
import { beep, signal, unlock } from './sound.js';

export function createDesk({ store, go, changed }) {
  let turn = 0;
  let overlay = null;
  let count = null;
  const settings = () => settingsOf(store.state);

  const close = () => {
    clearInterval(count);
    overlay?.remove();
    overlay = null;
  };

  function breakCard() {
    close();
    signal();
    notify('Time for a break', 'Stand up and look 6 metres away.');
    const move = BREAK_MOVES[turn % BREAK_MOVES.length];
    const mine = turn++;
    const end = Date.now() + 20000;
    const num = h('p', { class: 'huge' }, '20');
    const answer = (event, then) => () => { nudge.send(event); close(); then?.(); };
    overlay = h('div', { class: 'overlay', role: 'alertdialog', 'aria-label': 'Break' },
      h('div', { class: 'sheet' },
        h('h2', null, 'Look at something 6 metres away'), num,
        h('p', null, `Then: ${LIB[move].name}`),
        button('Show me the move', answer('answer', () => go(`#/do/break/${mine}`)), 'primary big'),
        button('Done', answer('answer'), 'big'),
        h('div', { class: 'row' }, button('Snooze 10 min', answer('snooze'), 'plain'), button('In a meeting 1 h', answer('meeting'), 'plain'))));
    document.body.append(overlay);
    count = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      num.textContent = String(left);
      if (!left) { clearInterval(count); beep(); }
    }, 250);
  }

  const nudge = createNudge({
    every: () => settings().deskEvery,
    eyes: () => settings().eyeAlerts,
    onWarn: () => toast('Break in 30 seconds'),
    onDue: breakCard,
    onEye: () => { beep(520, 0.3); toast('Look 6 metres away for 20 seconds'); notify('Rest your eyes', 'Look 6 metres away for 20 seconds.'); },
    onChange: changed,
  });

  return {
    back: () => nudge.back(),
    panel() {
      const { mode, at } = nudge.state;
      const text = {
        off: 'A break reminder while you work.', running: `Next break at ${hhmm(new Date(at))}`, paused: 'Paused',
        meeting: `In a meeting until ${hhmm(new Date(at))}`, silent: 'Quiet until you are back',
      }[mode];
      const act = (event) => () => { close(); nudge.send(event); };
      return h('section', { class: 'block' }, h('h2', null, 'Desk mode'),
        h('p', { role: 'status' }, text),
        h('div', { class: 'row wrap' }, mode === 'off'
          ? button('Turn on', () => { unlock(); nudge.start(); })
          : [mode === 'paused' ? button('Resume', act('resume')) : button('Pause', act('pause')),
            button('Snooze 10 min', act('snooze')), button('In a meeting 1 h', act('meeting')), button('Turn off', act('stop'), 'plain')]),
        h('p', { class: 'quiet' }, 'Works only while this app stays open on a computer.'));
    },
  };
}
