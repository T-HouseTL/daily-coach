// Progress over a week, a month, 3 months, 6 months or a year. Pure: state in, plain values out.
import { everOwn, isTick, ownTotal } from './own.js';
import { addDays, dateKey, flagsOf } from './core.js';
import { mondayOf } from './plan.js';
import { settingsOf, startDay, pushupsOn, squatsOn, waterToday, weights, entry, ofKind } from './data.js';
import { eaten, foodOn, foodPlan } from './food.js';
import { habitDay, habitRows, plankOn } from './habits.js';
import { SIZES, sizeList, noSizes } from './sizes.js';

export const PERIODS = {
  week: { name: 'Week', n: 7, unit: 'day' }, month: { name: 'Month', n: 30, unit: 'day' }, quarter: { name: '3 months', n: 13, unit: 'week' },
  half: { name: '6 months', n: 26, unit: 'week' }, year: { name: 'Year', n: 12, unit: 'month' },
};

// The bars of one period, oldest first. back: how many periods before the current one.
export function bucketsOf(kind, today, back = 0) {
  const { n, unit } = PERIODS[kind], list = Array.from({ length: n }, (_, i) => i);
  if (unit === 'month') {
    const [y, m] = today.split('-').map(Number);
    const first = (i) => dateKey(new Date(y, m - n + i - n * back, 1, 12));
    return list.map((i) => ({ from: first(i), to: addDays(first(i + 1), -1) }));
  }
  if (unit === 'week') {
    const start = addDays(mondayOf(today), -7 * (n - 1 + n * back));
    return list.map((i) => ({ from: addDays(start, 7 * i), to: addDays(start, 7 * i + 6) }));
  }
  const start = kind === 'week' ? addDays(mondayOf(today), -7 * back) : addDays(today, 1 - n * (back + 1));
  return list.map((i) => ({ from: addDays(start, i), to: addDays(start, i) }));
}

const daysIn = (from, to) => { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

export function review(state, kind, today, back = 0) {
  const set = settingsOf(state), flags = flagsOf(set), first = startDay(state) || today;
  const now = bucketsOf(kind, today, back), before = bucketsOf(kind, today, back + 1);
  const from = now[0].from, to = now.at(-1).to < today ? now.at(-1).to : today;
  // Only days since the start count, and today only once something was done.
  const days = (a, b) => daysIn(a < first ? first : a, b > today ? today : b);
  const held = new Map();
  const habit = (d) => { if (!held.has(d)) held.set(d, habitDay(state, d, today)); return held.get(d); };

  const perDay = (f, id) => (a, b) => mean(days(a, b).filter((d) => f(d) > 0 || (d < today && habit(d)[id].is !== 'free')).map(f));
  const kg = weights(state), inside = (list, a, b) => list.filter((x) => x.day >= a && x.day <= b);
  const list = [
    { id: 'pushups', name: 'Push-ups a day', unit: '', digits: 0, bars: true, goal: set.gentle ? 20 : 100, get: perDay((d) => pushupsOn(state, d), 'pushups') },
    { id: 'squats', name: 'Squats a day', unit: '', digits: 0, bars: true, goal: set.squatGoal || null, get: perDay((d) => squatsOn(state, d), 'squats') },
    { id: 'plank', name: 'Plank a day', unit: 's', digits: 0, bars: true, goal: 120, get: perDay((d) => plankOn(state, d), 'plank') },
    { id: 'water', name: 'Water a day', unit: 'l', digits: 1, bars: true, goal: set.waterGoal / 1000, note: 'days with water logged', get: (a, b) => mean(days(a, b).map((d) => waterToday(state, d) / 1000).filter(Boolean)) },
  ];
  const seen = (id, f) => (a, b) => mean(days(a, b).map((d) => f(entry(state, d, id))).filter(Boolean));
  list.push({ id: 'steps', name: 'Steps a day', unit: '', digits: 0, bars: true, goal: set.stepGoal, note: 'days with a number', get: seen('steps', (e) => e?.n) });
  list.push({ id: 'floors', name: 'Floors a day', unit: '', digits: 0, bars: true, goal: set.floorGoal, note: 'days with a number', get: seen('floors', (e) => e?.n) });
  list.push({ id: 'sleep', name: 'Sleep a night', unit: 'h', digits: 1, bars: true, goal: set.sleepGoal, note: 'nights with a number', get: seen('sleep', (e) => e && e.mins / 60) });
  const plan = foodOn(state) ? foodPlan(state, today) : null;
  if (plan) {
    const fed = (key) => (a, b) => mean(days(a, b).filter((d) => d < today).map((d) => eaten(state, d)[key]).filter(Boolean));
    list.push({ id: 'food', name: 'Food a day', unit: 'kcal', digits: 0, bars: true, goal: plan.light ? null : plan.goal, note: 'finished days with food logged', get: fed('kcal') },
      { id: 'protein', name: 'Protein a day', unit: 'g', digits: 0, bars: true, goal: plan.protein, note: 'finished days with food logged', get: fed('protein') });
  }
  if (!flags.noHold) list.push({ id: 'hold', name: 'Longest breath hold', unit: 's', digits: 0, bars: true, goal: 90, word: 'Best',
    get: (a, b) => { const x = days(a, b).flatMap((d) => ofKind(state, d, 'breath-').map((e) => e.secs)); return x.length ? Math.max(...x) : null; } });
  if (!flags.noWeight) list.push({ id: 'weight', name: 'Weight', unit: 'kg', digits: 1, goal: set.weightGoal, get: (a, b) => mean(inside(kg, a, b).map((x) => x.kg)) });
  const sum = (x) => ownTotal(state, x.id, '0', '9');
  for (const x of everOwn(state).filter((o) => !isTick(o) && (!o.off || sum(o)))) list.push({ id: `own-${x.id}`, name: x.name, unit: x.unit, digits: sum(x) % 1 ? 1 : 0, bars: true, word: 'Total', goal: null, get: (a, b) => ownTotal(state, x.id, a, b) || null });
  for (const [id, name] of noSizes(set, today) ? [] : SIZES) {
    const sizes = sizeList(state, id);
    list.push({ id, name, unit: 'cm', digits: 1, word: 'Latest', goal: null, get: (a, b) => inside(sizes, a, b).at(-1)?.cm ?? null });
  }

  const span = (b) => [b[0].from, b.at(-1).to];
  const measures = list.map(({ get, ...x }) => ({ ...x, points: now.map((b) => ({ ...b, value: get(b.from, b.to) })), total: get(...span(now)), before: get(...span(before)) }))
    .filter((x) => x.points.some((p) => p.value !== null));

  const share = (b, id) => {
    const is = days(...span(b)).map((d) => habit(d)[id].is), closed = is.filter((x) => x === 'done' || x === 'missed' || x === 'part').length;
    return { done: is.filter((x) => x === 'done').length, of: closed, percent: closed ? Math.round(100 * is.filter((x) => x === 'done').length / closed) : null };
  };
  const habits = habitRows(state).map(([id, name]) => ({ id, name, ...share(now, id), before: share(before, id).percent })).filter((x) => x.of);
  return { from, to, first, measures, habits };
}
