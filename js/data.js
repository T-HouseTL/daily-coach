// Reads of the stored state. Pure: state in, plain values out.
import { withDefaults, addDays, median } from './core.js';

export const settingsOf = (state) => withDefaults(Object.fromEntries(
  Object.entries(state.settings || {}).filter(([, r]) => !r.deleted).map(([k, r]) => [k, r.v])));

export const entries = (state, day) => Object.values(state.days?.[day] || {}).filter((e) => !e.deleted);
export const entry = (state, day, id) => {
  const e = state.days?.[day]?.[id];
  return e && !e.deleted ? e : null;
};
export const ofKind = (state, day, prefix) => entries(state, day).filter((e) => e.id.startsWith(prefix)).sort((a, b) => a.t - b.t);
export const allDays = (state) => Object.keys(state.days || {}).sort();
// The first day the app was really used. Period marks and numbers from Health reach back before it.
const BEFORE = ['period', 'feel', 'steps', 'sleep', 'floors'];
export const startDay = (state) => allDays(state).find((d) => entries(state, d).some((e) => !BEFORE.includes(e.id)));

export const weights = (state) => allDays(state).map((day) => ({ day, ...entry(state, day, 'weight') })).filter((x) => x.kg);
// A weight from any side, typed or from Health, ticks the weigh-in.
export const statusOf = (state, day) => ({
  ...Object.fromEntries(ofKind(state, day, 'item-').map((e) => [e.id.slice(5), e.status])),
  ...(entry(state, day, 'weight') ? { weigh: 'done' } : {}),
});
export const dayRecord = (state, day) => ({ paused: !!entry(state, day, 'pause'), lateStart: entry(state, day, 'late')?.time || null, tired: entry(state, day, 'tired')?.time || null });

export const waterToday = (state, day) => ofKind(state, day, 'water-').reduce((s, e) => s + e.ml, 0);
export const waterLastHour = (state, day, now) => ofKind(state, day, 'water-').filter((e) => now - e.t < 3600000).reduce((s, e) => s + e.ml, 0);

// Every planned plank was held to its time, in whatever visit. The last set can be shorter than the others.
export function planksHeld(steps, stored) {
  const down = (list) => list.filter((x) => x.move === 'plank').map((x) => x.secs).sort((a, b) => b - a);
  const plan = down(steps), held = down(stored);
  return plan.length > 0 && plan.every((secs, i) => held[i] >= secs);
}
export const isPush = (move) => /pushup$/i.test(move);
export const pushupsOn = (state, day) => ofKind(state, day, 'set-').filter((e) => isPush(e.move)).reduce((s, e) => s + (e.reps || 0), 0);

export const SQUAT_MOVES = ['squat', 'swingSquat', 'plie', 'chairSquat'];
export const squatsOn = (state, day) => ofKind(state, day, 'set-').filter((e) => SQUAT_MOVES.includes(e.move)).reduce((s, e) => s + (e.reps || 0), 0);

// Test history, oldest first: [{day, value}]
export const testHistory = (state, kind) => allDays(state)
  .map((day) => ({ day, value: entry(state, day, `test-${kind}`)?.value, guess: !!entry(state, day, `test-${kind}`)?.guess }))
  .filter((x) => x.value !== undefined);
export const latestTest = (state, kind) => testHistory(state, kind).at(-1) || null;

export const breathResults = (state) => allDays(state).flatMap((day) => ofKind(state, day, 'breath-').map((e) => e.secs));
// For planning: a hold that ended at the signal could have gone on, so it counts 5 s more. Without this the target could never rise.
export const breathForPlan = (state) => allDays(state).flatMap((day) => ofKind(state, day, 'breath-').map((e) => (e.target && e.secs >= e.target ? e.secs + 5 : e.secs)));
export const breathMedian = (state) => median(breathResults(state).slice(-7));

// Days since the last plank test on which the whole plank was done and not rated hard.
export const plankCleanDays = (state, today) => {
  const from = latestTest(state, 'plank')?.day || '0000-00-00';
  return allDays(state).filter((d) => d >= from && d < today && entries(state, d).some((e) => e.id.startsWith('plankok-'))
    && !entries(state, d).some((e) => e.id.startsWith('rate-') && e.value === 'hard')).length;
};

// Each two easy ratings in a row raise a circuit by one step.
export const circuitLevel = (state, letter, today) => {
  let level = 0, easy = 0;
  for (const day of allDays(state)) {
    if (day >= today) break;
    const r = entry(state, day, 'rate-calisthenics');
    if (!r || r.circuit !== letter) continue;
    easy = r.value === 'easy' ? easy + 1 : 0;
    if (easy === 2) { level += 1; easy = 0; }
  }
  return level;
};

export const lastDays = (today, n) => Array.from({ length: n }, (_, i) => addDays(today, -i));
