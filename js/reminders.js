// Free reminders: bills, subscriptions, anything with a date. Pure: state in, plain values out.
// The repeats are always counted from the first date, so 31 January gives 28 February and then 31 March again.
import { addDays, daysBetween } from './core.js';
import { listOf, versionOn } from './dated.js';
import { allDays, ofKind } from './data.js';

export const CATEGORIES = ['Bills', 'Subscriptions', 'Health', 'Home', 'Car', 'Family', 'Other'];
export const REPEATS = { once: 'Once', day: 'Every day', week: 'Every week', month: 'Every month', quarter: 'Every 3 months', year: 'Every year' };
export const EARLY = [0, 1, 3, 7];
const DATE = /^\d{4}-\d\d-\d\d$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
export function occurrence(r, n) {
  if (r.repeat === 'day') return addDays(r.date, n);
  if (r.repeat === 'week') return addDays(r.date, 7 * n);
  const step = { month: 1, quarter: 3, year: 12 }[r.repeat];
  return step ? addMonths(r.date, step * n) : n ? null : r.date;
}
// The first date from a day on that has not been answered yet or put off to a later day.
export function nextOccurrence(r, from, marks = {}) {
  for (let n = 0; ; n++) { const d = occurrence(r, n); if (d === null || (d >= from && marks[markId(r.id, d)]?.status !== 'done' && !(marks[markId(r.id, d)]?.moved > d))) return d; }
}
// The day a waiting date was put off to, when that is still ahead.
export function movedTo(r, from, marks) {
  const occ = waiting(r, marks, from), day = occ && marks[markId(r.id, occ)]?.moved;
  return day > occ && day >= from ? day : null;
}
export const mostBefore = (repeat) => ({ day: 0, week: 3 })[repeat] ?? 7;

// keep: the date the form showed for a reminder that already exists, which may lie in the past.
export function cleanReminder({ name, category, amount, date, time, repeat, before }, today, keep = '') {
  const text = String(name || '').trim().slice(0, 40);
  if (!text) return { error: 'Type the name first.' };
  if (!DATE.test(date || '')) return { error: 'Choose the next date.' };
  if (date < today && date !== keep) return { error: 'That date has already passed.' };
  if (!TIME.test(time || '')) return { error: 'Fill in the time.' };
  // An early notice may not reach back over the date before.
  const ahead = EARLY.includes(Number(before)) ? Number(before) : 0;
  return { name: text, category: CATEGORIES.includes(category) ? category : 'Other', amount: String(amount || '').trim().slice(0, 30),
    date, time, repeat: REPEATS[repeat] ? repeat : 'once', before: Math.min(mostBefore(repeat), ahead) };
}
// Several rows typed in one go; how often, time and days before are shared.
export function fromReminderRows(rows, shared, today) {
  const used = rows.filter((r) => String(r.name).trim() || String(r.amount).trim() || r.date);
  if (!used.length) return { error: 'Type at least one name.' };
  const list = used.map((r) => cleanReminder({ ...shared, ...r }, today));
  return list.find((x) => x.error) || { list };
}

export const remindersAt = (set, day) => listOf(set, 'remind-').map((x) => ({ id: x.id, ...versionOn(x, day) })).filter((r) => r.date && !r.off);
export const markId = (id, occ) => `rem-${id}-${occ}`;
// The newest answer for each date of each reminder: done, or moved to another day.
export function marksOf(state) {
  const out = {};
  for (const day of allDays(state)) for (const e of ofKind(state, day, 'rem-')) if (!out[e.id] || e.t >= out[e.id].t) out[e.id] = { ...e, day };
  return out;
}

// The one date of a reminder that waits for an answer: the oldest open one, for daily and weekly ones the newest.
export function waiting(r, marks, today) {
  const open = (d) => d !== null && marks[markId(r.id, d)]?.status !== 'done';
  if (r.repeat === 'day' || r.repeat === 'week') {
    const step = r.repeat === 'day' ? 1 : 7, n = Math.floor(daysBetween(r.date, today) / step);
    if (n >= 0 && open(occurrence(r, n))) return occurrence(r, n);
    for (let k = Math.max(0, n + 1); ; k++) if (open(occurrence(r, k))) return occurrence(r, k);
  }
  for (let n = 0; ; n++) { const d = occurrence(r, n); if (d === null) return null; if (open(d)) return d; }
}

// What Home shows today: due, overdue and the ones whose early notice has begun.
export function openReminders(state, set, today) {
  const marks = marksOf(state);
  return remindersAt(set, today).flatMap((r) => {
    const occ = waiting(r, marks, today);
    if (occ === null) return [];
    const moved = marks[markId(r.id, occ)]?.moved;
    return today >= (moved || addDays(occ, -r.before)) ? [{ ...r, occ, moved: moved || null }] : [];
  }).sort((a, b) => (a.occ + a.time < b.occ + b.time ? -1 : 1));
}

const say = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
export function whenText(r, today) {
  if (r.category === 'Subscriptions' && r.occ < today) return `Renewed on ${say(r.occ)}`;
  if (r.category === 'Subscriptions' && r.occ === today) return 'Renews today';
  if (r.category === 'Subscriptions') return `Renews on ${say(r.occ)}, cancel before if you do not want it`;
  if (r.occ < today) return `Overdue since ${say(r.occ)}`;
  if (r.occ === today) return `Today at ${r.time}`;
  return r.occ === addDays(today, 1) ? `Tomorrow at ${r.time}` : `On ${say(r.occ)}`;
}
export const doneWord = (r) => (r.category === 'Bills' || r.category === 'Subscriptions' ? 'Paid' : 'Done');

// The repeat line of a calendar event. Days 29 to 31 fall on the last day a shorter month has.
export function ruleFor(r) {
  const [, m, d] = r.date.split('-').map(Number);
  if (r.repeat === 'day') return 'RRULE:FREQ=DAILY';
  if (r.repeat === 'week') return 'RRULE:FREQ=WEEKLY';
  if (r.repeat === 'year') return d === 29 && m === 2 ? 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1' : 'RRULE:FREQ=YEARLY';
  if (r.repeat !== 'month' && r.repeat !== 'quarter') return '';
  const days = d > 28 ? `${[28, 29, 30, 31].filter((x) => x <= d).join(',')};BYSETPOS=-1` : d;
  return `RRULE:FREQ=MONTHLY${r.repeat === 'quarter' ? ';INTERVAL=3' : ''};BYMONTHDAY=${days}`;
}
