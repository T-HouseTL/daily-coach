// Long fasts of 24 and 48 hours. Pure: state in, plain values out. The running one lives in the setting `longFast`: {start, hours, kcal}.
import { addDays, dateKey, eatingWindow, flagsOf, healthFlags, toMin, fromMin, weightTrend } from './core.js';
import { settingsOf, allDays, ofKind, weights } from './data.js';

export const HOUR = 3600000;
export const KCAL = [[0, 'Water only'], [500, '500 kcal a day'], [600, '600 kcal a day'], [800, '800 kcal a day']];
export const longEnd = (f) => f.start + f.hours * HOUR;

export function longState(f, now) {
  if (!f) return null;
  const end = longEnd(f), t = +now;
  const phase = t < f.start ? 'planned' : t < end ? 'running' : 'reached';
  return { phase, end, passed: Math.max(0, t - f.start), left: Math.max(0, end - t), progress: Math.max(0, Math.min(1, (t - f.start) / (end - f.start))) };
}

// Food noted in the present 24 hours of the fast.
export function kcalNow(state, f, now) {
  const from = f.start + Math.floor(Math.max(0, now - f.start) / (24 * HOUR)) * 24 * HOUR;
  const list = [0, -1].flatMap((n) => ['kcal-', 'food-'].flatMap((kind) => ofKind(state, addDays(dateKey(new Date(now)), n), kind)).map((e) => ({ ...e, day: addDays(dateKey(new Date(now)), n) })))
    .filter((e) => e.at >= from && e.at <= now).sort((a, b) => a.at - b.at);
  return { sum: list.reduce((a, e) => a + e.kcal, 0), last: list.at(-1) || null };
}

export const longHistory = (state) => allDays(state).flatMap((day) => ofKind(state, day, 'longfast-').map((e) => ({ day, ...e }))).sort((a, b) => a.start - b.start);

// Why a long fast is not offered at all; '' when it is.
export function longBlocked(state) {
  const set = settingsOf(state);
  if (set.gentle && !healthFlags(set.health).noLong) return 'Long fasts are off in the gentle version.';
  if (flagsOf(set).noLong) return 'Long fasts are off for you because of your health answers. Ask your doctor.';
  const list = weights(state), kg = weightTrend(list, list.at(-1)?.day);
  if (kg && set.height && kg / (set.height / 100) ** 2 < 20) return 'Long fasts are off: your weight is already low for your height.';
  return '';
}

// Advice before the start. Our own careful limits, not a medical rule.
export function longAdvice(state, { start, hours }) {
  const set = settingsOf(state), out = [], past = longHistory(state), win = eatingWindow(set);
  const last = past.at(-1), days = last ? (start - last.end) / (24 * HOUR) : Infinity;
  if (hours === 48 && !past.some((x) => x.got >= 24)) out.push('Finish a 24 hour fast first and see how your body takes it.');
  if (last && days < 6) out.push('Your last long fast ended less than a week ago. Leave at least a week between them.');
  if (hours === 48 && past.some((x) => x.got >= 40 && start - x.end < 28 * 24 * HOUR)) out.push('You did a 48 hour fast in the last four weeks. Once a month is enough.');
  if (set.fastPlan !== '5:2') {
    const e = new Date(start + hours * HOUR), m = e.getHours() * 60 + e.getMinutes();
    if (m < toMin(win.start) || m > toMin(win.end) - 30) out.push(`It ends at ${fromMin(m)}, outside your eating time ${win.start} to ${win.end}. Count from a meal inside it, for example lunch.`);
  }
  return out;
}

// The day items a fast replaced, so that the day does not call them missed.
export function coveredMeals(settings, from, to) {
  const win = eatingWindow(settings), out = [];
  for (let d = dateKey(new Date(from)); d <= dateKey(new Date(to)); d = addDays(d, 1)) {
    for (const [id, hm, status] of [['firstmeal', win.start, 'dropped'], ['lastmeal', fromMin(toMin(win.end) - 45), 'dropped'], ['eatclose', win.end, 'done']]) {
      const t = +new Date(`${d}T${hm}`);
      if (t >= from && t < to) out.push([d, id, status]);
    }
  }
  return out;
}
