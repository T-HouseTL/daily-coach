// Quiet music for meditation, made in the app itself: no file, no licence, works offline.
import { context, unlock } from './sound.js';

export const AMBIENT = { pad: 'Warm pads', bowls: 'Singing bowls', rain: 'Soft rain', sea: 'Slow waves' };
const CHORDS = [[110, 164.81, 220, 277.18], [92.5, 138.59, 220, 277.18], [146.83, 220, 293.66, 369.99], [82.41, 123.47, 246.94, 329.63]];
const BOWLS = [220, 277.18, 329.63, 440, 164.81];
let now = null;

export function stopAmbient(fade = 3) {
  if (!now) return;
  const { ctx, out, nodes, timer } = now, t = ctx.currentTime;
  now = null;
  clearInterval(timer);
  out.gain.cancelScheduledValues(t);
  out.gain.setTargetAtTime(0, t, fade / 4);
  for (const n of nodes) { try { n.stop(t + fade + 0.2); } catch { /* it has ended */ } }
}
export const ambientVolume = (v) => { if (now) now.out.gain.setTargetAtTime((v / 100) ** 2 * 1.4, now.ctx.currentTime, 0.4); };

// A struck bowl: a few partials that die away at their own speed.
export function bowl(ctx, to, hz, t, loud = 0.3) {
  for (const [ratio, part, secs] of [[1, 1, 9], [2.71, 0.4, 5], [5.2, 0.12, 2.5]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = hz * ratio;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud * part, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
    o.connect(g).connect(to);
    o.start(t); o.stop(t + secs + 0.1);
  }
}
let ring = null;
export function bell() {
  unlock();
  const ctx = context();
  if (!ctx) return;
  ring = { ctx, out: ctx.createGain() };
  ring.out.connect(ctx.destination);
  bowl(ctx, ring.out, 330, ctx.currentTime + 0.05, 0.25);
}
export function stopBell() { ring?.out.gain.setTargetAtTime(0, ring.ctx.currentTime, 0.1); ring = null; }

function noise(ctx, to, hz, nodes) {
  const secs = 4, buf = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i += 1) { last = 0.97 * last + 0.03 * (Math.random() * 2 - 1); d[i] = last * 6; }
  for (let i = 0; i < 4000; i += 1) d[i] = d[i] * (i / 4000) + d[d.length - 4000 + i] * (1 - i / 4000); // no click where the loop closes
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  src.buffer = buf; src.loop = true; src.loopEnd = secs - 4000 / ctx.sampleRate;
  f.type = 'lowpass'; f.frequency.value = hz;
  src.connect(f).connect(to);
  src.start();
  nodes.push(src);
}

export function startAmbient(kind, volume = 40) {
  stopAmbient(0.5);
  if (!AMBIENT[kind]) return;
  unlock();
  const ctx = context();
  if (!ctx) return;
  const out = ctx.createGain(), nodes = [];
  out.gain.value = 0;
  out.connect(ctx.destination);
  let timer = 0;
  if (kind === 'rain') noise(ctx, out, 2600, nodes);
  if (kind === 'sea') {
    const swell = ctx.createGain(), slow = ctx.createOscillator(), deep = ctx.createGain();
    swell.gain.value = 0.6; slow.frequency.value = 0.09; deep.gain.value = 0.4;
    slow.connect(deep).connect(swell.gain); slow.start(); nodes.push(slow);
    swell.connect(out);
    noise(ctx, swell, 700, nodes);
  }
  if (kind === 'pad' || kind === 'bowls') {
    const every = kind === 'pad' ? 12 : 7;
    let n = 0, next = ctx.currentTime + 0.1;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass'; soft.frequency.value = 900; soft.connect(out);
    const play = () => {
      if (next < ctx.currentTime - 1) next = ctx.currentTime + 0.1; // the phone slept
      for (; next < ctx.currentTime + 3; next += every, n += 1) {
        if (kind === 'bowls') { bowl(ctx, out, BOWLS[(n * 3) % BOWLS.length], next, 0.3); continue; }
        for (const hz of CHORDS[n % CHORDS.length]) for (const off of [-0.4, 0.4]) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.value = hz + off;
          g.gain.setValueAtTime(0, next);
          g.gain.linearRampToValueAtTime(0.09, next + 5);
          g.gain.setValueAtTime(0.09, next + 10);
          g.gain.linearRampToValueAtTime(0, next + 17);
          o.connect(g).connect(soft);
          o.start(next); o.stop(next + 17.1);
        }
      }
    };
    play();
    timer = setInterval(play, 1000);
  }
  now = { ctx, out, nodes, timer };
  ambientVolume(volume);
}
