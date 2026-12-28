// Soft tones and mixes under the breathing. The names say what people use them for, not what is proven.
import { context, unlock } from './sound.js';

const MIX = 'Mixes', ONE = 'One tone';
// tones play together; turn: one after the other; beat: slow drum; pulse: the sound swells that often a second
export const TONES = {
  heal: { group: MIX, label: 'Healing mix: 528 + 963 Hz, slow beat', tones: [528, 963], beat: true },
  cleanse: { group: MIX, label: 'Cleaning mix: 417 + 741 Hz, slow beat', tones: [417, 741], beat: true },
  clean: { group: MIX, label: 'Cleaning, then healing: 417, then 528 Hz, slow beat', tones: [417, 528], turn: true, beat: true },
  rest: { group: MIX, label: 'Evening mix: 174 + 432 Hz, slow beat', tones: [174, 432], beat: true },
  earth: { group: MIX, label: 'Grounding mix: 174 Hz, Earth pulse 7.83, slow beat', tones: [174], pulse: 7.83, beat: true },
  own: { group: MIX, label: 'My own mix' },
  ...Object.fromEntries([[174, 'body relaxes'], [285, 'repair'], [417, 'clearing out the old'], [432, 'warm and calm'], [528, 'healing and heart'],
    [639, 'harmony with people'], [741, 'cleansing'], [852, 'intuition'], [963, 'deep meditation']]
    .map(([hz, use]) => [hz, { group: ONE, label: `${hz} Hz, ${use}`, tones: [hz] }])),
};
export const HZ = Object.keys(TONES).map(Number).filter(Boolean);
export const SWITCH_S = 150; // the second tone comes in halfway through the five minutes
export const toneSpec = (id, own) => (id === 'own' ? { tones: own.tones.filter((x) => HZ.includes(x)).slice(0, 3), beat: own.beat } : TONES[id]);

// High tones sound louder and sharper, so they play softer. An octave below makes them round.
export const loudness = (hz) => Math.min(1, 300 / hz);

let now = null;
export function stopTone(fade = 1.2) {
  if (!now) return;
  const { out, nodes, ctx, timer } = now;
  now = null;
  clearInterval(timer);
  const t = ctx.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setTargetAtTime(0, t, fade / 4);
  for (const o of nodes) o.stop(t + fade);
}

export function startTone(spec, volume = 40) {
  stopTone(0.3);
  if (!spec || !(spec.tones.length || spec.beat)) return;
  unlock();
  const ctx = context();
  if (!ctx) return;
  const { tones, turn, pulse, beat } = spec, t = ctx.currentTime, nodes = [];
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const osc = (hz, to) => { const o = ctx.createOscillator(); o.frequency.value = hz; o.connect(to); o.start(t); nodes.push(o); };
  const out = gain(0, ctx.destination), share = turn ? 1 : 1 / Math.max(1, tones.length) ** 0.7, swell = gain(0.6, out);
  let into = swell;
  if (pulse) { into = gain(0.6, swell); osc(pulse, gain(0.4, into.gain)); }
  tones.forEach((hz, i) => {
    const g = gain(turn && i ? 0 : share, into);
    if (turn) g.gain.setTargetAtTime(i ? 1 : 0, t + SWITCH_S, 2);
    osc(hz, gain(0.3 * loudness(hz), g));
    osc(hz + 0.15, gain(0.12 * loudness(hz), g)); // a very slow drift, so the tone lives
    osc(hz / 2, gain(0.08, g));
    if (hz < 300) osc(hz * 2, gain(0.05, g)); // small speakers cannot play the low ones alone
  });
  // One soft drum a second: four while you breathe in, six while you breathe out.
  let n = 0, next = t + 0.05;
  const drum = () => {
    if (next < ctx.currentTime - 1) next = ctx.currentTime + 0.05; // the phone slept
    for (; next < ctx.currentTime + 1.5; next += 1, n += 1) {
      const o = ctx.createOscillator(), g = ctx.createGain(), strong = n % 10 === 0 || n % 10 === 4;
      o.frequency.setValueAtTime(strong ? 150 : 120, next);
      o.frequency.exponentialRampToValueAtTime(strong ? 68 : 60, next + 0.12);
      g.gain.setValueAtTime(0.0001, next);
      g.gain.exponentialRampToValueAtTime(strong ? 0.4 : 0.22, next + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, next + 0.55);
      o.connect(g).connect(out);
      o.start(next); o.stop(next + 0.6);
    }
  };
  if (beat) drum();
  now = { ctx, out, swell, nodes, timer: beat ? setInterval(drum, 400) : 0 };
  toneVolume(volume);
}
export const toneOn = () => !!now;
export function toneVolume(v) { if (now) now.out.gain.setTargetAtTime((v / 100) ** 2, now.ctx.currentTime, 0.4); }
// Louder while you breathe in, softer while you breathe out.
export function toneBreath(word) { if (now) now.swell.gain.setTargetAtTime(word === 'In' ? 1 : word === 'Out' ? 0.4 : 0.6, now.ctx.currentTime, word === 'In' ? 1.5 : 2.2); }
