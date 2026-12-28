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
      // Alerts never stop by themselves: someone busy in another program looks the same as someone who is away.
      return { ...next(every), unanswered: state.unanswered + 1 };
    }
    case 'back': return { ...state, unanswered: 0 };
    default: return state;
  }
}

export function createNudge({ every, eyes, keep, onWarn, onDue, onEye, onChange }) {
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
    keep(state);
    arm();
    onChange(state);
  };

  return {
    get state() { return state; },
    // `saved` is the state before a reload, so opening the app again does not push the break further away.
    start(saved) {
      if (!worker) {
        worker = new Worker(new URL('./worker.js', import.meta.url));
        worker.onmessage = ({ data }) => {
          if (data.type === 'warn') onWarn();
          else if (data.name === 'eye') { eyeAt = 0; arm(); onEye(); }
          else if (state.mode === 'meeting') send('resume');
          else { send('due'); onDue(state.unanswered); }
        };
      }
      const mine = saved && (saved.mode === 'paused' || (['running', 'meeting'].includes(saved.mode) && saved.at > Date.now() && saved.at - Date.now() <= Math.max(every() * 60000, MEETING)));
      if (!mine) { send('start'); return; }
      state = { ...saved, unanswered: 0 };
      arm();
      onChange(state);
    },
    send,
    back() { state = nudgeStep(state, 'back'); },
  };
}

export function notify(title, body) {
  try {
    if (window.Notification?.permission !== 'granted') return;
    const n = new Notification(title, { body, tag: 'daily-coach', renotify: true, requireInteraction: true, icon: './icons/icon-192.png' });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* the page still shows the break screen */ }
}
