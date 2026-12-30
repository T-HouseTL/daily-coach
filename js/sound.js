// Beeps by WebAudio and a recorded voice. Both unlock on the first tap and have their own switch.
let ctx = null;
const on = { sound: true, buzz: false, voice: true };

// Vibration. Android has it in the browser. An iPhone gives a short tap through a hidden switch, on some iOS versions only. Computers have none.
export const FEEDBACK = { sound: 'Sound', vibrate: 'Vibration', both: 'Sound and vibration', off: 'None' };
export const feedbackOf = (s) => (FEEDBACK[s.feedback] ? s.feedback : s.sound === false ? 'off' : 'sound');
export function phoneKind(agent = '', touch = 0) {
  if (/Android/i.test(agent)) return 'android';
  return /iPhone|iPad|iPod/.test(agent) || (/Mac/.test(agent) && touch > 1) ? 'iphone' : 'computer';
}
const kind = () => (typeof navigator === 'undefined' ? 'computer' : phoneKind(navigator.userAgent, navigator.maxTouchPoints));
export const canBuzz = () => (kind() === 'android' ? 'yes' : kind() === 'iphone' ? 'maybe' : 'no');
// A computer that is set to vibration still has to be heard.
export const modeFor = (choice, can) => ({ sound: choice === 'sound' || choice === 'both' || (choice === 'vibrate' && can === 'no'), buzz: (choice === 'vibrate' || choice === 'both') && can !== 'no' });

let tapper = null;
export function buzz(ms = 40) {
  if (!on.buzz) return;
  try {
    if (kind() === 'android') { navigator.vibrate?.(ms); return; }
    if (!tapper) {
      const input = document.createElement('input');
      tapper = document.createElement('label');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      tapper.append(input);
      tapper.hidden = true;
      tapper.setAttribute('aria-hidden', 'true');
      document.body.append(tapper);
    }
    tapper.click();
  } catch { /* no vibration here */ }
}

// One sound file per voice, with a list of where each phrase starts and how long it is. Made by docs/voice/record.py and pick.py.
// The number after ? goes up when the recordings change, so that no phone keeps the old ones.
export const VOICES = {
  woman1: 'Woman, warm', man1: 'Man, warm and low',
};
let who = '', raw = null, map = null, audio = null, playing = [], late = null;
let job = Promise.resolve(), since = 0, failed = 0, lost = '';
const PATIENCE = 15000; // how long to stay silent for a recording that is still on its way

const gone = (id) => { if (who === id) { who = ''; failed = Date.now(); lost = id; } };

function load(id) {
  who = id; raw = map = audio = null;
  since = lost === id ? 0 : Date.now(); // a voice that could not be had is not waited for again
  job = (async () => {
    try {
      const [a, b] = await Promise.all([fetch(`./assets/voice/${id}.m4a?7`), fetch(`./assets/voice/${id}.json?7`)]);
      if (!a.ok || !b.ok) throw new Error('no voice');
      const got = { bytes: await a.arrayBuffer(), list: await b.json() };
      if (who !== id) return;
      raw = got;
      await decode();
    } catch { gone(id); /* no internet and nothing stored: the phone's own voice speaks until the next try */ }
  })();
  return job;
}

async function decode() {
  if (!ctx || !raw || audio) return;
  const [{ bytes, list }, id] = [raw, who];
  raw = null;
  since = Date.now(); // the file may have waited a long time for the first tap
  let out;
  try { out = await ctx.decodeAudioData(bytes); } catch { gone(id); return; }
  if (who !== id) return;
  audio = out; map = list; lost = '';
  if (late && Date.now() - late.at < 2000) say(late.text);
  late = null;
}

export function hush() {
  late = null;
  for (const p of playing) { try { p.stop(); } catch { /* already over */ } }
  playing = [];
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

export function configure(set) {
  const { voice, voiceWho } = set;
  Object.assign(on, modeFor(feedbackOf(set), canBuzz()));
  on.voice = voice;
  if (!voice) hush();
  const id = VOICES[voiceWho] ? voiceWho : 'woman1';
  on.who = id;
  if (voice && id !== who) return load(id);
  return Promise.resolve();
}

export function unlock() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume();
    if (raw) job = decode();
  } catch { ctx = null; }
}

export const context = () => ctx;

export function beep(freq = 660, secs = 0.15) {
  buzz(Math.round(secs * 1000));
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

// "Side plank, Left side" is two recordings played one after the other.
export const partsOf = (text, list) => {
  const t = String(text);
  if (list[t]) return [t];
  const parts = t.split(', ');
  return parts.every((p) => list[p]) ? parts : null;
};

export function say(text) {
  if (!on.voice) return;
  hush(); // never queue: an old count must not run past the set
  // A name without a recording yet: play what there is of it, and never mix in the phone's own voice.
  const parts = audio && map ? partsOf(text, map) || String(text).split(', ').filter((p) => map[p]) : null;
  if (parts) {
    let t = ctx.currentTime + 0.01;
    for (const p of parts) {
      const [start, secs] = map[p], node = ctx.createBufferSource();
      node.buffer = audio;
      node.connect(ctx.destination);
      node.start(t, start, secs);
      t += secs + 0.12;
      playing.push(node);
    }
    return;
  }
  // The recording is still on its way: wait for it, and never let the phone's own voice start in its place.
  // A name may come up to two seconds late, a number never.
  if (who && !audio && Date.now() - since < PATIENCE) { late = Number.isFinite(+text) ? null : { text, at: Date.now() }; return; }
  if (!who && Date.now() - failed > 10000) { failed = Date.now(); load(on.who); }
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(String(text));
  u.lang = 'en-US';
  window.speechSynthesis.speak(u);
}

export const SAMPLE = 'Hello. I count with you, and I tell you when to breathe.';
export async function sample() {
  const place = location.hash;
  if (on.who !== who) load(on.who);
  await Promise.race([job, new Promise((ok) => setTimeout(ok, PATIENCE))]);
  if (location.hash !== place) return; // it came too late: another screen is open
  const was = on.voice;
  on.voice = true;
  say(SAMPLE);
  on.voice = was;
}
