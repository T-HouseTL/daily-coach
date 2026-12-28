// Your own habits: any name, any number, any unit, counted per day, week, month or year.
import { addDays, dateKey } from './core.js';
import { mondayOf } from './plan.js';
import { settingsOf, ofKind, entry } from './data.js';
import { listOf, versionOn, lastReal } from './dated.js';

export const PER = { day: 'a day', week: 'a week', month: 'a month', year: 'a year' };
export const EXAMPLES = [
  { name: 'Reading', goal: 20, unit: 'minutes', per: 'day' }, { name: 'Books', goal: 12, unit: 'books', per: 'year' },
  { name: 'Learn a language', goal: 10, unit: 'minutes', per: 'day' }, { name: 'Call my family', goal: 2, unit: 'calls', per: 'week' },
  { name: 'Make the bed', goal: 1, unit: '', per: 'day' },
];
const flat = (x, v, day) => ({ id: x.id, ...v, off: !!versionOn(x, day)?.off });
// The habits on the list on that day, each with the goal it had then.
export const ownHabits = (state, day = dateKey(new Date())) => listOf(settingsOf(state), 'habit-')
  .map((x) => [x, versionOn(x, day)]).filter(([, v]) => v && !v.off).map(([x, v]) => flat(x, v, day));
// Also the removed ones, under their last name: their history stays in the table.
export const everOwn = (state, day = dateKey(new Date())) => listOf(settingsOf(state), 'habit-').filter(lastReal).map((x) => flat(x, lastReal(x), day));
export const isTick = (x) => x.goal === 1 && !x.unit;
export const goalText = (x) => (isTick(x) ? { day: 'Every day', week: 'Once a week', month: 'Once a month', year: 'Once a year' }[x.per] : `${x.goal} ${x.unit || 'times'} ${PER[x.per]}`);

export function cleanHabit({ name, goal, unit, per }) {
  const n = Math.round(Number(goal) * 10) / 10;
  const text = String(name || '').trim().slice(0, 40);
  if (!text) return { error: 'Type a name first.' };
  if (!(n > 0 && n <= 1000000)) return { error: 'Type a goal above zero.' };
  return { name: text, goal: n, unit: String(unit || '').trim().slice(0, 20), per: PER[per] ? per : 'day' };
}

export const ownOn = (state, id, day) => Math.round(ofKind(state, day, 'own-').filter((e) => e.h === id).reduce((a, e) => a + e.n, 0) * 10) / 10;
export const lastOwn = (state, id, from, to) => Object.keys(state.days || {}).filter((d) => d >= from && d <= to)
  .flatMap((day) => ofKind(state, day, 'own-').filter((e) => e.h === id).map((e) => ({ ...e, day }))).sort((a, b) => a.t - b.t).at(-1) || null;

export function spanOf(per, day) {
  if (per === 'week') return [mondayOf(day), addDays(mondayOf(day), 6)];
  if (per === 'month') { const [y, m] = day.split('-').map(Number); return [`${day.slice(0, 7)}-01`, dateKey(new Date(y, m, 0, 12))]; }
  if (per === 'year') return [`${day.slice(0, 4)}-01-01`, `${day.slice(0, 4)}-12-31`];
  return [day, day];
}
export function ownTotal(state, id, from, to) {
  return Math.round(Object.keys(state.days || {}).filter((d) => d >= from && d <= to).reduce((a, d) => a + ownOn(state, id, d), 0) * 10) / 10;
}
export function ownState(state, x, day) {
  const [from, to] = spanOf(x.per, day), got = ownTotal(state, x.id, from, to);
  return { got, done: got >= x.goal, share: Math.min(1, got / x.goal) };
}
// Days in a row with the daily goal reached; today counts once it is reached.
export function streak(state, x, day) {
  if (x.per !== 'day') return 0;
  const record = listOf(settingsOf(state), 'habit-').find((o) => o.id === x.id);
  const reached = (d) => { const v = record && versionOn(record, d); return ownOn(state, x.id, d) >= (v && !v.off ? v.goal : x.goal); };
  let n = 0, d = reached(day) ? day : addDays(day, -1);
  // A tired day neither counts nor breaks the row.
  const rest = (o) => entry(state, o, 'tired') && !ownOn(state, x.id, o);
  while (reached(d) || rest(d)) { if (!rest(d)) n += 1; d = addDays(d, -1); }
  return n;
}
// One tap adds a sensible piece of the goal.
export function quickStep(x) {
  if (isTick(x)) return 1;
  if (x.goal < 1) return x.goal;
  const s = x.goal / { day: 4, week: 5, month: 20, year: 100 }[x.per];
  return s >= 100 ? Math.round(s / 100) * 100 : s >= 5 ? Math.round(s / 5) * 5 : Math.max(1, Math.round(s));
}
