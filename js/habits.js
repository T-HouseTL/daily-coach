// The habits table: which habits a day held, and how far each was taken. Pure: state in, plain values out.
import { pushGoal } from './sessions.js';
import { noSizes } from './sizes.js';
import { gentleOn, schedule, addDays, dateKey, weekday, flagsOf, weightTrend } from './core.js';
import { settingsOf, statusOf, dayRecord, waterToday, pushupsOn, squatsOn, ofKind, allDays, startDay, weights, entry, breathResults } from './data.js';
import { longHistory } from './longfast.js';
import { activeQuits, quitDay } from './quit.js';
import { hm } from './body.js';
import { ownHabits, everOwn, ownOn, ownState, isTick } from './own.js';
import { eaten, foodOn, foodPlan } from './food.js';

export const plankOn = (state, day) => ofKind(state, day, 'set-').filter((e) => e.move === 'plank').reduce((s, e) => s + (e.secs || 0), 0);
const TICKS = [['weigh', 'Weigh-in'], ['lymph', 'Lymph wake-up'], ['morning', 'Morning set'], ['evening', 'Evening set'], ['calisthenics', 'Calisthenics'],
  ['flow', 'Body flow'], ['dance', 'Dance'], ['pilates', 'Wall Pilates'], ['hips', 'Hips and glutes'], ['ground', 'Grounding'], ['walk', 'Brisk walk'], ['kegel', 'Kegels'], ['eatclose', 'Fasting kept'], ['breathe', 'Breathing'], ['stretch', 'Evening stretch'], ['soft', 'Soft stretch'], ['meditate', 'Meditation'], ['tired', 'Easy day'], ['med', 'Medicine']];
const MANY = { kegel: /^kegel/, med: /^med-/ }; // several times a day, one row
const daily = (state) => everOwn(state).filter((x) => x.per === 'day');
const extra = (state) => [...daily(state).map((x) => [`own-${x.id}`, isTick(x) ? x.name : `${x.name}, ${x.goal}${x.unit ? ` ${x.unit}` : ''}`]), ...activeQuits(state).map((q) => [`quit-${q.id}`, `Free of: ${q.name}`])];
const litres = (ml) => (ml / 1000).toFixed(1);

// One cell: done, part (with a number), missed, open (today or later) or free (not planned, or before the start).
function amount(got, goal, text, today, day) {
  if (got >= goal) return { is: 'done' };
  if (got > 0) return { is: 'part', text };
  return { is: day >= today ? 'open' : 'missed' };
}

