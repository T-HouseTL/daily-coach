// Beeps by WebAudio and a recorded voice. Both unlock on the first tap and have their own switch.
let ctx = null;
const on = { sound: true, voice: true };

// One sound file per voice, with a list of where each phrase starts and how long it is. Made by docs/voice/make.py.
export const VOICES = {
  woman1: 'Woman 1, warm and soft', woman2: 'Woman 2, livelier', woman3: 'Woman 3, British, calm', man1: 'Man, British',
};
let who = '', raw = null, map = null, audio = null, playing = [];

async function load(id) {
  who = id; raw = map = audio = null;
  try {
    const [a, b] = await Promise.all([fetch(`./assets/voice/${id}.m4a`), fetch(`./assets/voice/${id}.json`)]);
    if (!a.ok || !b.ok) throw new Error('no voice');
    const [bytes, list] = [await a.arrayBuffer(), await b.json()];
    if (who !== id) return;
    raw = bytes; map = list;
    await decode();
  } catch { if (who === id) who = ''; /* the phone's own voice speaks until the next try */ }
}

async function decode() {
  if (!ctx || !raw || audio) return;
  const [bytes, id] = [raw, who];
  raw = null;
  const out = await ctx.decodeAudioData(bytes);
  if (who === id) audio = out;
}

export function hush() {
  for (const p of playing) { try { p.stop(); } catch { /* already over */ } }
  playing = [];
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

export function configure({ sound, voice, voiceWho }) {
  on.sound = sound;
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
    decode().catch(() => {});
  } catch { ctx = null; }
}

export const context = () => ctx;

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
  const parts = audio && map ? partsOf(text, map) : null;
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
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(String(text));
  u.lang = 'en-US';
  window.speechSynthesis.speak(u);
}

export const SAMPLE = 'Hello. I count with you, and I tell you when to breathe.';
export async function sample() {
  if (on.who !== who || !audio) { await load(on.who); await decode().catch(() => {}); }
  const was = on.voice;
  on.voice = true;
  say(SAMPLE);
  on.voice = was;
}
