// Desk timer. Compares end timestamps, so a throttled or sleeping computer does not drift.
let timers = [];
let tick = null;

self.onmessage = ({ data }) => {
  timers = data.timers || []; // [{name, at, warn}]
  clearInterval(tick);
  if (!timers.length) return;
  tick = setInterval(() => {
    const now = Date.now();
    for (const t of [...timers]) {
      if (t.warn && !t.warned && now >= t.at - 30000 && now < t.at) { t.warned = true; self.postMessage({ type: 'warn', name: t.name }); }
      if (now >= t.at) { timers.splice(timers.indexOf(t), 1); self.postMessage({ type: 'due', name: t.name }); }
    }
  }, 1000);
};