const SQUATS_FROM = '2026-12-29'; // the squat goal came with version 21; a day before that is not missed
export function habitDay(state, day, today) {
  const now = settingsOf(state), set = { ...now, gentle: gentleOn(now, day) }, first = startDay(state), out = {};
  const quits = activeQuits(state), free = Object.fromEntries(quits.map((q) => [`quit-${q.id}`, { is: quitDay(state, q, day, today) }]));
  const then = Object.fromEntries(ownHabits(state, day).map((x) => [x.id, x])), easy = !!dayRecord(state, day).tired;
  for (const { id } of daily(state)) {
    const got = ownOn(state, id, day), x = then[id]?.per === 'day' ? then[id] : null;
    free[`own-${id}`] = !x || (easy && !got) ? { is: 'free' } : amount(got, x.goal, String(got), today, day);
  }
  const ids = [...['pushups', 'squats', 'plank', 'water', 'steps', 'floors', 'sleep', 'protein'], ...TICKS.map((x) => x[0])];
  if (!first || day < first) return { ...Object.fromEntries(ids.map((id) => [id, { is: 'free' }])), ...free };
  const rec = dayRecord(state, day), plan = schedule(set, day, rec).map((i) => i.id), status = statusOf(state, day);
  const push = pushupsOn(state, day), plank = plankOn(state, day), water = waterToday(state, day);
  // Half of the day's push-ups and plank belong to each strength set.
  const sets = ['morning', 'evening'].filter((x) => plan.includes(x)).length, strength = sets && !set.restDays.includes(weekday(day));
  out.pushups = strength || push ? amount(push, set.gentle ? pushGoal(state, day) : 50 * (sets || 2), String(push), today, day) : { is: 'free' };
  out.plank = (strength && !set.gentle) || plank ? amount(plank, 60 * (sets || 2), `${plank}s`, today, day) : { is: 'free' };
  const squats = squatsOn(state, day);
  out.squats = set.squatGoal && ((strength && day >= SQUATS_FROM) || squats) ? amount(squats, set.squatGoal, String(squats), today, day) : { is: 'free' };
  out.water = amount(water, set.waterGoal, litres(water), today, day);
  // Without a number from the phone a day is unknown, not missed.
  const steps = entry(state, day, 'steps')?.n, sleep = entry(state, day, 'sleep')?.mins;
  out.steps = steps ? amount(steps, set.stepGoal, `${(steps / 1000).toFixed(1)}k`, today, day) : { is: 'free' };
  const floors = entry(state, day, 'floors')?.n;
  out.floors = floors ? amount(floors, set.floorGoal, String(floors), today, day) : { is: 'free' };
  out.sleep = sleep ? amount(sleep, set.sleepGoal * 60, `${(sleep / 60).toFixed(1)}h`, today, day) : { is: 'free' };
  const ate = eaten(state, day).protein, want = ate && foodOn(state) ? foodPlan(state, today)?.protein : 0;
  out.protein = want ? amount(ate, want, `${ate}g`, today, day) : { is: 'free' };
  Object.assign(out, free);
  for (const [id] of TICKS) {
    const want = plan.filter((x) => (MANY[id] ? MANY[id].test(x) : x === id));
    const did = Object.keys(status).filter((x) => (MANY[id] ? MANY[id].test(x) : x === id) && status[x] === 'done').length;
    out[id] = want.length || did ? amount(did, want.length || 1, String(did), today, day) : { is: 'free' };
  }
  return out;
}

const proteinRow = (state) => { const g = foodOn(state) && foodPlan(state, dateKey(new Date()))?.protein; return g ? [['protein', `Protein, ${g} g`]] : []; };

export function habitRows(state) {
  const set = settingsOf(state), flags = flagsOf(set);
  return [['pushups', set.gentle ? 'Wall push-ups, 20' : '100 push-ups'], ['squats', `Squats, ${set.squatGoal}`], ['plank', 'Plank, 2 min'], ['water', `Water, ${litres(set.waterGoal)} l`], ['steps', `Steps, ${set.stepGoal.toLocaleString('en-GB')}`], ['floors', `Stairs, ${set.floorGoal} floors`], ['sleep', `Sleep, ${set.sleepGoal} h`], ...proteinRow(state), ...TICKS, ...extra(state)]
    .filter(([id]) => !(id === 'weigh' && flags.noWeight) && !(id === 'lymph' && flags.noLymph) && !(id === 'eatclose' && flags.noFast));
}

export function habitTable(state, today, monday) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const month = Array.from({ length: 30 }, (_, i) => addDays(today, -i)).map((d) => habitDay(state, d, today));
  const week = days.map((d) => habitDay(state, d, today));
  const count = (list, id) => {
    const real = list.map((x) => x[id].is);
    return { done: real.filter((x) => x === 'done').length, of: real.filter((x) => x !== 'free').length, closed: real.filter((x) => x === 'done' || x === 'missed' || x === 'part').length };
  };
  const rows = habitRows(state)
    .map(([id, name]) => {
      const m = count(month, id);
      return { id, name, cells: week.map((x) => x[id]), week: count(week, id), month: m.closed ? Math.round(100 * m.done / m.closed) : null };
    })
    .filter((r) => r.week.of || r.month !== null);
  return { days, rows, done: rows.reduce((a, r) => a + r.week.done, 0), of: rows.reduce((a, r) => a + r.week.of, 0) };
}

