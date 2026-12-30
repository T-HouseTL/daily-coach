// Pure programme logic. No DOM, no storage, no clock of its own: values in, values out.
// Days are local 'YYYY-MM-DD' strings, times of day are 'HH:MM'.

const DAY_MS = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dayNum = (s) => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY_MS); };

import { medsOn, medsAt, medTitle } from './meds.js';
import { activities, planFor, usualPlan } from './plan.js';
import { remindersAt, nextOccurrence, movedTo, ruleFor } from './reminders.js';

export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (s, n) => new Date((dayNum(s) + n) * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (a, b) => dayNum(b) - dayNum(a);
export const weekday = (s) => new Date(dayNum(s) * DAY_MS).getUTCDay(); // 0 = Sunday
export const mondayOf = (s) => addDays(s, -((weekday(s) + 6) % 7));
export const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
export const fromMin = (n) => { const x = ((n % 1440) + 1440) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };

/* ---------- push-ups ---------- */
const splitSets = (total, size) => {
  const out = [];
  for (let left = total; left > 0; left -= size) out.push(Math.min(size, left));
  return out;
};

export function pushupPlan({ test, base, date, painUntil = null, easyDay = false }) {
  const t = Math.max(0, Math.floor(test || 0));
  const start = Math.max(1, Math.floor(t / 2));
  const weeks = base ? Math.max(0, Math.floor(daysBetween(base, date) / 7)) : 0;
  const goal = Math.min(100, Math.round(Math.min(100, 16 * start) * Math.pow(1.1, weeks)));
  let morning = Math.ceil(goal / 2);
  let evening = goal - morning;
  // Never more than 10 sets a session: sets grow up to 70% of the test, after that the target is cut.
  const biggest = Math.max(start, Math.floor(0.7 * t));
  const size = clamp(Math.ceil(morning / 10), start, biggest);
  morning = Math.min(morning, 10 * size);
  evening = Math.min(evening, 10 * size);
  const pain = !!painUntil && date <= painUntil;
  for (const halve of [easyDay, pain]) if (halve) { morning = Math.ceil(morning / 2); evening = Math.ceil(evening / 2); }
  return {
    variation: t < 6 ? 'inclinePushup' : 'pushup',
    setSize: size,
    rest: size < 8 ? 45 : 60,
    target: morning + evening,
    pain,
    morning: { reps: morning, sets: splitSets(morning, size) },
    evening: { reps: evening, sets: splitSets(evening, size) },
  };
}

/* ---------- plank ---------- */
export function plankPlan({ best, cleanDays = 0 }) {
  const b = Math.max(0, best || 0);
  if (b >= 120) return { set: 120, sets: [120], rest: 60, total: 120 };
  const set = clamp(clamp(Math.round((0.7 * b) / 5) * 5, 10, 120) + 5 * Math.floor(cleanDays / 3), 10, 120);
  const sets = [];
  for (let left = 120; left > 0 && sets.length < 5; left -= set) sets.push(Math.min(set, left));
  return { set, sets, rest: clamp(set, 20, 60), total: sets.reduce((a, c) => a + c, 0) };
}

/* ---------- breath ---------- */
export const median = (list) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const i = Math.floor(s.length / 2);
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};

export function breathPlan({ results = [], startOfWeekTarget = null, acceptedLevel = 0 }) {
  const m = results.length ? Math.round(median(results.slice(-7))) : 15;
  const cap = (startOfWeekTarget ?? 15) + 5;
  const target = clamp(Math.min(m, cap), 10, 90);
  const level = Math.ceil(target / 10) * 10;
  const high = target > 40;
  return { target, level, needsSeat: high, needsNewSafetyOk: high && level > (acceptedLevel || 0), rounds: 4, rest: 120 };
}

