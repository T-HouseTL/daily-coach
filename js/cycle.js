// Period tracker: marked days in, cycle day and a span for the next period out. No fertile days: a calendar cannot know them.
import { addDays, median } from './core.js';
import { entry, allDays } from './data.js';

export const FLOW = { spot: 'Spotting', light: 'Light', medium: 'Medium', heavy: 'Heavy' };
export const FEEL = ['Cramps', 'Tired', 'Headache', 'Low mood', 'Bloated', 'Sore breasts', 'Good energy'];
const gap = (a, b) => Math.round((Date.parse(`${b}T12:00Z`) - Date.parse(`${a}T12:00Z`)) / 86400000);

// Spotting alone starts no period. One empty day inside a period does not split it.
export function periods(state) {
  const list = [];
  for (const day of allDays(state)) {
    const flow = entry(state, day, 'period')?.flow;
    if (!flow || flow === 'spot') continue;
    const last = list.at(-1);
    if (last && gap(last.end, day) <= 2) last.end = day; else list.push({ start: day, end: day });
  }
  return list.map((p) => ({ ...p, days: gap(p.start, p.end) + 1 }));
}

export function cycleState(state, today, usual = null) {
  const list = periods(state).filter((p) => p.start <= today), last = list.at(-1);
  if (!last) return { list, day: null };
  const lengths = list.slice(1).map((p, i) => gap(list[i].start, p.start)).filter((n) => n >= 15 && n <= 60).slice(-6);
  const typical = lengths.length ? Math.round(median(lengths)) : usual;
  const out = { list, lengths, typical, day: gap(last.start, today) + 1, now: gap(last.end, today) <= 0 };
  if (!typical) return out;
  const wide = lengths.length >= 3 ? [Math.min(typical - 2, ...lengths), Math.max(typical + 2, ...lengths)] : [typical - 3, typical + 3];
  return { ...out, from: addDays(last.start, wide[0]), to: addDays(last.start, wide[1]), next: addDays(last.start, typical),
    inDays: typical - gap(last.start, today), late: Math.max(0, gap(last.start, today) - wide[1]) };
}