// The long goals: where you are, where you are going, and the share of the way.
export function goals(state, today) {
  const set = settingsOf(state), flags = flagsOf(set);
  const last = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  const share = (now, goal) => Math.max(0, Math.min(1, now / goal));
  const best = (f) => Math.max(0, ...last.map((d) => f(state, d)));
  const push = best(pushupsOn), plank = best(plankOn);
  const list = set.gentle ? [] : [
    { name: 'Push-ups in a day', note: 'best of 7 days', now: String(push), goal: '100', share: share(push, 100) },
    { name: 'Plank in a day', note: 'best of 7 days', now: `${plank} s`, goal: '120 s', share: share(plank, 120) },
  ];
  if (!flags.noHold) {
    const hold = Math.max(0, ...breathResults(state).slice(-7));
    list.push({ name: 'Breath hold', note: 'best of 7 holds', now: `${Math.round(hold)} s`, goal: '90 s', share: share(hold, 90) });
  }
  const wet = last.filter((d) => d < today).map((d) => waterToday(state, d)).filter(Boolean);
  const ml = wet.length ? wet.reduce((a, b) => a + b, 0) / wet.length : waterToday(state, today);
  list.push({ name: 'Water a day', note: wet.length ? 'average of the week' : 'today', now: `${litres(ml)} l`, goal: `${litres(set.waterGoal)} l`, share: share(ml, set.waterGoal) });
  const lately = (id, key) => last.map((d) => entry(state, d, id)?.[key]).filter(Boolean), avg = (x) => x.reduce((a, b) => a + b, 0) / x.length;
  const walked = lately('steps', 'n'), slept = lately('sleep', 'mins');
  if (walked.length) list.push({ name: 'Steps a day', note: 'average of the week', now: Math.round(avg(walked)).toLocaleString('en-GB'), goal: set.stepGoal.toLocaleString('en-GB'), share: share(avg(walked), set.stepGoal), href: '#/body' });
  if (slept.length) list.push({ name: 'Sleep a night', note: 'average of the week', now: hm(avg(slept)), goal: `${set.sleepGoal} h`, share: share(avg(slept), set.sleepGoal * 60), href: '#/body' });
  const plan = foodOn(state) ? foodPlan(state, today) : null, fed = plan ? last.filter((d) => d < today).map((d) => eaten(state, d)).filter((e) => e.kcal) : [];
  if (fed.length) list.push({ name: 'Food a day', note: 'average of logged days', now: `${Math.round(avg(fed.map((e) => e.kcal))).toLocaleString('en-GB')} kcal`, goal: plan.goal.toLocaleString('en-GB'), share: null, href: '#/food' });
  const scale = weights(state), kg = weightTrend(scale, scale.at(-1)?.day);
  if (!flags.noWeight) {
    const start = scale[0]?.kg, goal = set.weightGoal;
    list.push({ name: 'Weight', note: kg && start - kg >= 0.05 ? `${(start - kg).toFixed(1)} kg lost` : '7-day average', now: kg ? `${kg.toFixed(1)} kg` : 'none yet', goal: goal ? `${goal.toFixed(1)} kg` : 'not set',
      share: kg && goal ? (kg <= goal ? 1 : share(start - kg, start - goal)) : 0, href: '#/weight' });
  }
  for (const x of ownHabits(state, today).filter((o) => o.per !== 'day')) {
    const s = ownState(state, x, today);
    list.push({ name: x.name, note: `this ${x.per}`, now: `${s.got}${x.unit ? ` ${x.unit}` : ''}`, goal: String(x.goal), share: s.share, href: '#/habits' });
  }
  const long = longHistory(state);
  if (long.length) list.push({ name: 'Long fasts', note: `last one ${Math.round(long.at(-1).got)} h`, now: `${long.length} done`, goal: '', share: null, href: '#/fast' });
  const waist = allDays(state).map((d) => entry(state, d, 'waist')?.cm).filter(Boolean);
  if (waist.length && !noSizes(set, today)) list.push({ name: 'Waist', note: waist.length > 1 ? `first ${waist[0]} cm` : 'first measure', now: `${waist.at(-1)} cm`, goal: 'smaller', share: null });
  return list;
}
