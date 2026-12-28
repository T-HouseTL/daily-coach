// Quitting a habit. Pure. settings.quits [{id, name, since, cost, instead, ended}], a day holds slip- and urge- entries with q: the id.
import { allDays, ofKind, settingsOf } from './data.js';
import { dateKey, addDays, daysBetween } from './core.js';

export const IDEAS = ['Smoking', 'Vaping', 'Alcohol', 'Sugar and sweets', 'Late snacks', 'Phone in bed', 'Endless scrolling', 'Energy drinks', 'Nail biting'];
export const activeQuits = (state) => (settingsOf(state).quits || []).filter((q) => !q.ended);
const marks = (state, kind, id) => allDays(state).flatMap((d) => ofKind(state, d, `${kind}-`).filter((e) => e.q === id).map((e) => ({ ...e, day: d }))).sort((a, b) => a.t - b.t);

export function quitDay(state, q, day, today) {
  if (day < dateKey(new Date(q.since)) || day > today) return 'free';
  if (ofKind(state, day, 'slip-').some((e) => e.q === q.id)) return 'missed';
  return day === today ? 'open' : 'done';
}

export function quitState(state, q, now) {
  const slips = marks(state, 'slip', q.id).filter((e) => e.t >= q.since), at = slips.map((e) => e.t);
  const edges = [q.since, ...at, now], today = dateKey(new Date(now)), start = dateKey(new Date(q.since));
  const total = daysBetween(start, today) + 1, bad = new Set(slips.map((e) => e.day)).size;
  return {
    free: now - edges.at(-2), best: Math.max(...edges.slice(1).map((t, i) => t - edges[i])),
    slips: slips.length, urges: marks(state, 'urge', q.id).length, clean: total - bad, total, last: slips.at(-1) || null,
    saved: q.cost ? (total - 1 - new Set(slips.filter((e) => e.day < today).map((e) => e.day)).size) * q.cost : 0,
    week: Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({ day: d, is: quitDay(state, q, d, today) })),
  };
}
export const since = (ms) => { const h = Math.floor(ms / 3600000); return h < 1 ? `${Math.floor(ms / 60000)} min` : h < 48 ? `${h} h` : `${Math.floor(h / 24)} days`; };
