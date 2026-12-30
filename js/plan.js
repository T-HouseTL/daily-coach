// What you do and when. Pure: settings and a date in, plain values out.
// settings.plans     {'YYYY-MM-DD': plan}  the usual week; the newest one that has started counts, so past weeks keep theirs
// settings.planWeeks {'monday': plan}      one week that is different
// plan               {activity id: {on, time, days}}, only what differs from the table below
import { toMin, fromMin, weekday, addDays, healthFlags } from './core.js';

const ALL = [0, 1, 2, 3, 4, 5, 6];
const NOT_GENTLE = ['calisthenics', 'dance', 'flow', 'stretch']; // off unless chosen in My plan
const after = (hm, n) => fromMin(Math.min(toMin(hm) + n, 23 * 60 + 45));
const act = (id, name, kind, minutes, time, more = {}) => ({ id, name, kind, minutes, time, days: ALL, on: true, ...more });

// time: from the settings and, for the evening items, from the breathing time.
export const ACTIVITIES = [
  act('lymph', 'Lymph wake-up', 'session', 7, (s) => s.wake),
  act('morning', 'Morning strength', 'session', 20, (s) => after(s.wake, 10), { hint: 'Push-ups, plank and calves' }),
  act('ground', 'Grounding', 'session', 9, (s) => after(s.wake, 35), { on: false, hint: 'Barefoot on grass, sand or soil' }),
  act('meditate', 'Meditation', 'sit', 15, (s) => after(s.wake, 45), { on: false, hint: '15 minutes without thoughts, with quiet music' }),
  act('kegel1', 'Kegels, morning', 'session', 2, () => '10:00', { title: 'Kegels' }),
  act('walk', 'Brisk walk', 'session', 25, (s) => s.walk),
  act('kegel2', 'Kegels, afternoon', 'session', 2, () => '15:00', { title: 'Kegels' }),
  act('calisthenics', 'Calisthenics', 'session', 20, (s) => s.calisthenics, { days: [1, 3, 5], hard: true }),
  act('dance', 'Dance', 'session', 11, (s) => s.calisthenics, { days: [2, 6], hard: true }),
  act('flow', 'Body flow', 'session', 8, (s) => s.calisthenics, { days: [4], hard: true }),
  act('pilates', 'Wall Pilates', 'session', 9, (s) => after(s.calisthenics, 25), { days: [2, 4, 6], on: false, hard: true, hint: 'Gentle, you need only a wall' }),
  act('hips', 'Hips and glutes', 'session', 6, (s) => after(s.calisthenics, 35), { days: [1, 3, 5], on: false, hard: true, hint: 'On a mat, no equipment' }),
  act('evening', 'Evening strength', 'session', 20, (s) => s.evening, { hint: 'Push-ups, plank and calves' }),
  act('breathe', 'Breathing', 'breath', 10, (s) => s.breathe),
  act('kegel3', 'Kegels, evening', 'session', 2, (s, t) => after(t('breathe'), 10), { title: 'Kegels' }),
  act('stretch', 'Evening stretch', 'session', 5, (s, t) => after(t('breathe'), 15)),
  act('soft', 'Soft stretch', 'session', 5, (s, t) => after(t('breathe'), 20), { on: false, hint: 'Slow stretches on the floor' }),
];

export const mondayOf = (date) => addDays(date, -((weekday(date) + 6) % 7));

export function usualPlan(s, date) {
  const from = Object.keys(s.plans || {}).filter((d) => d <= date).sort().at(-1);
  return from ? s.plans[from] : {};
}
export const planFor = (s, date) => s.planWeeks?.[mondayOf(date)] || usualPlan(s, date);

// The table with the choices of one plan put in.
export function activities(s, plan) {
  const time = (id) => plan[id]?.time || ACTIVITIES.find((a) => a.id === id).time(s, time);
  const flags = healthFlags(s.health);
  return ACTIVITIES.filter((a) => !(a.id === 'lymph' && flags.noLymph)).map((a) => {
    const own = plan[a.id] || {};
    const usual = a.hard ? a.days.filter((d) => !s.restDays.includes(d)) : a.days;
    return { ...a, title: a.title || a.name, time: time(a.id), on: own.on ?? (a.on && !(s.gentle && NOT_GENTLE.includes(a.id))), days: own.days || usual, ownTime: !!own.time, ownDays: !!own.days };
  });
}

// A new settings value for one change. scope: 'usual' or the Monday of the week that is different.
export function changePlan(s, scope, id, change, today) {
  const base = scope === 'usual' ? usualPlan(s, today) : planFor(s, scope);
  const next = { ...base, [id]: { ...base[id], ...change } };
  if (scope === 'usual') return { key: 'plans', value: { ...s.plans, [today]: next } };
  const old = addDays(mondayOf(today), -7 * 12);
  const weeks = Object.fromEntries(Object.entries(s.planWeeks || {}).filter(([d]) => d >= old));
  return { key: 'planWeeks', value: { ...weeks, [scope]: next } };
}
export function clearWeek(s, monday) {
  const { [monday]: gone, ...rest } = s.planWeeks || {};
  return { key: 'planWeeks', value: rest };
}
