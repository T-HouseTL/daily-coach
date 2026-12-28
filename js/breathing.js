// Breathing techniques: the steps in seconds, and where a session stands at any moment.
const step = (word, secs) => ({ word, secs });
const inout = (a, b) => [step('In', a), step('Out', b)];

export const TECHNIQUES = {
  calm: { name: 'Calm', steps: inout(4, 6), mins: 5, why: 'Six breaths a minute. Good before sleep and the easiest start.' },
  even: { name: 'Even', steps: inout(5.5, 5.5), mins: 5, why: 'In and out the same length, for a steady, clear head.' },
  long: { name: 'Long breath out', steps: inout(4, 8), mins: 5, why: 'Twice as long out as in, to wind down in the evening.' },
  sigh: { name: 'Double breath in', steps: [step('In', 2), step('A little more', 1), step('Out', 6)], mins: 5, why: 'Two breaths in through the nose, one long out through the mouth. For stress.' },
  box: { name: 'Box', steps: [step('In', 4), step('Hold', 4), step('Out', 4), step('Hold', 4)], mins: 4, why: 'Four equal sides, to focus before work.' },
  sleep: { name: '4, 7, 8', steps: [step('In', 4), step('Hold', 7), step('Out', 8)], mins: 2, why: 'A long hold and a longer breath out, for bed. Stop if you feel dizzy.' },
};
export const MINUTES = [2, 4, 5, 10, 15];

export const hasHold = (t) => t.steps.some((s) => s.word === 'Hold');
export const cycleSecs = (t) => t.steps.reduce((sum, s) => sum + s.secs, 0);
export const inWords = (t) => { const s = t.steps.map((x) => `${x.word.toLowerCase()} ${x.secs}`).join(', '); return s[0].toUpperCase() + s.slice(1); };

const clamp = (v, min, max) => Math.min(max, Math.max(min, Math.round(Number(v)) || 0));
// Never faster than three seconds each way: quick, deep breathing before a hold can make a person faint.
export function ownTechnique({ name, secs }) {
  const [a, b, c, d] = secs;
  const steps = [step('In', clamp(a, 3, 10)), step('Hold', clamp(b, 0, 10)), step('Out', clamp(c, 3, 15)), step('Hold', clamp(d, 0, 10))];
  return { name: String(name || '').trim().slice(0, 30) || 'My pattern', steps: steps.filter((s) => s.secs), mins: 5, why: 'Your own pattern.', own: true };
}

// Every technique a person may use: with holds switched off by the health answers, those are left out.
export function techniques(own = [], noHold = false) {
  const all = { ...TECHNIQUES, ...Object.fromEntries(own.map((o) => [o.id, ownTechnique(o)])) };
  return Object.fromEntries(Object.entries(all).filter(([, t]) => !(noHold && hasHold(t))));
}

// A session always ends after a whole breath out.
export const cyclesFor = (t, mins) => Math.max(1, Math.round((mins * 60) / cycleSecs(t)));

export function phaseAt(t, cycles, secs) {
  const cycle = cycleSecs(t), total = cycle * cycles;
  if (secs >= total) return { done: true, total };
  const round = Math.floor(secs / cycle);
  let into = secs - round * cycle, i = 0;
  while (i < t.steps.length - 1 && into >= t.steps[i].secs) { into -= t.steps[i].secs; i += 1; }
  const { word, secs: long } = t.steps[i];
  return { done: false, total, round, i, word, long, left: Math.ceil(long - into), share: into / long, totalLeft: total - secs };
}

// How full the circle is at the end of a step: full after a breath in, small after a breath out.
export function fullAfter(t, i) {
  for (let k = i; k >= 0; k -= 1) if (t.steps[k].word !== 'Hold') return t.steps[k].word === 'Out' ? 0.45 : t.steps[k + 1]?.word === 'A little more' ? 0.85 : 1;
  return 0.45;
}
