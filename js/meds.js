// Medicine reminders: a name, a dose in your own words, times and days. The app reminds; it knows nothing about medicine.
// A time keeps its key when you change it, so a dose taken at 08:00 stays taken when 08:00 becomes 09:00.
import { listOf, versionOn, withVersion } from './dated.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export function cleanMed({ name, dose, slots, days, until }, today) {
  const text = String(name || '').trim().slice(0, 40), all = slots || [];
  if (!text) return { error: 'Type the name first.' };
  if (!all.length || all.some((x) => !TIME.test(x.time))) return { error: 'Fill in every time, or remove it.' };
  if (!days?.length) return { error: 'Choose at least one day.' };
  if (until && !/^\d{4}-\d\d-\d\d$/.test(until)) return { error: 'The last day is not a date.' };
  if (until && until < today) return { error: 'The last day has already passed.' };
  const clean = all.filter((x, i) => all.findIndex((o) => o.time === x.time) === i).sort((a, b) => (a.time < b.time ? -1 : 1));
  return { name: text, dose: String(dose || '').trim().slice(0, 40), slots: clean.map((x) => ({ k: x.k, time: x.time, since: x.since })), days: [...days].sort(), until: until || '' };
}
// `since` keeps a new time from being called missed on the day it was added.
export const stamp = (slots, day, hm) => slots.map((x) => (x.since ? x : { ...x, since: `${day}T${hm}` }));
export const medTitle = (m) => (m.dose ? `${m.name}, ${m.dose}` : m.name);
export const medsAt = (set, day) => listOf(set, 'med-').map((m) => ({ id: m.id, ...versionOn(m, day) })).filter((m) => m.slots && !m.off);
export const saveMed = (m, version, day) => withVersion(m, version, day);
export const medsOn = (set, date, dow) => medsAt(set, date).filter((m) => m.days.includes(dow) && (!m.until || date <= m.until))
  .flatMap((m) => m.slots.filter((x) => `${date}T${x.time}` >= (x.since || '')).map((x) => ({ id: `med-${m.id}-${x.k}`, time: x.time, title: medTitle(m), kind: 'med', minutes: 1, shift: 0 })));

// Rows of time, name and dose, typed in one go: the same name and dose on several rows is one medicine with several times.
export function fromRows(rows, days, until, today) {
  const used = rows.filter((r) => String(r.name).trim() || String(r.dose).trim()), groups = new Map();
  if (!used.length) return { error: 'Type at least one name.' };
  if (used.some((r) => !String(r.name).trim())) return { error: 'One row has no name yet.' };
  for (const r of used) {
    const key = `${r.name.trim().toLowerCase()}|${r.dose.trim().toLowerCase()}`, g = groups.get(key);
    if (g) g.slots.push(r.slot); else groups.set(key, { name: r.name, dose: r.dose, slots: [r.slot] });
  }
  const list = [...groups.values()].map((g) => cleanMed({ ...g, days, until }, today));
  return list.find((x) => x.error) || { list };
}

// What still waits for an answer: today's doses whose time has come, and just after midnight last evening's.
export function medsOpen({ items, status, now, before = null }) {
  const today = items.filter((i) => i.kind === 'med' && i.time <= now && !status[i.id]);
  const night = before && now < '03:00' ? before.items.filter((i) => i.kind === 'med' && i.time >= '20:00' && !before.status[i.id]) : [];
  return [...night.map((i) => ({ ...i, day: before.day })), ...today];
}
