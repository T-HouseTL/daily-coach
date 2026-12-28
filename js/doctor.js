// What goes on the page for a doctor: the chosen days, as typed. Pure: state in, plain values out.
import { addDays, healthFlags } from './core.js';
import { settingsOf, weights, allDays, entry } from './data.js';
import { medsAt } from './meds.js';
import { readings, average } from './pressure.js';
import { SIZES, sizeList, noSizes } from './sizes.js';
import { periods } from './cycle.js';

export const PARTS = [['meds', 'Medicine list'], ['pressure', 'Blood pressure'], ['weight', 'Weight'], ['sizes', 'Measurements'], ['sleep', 'Sleep'], ['period', 'Period'], ['notes', 'My notes']];
// Weight and measurements stay out where the health answers hide them.
export const partsFor = (state, today) => PARTS.filter(([id]) => !(['weight', 'sizes'].includes(id) && noSizes(settingsOf(state), today)));
export const startTicks = () => Object.fromEntries(PARTS.map(([id]) => [id, id !== 'period']));

export function doctorPage(state, days, today) {
  const set = settingsOf(state), from = addDays(today, 1 - days), inside = (x) => x.day >= from && x.day <= today;
  const pressure = readings(state, from, today);
  const slept = allDays(state).filter((d) => d >= from && d <= today).map((d) => entry(state, d, 'sleep')?.mins).filter(Boolean);
  return {
    from, to: today,
    meds: medsAt(set, today).filter((m) => !m.until || m.until >= today).map((m) => ({ name: m.name, dose: m.dose, times: m.slots.map((x) => x.time), days: m.days })),
    pressure, average: average(pressure),
    weight: healthFlags(set.health).noWeight ? [] : weights(state).filter(inside).map((x) => ({ day: x.day, kg: x.kg })),
    sizes: noSizes(set, today) ? [] : SIZES.map(([id, name]) => ({ name, list: sizeList(state, id).filter(inside) })).filter((x) => x.list.length),
    sleep: slept.length ? { mins: Math.round(slept.reduce((a, b) => a + b, 0) / slept.length), nights: slept.length } : null,
    period: periods(state).filter((p) => p.end >= from && p.start <= today),
  };
}