/* ---------- calisthenics ---------- */
export const CIRCUITS = {
  A: [['squat', 3, 15], ['lunge', 3, 10, true], ['sidePlank', 3, 30, true], ['innerThigh', 3, 15, true], ['wPull', 3, 12], ['deadBug', 3, 10, true]],
  B: [['bridge', 3, 15], ['sideLunge', 3, 10, true], ['pike', 3, 8], ['climber', 3, 30], ['bicycle', 3, 15, true], ['wPull', 3, 12]],
};

export function circuitFor(date) {
  const slot = { 1: 0, 3: 1, 5: 2 }[weekday(date)];
  if (slot === undefined) return null;
  const weeks = Math.round(daysBetween('2026-12-28', mondayOf(date)) / 7);
  return Math.abs(weeks * 3 + slot) % 2 === 0 ? 'A' : 'B';
}

/* ---------- fasting ---------- */
export const PLANS = {
  '12:12': { start: '06:00', end: '18:00', note: 'The gentlest window: twelve hours to eat, twelve without food.' },
  '14:10': { start: '08:00', end: '18:00', note: 'Ten hours to eat, close to what many people can keep for months.' },
  '16:8': { start: '10:00', end: '18:00', note: 'Eight hours to eat; the trials do not show that a shorter window is clearly better.' },
  '18:6': { start: '12:00', end: '18:00', note: 'Six hours to eat, so plan protein in both meals.' },
  '5:2': { lightDays: [1, 4], note: 'Five usual days and two light days a week, with no daily window.' },
  own: { note: 'Your own window. An early window did better than a late one in the trials.' },
};

const at = (now, dayOffset, hm) => {
  const min = toMin(hm);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, Math.floor(min / 60), min % 60);
};

export function fastState(plan, now) {
  if (plan.type === '5:2') {
    const light = (plan.lightDays || PLANS['5:2'].lightDays).includes(now.getDay());
    return { phase: light ? 'light' : 'usual', since: at(now, 0, '00:00'), until: at(now, 1, '00:00'), progress: null };
  }
  const wraps = toMin(plan.end) <= toMin(plan.start);
  let last = null;
  for (const off of [-2, -1, 0, 1, 2]) {
    const open = at(now, off, plan.start);
    const close = at(now, off + (wraps ? 1 : 0), plan.end);
    let span = null;
    if (now >= open && now < close) span = { phase: 'eating', since: open, until: close };
    else if (last && now >= last && now < open) span = { phase: 'fasting', since: last, until: open };
    if (span) return { ...span, progress: (now - span.since) / (span.until - span.since) };
    last = close;
  }
  return null;
}

/* ---------- the day ---------- */
export const DEFAULTS = {
  wake: '08:00', weekendStart: '08:00', evening: '20:00', breathe: '21:00', walk: '13:00', calisthenics: '16:00',
  fastPlan: '18:6', eatStart: '12:00', eatEnd: '18:00', lightDays: [1, 4],
  restDays: [], figure: 'man', waterGoal: 2000, sound: true, voice: true, praise: true,
  deskFrom: '08:30', deskTo: '18:00', deskEvery: 30, eyeAlerts: false,
  tiles: null, weightGoal: null, weightPace: 0.5, height: null, weighEvery: 'daily', weighDay: 1, voiceWho: 'woman1',
  longFast: null, music: 'beat', musicOther: 'off', musicLink: '', musicLinks: [], plans: {}, planWeeks: {}, quits: [], stepGoal: 7000, sleepGoal: 7, squatGoal: 30, floorGoal: 10, gentle: false, breathTone: 'off', breathTech: 'calm', breathMins: {}, breathOwn: [], sitMins: 15, sitSound: 'pad', sitMusic: 'youtube', sitVoice: true, cycleUsual: null, breathHolds: null, toneMix: { tones: [528, 963], beat: true }, toneVolume: 40,
  health: {},
};

