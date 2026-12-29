// Blood pressure and pulse as typed from a home monitor. Pure: state in, plain values out. No diagnosis.
import { addDays } from './core.js';
import { allDays, ofKind } from './data.js';

export const HIGH_TEXT = 'This is very high. Sit quietly for five minutes and measure again. If it stays this high, call a doctor today. With chest pain, short breath, weakness, trouble speaking or seeing, call emergency now.';

export function cleanPressure({ sys, dia, pulse }) {
  const num = (v) => (String(v ?? '').trim() === '' ? null : Math.round(Number(v)));
  const a = num(sys), b = num(dia), p = num(pulse);
  if (!(a >= 60 && a <= 260)) return { error: 'The upper number must be between 60 and 260.' };
  if (!(b >= 30 && b <= 160)) return { error: 'The lower number must be between 30 and 160.' };
  if (!(a > b)) return { error: 'The upper number must be higher than the lower one.' };
  if (p !== null && !(p >= 30 && p <= 220)) return { error: 'The pulse must be between 30 and 220, or empty.' };
  return { sys: a, dia: b, pulse: p };
}
// 135 over 85 is where high blood pressure starts when it is measured at home.
// The newest reading counts by itself too, and so does any very high one of the week: an average can hide them.
export function raised(state, day) {
  const week = readings(state, addDays(day, -6), day), over = (r) => r.sys >= 135 || r.dia >= 85;
  return !!week.length && (over(average(week)) || over(week.at(-1)) || week.some(veryHigh));
}
export const veryHigh = (r) => r.sys >= 180 || r.dia >= 120;

// Oldest first.
export const readings = (state, from = '', to = '9999') => allDays(state).filter((d) => d >= from && d <= to)
  .flatMap((day) => ofKind(state, day, 'bp-').map((e) => ({ ...e, day })));
export function average(list) {
  if (!list.length) return null;
  const mean = (l) => Math.round(l.reduce((a, b) => a + b, 0) / l.length);
  const beats = list.map((r) => r.pulse).filter(Boolean);
  return { sys: mean(list.map((r) => r.sys)), dia: mean(list.map((r) => r.dia)), pulse: beats.length ? mean(beats) : null, n: list.length };
}
export const weekAverage = (state, today) => average(readings(state, addDays(today, -6), today));
export const pressureText = (r) => `${r.sys} / ${r.dia}${r.pulse ? `, pulse ${r.pulse}` : ''}`;
