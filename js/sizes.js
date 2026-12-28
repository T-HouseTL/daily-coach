// Body measurements in cm, and the two simple numbers made from them. Pure: state in, plain values out.
import { healthFlags, weightTrend, mondayOf } from './core.js';
import { settingsOf, allDays, entry, weights } from './data.js';

export const SIZES = [['waist', 'Waist'], ['hips', 'Hips'], ['chest', 'Chest'], ['thigh', 'Thigh'], ['arm', 'Upper arm']];
export const sizeId = (name) => (name === 'waist' ? 'waist' : `size-${name}`); // the waist keeps its old entry
export const sizeList = (state, name) => allDays(state).map((day) => ({ day, cm: entry(state, day, sizeId(name))?.cm })).filter((x) => x.cm !== undefined);
export const thisWeek = (state, name, today) => sizeList(state, name).some((x) => x.day >= mondayOf(today) && x.day <= today);

// Every field may stay empty; what is filled in must be a real number.
export function cleanSizes(values) {
  const list = [];
  for (const [name, label] of SIZES) {
    const text = String(values[name] ?? '').trim().replace(',', '.');
    if (!text) continue;
    const cm = Math.round(Number(text) * 10) / 10;
    if (!(cm >= 20 && cm <= 250)) return { error: `${label}: type a number between 20 and 250.` };
    list.push([sizeId(name), cm]);
  }
  return list.length ? { list } : { error: 'Type at least one measurement.' };
}

export const under18 = (set, today) => !!set.health?.under18 || (!!set.food?.born && Number(today.slice(0, 4)) - set.food.born < 18);

// Measurements are not offered where weight is not shown either.
export const noSizes = (set, today) => under18(set, today) || healthFlags(set.health).noWeight;

export function bodyNumbers(state, today) {
  const set = settingsOf(state), out = { ratio: null, bmi: null };
  if (noSizes(set, today) || !set.height) return out;
  const waist = sizeList(state, 'waist').at(-1)?.cm;
  if (waist) out.ratio = (waist / set.height).toFixed(2);
  const all = weights(state), kg = weightTrend(all, all.at(-1)?.day);
  if (kg) out.bmi = (kg / (set.height / 100) ** 2).toFixed(1);
  return out;
}