export const hhmmOf = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const withDefaults = (s) => ({ ...DEFAULTS, ...s });
export const healthFlags = (h = {}) => ({
  noFast: !!(h.under18 || h.pregnant || h.diabetes || h.eating),
  noHold: !!(h.gentle || h.pregnant || h.heart || h.organ || h.lung || h.epilepsy || h.fainting),
  noLong: !!(h.gentle || h.under18 || h.pregnant || h.diabetes || h.eating || h.heart || h.epilepsy || h.fainting || h.organ || h.cancer),
  noWeight: !!(h.under18 || h.pregnant || h.eating),
  noLymph: !!(h.clot || h.infection || h.organ || h.cancer),
});

// The gentle version on a given day. The log holds every switch, so older days keep the plan they had.
export const gentleOn = (s, day) => (s.gentleLog || []).filter((x) => x.from <= day).at(-1)?.on ?? !!s.gentle;
export function switchGentle(s, on, today) {
  const log = s.gentleLog?.length ? s.gentleLog : [{ from: '0000-00-00', on: !!s.gentle }];
  return [['gentle', on], ['gentleLog', [...log.filter((x) => x.from !== today), { from: today, on }]]];
}
// The gentle version also leaves out breath holds and long fasts; it is not stored among the health answers.
export const flagsOf = (s) => healthFlags(s.gentle ? { ...s.health, gentle: true } : s.health);

export function eatingWindow(s) {
  if (s.fastPlan === 'own' || s.fastPlan === '5:2') return { start: s.eatStart, end: s.eatEnd };
  const p = PLANS[s.fastPlan] || PLANS['18:6'];
  return { start: p.start, end: p.end };
}

export function schedule(settings, date, dayRecord = {}) {
  const s = withDefaults(settings);
  const flags = healthFlags(s.health);
  const win = eatingWindow(s);
  const dow = weekday(date);
  const rest = s.restDays.includes(dow);
  const item = (id, time, title, kind, minutes) => ({ id, time, title, kind, minutes, shift: 0 });
  const weigh = !flags.noWeight && (s.weighEvery === 'daily' || (s.weighEvery === 'weekly' && s.weighDay === dow));
  let items = weigh ? [item('weigh', s.wake, 'Weigh-in, before water', 'weigh', 1)] : [];
  items.push(item('water', s.wake, 'Water, 400 ml', 'water', 1));
  for (const a of activities(s, planFor(s, date))) {
    if (!a.on || !a.days.includes(dow)) continue;
    let title = a.title;
    if (rest && (a.id === 'morning' || a.id === 'evening')) title = `${a.id === 'morning' ? 'Morning' : 'Evening'} mobility`;
    if (a.id === 'calisthenics') title = `Calisthenics ${circuitFor(date) || 'A'}`;
    items.push({ ...item(a.id, a.time, title, a.kind, a.minutes), own: a.ownTime });
  }
  if (!flags.noFast && s.fastPlan !== '5:2') {
    items.push(item('firstmeal', win.start, 'Eating opens, protein first', 'meal', 20));
    items.push(item('lastmeal', fromMin(toMin(win.end) - 45), 'Last meal', 'meal', 30));
    items.push(item('eatclose', win.end, 'Eating closes', 'meal', 1));
  }

  if (dayRecord.paused || dayRecord.tired) items = items.filter((i) => i.kind === 'water' || (i.kind === 'meal' && !dayRecord.tired));

  // A late or weekend start moves only what comes before the first meal; nothing moves past 22:30.
  const weekend = dow === 0 || dow === 6;
  const begin = dayRecord.lateStart || (weekend ? s.weekendStart : s.wake);
  const delta = toMin(begin) - toMin(s.wake);
  if (delta !== 0) {
    const meal = toMin(win.start);
    for (const i of items) {
      const t = toMin(i.time);
      if (t >= meal || (i.own && !dayRecord.lateStart)) continue; // a time you chose stays on weekends
      const moved = Math.min(t + delta, 22 * 60 + 30);
      i.shift = moved - t;
      i.time = fromMin(moved);
    }
  }
  // Inside a long fast there are no meals and no calisthenics.
  const f = s.longFast;
  if (f) {
    items = items.filter((i) => {
      if (i.kind !== 'meal' && i.id !== 'calisthenics') return true;
      const t = +new Date(`${date}T${i.time}`);
      return t < f.start || t >= f.start + f.hours * 3600000;
    });
  }
  // A tired day asks for three minutes, at the time you said so.
  if (dayRecord.tired && !dayRecord.paused) items.push(item('tired', dayRecord.tired, 'Three easy minutes', 'session', 3));
  // Medicine keeps its own time: no pause, late start or fast moves it.
  items.push(...medsOn(s, date, dow));
  return items.sort((a, b) => toMin(a.time) - toMin(b.time));
}

