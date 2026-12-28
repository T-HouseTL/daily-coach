// Desk mode: a break every n minutes while the app is open on a computer.
export const SNOOZE = 10 * 60000;
export const MEETING = 60 * 60000;
export const EYES = 20 * 60000;

// Pure state machine so the rules can be tested without a browser.
export function nudgeStep(state, event, now, every) {
  const next = (ms, mode = 'running') => ({ ...state, mode, at: now + ms });
  switch (event) {
    case 'start': case 'resume': return { ...next(every), unanswered: 0 };
    case 'stop': return { mode: 'off', at: 0, unanswered: 0 };
    case 'pause': return { ...state, mode: 'paused', at: 0 };
    case 'snooze': return { ...next(SNOOZE), unanswered: 0 };
    case 'meeting': return { ...next(MEETING, 'meeting'), unanswered: 0 };
    case 'answer': return { ...next(every), unanswered: 0 };
    case 'due': {
      const unanswered = state.unanswered + 1;
      // the third alert still sounds; after it, silence until the person is back
      return unanswered >= 3 ? { mode: 'silent', at: 0, unanswered } : { ...next(every), unanswered };
    }
    case 'back': return state.mode === 'silent' ? { ...next(every), unanswered: 0 } : state;
    default: return state;
  }
}

export function createNudge({ every, eyes, onWarn, onDue, onEye, onChange }) {
  let state = { mode: 'off', at: 0, unanswered: 0 };
  let worker = null;
  let eyeAt = 0;

  const arm = () => {
    const timers = [];
    const active = state.mode === 'running' || state.mode === 'meeting';
    if (active) timers.push({ name: 'break', at: state.at, warn: state.mode === 'running' });
    if (eyes() && state.mode === 'running') {
      if (eyeAt <= Date.now()) eyeAt = Date.now() + EYES;
      if (eyeAt < state.at - 60000) timers.push({ name: 'eye', at: eyeAt });
    }
    worker?.postMessage({ timers });
  };
  const send = (event) => {
    state = nudgeStep(state, event, Date.now(), every() * 60000);
    if (event !== 'due') eyeAt = 0;
    arm();
    onChange(state);
  };

  return {
    get state() { return state; },
    start() {
      if (!worker) {
        worker = new Worker(new URL('./worker.js', import.meta.url));
        worker.onmessage = ({ data }) => {
          if (data.type === 'warn') onWarn();
          else if (data.name === 'eye') { eyeAt = 0; arm(); onEye(); }
          else if (state.mode === 'meeting') send('resume');
          else { send('due'); onDue(); }
        };
      }
      // Permission is asked here because this runs from the user's own tap.
      try { if (window.Notification?.permission === 'default') Notification.requestPermission(); } catch { /* not offered */ }
      send('start');
    },
    send,
    back() { if (state.mode === 'silent') send('back'); },
  };
}

export function notify(title, body) {
  try {
    if (window.Notification?.permission === 'granted') new Notification(title, { body, tag: 'daily-coach' });
  } catch { /* the page still shows the break screen */ }
}
