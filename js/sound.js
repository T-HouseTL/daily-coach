// Beeps by WebAudio and a spoken voice. Both unlock on the first tap and have their own switch.
let ctx = null;
const on = { sound: true, voice: true };

export function hush() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

export function configure({ sound, voice }) {
  on.sound = sound;
  on.voice = voice;
  if (!voice) hush();
}

export function unlock() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
}

export function beep(freq = 660, secs = 0.15) {
  if (!on.sound || !ctx) return;
  try {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + secs);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + secs);
  } catch { /* a silent device is not an error */ }
}

export const signal = () => { beep(880, 0.2); setTimeout(() => beep(880, 0.35), 260); };

export function say(text) {
  if (!on.voice || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel(); // never queue: an old count must not run past the set
  const u = new SpeechSynthesisUtterance(String(text));
  u.lang = 'en-US';
  window.speechSynthesis.speak(u);
}