// What to show on Today: the item due now, the two after it, and what was missed.
export function dueNow(items, status, nowHM, grace = 90) {
  const now = toMin(nowHM);
  const open = items.filter((i) => !status[i.id]);
  const due = open.filter((i) => toMin(i.time) <= now && now - toMin(i.time) <= grace);
  const current = due[0] || open.find((i) => toMin(i.time) > now) || null;
  const missed = open.filter((i) => i !== current && now - toMin(i.time) > grace);
  const next = open.filter((i) => i !== current && !missed.includes(i) && (!current || items.indexOf(i) > items.indexOf(current))).slice(0, 2);
  return { current, next, missed, due: !!current && toMin(current.time) <= now };
}

/* ---------- weight ---------- */
export const PACES = [[0.25, 'Slow, 0.25 kg a week'], [0.5, 'Steady, 0.5 kg a week'], [0.75, 'Fast, 0.75 kg a week']];

// Average of the weigh-ins in the seven days up to `day`; one morning alone says little.
export function weightTrend(list, day) {
  if (!day) return null;
  const from = addDays(day, -6);
  const w = list.filter((x) => x.day >= from && x.day <= day);
  return w.length ? w.reduce((a, x) => a + x.kg, 0) / w.length : null;
}

export function weightPlan({ trend, goal, pace, today }) {
  const left = trend - goal;
  if (left <= 0.05) return { done: true, left: 0 };
  const real = Math.min(pace, trend * 0.01);
  return { done: false, left, pace: real, date: addDays(today, Math.ceil(left / real * 7)) };
}

// Real change per week over the last four weeks, from averages; null until there are two weeks of data.
export function weightRate(list) {
  const last = list.at(-1);
  if (!last) return null;
  const from = addDays(list.find((x) => x.day >= addDays(last.day, -28)).day, 6);
  const days = daysBetween(from, last.day);
  if (days < 7) return null;
  return (weightTrend(list, last.day) - weightTrend(list, from)) / days * 7;
}

export function weightGoalProblem({ goal, height, now }) {
  if (!(goal >= 30 && goal <= 300)) return 'Type a goal between 30 and 300 kg.';
  if (!(height >= 120 && height <= 230)) return 'Type your height in cm, between 120 and 230.';
  const least = Math.ceil(18.5 * (height / 100) ** 2 * 10) / 10;
  if (goal < least) return `That is below the healthy range for your height. The lowest goal here is ${least} kg.`;
  if (now && goal > now) return 'This goal is above your weight now. The plan here is for losing weight.';
  return '';
}

// Lines written by the iPhone shortcut: "80.5 kg 2026-12-30T07:55:00+08:00". Anything unclear is left out.
export function parseWeights(text, today) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const m = /^\s*(\d+(?:[.,]\d+)?)\s*(kg|lbs?|st)\s+(\d{4}-\d{2}-\d{2})/i.exec(line);
    if (!m) continue;
    const kg = Number(m[1].replace(',', '.')) * { k: 1, l: 0.45359237, s: 6.35029318 }[m[2][0].toLowerCase()];
    if (kg >= 30 && kg <= 300 && m[3] <= today) out.push({ day: m[3], kg: Math.round(kg * 10) / 10 });
  }
  return out;
}

