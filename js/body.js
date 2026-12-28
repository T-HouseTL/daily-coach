// Sleep, steps and floors out of the lines the iPhone shortcut writes. Pure: text in, plain values out.
//   sleep Core 2026-12-30T23:10:00+08:00 2026-12-31T00:40:00+08:00
//   steps 420 2026-12-30T09:10:00+08:00 2026-12-30T09:20:00+08:00 Apple Watch
//   floors 2 2026-12-30T09:10:00+08:00 2026-12-30T09:12:00+08:00 Apple Watch
import { dateKey } from './core.js';

export const floorsText = (n) => `${n} ${n === 1 ? 'floor' : 'floors'}`;
const LINE = /^\s*(sleep|steps|floors)\s+(.*?)\s*(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)\s+(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)\s*(.*)$/i;
const HOUR = 3600000, SLOT = 600000;

export function parseHealth(text, today) {
  const nights = {}, counts = { steps: {}, floors: {} };
  for (const line of String(text).split('\n')) {
    const m = LINE.exec(line);
    if (!m) continue;
    const a = Date.parse(m[3]), b = Date.parse(m[4]);
    if (!(b >= a) || b - a > 24 * HOUR) continue;
    if (/sleep/i.test(m[1])) {
      if (/in\s*bed|awake/i.test(m[2]) || a === b) continue;
      const day = dateKey(new Date(a + 6 * HOUR)); // a night runs from 18:00 to 18:00 and belongs to the morning
      (nights[day] ||= []).push([a, b]);
    } else {
      const n = Number(m[2].replace(/[^\d.,]/g, '').replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
      if (!(n > 0 && n < 100000)) continue;
      const slots = counts[m[1].toLowerCase()];
      // Phone and watch count the same walk, so for every ten minutes only the higher one counts.
      for (let t = Math.floor(a / SLOT) * SLOT; t <= b; t += SLOT) {
        const part = a === b ? 1 : (Math.min(b, t + SLOT) - Math.max(a, t)) / (b - a);
        if (part <= 0) continue;
        const from = ((slots[dateKey(new Date(Math.max(a, t)))] ||= {})[t] ||= {});
        from[m[5]] = (from[m[5]] || 0) + n * part;
      }
    }
  }
  const sleep = Object.entries(nights).map(([day, list]) => {
    let end = 0, ms = 0;
    for (const [a, b] of list.sort((x, y) => x[0] - y[0])) { ms += Math.max(0, b - Math.max(a, end)); end = Math.max(end, b); }
    return { day, mins: Math.round(ms / 60000) };
  });
  const total = (slots) => Object.entries(slots).map(([day, list]) => ({ day, n: Math.round(Object.values(list).reduce((s, x) => s + Math.max(...Object.values(x)), 0)) }));
  const steps = total(counts.steps), floors = total(counts.floors);
  const ok = (x) => x.day <= today;
  return { sleep: sleep.filter((x) => ok(x) && x.mins >= 10 && x.mins <= 1080), steps: steps.filter((x) => ok(x) && x.n <= 100000), floors: floors.filter((x) => ok(x) && x.n <= 500) };
}

// Bed and wake time typed by hand.
export function minutesBetween(from, to) {
  const m = (x) => x.split(':').reduce((h, y) => h * 60 + Number(y), 0);
  return (m(to) - m(from) + 1440) % 1440;
}
export const hm = (mins) => `${Math.floor(mins / 60)} h ${String(Math.round(mins % 60)).padStart(2, '0')} min`;
