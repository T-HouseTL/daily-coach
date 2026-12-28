// A short letter about the finished week, Monday to Sunday, from friend to friend. Pure: state in, sentences out.
import { addDays, mondayOf, weekday } from './core.js';
import { settingsOf, entry, entries, pushupsOn, squatsOn, waterToday, ofKind, statusOf } from './data.js';

// Sunday's letter is about the week that ends that day; on other days about the last full one.
export const letterWeek = (today) => (weekday(today) === 0 ? mondayOf(today) : addDays(mondayOf(today), -7));
export const letterOnHome = (today, hm) => weekday(today) === 1 || (weekday(today) === 0 && hm >= '18:00');

const OUTSIDE = ['period', 'feel', 'steps', 'sleep', 'floors']; // may come in without the app being opened
function weekNumbers(state, monday) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const sum = (f) => days.reduce((a, d) => a + f(d), 0);
  const mean = (f) => { const x = days.map(f).filter(Boolean); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
  return {
    used: days.filter((d) => entries(state, d).some((e) => !OUTSIDE.includes(e.id) && e.src !== 'health')).length,
    pushups: sum((d) => pushupsOn(state, d)),
    squats: sum((d) => squatsOn(state, d)),
    breaths: days.filter((d) => ofKind(state, d, 'breath-').length || statusOf(state, d).breathe === 'done').length,
    tired: days.filter((d) => entry(state, d, 'tired')).length,
    water: mean((d) => waterToday(state, d)),
    steps: mean((d) => entry(state, d, 'steps')?.n),
    sleep: mean((d) => entry(state, d, 'sleep')?.mins),
  };
}

const hours = (mins) => (Math.round(mins / 6) / 10).toString();
const count = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

export function letter(state, today) {
  const set = settingsOf(state), monday = letterWeek(today);
  const now = weekNumbers(state, monday), before = weekNumbers(state, addDays(monday, -7));
  const out = { monday, sunday: addDays(monday, 6), greeting: 'Dear friend,', lines: [], closing: 'I am glad you are here. See you this week.' };
  if (now.used < 3) {
    out.lines = ['This was a quiet week, and that is all right.', 'One glass of water or three easy minutes is a fine start. I will be here.'];
    return out;
  }
  const more = (key) => before.used >= 3 && before[key] && now[key] > before[key];
  const good = [
    [true, `You came ${now.used} days out of 7.`],
    [now.tired > 0, `You listened to yourself on ${count(now.tired, 'tired day')}. That was wise.`],
    [now.pushups > 0, `You did ${count(now.pushups, 'push-up')}${more('pushups') ? `, up from ${before.pushups}` : ''}.`],
    [now.squats > 0, `You did ${count(now.squats, 'squat')}${more('squats') ? `, up from ${before.squats}` : ''}.`],
    [!!now.water, `You drank about ${(now.water / 1000).toFixed(1)} litres on the days you noted${more('water') ? ', more than before' : ''}.`],
    [!!now.steps, `You walked about ${Math.round(now.steps).toLocaleString('en-GB')} steps a day${more('steps') ? ', more than before' : ''}.`],
    [now.breaths > 0, `You did your breathing on ${count(now.breaths, 'day')}.`],
  ].filter(([ok]) => ok).map(([, text]) => text);
  // Always three: the days first, then a tired day, then what there is.
  const spare = ['You made a new week count.', 'You kept a place in your day for yourself.'];
  out.lines.push(...good.concat(spare).slice(0, 3));
  if (now.sleep) out.lines.push(`You slept about ${hours(now.sleep)} hours a night${before.sleep ? `, the week before ${hours(before.sleep)}` : ''}.`);
  const next = now.sleep && now.sleep < set.sleepGoal * 60 ? 'go to bed a quarter of an hour earlier'
    : now.water && now.water < set.waterGoal ? 'have a glass of water first thing in the morning'
      : now.steps && now.steps < set.stepGoal ? 'take ten minutes of walking after lunch'
        : now.used < 5 ? 'come on one day more, three minutes is enough' : 'keep it as it is, and enjoy it';
  out.lines.push(`One thing to try next week: ${next}.`);
  return out;
}
export const letterText = (x) => [x.greeting, ...x.lines, x.closing].join(' ');