/* ---------- calendar ---------- */
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const escapeText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');

export function foldLine(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = '', size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const max = out.length ? 74 : 75; // continuation lines start with one space
    if (size + n > max) { out.push(cur); cur = ''; size = 0; }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const stamp = (date, hm) => `${date.replace(/-/g, '')}T${hm.replace(':', '')}00`;
const firstDay = (from, days) => {
  let d = from;
  while (days && !days.includes(weekday(d))) d = addDays(d, 1);
  return d;
};

function vevent({ uid, title, time, minutes, days, url, from, until = '', rule, early = 0 }) {
  const day = firstDay(from, days);
  const end = toMin(time) + minutes;
  return [
    'BEGIN:VEVENT',
    `UID:${uid}@daily-coach`,
    `DTSTAMP:${from.replace(/-/g, '')}T000000Z`,
    `DTSTART:${stamp(day, time)}`,
    `DTEND:${stamp(end >= 1440 ? addDays(day, 1) : day, fromMin(end))}`,
    ...(rule === '' ? [] : [rule || `${days ? `RRULE:FREQ=WEEKLY;BYDAY=${days.map((d) => BYDAY[d]).join(',')}` : 'RRULE:FREQ=DAILY'}${until ? `;UNTIL=${until.replace(/-/g, '')}T235959` : ''}`]),
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(`On the iPhone, open Daily Coach from its icon. On the computer: ${url}`)}`,
    `URL:${url}`,
    // An early notice comes as well as the one at the time itself.
    ...[...(early ? [`-P${early}D`] : []), 'PT0M'].flatMap((at) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(title)}`, `TRIGGER;RELATED=START:${at}`, 'END:VALARM']),
    'END:VEVENT',
  ];
}

const calendar = (name, events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//daily-coach//EN', 'CALSCALE:GREGORIAN',
  `X-WR-CALNAME:${escapeText(name)}`, ...events.flat(), 'END:VCALENDAR'].map(foldLine).join('\r\n') + '\r\n';

export function buildICS(settings, baseUrl, from = dateKey(new Date()), marks = {}) {
  const s = withDefaults(settings);
  const flags = healthFlags(s.health);
  const win = eatingWindow(s);
  const url = (id) => `${baseUrl}#/${id === 'breathe' || id === 'meditate' ? id : `do/${id}`}`;
  const ev = (id, title, time, minutes, days = null) => vevent({ uid: id, title, time, minutes, days, url: url(id), from });
  const meals = !flags.noFast && s.fastPlan !== '5:2';
  const list = activities(s, usualPlan(s, from)).filter((a) => a.on && a.days.length), by = Object.fromEntries(list.map((a) => [a.id, a]));
  const scale = !flags.noWeight && s.weighEvery;
  // The first alarm of the day holds the weigh-in, the water and, unless it has its own time or days, the morning set.
  const joined = by.morning && !by.morning.ownTime && !by.morning.ownDays;
  const title = `${scale === 'daily' ? 'Weigh-in, water' : joined ? 'Water, wake-up' : 'Water'}${joined ? ' and morning strength' : ''}`;
  const events = s.weekendStart === s.wake ? [ev('morning', title, s.wake, 30)] : [
    ev('morning', title, s.wake, 30, [1, 2, 3, 4, 5]),
    vevent({ uid: 'morning-weekend', title, time: s.weekendStart, minutes: 30, days: [0, 6], url: url('morning'), from }),
  ];
  if (scale === 'weekly') {
    const time = s.weighDay === 0 || s.weighDay === 6 ? s.weekendStart : s.wake;
    events.push(ev('weigh', 'Weigh-in, before water', time, 5, [s.weighDay]));
  }
  if (meals) events.push(ev('firstmeal', 'Eating opens, protein first', win.start, 20));
  // Small things get an alarm only when you gave them a time or days of your own.
  for (const a of list) {
    if (a.id === 'morning' ? joined : !['calisthenics', 'dance', 'flow', 'pilates', 'hips', 'soft', 'walk', 'evening', 'ground', 'meditate'].includes(a.id) && !a.ownTime && !a.ownDays) continue;
    let { days } = a;
    if (a.id === 'walk' && !a.ownDays && by.calisthenics) days = days.filter((d) => !by.calisthenics.days.includes(d));
    if (days.length) events.push(vevent({ uid: a.id === 'morning' ? 'morning-set' : a.id, title: a.title, time: a.time, minutes: a.minutes, days: days.length === 7 ? null : days, url: url(a.id), from }));
  }
  if (meals) events.push(ev('lastmeal', 'Last meal', fromMin(toMin(win.end) - 45), 30));
  for (const m of medsAt(s, from)) {
    if (m.until && firstDay(from, m.days) > m.until) continue;
    for (const { k, time } of m.slots) events.push(vevent({ uid: `med-${m.id}-${k}`, title: medTitle(m), time, minutes: 5, days: m.days.length === 7 ? null : m.days, url: baseUrl, from, until: m.until }));
  }
  for (const r of remindersAt(s, from)) {
    const day = nextOccurrence(r, from, marks);
    const later = movedTo(r, from, marks), base = { title: r.amount ? `${r.name}, ${r.amount}` : r.name, time: r.time, minutes: 10, days: null, url: `${baseUrl}#/reminders` };
    if (day) events.push(vevent({ ...base, uid: `remind-${r.id}`, from: day, rule: ruleFor(r), early: r.before }));
    if (later) events.push(vevent({ ...base, uid: `remind-${r.id}-moved`, from: later, rule: '' }));
  }
  return calendar('Daily Coach', events);
}

// One long fast: its start and its end, each with an alert.
export function buildFastICS(f, baseUrl) {
  const one = (uid, title, t) => {
    const d = new Date(t), day = dateKey(d), hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return vevent({ uid: `${uid}-${f.start}`, title, time: hm, minutes: 10, days: null, url: `${baseUrl}#/fast`, from: day }).filter((x) => !x.startsWith('RRULE'));
  };
  return calendar('Daily Coach', [one('longfast-start', `${f.hours} hour fast starts`, f.start), one('longfast-end', `${f.hours} hour fast ends, start with a small meal`, f.start + f.hours * 3600000)]);
}

export function breakTimes(settings) {
  const s = withDefaults(settings);
  const step = Math.max(5, Number(s.deskEvery) || 30);
  const out = [];
  for (let t = toMin(s.deskFrom); t <= toMin(s.deskTo); t += step) out.push(fromMin(t));
  return out;
}

export function buildBreakICS(settings, baseUrl, from = dateKey(new Date())) {
  return calendar('Daily Coach breaks', breakTimes(settings).map((time) => vevent({
    uid: `break-${time.replace(':', '')}`, title: 'Get up from the computer, then eye exercises', time, minutes: 3,
    days: [1, 2, 3, 4, 5], url: `${baseUrl}#/eyes`, from,
  })));
}

/* ---------- merge ---------- */
const canon = (v) => {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
};
export const sameData = (a, b) => canon(a) === canon(b);

const newer = (x, y) => {
  if (!x) return y;
  if (!y) return x;
  if (x.t !== y.t) return x.t > y.t ? x : y;
  if (!!x.deleted !== !!y.deleted) return x.deleted ? x : y;
  return canon(x) >= canon(y) ? x : y;
};

const mergeMap = (a = {}, b = {}, pick) => {
  const out = {};
  for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    out[k] = pick(Object.hasOwn(a, k) ? a[k] : undefined, Object.hasOwn(b, k) ? b[k] : undefined);
  }
  return out;
};

export function merge(a, b) {
  return {
    v: Math.max(a?.v || 1, b?.v || 1),
    days: mergeMap(a?.days, b?.days, (x, y) => mergeMap(x, y, newer)),
    settings: mergeMap(a?.settings, b?.settings, newer),
  };
}
