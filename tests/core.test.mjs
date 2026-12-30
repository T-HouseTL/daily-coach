import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/core.js';
import { createStore, validate, empty, KEY } from '../js/store.js';
import { createSync, FILE, WEIGHT_FILE, HEALTH_FILE } from '../js/sync.js';
import { nudgeStep } from '../js/nudge.js';
import { buildSession } from '../js/sessions.js';
import * as d from '../js/data.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);
const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};

test('push-up plan across test values', () => {
  const day = '2027-01-04';
  for (const [t, set, variation, target] of [[0, 1, 'inclinePushup', 16], [1, 1, 'inclinePushup', 16], [5, 2, 'inclinePushup', 32],
    [6, 3, 'pushup', 48], [40, 20, 'pushup', 100], [200, 100, 'pushup', 100]]) {
    const p = c.pushupPlan({ test: t, base: day, date: day });
    assert.equal(p.setSize, set, `set for ${t}`);
    assert.equal(p.variation, variation);
    assert.equal(p.target, target, `target for ${t}`);
    assert.equal(sum(p.morning.sets) + sum(p.evening.sets), p.target);
    assert.ok(p.morning.sets.length <= 10);
    assert.equal(p.rest, set < 8 ? 45 : 60);
  }
});

test('push-up growth, set cap and halving', () => {
  const late = c.pushupPlan({ test: 10, base: '2027-01-04', date: '2027-03-01' });
  assert.equal(late.target, 100);
  assert.equal(late.setSize, 5);
  assert.ok(late.morning.sets.length <= 10);
  const tiny = c.pushupPlan({ test: 0, base: '2027-01-04', date: '2028-01-04' });
  assert.equal(tiny.target, 20, 'cut to 10 sets of 1 each session');
  assert.equal(c.pushupPlan({ test: 40, base: '2027-01-04', date: '2027-01-04', easyDay: true }).target, 50);
  assert.equal(c.pushupPlan({ test: 40, base: '2027-01-04', date: '2027-01-06', painUntil: '2027-01-06' }).target, 50);
  assert.equal(c.pushupPlan({ test: 40, base: '2027-01-04', date: '2027-01-07', painUntil: '2027-01-06' }).target, 100);
});

test('plank plan', () => {
  assert.deepEqual(c.plankPlan({ best: 0 }).sets, [10, 10, 10, 10, 10]);
  assert.deepEqual(c.plankPlan({ best: 60 }).sets, [40, 40, 40]);
  assert.deepEqual(c.plankPlan({ best: 100 }).sets, [70, 50]);
  assert.deepEqual(c.plankPlan({ best: 120 }).sets, [120]);
  assert.deepEqual(c.plankPlan({ best: 200 }).sets, [120]);
  assert.equal(c.plankPlan({ best: 40, cleanDays: 2 }).set, 30);
  assert.equal(c.plankPlan({ best: 40, cleanDays: 6 }).set, 40);
  assert.equal(c.plankPlan({ best: 0 }).rest, 20);
  assert.equal(c.plankPlan({ best: 100 }).rest, 60);
});

test('breath plan', () => {
  assert.equal(c.breathPlan({}).target, 15);
  assert.equal(c.breathPlan({ results: [40, 40, 40], startOfWeekTarget: 20 }).target, 25);
  assert.equal(c.breathPlan({ results: [12, 12, 12], startOfWeekTarget: 30 }).target, 12);
  assert.equal(c.breathPlan({ results: [1], startOfWeekTarget: 30 }).target, 10);
  assert.equal(c.breathPlan({ results: [200], startOfWeekTarget: 89 }).target, 90);
  const hi = c.breathPlan({ results: [45], startOfWeekTarget: 44, acceptedLevel: 0 });
  assert.ok(hi.needsSeat && hi.needsNewSafetyOk);
  assert.equal(c.breathPlan({ results: [45], startOfWeekTarget: 44, acceptedLevel: 50 }).needsNewSafetyOk, false);
});

test('circuit alternates over weeks, leap day and year change', () => {
  assert.deepEqual(['2026-12-28', '2026-12-30', '2027-01-01', '2027-01-04'].map(c.circuitFor), ['A', 'B', 'A', 'B']);
  assert.equal(c.circuitFor('2026-12-29'), null);
  assert.equal(c.circuitFor('2026-12-25'), 'B');
  assert.equal(c.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(c.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(c.mondayOf('2027-01-03'), '2026-12-28');
});

test('fasting clock, also over midnight and the year end', () => {
  const day = { start: '12:00', end: '18:00' };
  const eat = c.fastState(day, new Date(2027, 0, 1, 15, 0));
  assert.equal(eat.phase, 'eating');
  assert.equal(eat.progress, 0.5);
  const night = c.fastState(day, new Date(2027, 0, 1, 3, 0));
  assert.equal(night.phase, 'fasting');
  assert.equal(c.dateKey(night.since), '2026-12-31');
  assert.equal(night.progress, 0.5);
  const wrap = { start: '20:00', end: '04:00' };
  assert.equal(c.fastState(wrap, new Date(2028, 1, 29, 0, 0)).phase, 'eating');
  assert.equal(c.fastState(wrap, new Date(2028, 1, 29, 12, 0)).phase, 'fasting');
  assert.equal(c.fastState(day, new Date(2027, 0, 1, 18, 0)).phase, 'fasting');
  assert.equal(c.fastState({ type: '5:2' }, new Date(2027, 0, 4, 9, 0)).phase, 'light');
});

test('schedule: late start, weekend, pause, health, rest day', () => {
  const at = (list, id) => list.find((i) => i.id === id)?.time;
  const normal = c.schedule({}, '2026-12-28');
  assert.equal(at(normal, 'morning'), '08:10');
  assert.equal(at(normal, 'calisthenics'), '16:00');
  const late = c.schedule({}, '2026-12-28', { lateStart: '10:00' });
  assert.equal(at(late, 'morning'), '10:10');
  assert.equal(at(late, 'firstmeal'), '12:00');
  assert.equal(at(late, 'evening'), '20:00');
  const veryLate = c.schedule({}, '2026-12-28', { lateStart: '23:50' });
  assert.ok(veryLate.filter((i) => i.shift).every((i) => i.time <= '22:30'));
  assert.equal(at(c.schedule({ weekendStart: '09:00' }, '2027-01-02'), 'water'), '09:00');
  assert.ok(c.schedule({}, '2026-12-28', { paused: true }).every((i) => i.kind === 'water' || i.kind === 'meal'));
  const off = c.schedule({ health: { under18: true, clot: true } }, '2026-12-28');
  assert.equal(at(off, 'firstmeal'), undefined);
  assert.equal(at(off, 'lymph'), undefined);
  assert.equal(at(c.schedule({ restDays: [1] }, '2026-12-28'), 'calisthenics'), undefined);
});

test('due now, next and missed', () => {
  const items = c.schedule({}, '2026-12-29');
  const r = c.dueNow(items, { water: 'done' }, '13:10');
  assert.equal(r.current.id, 'firstmeal');
  assert.ok(r.due);
  assert.ok(r.missed.some((i) => i.id === 'morning'));
  assert.equal(r.next.length, 2);
  assert.equal(c.dueNow(items, {}, '07:00').due, false);
});

test('calendar text', () => {
  const ics = c.buildICS({}, 'https://example.invalid/daily-coach/', '2026-12-29');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'CRLF only');
  const enc = new TextEncoder();
  assert.ok(ics.split('\r\n').every((l) => enc.encode(l).length <= 75));
  const flat = ics.replace(/\r\n /g, '');
  assert.ok(flat.includes('X-WR-CALNAME:Daily Coach'));
  assert.ok(flat.includes('UID:calisthenics@daily-coach'));
  assert.ok(flat.includes('DTSTART:20261230T160000'), 'starts on a Wednesday');
  assert.ok(flat.includes('BYDAY=MO,WE,FR'));
  assert.ok(flat.includes('BYDAY=SU,TU,TH,SA'));
  assert.ok(flat.includes('SUMMARY:Weigh-in\\, water and morning strength'));
  assert.ok(flat.includes('URL:https://example.invalid/daily-coach/#/do/evening'));
  assert.equal((flat.match(/BEGIN:VEVENT/g) || []).length, 8);
  assert.equal((flat.match(/BEGIN:VALARM/g) || []).length, 8);
  assert.equal(ics, c.buildICS({}, 'https://example.invalid/daily-coach/', '2026-12-29'), 'stable');
  assert.ok(c.foldLine('é'.repeat(100)).split('\r\n').every((l) => enc.encode(l).length <= 75));
  const breaks = c.buildBreakICS({ deskFrom: '09:00', deskTo: '10:00', deskEvery: 30 }, 'x/', '2027-01-02');
  assert.equal((breaks.match(/BEGIN:VEVENT/g) || []).length, 3);
  assert.ok(breaks.includes('DTSTART:20270104T090000'), 'first weekday after a Saturday');
});

test('merge is commutative, idempotent and keeps deletes', () => {
  const a = { v: 1, days: { '2027-01-01': { w: { id: 'w', t: 5, ml: 250 }, x: { id: 'x', t: 1, ml: 1 } } }, settings: { figure: { v: 'man', t: 2 } } };
  const b = { v: 1, days: { '2027-01-01': { w: { id: 'w', t: 9, deleted: true } }, '2027-01-02': { y: { id: 'y', t: 3 } } }, settings: { figure: { v: 'woman', t: 4 }, wake: { v: '07:00', t: 1 } } };
  const ab = c.merge(a, b);
  assert.deepEqual(ab, c.merge(b, a));
  assert.deepEqual(ab, c.merge(ab, ab));
  assert.deepEqual(ab, c.merge(ab, a));
  assert.equal(ab.days['2027-01-01'].w.deleted, true);
  assert.equal(ab.days['2027-01-01'].x.ml, 1);
  assert.equal(ab.settings.figure.v, 'woman');
  const tie = (v) => ({ v: 1, days: {}, settings: { k: { v, t: 1 } } });
  assert.deepEqual(c.merge(tie('a'), tie('b')), c.merge(tie('b'), tie('a')));
});

test('store: saves, reports a full disk, validates imports', () => {
  const s = createStore(memory(), () => 100);
  assert.ok(s.put('2027-01-01', 'water-1', { ml: 250 }));
  assert.ok(s.remove('2027-01-01', 'water-1'));
  assert.equal(d.waterToday(s.state, '2027-01-01'), 0);
  const full = createStore({ getItem: () => null, setItem: () => { throw new Error('quota'); } });
  assert.equal(full.set('figure', 'woman'), false);
  assert.match(full.lastError, /Not saved/);
  assert.throws(() => s.importText('{'), /JSON/);
  assert.throws(() => s.importText('{"a":1}'), /not a Daily Coach file/);
  assert.throws(() => validate({ ...empty(), v: 9 }), /newer/);
  const copy = createStore(memory());
  copy.importText(s.exportText());
  assert.deepEqual(copy.state.days, s.state.days);
  const mem = memory({ [KEY]: 'broken' });
  createStore(mem).set('figure', 'man');
  assert.equal(mem.m.get(`${KEY}-unreadable`), 'broken');
});

test('sync: creates a secret gist without the token in it, plain errors', async () => {
  const mem = memory();
  const store = createStore(mem);
  store.put('2027-01-01', 'water-1', { ml: 250 });
  const calls = [];
  const ok = (body) => ({ ok: true, status: 200, json: async () => body, headers: { get: () => null } });
  const sync = createSync(store, mem, async (url, o) => { calls.push([url, o]); return ok(o.method === 'POST' ? { id: 'g1' } : []); });
  assert.ok(await sync.connect('SECRETTOKEN'));
  const post = calls.find(([, o]) => o.method === 'POST');
  assert.equal(JSON.parse(post[1].body).public, false);
  assert.ok(!post[1].body.includes('SECRETTOKEN'));
  assert.ok(calls.every(([u]) => u.startsWith('https://api.github.com/') && !u.includes('SECRETTOKEN')));
  assert.ok(JSON.parse(post[1].body).files[FILE]);
  assert.ok(!store.exportText().includes('SECRETTOKEN'));
  const bad = createSync(store, mem, async () => ({ ok: false, status: 401, headers: { get: () => null } }));
  assert.equal(await bad.run(), false);
  assert.match(bad.error, /refused the token/);
  const gone = createSync(store, mem, async () => { throw new TypeError('x'); });
  await gone.run();
  assert.match(gone.error, /offline/);
});

test('desk nudge: snooze, meeting, never stops by itself', () => {
  let s = nudgeStep({ mode: 'off', at: 0, unanswered: 0 }, 'start', 0, 1000);
  assert.equal(s.at, 1000);
  for (let i = 0; i < 3; i++) s = nudgeStep(s, 'due', 5000, 1000);
  assert.deepEqual([s.mode, s.at, s.unanswered], ['running', 6000, 3]);
  s = nudgeStep(s, 'back', 5500, 1000);
  assert.deepEqual([s.mode, s.at, s.unanswered], ['running', 6000, 0], 'touching the app does not move the break');
  assert.equal(nudgeStep(s, 'meeting', 0, 1000).at, 3600000);
  assert.equal(nudgeStep(s, 'snooze', 0, 1000).at, 600000);
  assert.equal(nudgeStep(s, 'pause', 0, 1000).mode, 'paused');
});

test('sessions build from the plans; circuit progress', () => {
  const s = createStore(memory());
  s.put('2027-01-04', 'test-pushup', { value: 4 });
  const morning = buildSession(s.state, '2027-01-04', 'morning');
  assert.equal(morning.steps[0].move, 'inclinePushup');
  assert.equal(sum(morning.steps.filter((x) => /^incline/.test(x.move)).map((x) => x.reps)), 16);
  assert.equal(buildSession(s.state, '2027-01-04', 'calisthenics').circuit, 'B');
  assert.equal(buildSession(s.state, '2027-01-04', 'firstmeal'), null);
  for (const day of ['2027-01-04', '2027-01-08']) s.put(day, 'rate-calisthenics', { value: 'easy', circuit: 'B' });
  assert.equal(d.circuitLevel(s.state, 'B', '2027-01-13'), 1);
  assert.equal(buildSession(s.state, '2027-01-13', 'calisthenics').steps[0].reps, 17);
});

test('body flow, evening stretch and break moves', async () => {
  const { LIB } = await import('../js/library.js');
  const { MOVES } = await import('../js/moves.js');
  const { BREAK_MOVES } = await import('../js/sessions.js');
  const ids = (day, set = {}) => c.schedule(set, day).map((i) => i.id);
  assert.ok(ids('2026-12-31').includes('flow') && ids('2026-12-29').includes('dance') && !ids('2026-12-29').includes('flow') && !ids('2026-12-29').includes('calisthenics'));
  assert.ok(ids('2026-12-28').includes('calisthenics') && !ids('2026-12-28').includes('flow'));
  assert.ok(!ids('2027-01-03').includes('flow'), 'Sunday stays light');
  assert.ok(!ids('2026-12-29', { restDays: [2] }).includes('dance'));
  const s = createStore(memory());
  const moves = ['flow', 'stretch'].flatMap((id) => buildSession(s.state, '2026-12-29', id).steps.map((x) => x.move));
  for (const id of [...moves, ...BREAK_MOVES]) assert.ok(LIB[id] && MOVES[id], id);
  assert.deepEqual(Object.keys(LIB).filter((id) => !MOVES[id]), []);
});

test('breath target rises 5 s a week when holds reach the signal, and falls when they do not', async () => {
  const { breathForPlan } = await import('../js/data.js');
  const state = { days: {}, settings: {} };
  let start = null;
  const seen = [];
  for (let w = 0; w < 6; w++) {
    const results = () => breathForPlan(state);
    start = start === null ? 15 : c.breathPlan({ results: results(), startOfWeekTarget: start }).target;
    for (let d = 0; d < 7; d++) {
      const day = c.addDays('2026-12-28', w * 7 + d);
      const { target } = c.breathPlan({ results: results(), startOfWeekTarget: start });
      state.days[day] = Object.fromEntries([1, 2, 3, 4].map((n) => [`breath-${n}`, { id: `breath-${n}`, t: n, secs: target, target }]));
    }
    seen.push(state.days[c.addDays('2026-12-28', w * 7 + 6)]['breath-1'].target);
  }
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] - seen[i - 1] <= 5 && seen[i] > seen[i - 1], seen.join());
  assert.ok(seen[0] <= 20);
  for (let n = 1; n < 8; n++) state.days['2027-02-20'] = { ...state.days['2027-02-20'], [`breath-${n}`]: { id: `breath-${n}`, t: n, secs: 12, target: 40 } };
  assert.equal(c.breathPlan({ results: breathForPlan(state), startOfWeekTarget: 40 }).target, 12);
});

test('calendar follows a different weekend start', () => {
  const ics = c.buildICS({ weekendStart: '09:30' }, 'https://example.invalid/', '2026-12-29');
  assert.match(ics, /UID:morning-weekend@daily-coach/);
  assert.match(ics, /DTSTART:20270102T093000/);
});

test('sync reads a file above 1 MB from its own address without sending the token', async () => {
  const { createSync, FILE } = await import('../js/sync.js');
  const { createStore } = await import('../js/store.js');
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const box = mem(), store = createStore(mem());
  const remote = { v: 1, days: { '2026-12-28': { a: { id: 'a', t: 5 } } }, settings: {} };
  const calls = [];
  const reply = (o) => ({ ok: true, status: 200, headers: new Map(), json: async () => o, text: async () => JSON.stringify(o) });
  const sync = createSync(store, box, async (url, o) => {
    calls.push([url, o?.headers?.Authorization]);
    if (url.includes('per_page')) return reply([{ id: 'g', files: { [FILE]: {} } }]);
    if (url.startsWith('https://gist.githubusercontent.com')) return reply(remote);
    return reply({ id: 'g', files: { [FILE]: { truncated: true, content: '{', raw_url: 'https://gist.githubusercontent.com/x/raw' } } });
  });
  assert.equal(await sync.connect('tok'), true, sync.error);
  assert.ok(store.state.days['2026-12-28'].a);
  assert.equal(calls.find(([u]) => u.includes('usercontent'))[1], undefined);
});

test('weight: average, plan, limits, reminder', () => {
  const list = [['2027-01-01', 90], ['2027-01-02', 89], ['2027-01-07', 88], ['2027-01-09', 87]].map(([day, kg]) => ({ day, kg }));
  assert.equal(c.weightTrend(list, '2027-01-07'), 89);
  assert.equal(c.weightTrend(list, '2027-01-09'), 87.5);
  assert.equal(c.weightTrend([], undefined), null);
  assert.deepEqual(c.weightPlan({ trend: 90, goal: 88, pace: 0.5, today: '2027-01-01' }), { done: false, left: 2, pace: 0.5, date: '2027-01-29' });
  assert.equal(c.weightPlan({ trend: 60, goal: 58, pace: 0.75, today: '2027-01-01' }).pace, 0.6);
  assert.equal(c.weightPlan({ trend: 80, goal: 80, pace: 0.5, today: '2027-01-01' }).done, true);
  assert.equal(c.weightRate(list), null);
  const four = Array.from({ length: 28 }, (_, i) => ({ day: c.addDays('2027-01-01', i), kg: 90 - i / 7 }));
  assert.ok(Math.abs(c.weightRate(four) + 1) < 0.01);
  assert.match(c.weightGoalProblem({ goal: 50, height: 180 }), /lowest goal here is 60/);
  assert.match(c.weightGoalProblem({ goal: 95, height: 180, now: 90 }), /above/);
  assert.equal(c.weightGoalProblem({ goal: 80, height: 180, now: 90 }), '');
  const has = (s, day) => c.schedule(s, day)[0].id === 'weigh';
  assert.ok(has({}, '2027-01-04') && has({ weighEvery: 'weekly', weighDay: 1 }, '2027-01-04'));
  assert.ok(!has({ weighEvery: 'weekly', weighDay: 1 }, '2027-01-05') && !has({ weighEvery: 'off' }, '2027-01-04') && !has({ health: { eating: true } }, '2027-01-04'));
  assert.match(c.buildICS({ weighEvery: 'weekly', weighDay: 3 }, 'https://x.test/', '2027-01-04').replace(/\r\n /g, ''), /SUMMARY:Weigh-in/);
  assert.doesNotMatch(c.buildICS({ health: { pregnant: true } }, 'https://x.test/', '2027-01-04'), /Weigh-in/);
});

test('weight from the iPhone shortcut comes in through the gist', async () => {
  assert.deepEqual(c.parseWeights('80,5 kg 2027-01-02T07:00:00+08:00\n180 lb 2027-01-03\nrubbish\n5 kg 2027-01-03\n80 kg 2027-02-01', '2027-01-04'),
    [{ day: '2027-01-02', kg: 80.5 }, { day: '2027-01-03', kg: 81.6 }]);
  const mem = memory(), store = createStore(mem), today = c.dateKey(new Date()), old = c.addDays(today, -1);
  store.put(old, 'weight', { kg: 82, src: 'me' });
  let text = `80.5 kg ${today}T07:00:00+08:00\n70 kg ${old}T07:00:00+08:00`;
  const sent = [];
  const sync = createSync(store, mem, async (url, o) => {
    if (o.method === 'PATCH') { sent.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ id: 'g1' }) }; }
    const files = { [FILE]: { content: JSON.stringify(empty()) }, [WEIGHT_FILE]: { content: text } };
    return { ok: true, status: 200, json: async () => (/\/gists\?/.test(url) ? [{ id: 'g1', files }] : { id: 'g1', files }) };
  });
  assert.equal(await sync.connect('t'), true, sync.error);
  assert.equal(d.entry(store.state, today, 'weight').kg, 80.5);
  assert.equal(d.entry(store.state, old, 'weight').kg, 82);
  assert.equal(d.statusOf(store.state, today).weigh, 'done');
  assert.deepEqual(Object.keys(sent[0].files), [FILE]);
  store.remove(today, 'weight');
  await sync.run();
  assert.equal(d.entry(store.state, today, 'weight'), null);
  store.put(today, 'weight', { kg: 79, src: 'me' });
  text = `81 kg ${today}T09:00:00+08:00`;
  await sync.run();
  assert.equal(d.entry(store.state, today, 'weight').kg, 79);
});

test('lymph claps: nine on every spot; push-ups take turns; every voice knows every word', async () => {
  const s = createStore(memory());
  const claps = buildSession(s.state, '2027-01-04', 'lymph').steps.filter((x) => /^clap/.test(x.move));
  assert.ok(claps.length === 10 && claps.every((x) => x.reps === 9));
  s.put('2027-01-04', 'test-pushup', { value: 40 });
  const moves = buildSession(s.state, '2027-01-04', 'morning').steps.map((x) => x.move).filter(d.isPush);
  assert.deepEqual(moves.slice(0, 2), ['widePushup', 'closePushup']);
  const { LIB } = await import('../js/library.js');
  const { EYE_STEPS } = await import('../js/sessions.js');
  const { VOICES, SAMPLE, partsOf } = await import('../js/sound.js');
  const { readFileSync } = await import('node:fs');
  for (const id of Object.keys(VOICES)) {
    const map = JSON.parse(readFileSync(new URL(`../assets/voice/${id}.json`, import.meta.url)));
    for (const text of [1, 60, 'In', 'Out', 'Ten seconds', 'Stop. Breathe.', SAMPLE, 'Get up from the computer.', ...EYE_STEPS.map((x) => x.say), ...Object.values(LIB).flatMap((m) => [m.name, `${m.name}, Left side`, `${m.name}, Each side`])]) assert.ok(partsOf(text, map), `${id}: ${text}`);
  }
});

test('habits table and goals', async () => {
  const { habitTable, goals } = await import('../js/habits.js');
  const s = createStore(memory());
  assert.equal(habitTable(s.state, '2027-01-06', '2027-01-04').rows.length, 0);
  s.put('2027-01-04', 'set-a', { move: 'closePushup', reps: 60 }); s.put('2027-01-04', 'set-b', { move: 'widePushup', reps: 40 });
  s.put('2027-01-05', 'set-c', { move: 'inclinePushup', reps: 30 }); s.put('2027-01-04', 'set-d', { move: 'plank', secs: 45 });
  s.put('2027-01-04', 'item-kegel1', { status: 'done' }); s.put('2027-01-04', 'item-walk', { status: 'done' });
  s.put('2027-01-04', 'weight', { kg: 90 }); s.put('2027-01-05', 'weight', { kg: 86 }); s.set('weightGoal', 80);
  s.put('2027-01-05', 'water-a', { ml: 2000 });
  const t = habitTable(s.state, '2027-01-06', '2027-01-04'), row = (id) => t.rows.find((r) => r.id === id);
  assert.deepEqual(row('pushups').cells.slice(0, 4), [{ is: 'done' }, { is: 'part', text: '30' }, { is: 'open' }, { is: 'open' }]);
  assert.deepEqual(row('plank').cells[0], { is: 'part', text: '45s' });
  assert.deepEqual(row('kegel').cells[0], { is: 'part', text: '1' });
  assert.deepEqual(row('walk').cells.slice(0, 3).map((x) => x.is), ['done', 'missed', 'open']);
  assert.deepEqual(row('calisthenics').cells.map((x) => x.is), ['missed', 'free', 'open', 'free', 'open', 'free', 'free']);
  assert.equal(row('walk').month, 50);
  assert.equal(row('water').cells[1].is, 'done');
  const g = Object.fromEntries(goals(s.state, '2027-01-06').map((x) => [x.name, x]));
  assert.equal(g['Push-ups in a day'].share, 1);
  assert.equal(g.Weight.now, '88.0 kg'); assert.equal(g.Weight.share, 0.2);
});

test('dance: man and woman have their own steps, about ten minutes, and figure 8 is in both', () => {
  const s = createStore(memory()), lists = {};
  for (const who of ['man', 'woman']) {
    s.set('figure', who);
    const x = buildSession(s.state, '2026-12-29', 'dance').steps;
    lists[who] = x.map((y) => y.move);
    const mins = sum(x.map((y) => y.secs + y.rest)) / 60;
    assert.ok(mins >= 9 && mins <= 12, `${who} ${mins}`);
    assert.ok(lists[who].includes('figure8'));
  }
  assert.notDeepEqual(lists.man, lists.woman);
});

test('long fast: phases, meals out of the day, easy push-ups, food count, closing the days', async () => {
  const L = await import('../js/longfast.js');
  const { pushupsFor } = await import('../js/sessions.js');
  const s = createStore(memory());
  const start = +new Date('2027-01-05T14:00'), f = { start, hours: 24, kcal: 500 };
  assert.equal(L.longState(f, start - 1).phase, 'planned');
  assert.equal(L.longState(f, start + 12 * L.HOUR).progress, 0.5);
  assert.equal(L.longState(f, start + 24 * L.HOUR).phase, 'reached');
  const normal = sum(pushupsFor(s.state, '2027-01-06').morning.sets);
  s.set('longFast', f);
  const ids = (day) => c.schedule(d.settingsOf(s.state), day).map((i) => i.id);
  assert.ok(ids('2027-01-05').includes('firstmeal') && !ids('2027-01-05').includes('lastmeal'));
  assert.ok(!ids('2027-01-06').includes('firstmeal') && ids('2027-01-06').includes('lastmeal'));
  assert.ok(sum(pushupsFor(s.state, '2027-01-06').morning.sets) < normal);
  s.put('2027-01-05', 'kcal-a', { kcal: 100, at: start + 2 * L.HOUR }); s.put('2027-01-06', 'kcal-b', { kcal: 250, at: start + 20 * L.HOUR });
  assert.equal(L.kcalNow(s.state, f, start + 21 * L.HOUR).sum, 350);
  assert.equal(L.kcalNow(s.state, { ...f, hours: 48 }, start + 25 * L.HOUR).sum, 0, 'a new 24 hours starts at zero');
  assert.deepEqual(L.coveredMeals(d.settingsOf(s.state), start, start + 24 * L.HOUR).map((x) => x.join(' ')),
    ['2027-01-05 lastmeal dropped', '2027-01-05 eatclose done', '2027-01-06 firstmeal dropped']);
  const ics = c.buildFastICS(f, 'https://example.invalid/');
  assert.ok(ics.includes('DTSTART:20270105T140000') && ics.includes('DTSTART:20270106T140000') && !ics.includes('RRULE'));
});

test('long fast is off for risk answers and low weight; 48 hours asks for 24 first', async () => {
  const L = await import('../js/longfast.js');
  const s = createStore(memory()), start = +new Date('2027-01-05T14:00');
  assert.equal(L.longBlocked(s.state), '');
  assert.ok(L.longAdvice(s.state, { start, hours: 48 }).some((x) => x.includes('24 hour fast first')));
  assert.deepEqual(L.longAdvice(s.state, { start, hours: 24 }), []);
  assert.ok(L.longAdvice(s.state, { start: +new Date('2027-01-05T18:00'), hours: 24 }).some((x) => x.includes('outside your eating time')));
  for (const k of ['heart', 'fainting', 'diabetes', 'pregnant', 'organ']) { s.set('health', { [k]: true }); assert.ok(L.longBlocked(s.state), k); }
  s.set('health', {}); s.set('height', 180); s.put('2027-01-04', 'weight', { kg: 60 });
  assert.ok(L.longBlocked(s.state).includes('low'));
});

test('YouTube links: videos and playlists in, everything else out', async () => {
  const { youtubeId, youtubeSrc } = await import('../js/music.js');
  assert.deepEqual(youtubeId('https://youtu.be/abcdefghijk?si=x'), { v: 'abcdefghijk', list: '' });
  assert.deepEqual(youtubeId('https://music.youtube.com/watch?v=abcdefghijk&list=PL1234567890ab'), { v: 'abcdefghijk', list: 'PL1234567890ab' });
  assert.deepEqual(youtubeId('www.youtube.com/playlist?list=PL1234567890ab'), { v: '', list: 'PL1234567890ab' });
  for (const x of ['', 'hello', 'https://evil.example/watch?v=abcdefghijk', 'javascript:alert(1)', 'https://youtube.com/watch?v=<b>']) assert.equal(youtubeId(x), null, x);
  assert.ok(youtubeSrc({ v: '', list: 'PL1234567890ab' }).startsWith('https://www.youtube-nocookie.com/embed/videoseries?'));
});

test('my plan: on and off, time, days, one different week, and the past stays', async () => {
  const P = await import('../js/plan.js');
  const base = { ...c.DEFAULTS }, at = (s, day, id) => c.schedule(s, day).find((i) => i.id === id);
  const put = (s, x) => ({ ...s, [x.key]: x.value });
  assert.equal(at(base, '2026-12-29', 'ground'), undefined, 'grounding is off until chosen');
  let s = put(base, P.changePlan(base, 'usual', 'ground', { on: true, time: '07:30', days: [2] }, '2026-12-29'));
  assert.equal(at(s, '2027-01-05', 'ground').time, '07:30');
  assert.equal(at(s, '2027-01-06', 'ground'), undefined);
  assert.equal(at(s, '2026-12-22', 'ground'), undefined, 'the past keeps its plan');
  const next = '2027-01-04';
  s = put(s, P.changePlan(s, next, 'calisthenics', { days: [2] }, '2026-12-29'));
  s = put(s, P.changePlan(s, next, 'walk', { on: false }, '2026-12-29'));
  assert.ok(at(s, '2027-01-05', 'calisthenics') && !at(s, '2027-01-06', 'calisthenics') && !at(s, '2027-01-05', 'walk'));
  assert.equal(at(s, '2027-01-05', 'ground').time, '07:30', 'the week starts as a copy of the usual one');
  assert.ok(at(s, '2027-01-13', 'calisthenics') && at(s, '2027-01-12', 'walk'), 'the week after is usual again');
  const back = put(s, P.clearWeek(s, next));
  assert.ok(at(back, '2027-01-05', 'walk'));
  const moved = put(base, P.changePlan(base, 'usual', 'breathe', { time: '22:00' }, '2026-12-29'));
  assert.equal(at(moved, '2026-12-29', 'stretch').time, '22:15', 'the stretch follows the breathing');
  const ics = c.buildICS(s, 'https://example.invalid/', '2026-12-29');
  assert.ok(ics.includes('UID:ground@daily-coach') && ics.includes('T073000') && ics.includes('UID:walk@daily-coach'));
  const early = put({ ...base, weekendStart: '10:00' }, P.changePlan(base, 'usual', 'lymph', { time: '07:00' }, '2026-12-29'));
  assert.equal(at(early, '2027-01-02', 'lymph').time, '07:00');
  assert.equal(at(early, '2027-01-02', 'morning').time, '10:10');
});

test('tones and mixes: labels, three tones at most in an own mix, no loud high tone', async () => {
  const { TONES, HZ, toneSpec, loudness } = await import('../js/tones.js');
  assert.deepEqual(HZ, [174, 285, 417, 432, 528, 639, 741, 852, 963]);
  for (const [id, x] of Object.entries(TONES)) { assert.ok(x.group && x.label); if (id !== 'own') assert.ok(x.tones.length); }
  assert.deepEqual(toneSpec('heal'), TONES.heal);
  assert.ok(TONES.heal.tones.includes(528) && TONES.heal.tones.includes(963) && TONES.heal.beat);
  assert.deepEqual(toneSpec('own', { tones: [174, 5, 528, 639, 963], beat: false }), { tones: [174, 528, 639], beat: false });
  assert.equal(toneSpec('off'), undefined);
  assert.ok(loudness(963) < loudness(528) && loudness(174) === 1);
  assert.equal(c.withDefaults({}).breathTone, 'off');
});

test('progress by period: right days, honest averages, compared with the time before', async () => {
  const { PERIODS, bucketsOf, review } = await import('../js/periods.js');
  for (const kind of Object.keys(PERIODS)) for (const back of [0, 1]) {
    const b = bucketsOf(kind, '2026-12-29', back);
    assert.equal(b.length, PERIODS[kind].n);
    for (let i = 1; i < b.length; i++) assert.equal(b[i].from, c.addDays(b[i - 1].to, 1), `${kind} has no gap`);
    if (back) assert.equal(c.addDays(b.at(-1).to, 1), bucketsOf(kind, '2026-12-29')[0].from, `${kind} touches the one before`);
    else assert.ok(b[0].from <= '2026-12-29' && b.at(-1).to >= '2026-12-29');
  }
  assert.deepEqual([bucketsOf('year', '2027-02-10')[0].from, bucketsOf('year', '2027-02-10').at(-1).to], ['2026-03-01', '2027-02-28']);
  const e = (id, x) => ({ id, t: 1, ...x }), days = {};
  for (let i = 0; i < 40; i++) {
    const d = c.addDays('2026-12-29', -i);
    days[d] = { 'set-1': e('set-1', { move: 'pushup', reps: i < 30 ? 60 : 20 }), 'water-1': e('water-1', { ml: 1000 }) };
  }
  days['2026-12-28'].weight = e('weight', { kg: 80 });
  const r = review({ settings: {}, days }, 'month', '2026-12-29');
  const get = (id) => r.measures.find((x) => x.id === id);
  assert.equal(get('pushups').total, 60);
  assert.equal(get('pushups').before, 20, 'only the ten days that exist count');
  assert.equal(get('water').total, 1);
  assert.equal(get('weight').points.filter((p) => p.value !== null).length, 1);
  assert.equal(get('waist'), undefined, 'nothing measured, no chart');
  assert.equal(r.habits.find((x) => x.id === 'pushups').done, 0);
});

test('health lines: overlaps count once, awake and in bed do not, phone and watch do not add up', async () => {
  const { parseHealth, minutesBetween } = await import('../js/body.js');
  const at = (d, x) => { const t = new Date(`${d}T${x}:00`), o = -t.getTimezoneOffset(), p = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0'); return `${d}T${x}:00${o < 0 ? '-' : '+'}${p(o / 60)}:${p(o % 60)}`; };
  const a = '2026-12-28', b = '2026-12-29';
  const text = [`sleep In Bed ${at(a, '22:30')} ${at(b, '07:30')}`, `sleep Core ${at(a, '23:00')} ${at(b, '01:00')}`, `sleep Asleep ${at(b, '00:30')} ${at(b, '03:00')}`,
    `sleep Awake ${at(b, '03:00')} ${at(b, '03:30')}`, `sleep REM ${at(b, '03:30')} ${at(b, '06:30')}`,
    `steps 1,000 ${at(b, '09:00')} ${at(b, '09:10')} Watch`, `steps 900 ${at(b, '09:00')} ${at(b, '09:10')} iPhone`, `steps 600 ${at(b, '10:05')} ${at(b, '10:25')} iPhone`,
    `steps 5 ${at('2027-05-01', '10:05')} ${at('2027-05-01', '10:25')} iPhone`, 'steps many today', '80 kg 2026-12-29'].join('\n');
  assert.deepEqual(parseHealth(text, b), { sleep: [{ day: b, mins: 420 }], steps: [{ day: b, n: 1600 }], floors: [] });
  assert.equal(minutesBetween('23:15', '07:00'), 465);
});

test('quit: time free, a slip keeps the clean days, urges and money', async () => {
  const { quitState, quitDay } = await import('../js/quit.js');
  const { habitTable } = await import('../js/habits.js');
  const D = 86400000, now = +new Date('2026-12-29T12:00'), q = { id: 'q1', name: 'Smoking', since: now - 10 * D, cost: 5 };
  const slip = now - 3 * D, days = { '2026-12-26': { [`slip-${slip}`]: { id: `slip-${slip}`, t: slip, q: 'q1' }, 'slip-9': { id: 'slip-9', t: slip, q: 'other' } }, '2026-12-27': { 'urge-1': { id: 'urge-1', t: slip + D, q: 'q1' } } };
  const state = { settings: { quits: { t: 1, v: [q] } }, days }, s = quitState(state, q, now);
  assert.equal(s.free, 3 * D); assert.equal(s.best, 7 * D);
  assert.deepEqual([s.clean, s.total, s.slips, s.urges, s.saved], [10, 11, 1, 1, 45]);
  assert.deepEqual(['2026-12-18', '2026-12-19', '2026-12-26', '2026-12-29'].map((d) => quitDay(state, q, d, '2026-12-29')), ['free', 'done', 'missed', 'open']);
  const row = habitTable(state, '2026-12-29', '2026-12-28').rows.find((x) => x.id === 'quit-q1');
  assert.equal(row.name, 'Free of: Smoking');
});

test('one health file brings weight, sleep and steps; typed numbers stay, steps only grow', async () => {
  const mem = memory(), store = createStore(mem), today = c.dateKey(new Date()), old = c.addDays(today, -1);
  const z = (d, x) => new Date(`${d}T${x}:00`).toISOString();
  store.put(old, 'steps', { n: 5000 });
  let n = 3000;
  const sync = createSync(store, mem, async (url, o) => {
    if (o.method === 'PATCH') return { ok: true, status: 200, json: async () => ({ id: 'g1' }) };
    const content = [`80.5 kg ${today}T00:01:00+08:00`, `sleep Core ${z(old, '23:00')} ${z(today, '00:00')}`, `steps ${n} ${z(today, '00:00')} ${z(today, '00:05')} Watch`, `steps 9000 ${z(old, '10:00')} ${z(old, '10:05')} Watch`].join('\n');
    const files = { [FILE]: { content: JSON.stringify(empty()) }, [WEIGHT_FILE]: { content: `70 kg ${today}` }, [HEALTH_FILE]: { content } };
    return { ok: true, status: 200, json: async () => (/\/gists\?/.test(url) ? [{ id: 'g1', files }] : { id: 'g1', files }) };
  });
  assert.equal(await sync.connect('t'), true, sync.error);
  const at = (day, id) => d.entry(store.state, day, id);
  assert.deepEqual([at(today, 'weight').kg, at(today, 'sleep').mins, at(today, 'steps').n, at(old, 'steps').n], [80.5, 60, 3000, 5000]);
  n = 2000; await sync.run(); assert.equal(at(today, 'steps').n, 3000);
  n = 4000; await sync.run(); assert.equal(at(today, 'steps').n, 4000);
});

test('food: a careful goal, blocked where unsafe, and corrected from real weight', async () => {
  const { foodPlan, foodBlocked, foodProblem, eaten, FOODS } = await import('../js/food.js');
  const { kcalNow } = await import('../js/longfast.js');
  const build = ({ settings = {}, food = {}, n = 14, kcal = 0, kg = 80, loss = 0 } = {}) => {
    const since = '2026-11-02', days = {}, v = (x) => ({ v: x, t: 1 });
    for (let i = 0; i < Math.max(1, n); i++) {
      const d = c.addDays(since, i), day = days[d] = { weight: { id: 'weight', t: 1, kg: kg - loss * i } };
      if (kcal) day['food-1'] = { id: 'food-1', t: 1, at: 1, name: 'x', kcal, protein: 100 };
    }
    return { days, settings: Object.fromEntries(Object.entries({ height: 180, weightPace: 0.5, food: { on: true, sex: 'man', born: 1976, active: 1.3, since, ...food }, ...settings }).map(([k, x]) => [k, v(x)])) };
  };
  // 10*80 + 6.25*180 - 5*50 + 5 = 1680 at rest, x 1.3 = 2184
  const hold = foodPlan(build(), '2026-11-03');
  assert.deepEqual([hold.need, hold.goal, hold.losing, hold.protein, hold.last, hold.check], [2200, 2200, false, 130, null, '2026-11-16']);
  assert.equal(foodPlan(build({ settings: { weightGoal: 75 } }), '2026-11-03').goal, 1650, 'half a kilo a week is 550 kcal less');
  const small = foodPlan(build({ kg: 55, settings: { height: 160, weightGoal: 50, weightPace: 0.75 }, food: { sex: 'woman', born: 1966 } }), '2026-11-03');
  assert.ok(small.goal >= 1200 && small.slower, 'never under the least');
  // Weight steady on 2,600 a day: the real need is higher than the estimate, moved at most 200 at once.
  const up = foodPlan(build({ kcal: 2600 }), '2026-11-16');
  assert.deepEqual([up.need, up.last], [2400, '2026-11-15']);
  assert.equal(foodPlan(build({ kcal: 2600 }), '2026-11-15').last, null, 'not before the 14 days are over');
  const near = foodPlan(build({ kcal: 1700, loss: 0.5 / 7 }), '2026-11-16').need;
  assert.ok(Math.abs(near - 2200) <= 50, `eating 1,700 and losing half a kilo means about 2,250: ${near}`);
  assert.equal(foodPlan(build({ kcal: 500 }), '2026-11-16').last, null, 'half logged days teach nothing');
  const many = foodPlan(build({ kcal: 6000, n: 140 }), '2027-03-22').need;
  assert.ok(many <= 2750, `the correction has an end: ${many}`);
  assert.equal(foodPlan(build({ settings: { fastPlan: '5:2', lightDays: [1, 4] } }), '2026-11-05').goal, 600);
  const ill = foodPlan(build({ settings: { weightGoal: 70, health: { organ: true } } }), '2026-11-03');
  assert.deepEqual([ill.goal, ill.protein], [2200, null]);
  for (const k of ['under18', 'pregnant', 'eating']) assert.ok(foodBlocked(build({ settings: { health: { [k]: true } } })), k);
  assert.equal(foodProblem({ kg: 80, height: 180, born: 1976, year: 2026 }), '');
  assert.ok(foodProblem({ kg: 60, height: 170, born: 2009, year: 2026 }));
  const now = +new Date('2026-12-29T12:00'), day = '2026-12-29';
  const st = { settings: {}, days: { [day]: { 'food-1': { id: 'food-1', t: 1, at: now - 1000, kcal: 200, protein: 20 }, 'kcal-1': { id: 'kcal-1', t: 1, at: now - 500, kcal: 100 } } } };
  assert.equal(eaten(st, day).kcal, 300);
  assert.equal(kcalNow(st, { start: now - 5000, hours: 24, kcal: 500 }, now).sum, 300, 'food noted anywhere counts in a long fast');
  // Protein alone cannot hold more energy than the whole food.
  for (const [n, k, p] of Object.values(FOODS).flat()) assert.ok(k > 0 && p * 4 <= k * 1.02, n);
});

test('signals: sound or vibration, old switch kept, a computer is always heard', async () => {
  const { feedbackOf, modeFor, phoneKind } = await import('../js/sound.js');
  assert.deepEqual([feedbackOf({}), feedbackOf({ sound: false }), feedbackOf({ sound: false, feedback: 'both' })], ['sound', 'off', 'both']);
  assert.deepEqual(modeFor('vibrate', 'yes'), { sound: false, buzz: true });
  assert.deepEqual(modeFor('vibrate', 'no'), { sound: true, buzz: false });
  assert.deepEqual(modeFor('off', 'yes'), { sound: false, buzz: false });
  assert.deepEqual([phoneKind('Linux; Android 15'), phoneKind('iPhone'), phoneKind('Macintosh', 5), phoneKind('Macintosh', 0)], ['android', 'iphone', 'iphone', 'computer']);
});

test('dashboard: eight default tiles with data on day one, choice and order kept', async () => {
  const t = await import('../js/tiles.js');
  const s = createStore(memory()), now = new Date('2027-01-05T10:00');
  const list = t.tiles(s.state, now);
  assert.deepEqual(list.map((x) => x.id), t.DEFAULT_TILES);
  for (const x of list) assert.ok(x.value && x.sub && x.name && !/undefined|NaN/.test(x.value + x.sub), x.id);
  s.put('2027-01-05', 'water-a', { ml: 1000 });
  assert.equal(t.tiles(s.state, now).find((x) => x.id === 'water').share, 0.5);
  s.set('tiles', t.moved(['water', 'plank', 'kegel', 'breath', 'quit'], 'plank'));
  assert.deepEqual(t.tiles(s.state, now).map((x) => x.id), ['plank', 'water', 'kegel', 'breath', 'quit']);
  s.set('tiles', null); s.set('health', { pregnant: true });
  const ids = t.tiles(s.state, now).map((x) => x.id);
  assert.ok(!ids.includes('fast') && !ids.includes('weight') && !ids.includes('food'));
  assert.equal(t.week(s.state, '2027-01-05').length, 7);
  const { ICONS } = await import('../js/icons.js');
  for (const id of Object.keys(t.TILES)) assert.ok(ICONS[{ breath: 'breathe', habits: 'week', meditate: 'sun', med: 'done', period: 'water' }[id] || id], id);
});

test('breathing patterns: every step in order, whole breaths only, holds left out when they are not safe', async () => {
  const b = await import('../js/breathing.js');
  const box = b.TECHNIQUES.box;
  assert.equal(b.cyclesFor(box, 4), 15);
  assert.deepEqual([0, 3.9, 4, 8, 12, 15.9, 16].map((s) => { const p = b.phaseAt(box, 15, s); return [p.round, p.word, p.left]; }),
    [[0, 'In', 4], [0, 'In', 1], [0, 'Hold', 4], [0, 'Out', 4], [0, 'Hold', 4], [0, 'Hold', 1], [1, 'In', 4]]);
  assert.equal(b.phaseAt(box, 15, 240).done, true);
  assert.deepEqual(box.steps.map((_, i) => b.fullAfter(box, i)), [1, 1, 0.45, 0.45]);
  assert.deepEqual(b.TECHNIQUES.sigh.steps.map((_, i) => b.fullAfter(b.TECHNIQUES.sigh, i)), [0.85, 1, 0.45]);
  const own = [{ id: 'own-1', name: ' Mine ', secs: [1, 0, 99, 0] }, { id: 'own-2', name: '', secs: [4, 4, 4, 0] }];
  assert.equal(b.inWords(b.techniques(own)['own-1']), 'In 3, out 15');
  assert.deepEqual(Object.keys(b.techniques(own, true)), ['calm', 'even', 'long', 'sigh', 'own-1']);
});

test('the day arc: share of the day, one dot a time, done only when all items at that time are done', async () => {
  const { dayArc } = await import('../js/arc.js');
  const items = [{ id: 'a', time: '08:00' }, { id: 'b', time: '08:00' }, { id: 'c', time: '18:00' }];
  assert.deepEqual(dayArc(items, { a: 'done' }, 13 * 60), { share: 0.5, dots: [{ x: 0, done: false }, { x: 1, done: true }].map((d) => ({ ...d, done: false })) });
  assert.equal(dayArc(items, { a: 'done', b: 'done' }, 23 * 60).dots[0].done, true);
  assert.deepEqual(dayArc([], {}, 5), { share: 0, dots: [] });
});

test('own habits: any unit and span, year goals, streaks, before the start is free', async () => {
  const o = await import('../js/own.js'), { habitDay, goals } = await import('../js/habits.js');
  const born = new Date('2026-12-20T10:00').getTime();
  const read = { id: `h${born}`, name: 'Reading', goal: 20, unit: 'minutes', per: 'day' }, books = { id: `h${born + 1}`, name: 'Books', goal: 24, unit: 'books', per: 'year' };
  const e = (id, h, n) => ({ id, h, n, t: 1 });
  const rec = ({ id, name, ...v }) => ({ v: { id, versions: [{ from: '2026-12-20', name, ...v }] }, t: 1 });
  const state = { settings: { 'habit-1': rec(read), 'habit-2': rec(books) }, days: {
    '2025-12-31': { 'own-0': e('own-0', books.id, 5) },
    '2026-12-21': { 'own-1': e('own-1', read.id, 20), 'own-2': e('own-2', books.id, 1) }, '2026-12-22': { 'own-3': e('own-3', read.id, 15), 'own-4': e('own-4', read.id, 10) }, '2026-12-23': { 'own-5': e('own-5', read.id, 5) } } };
  assert.equal(o.ownHabits(state).length, 2);
  assert.equal(o.ownState(state, books, '2026-12-23').got, 1);
  assert.equal(o.streak(state, read, '2026-12-23'), 2);
  assert.equal(habitDay(state, '2026-12-22', '2026-12-23')[`own-${read.id}`].is, 'done');
  assert.deepEqual(habitDay(state, '2026-12-23', '2026-12-23')[`own-${read.id}`], { is: 'part', text: '5' });
  assert.equal(habitDay(state, '2026-12-19', '2026-12-23')[`own-${read.id}`].is, 'free');
  assert.equal(goals(state, '2026-12-23').find((x) => x.name === 'Books').now, '1 books');
  assert.deepEqual(o.spanOf('month', '2027-02-10'), ['2027-02-01', '2027-02-28']);
  assert.deepEqual([20, 1, 7000, 8].map((goal) => o.quickStep({ goal, unit: 'x', per: 'day' })), [5, 1, 1800, 2]);
  assert.deepEqual([[150, 'week'], [24, 'year'], [0.5, 'day'], [5000, 'year']].map(([goal, per]) => o.quickStep({ goal, unit: 'x', per })), [30, 1, 0.5, 50]);
  // a higher goal and a removal leave the past as it was
  const d = await import('../js/dated.js'), v = state.settings['habit-1'].v;
  state.settings['habit-1'].v = d.withVersion(v, { ...v.versions[0], goal: 30 }, '2026-12-23');
  assert.equal(habitDay(state, '2026-12-21', '2026-12-23')[`own-${read.id}`].is, 'done');
  assert.equal(o.streak(state, { ...read, goal: 30 }, '2026-12-23'), 2);
  state.settings['habit-1'].v = d.ended(state.settings['habit-1'].v, '2026-12-23');
  assert.equal(o.ownHabits(state, '2026-12-23').length, 1);
  assert.equal(habitDay(state, '2026-12-21', '2026-12-23')[`own-${read.id}`].is, 'done');
  assert.equal(o.lastOwn(state, books.id, '2026-12-01', '2026-12-31').day, '2026-12-21');
  assert.ok(o.cleanHabit({ name: ' ', goal: 1 }).error);
  assert.ok(o.cleanHabit({ name: 'a', goal: 0 }).error);
});

test('medicine: own times, stays on a paused and late day, ends on its last day, rings in the calendar', async () => {
  const { schedule, buildICS } = await import('../js/core.js');
  const M = await import('../js/meds.js'), { ended } = await import('../js/dated.js'), all = [0, 1, 2, 3, 4, 5, 6];
  const v = { name: 'Iron', dose: '1 tablet', slots: [{ k: 'a', time: '08:30', since: '2026-12-28T12:00' }, { k: 'b', time: '20:00', since: '2026-12-28T12:00' }], days: all, until: '2026-12-30' };
  const iron = M.saveMed({ id: 'm1', versions: [] }, v, '2026-12-28'), meds = { 'med-m1': iron };
  const on = (day, rec) => schedule(meds, day, rec).filter((i) => i.kind === 'med').map((i) => i.time);
  assert.deepEqual(on('2026-12-28'), ['20:00']);
  assert.deepEqual(on('2026-12-29', { paused: true, lateStart: '10:00' }), ['08:30', '20:00']);
  assert.deepEqual(on('2026-12-31'), []);
  const ics = buildICS(meds, 'https://x/', '2026-12-29');
  assert.match(ics, /RRULE:FREQ=DAILY;UNTIL=20261230T235959/);
  assert.match(ics, /SUMMARY:Iron\\, 1 tablet/);
  assert.ok(!buildICS(meds, 'https://x/', '2026-12-31').includes('Iron'));
  // Mondays only, last day on a Wednesday: no alarm after the last day
  assert.ok(!buildICS({ 'med-m1': M.saveMed({ id: 'm1', versions: [] }, { ...v, days: [1] }, '2026-12-28') }, 'https://x/', '2026-12-29').includes('Iron'));
  // a changed time keeps its key, so a dose taken stays taken; a removal leaves the past
  const later = M.saveMed(iron, { ...v, slots: [{ ...v.slots[0], time: '09:00' }, v.slots[1]] }, '2026-12-29');
  assert.deepEqual(schedule({ 'med-m1': later }, '2026-12-29').filter((i) => i.kind === 'med').map((i) => [i.id, i.time]), [['med-m1-a', '09:00'], ['med-m1-b', '20:00']]);
  assert.equal(M.medsAt({ 'med-m1': ended(iron, '2026-12-30') }, '2026-12-29').length, 1);
  assert.equal(M.medsAt({ 'med-m1': ended(iron, '2026-12-30') }, '2026-12-30').length, 0);
  // rows typed in one go: a name at each time, the same name twice is one medicine
  const row = (k, time, name, dose = '') => ({ slot: { k, time }, name, dose });
  const many = M.fromRows([row('a', '08:00', 'Iron', '1'), row('b', '08:00', 'Zinc'), row('c', '20:00', 'iron ', '1'), row('d', '08:00', '')], all, '', '2026-12-28');
  assert.deepEqual(many.list.map((x) => [x.name, x.slots.map((o) => o.time)]), [['Iron', ['08:00', '20:00']], ['Zinc', ['08:00']]]);
  assert.ok(M.fromRows([row('a', '08:00', '', '1 tablet')], all, '', '2026-12-28').error);
  assert.ok(M.fromRows([row('a', '', 'Iron')], all, '', '2026-12-28').error);
  // what waits on Home: due now, and just after midnight the evening before
  const items = schedule(meds, '2026-12-30');
  assert.deepEqual(M.medsOpen({ items, status: {}, now: '08:40' }).map((i) => i.time), ['08:30']);
  assert.deepEqual(M.medsOpen({ items, status: { 'med-m1-a': 'done' }, now: '08:40' }), []);
  assert.deepEqual(M.medsOpen({ items, status: {}, now: '00:20', before: { day: '2026-12-29', items: schedule(meds, '2026-12-29'), status: {} } }).map((i) => [i.day, i.time]), [['2026-12-29', '20:00']]);
  assert.ok(M.cleanMed({ ...v, slots: [{ time: '' }] }, '2026-12-28').error);
  assert.ok(M.cleanMed(v, '2027-01-01').error);
});

test('period: groups days, ignores spotting, a span for the next one, late count', async () => {
  const { periods, cycleState } = await import('../js/cycle.js');
  const days = {}, put = (d, flow) => { days[d] = { period: { id: 'period', flow, t: 1 } }; };
  put('2026-11-01', 'medium'); put('2026-11-02', 'heavy'); put('2026-11-04', 'light'); put('2026-11-15', 'spot'); put('2026-11-29', 'medium'); put('2026-11-30', 'light');
  const state = { settings: {}, days };
  assert.deepEqual(periods(state), [{ start: '2026-11-01', end: '2026-11-04', days: 4 }, { start: '2026-11-29', end: '2026-11-30', days: 2 }]);
  const s = cycleState(state, '2026-12-20');
  assert.deepEqual([s.typical, s.day, s.from, s.to, s.late, s.now], [28, 22, '2026-12-24', '2026-12-30', 0, false]);
  assert.equal(cycleState(state, '2027-01-02').late, 3);
  assert.equal(cycleState({ settings: {}, days: {} }, '2026-12-20').day, null);
  assert.equal(cycleState({ settings: {}, days: { '2026-12-01': days['2026-11-01'] } }, '2026-12-02').typical, null);
});

test('a tired day asks for three minutes, keeps water and medicine, and misses nothing else', async () => {
  const { schedule } = await import('../js/core.js'), { habitDay } = await import('../js/habits.js'), { buildSession } = await import('../js/sessions.js');
  const day = '2026-12-29', ids = schedule({ restDays: [] }, day, { tired: '10:00' }).map((i) => i.id);
  assert.ok(ids.includes('tired') && ids.includes('water') && !ids.includes('morning') && !ids.includes('calisthenics'));
  assert.ok(!schedule({}, day, { tired: '10:00', paused: true }).some((i) => i.id === 'tired'));
  const state = { settings: {}, days: { '2026-12-28': { x: { id: 'x', t: 1 } }, [day]: { tired: { id: 'tired', time: '10:00', t: 1 }, 'item-tired': { id: 'item-tired', status: 'done', t: 2 } } } };
  const d = habitDay(state, day, '2026-12-30');
  assert.deepEqual([d.tired.is, d.pushups.is, d.morning.is, d.kegel.is], ['done', 'free', 'free', 'free']);
  const secs = buildSession(state, day, 'tired').steps.reduce((a, x) => a + (x.secs || x.reps * 3) + x.rest, 0);
  assert.ok(secs > 130 && secs <= 180, String(secs));
});

test('a period mark from before, or a deleted one, does not start the count of missed habits', async () => {
  const { habitDay } = await import('../js/habits.js');
  const state = { settings: {}, days: { '2026-12-08': { period: { id: 'period', flow: 'light', t: 1 } }, '2026-12-10': { feel: { id: 'feel', deleted: true, t: 1 }, 'water-1': { id: 'water-1', deleted: true, t: 1 } }, '2026-12-28': { 'water-2': { id: 'water-2', ml: 400, t: 2 } } } };
  assert.equal(habitDay(state, '2026-12-15', '2026-12-29').pushups.is, 'free');
  assert.equal(habitDay(state, '2026-12-28', '2026-12-29').pushups.is, 'missed');
});

test('a tired day misses no fasting and keeps the row of an own habit', async () => {
  const o = await import('../js/own.js'), { habitDay } = await import('../js/habits.js');
  const x = { id: 'h1', name: 'Reading', goal: 1, unit: '', per: 'day' }, tick = (t) => ({ [`own-${t}`]: { id: `own-${t}`, h: 'h1', n: 1, t } });
  const state = { settings: { 'habit-h1': { v: { id: 'h1', versions: [{ from: '2026-12-20', ...x }] }, t: 1 } }, days: { '2026-12-26': tick(1), '2026-12-27': tick(2), '2026-12-28': { tired: { id: 'tired', time: '10:00', t: 3 } }, '2026-12-29': tick(4) } };
  assert.equal(o.streak(state, x, '2026-12-29'), 3);
  assert.equal(habitDay(state, '2026-12-28', '2026-12-29').eatclose.is, 'free');
});

test('a dose that rang rings again after it was moved to a later time', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../js/medalert.js', import.meta.url), 'utf8');
  assert.match(src, /`\$\{day\} \$\{i\.time\} \$\{i\.id\}`/);
});

test('several settings are saved in one write', async () => {
  const { createStore } = await import('../js/store.js');
  let writes = 0;
  const store = createStore({ getItem: () => null, setItem: () => { writes += 1; } }, () => 5);
  assert.ok(store.setAll([['med-a', 1], ['med-b', 2]]));
  assert.deepEqual([writes, store.state.settings['med-a'].v, store.state.settings['med-b'].v], [1, 1, 2]);
});

test('reminders: month ends stay at the month end, overdue waits, one can be moved', async () => {
  const r = await import('../js/reminders.js');
  const rem = { id: 'a', name: 'Rent', category: 'Bills', amount: '', date: '2027-01-31', time: '09:00', repeat: 'month', before: 0 };
  assert.deepEqual([0, 1, 2, 3].map((n) => r.occurrence(rem, n)), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.equal(r.occurrence({ ...rem, date: '2028-01-31' }, 1), '2028-02-29');
  assert.equal(r.occurrence({ ...rem, date: '2028-02-29', repeat: 'year' }, 1), '2029-02-28');
  const s = createStore(memory());
  s.set('remind-a', { id: 'a', versions: [{ ...rem, from: '2027-01-01' }] });
  const open = (day) => r.openReminders(s.state, d.settingsOf(s.state), day).map((x) => [x.occ, x.moved]);
  assert.deepEqual(open('2027-01-30'), []);
  assert.deepEqual(open('2027-03-05'), [['2027-01-31', null]], 'overdue stays');
  s.put('2027-03-05', r.markId('a', '2027-01-31'), { status: 'done' });
  assert.deepEqual(open('2027-03-05'), [['2027-02-28', null]]);
  s.put('2027-03-05', r.markId('a', '2027-02-28'), { moved: '2027-03-06' });
  assert.deepEqual(open('2027-03-05'), []);
  assert.deepEqual(open('2027-03-06'), [['2027-02-28', '2027-03-06']]);
});

test('squats: split over morning and evening, none where circuit A has them; all squat moves count', async () => {
  const s = createStore(memory());
  const reps = (day, id) => sum(buildSession(s.state, day, id).steps.filter((x) => x.move === 'squat').map((x) => x.reps));
  assert.deepEqual([reps('2027-01-04', 'morning'), reps('2027-01-05', 'evening'), reps('2027-01-06', 'morning'), reps('2027-01-06', 'calisthenics')], [15, 15, 0, 45]);
  ['squat', 'plie', 'swingSquat', 'chairSquat', 'lunge'].forEach((move, i) => s.put('2027-01-05', `set-${i}`, { move, reps: 5 }));
  assert.equal(d.squatsOn(s.state, '2027-01-05'), 20);
});

test('floors: two sources are not added twice', async () => {
  const { parseHealth } = await import('../js/body.js');
  const at = (x) => `2027-01-05T${x}:00Z`;
  const text = [`floors 3 ${at('09:00')} ${at('09:05')} Watch`, `floors 2 ${at('09:00')} ${at('09:05')} iPhone`, `floors 4 ${at('11:00')} ${at('11:05')} iPhone`].join('\n');
  assert.deepEqual(parseHealth(text, '2027-01-06').floors, [{ day: '2027-01-05', n: 7 }]);
});

test('blood pressure: limits and the edge of the warning', async () => {
  const p = await import('../js/pressure.js');
  assert.equal(p.veryHigh(p.cleanPressure({ sys: 179, dia: 119 })), false);
  assert.equal(p.veryHigh(p.cleanPressure({ sys: 180, dia: 80 })), true);
  assert.ok(p.cleanPressure({ sys: 120, dia: 120 }).error);
  assert.equal(p.cleanPressure({ sys: 120, dia: 80, pulse: '' }).pulse, null);
});

test('burn: with a weight, without one, and off for risk answers', async () => {
  const b = await import('../js/burn.js');
  const s = createStore(memory()), sets = [{ move: 'squat', reps: 100 }];
  assert.equal(b.burnWeight(s.state).kg, null);
  s.put('2027-01-05', 'weight', { kg: 80 });
  assert.equal(b.burnWeight(s.state).kg, 80);
  assert.ok(b.burn(sets, 80).total > b.burn(sets, 60).total && b.burn(sets, 60).total > 0);
  s.set('health', { pregnant: true });
  assert.equal(b.burnWeight(s.state), null);
});

test('letter: no days, two days and a full week, never over 120 words', async () => {
  const { letter, letterText, letterOnHome } = await import('../js/letter.js');
  const s = createStore(memory()), short = (x) => assert.ok(letterText(x).split(/\s+/).length <= 120);
  const empty = letter(s.state, '2027-01-11');
  for (const day of ['2027-01-04', '2027-01-05']) s.put(day, 'water-a', { ml: 500 });
  assert.deepEqual(letter(s.state, '2027-01-11'), empty, 'two days get the short letter');
  for (let i = 4; i <= 10; i++) {
    const day = c.addDays('2027-01-01', i - 1);
    s.put(day, 'set-a', { move: 'pushup', reps: 20 });
    s.put(day, 'sleep', { mins: 390 });
  }
  const full = letter(s.state, '2027-01-10');
  assert.match(letterText(full), /7 days out of 7.*140 push-ups.*6\.5 hours.*go to bed/);
  short(empty); short(full);
  assert.deepEqual([letterOnHome('2027-01-10', '17:59'), letterOnHome('2027-01-10', '18:00'), letterOnHome('2027-01-11', '07:00'), letterOnHome('2027-01-12', '19:00')], [false, true, true, false]);
});

test('gentle version: no floor move, no breath hold, no long fast', async () => {
  const floor = ['pushup', 'inclinePushup', 'widePushup', 'closePushup', 'inclineClosePushup', 'kneePushup', 'plank', 'sidePlank', 'bridge', 'deadBug', 'bicycle', 'climber',
    'wPull', 'innerThigh', 'pike', 'hollow', 'hipFlexor', 'deepSquat', 'hipSwitch', 'backTurn', 'kneeFlow', 'legsUp', 'lunge'];
  const s = createStore(memory());
  s.set('gentle', true);
  for (let i = 4; i <= 10; i++) {
    const day = c.addDays('2027-01-01', i - 1), ids = c.schedule(d.settingsOf(s.state), day).map((x) => x.id);
    assert.ok(!ids.some((x) => ['calisthenics', 'dance', 'flow', 'stretch'].includes(x)));
    for (const id of [...ids, 'tired', 'break']) {
      for (const step of buildSession(s.state, day, id)?.steps || []) assert.ok(!floor.includes(step.move), `${id} ${step.move}`);
    }
  }
  const flags = c.flagsOf(d.settingsOf(s.state));
  assert.ok(flags.noHold && flags.noLong);
});

test('friend message holds only what is ticked', async () => {
  const f = await import('../js/friends.js');
  const s = createStore(memory());
  s.put('2027-01-05', 'weight', { kg: 70 });
  s.put('2027-01-05', 'set-a', { move: 'pushup', reps: 12 });
  assert.equal(f.shareText(s.state, '2027-01-05', f.HELLOS[0], []), f.HELLOS[0]);
  assert.equal(f.shareText(s.state, '2027-01-05', f.HELLOS[1], ['pushups']), `${f.HELLOS[1]}\nPush-ups: 12`);
});

test('version 21, faults of the hunt', async () => {
  const r = await import('../js/reminders.js'), m = await import('../js/dated.js'), b = await import('../js/burn.js'), h2 = await import('../js/habits.js'), f = await import('../js/friends.js');
  // Calendar: an early notice and one at the time itself; a date already answered is left out.
  const base = { name: 'Rent', category: 'Bills', amount: '', date: '2027-01-05', time: '09:00', repeat: 'month', before: 3 };
  const s = createStore(memory());
  s.set('remind-x', m.withVersion({ id: 'x', versions: [] }, base, '2027-01-01'));
  const ics = c.buildICS(d.settingsOf(s.state), 'https://a/', '2027-01-02');
  const event = ics.split('BEGIN:VEVENT').find((x) => x.includes('remind-x'));
  assert.ok(event.includes('START:-P3D') && event.includes('START:PT0M') && event.includes('DTSTART:20270105'));
  s.put('2027-01-02', r.markId('x', '2027-01-05'), { status: 'done' });
  assert.ok(c.buildICS(d.settingsOf(s.state), 'https://a/', '2027-01-02', r.marksOf(s.state)).includes('DTSTART:20270205'));
  // Put off to tomorrow: the calendar rings on that day too, also when it is made then, and a single one is not lost.
  const p = createStore(memory());
  p.set('remind-y', m.withVersion({ id: 'y', versions: [] }, { ...base, repeat: 'once', before: 0 }, '2027-01-01'));
  p.put('2027-01-05', r.markId('y', '2027-01-05'), { moved: '2027-01-06' });
  for (const from of ['2027-01-05', '2027-01-06']) {
    const file = c.buildICS(d.settingsOf(p.state), 'https://a/', from, r.marksOf(p.state));
    assert.ok(file.includes('remind-y-moved') && file.includes('DTSTART:20270106T0900') && !file.includes('DTSTART:20270105T0900'), from);
  }
  // A daily one has no early notice, a weekly one three days at most.
  assert.equal(r.cleanReminder({ ...base, repeat: 'day', before: 7 }, '2027-01-01').before, 0);
  assert.equal(r.cleanReminder({ ...base, repeat: 'week', before: 7 }, '2027-01-01').before, 3);
  // An each-side set lasts as long as the player counts it, also in old records.
  const { LIB } = await import('../js/library.js');
  assert.equal(b.secondsOf({ move: 'lunge', reps: 10, both: true }), 10 * LIB.lunge.tempo);
  assert.equal(b.secondsOf({ move: 'lunge', reps: 10 }), 10 * LIB.lunge.tempo);
  // Only one strength set in the plan gets the whole squat goal.
  const one = createStore(memory());
  one.set('squatGoal', 30);
  const plan = await import('../js/plan.js');
  const set = plan.changePlan(d.settingsOf(one.state), 'usual', 'evening', { on: false }, '2027-01-05');
  one.set(set.key, set.value);
  if (!c.schedule(d.settingsOf(one.state), '2027-01-05').some((x) => x.id === 'evening')) {
    const { squatShare } = await import('../js/sessions.js');
    assert.equal(squatShare(one.state, '2027-01-05', 'morning'), 30);
  } else assert.fail('the evening set should be off');
  // The gentle switch leaves older days as they were.
  const g = createStore(memory());
  g.put('2027-01-05', 'set-a', { move: 'pushup', reps: 20 });
  g.setAll(c.switchGentle(d.settingsOf(g.state), true, '2027-01-06'));
  g.put('2027-01-06', 'set-b', { move: 'wallPushup', reps: 20 });
  assert.equal(h2.habitDay(g.state, '2027-01-05', '2027-01-07').pushups.is, 'part');
  assert.equal(h2.habitDay(g.state, '2027-01-06', '2027-01-07').pushups.is, 'done');
  // Gentle with one strength set: its own goal can be reached, and sit-to-stands come 15 at a time.
  one.setAll(c.switchGentle(d.settingsOf(one.state), true, '2027-01-04'));
  one.put('2027-01-05', 'set-c', { move: 'wallPushup', reps: 10 });
  assert.equal(h2.habitDay(one.state, '2027-01-05', '2027-01-06').pushups.is, 'done');
  // No squat day is missed before the goal existed.
  const old = createStore(memory());
  old.put('2026-12-20', 'water-a', { ml: 300 });
  assert.equal(h2.habitDay(old.state, '2026-12-22', '2026-12-29').squats.is, 'free');
  // The friend message never sends an old weight as today's.
  old.put('2026-12-20', 'weight', { kg: 70 });
  assert.match(f.shareText(old.state, '2026-12-29', f.HELLOS[0], ['weight']), /Weight: not noted/);
});

test('wall Pilates, hips and glutes, soft stretch', async () => {
  const { buildSession } = await import('../js/sessions.js');
  const { LIB } = await import('../js/library.js');
  const { ACTIVITIES, changePlan } = await import('../js/plan.js');
  const { habitDay } = await import('../js/habits.js');
  const { settingsOf } = await import('../js/data.js');
  const { metOf } = await import('../js/burn.js');
  const day = '2027-01-05', fresh = () => createStore(memory());
  const get = (s, id) => buildSession(s.state, day, id).steps, ids = (s, id) => get(s, id).map((x) => x.move);
  const secs = (x) => x.reduce((a, y, i) => a + 3 + (y.secs || y.reps * LIB[y.move].tempo) + (i < x.length - 1 ? y.rest : 0), 0) / 60;
  const plain = fresh();
  for (const id of ['pilates', 'hips', 'soft']) {
    const a = ACTIVITIES.find((x) => x.id === id);
    assert.ok(Math.abs(secs(get(plain, id)) - a.minutes) < 0.6, `${id} takes the minutes it says: ${secs(get(plain, id))}`);
    assert.ok(!c.schedule({}, day).some((i) => i.id === id), 'off until chosen');
    for (const m of ids(plain, id)) assert.ok(metOf(m) > 0 && metOf(m) <= 2.8, m);
  }
  assert.ok(ids(plain, 'pilates').includes('wallSit') && ids(plain, 'pilates').at(-1) === 'wallRoll');
  for (const key of ['heart', 'fainting', 'clot', 'pregnant', 'gentle']) {
    const s = fresh(); if (key === 'gentle') s.set('gentle', true); else s.set('health', { [key]: true });
    const x = ids(s, 'pilates');
    assert.ok(!x.includes('wallSit') && !x.includes('wallRoll') && x.at(-1) === 'cornerStretch', key);
    assert.equal(x.includes('wallBridge'), key !== 'pregnant');
  }
  const p = fresh(); p.set('health', { pregnant: true });
  assert.ok(ids(p, 'pilates').includes('wallPushup') && !ids(p, 'soft').includes('seatedFold'));
  assert.deepEqual(get(plain, 'hips').slice(0, 4).map((x) => `${x.move} ${x.side}`), ['clamshell Left side', 'sideLegLift Left side', 'clamshell Right side', 'sideLegLift Right side']);
  const { key, value } = changePlan({ ...c.DEFAULTS }, 'usual', 'pilates', { on: true }, day);
  const s = fresh(); s.set(key, value);
  assert.ok(c.schedule(settingsOf(s.state), day).some((i) => i.id === 'pilates'));
  assert.match(c.buildICS({ plans: value }, 'https://x/', day), /SUMMARY:Wall Pilates/);
  s.put(day, 'item-pilates', { status: 'done' });
  assert.equal(habitDay(s.state, day, day).pilates.is, 'done');
});

test('wall sit and corner chest stretch', async () => {
  const { buildSession, breakMoves } = await import('../js/sessions.js');
  const day = '2027-01-04', fresh = () => createStore(memory());
  const ids = (s, part) => buildSession(s.state, day, part).steps.map((x) => x.move);
  const sits = (s) => [ids(s, 'evening').includes('wallSit'), breakMoves(s.state, day).includes('wallSit')];
  const plain = fresh();
  assert.equal(ids(plain, 'morning').at(-1), 'cornerStretch');
  assert.deepEqual(ids(plain, 'evening').slice(-2), ['wallSit', 'cornerStretch']);
  assert.deepEqual([ids(plain, 'morning').includes('wallSit'), ...sits(plain)], [false, true, true]);
  assert.equal(buildSession(plain.state, day, 'break', breakMoves(plain.state, day).indexOf('wallSit')).steps[0].secs, 30); // not a minute
  for (const key of ['pregnant', 'heart', 'organ', 'lung', 'epilepsy', 'fainting', 'clot']) {
    const s = fresh(); s.set('health', { [key]: true });
    assert.deepEqual([...sits(s), ids(s, 'evening').at(-1)], [false, false, 'cornerStretch'], key);
  }
  const high = fresh(); high.put('2027-01-02', 'bp-1', { sys: 150, dia: 80, pulse: null });
  const normal = fresh(); normal.put('2027-01-02', 'bp-1', { sys: 120, dia: 78, pulse: null });
  const old = fresh(); old.put('2026-12-20', 'bp-1', { sys: 150, dia: 95, pulse: null });
  assert.deepEqual([sits(high), sits(normal), sits(old)], [[false, false], [true, true], [true, true]]);
  // A normal week does not hide a high reading today, nor a very high one some days ago.
  const week = (last, at = 6) => { const s = fresh(); for (let i = 0; i < 7; i++) { const [sys, dia] = i === at ? last : [115, 75]; s.put(`${i < 3 ? `2026-12-${29 + i}` : `2027-01-0${i - 2}`}`, 'bp-1', { sys, dia, pulse: null }); } return s; };
  assert.deepEqual([[185, 122], [138, 80], [118, 76]].map((r) => sits(week(r))[0]), [false, false, true]);
  assert.deepEqual([sits(week([185, 122], 2))[0], sits(week([138, 80], 2))[0]], [false, true]);
  const fast = fresh(); fast.set('longFast', { start: +new Date('2027-01-03T18:00'), hours: 48 });
  assert.deepEqual(sits(fast), [false, false]);
});

test('a clean plank day counts what was held, over all visits', () => {
  const plan = [50, 50, 20].map((secs) => ({ move: 'plank', secs })), held = (...l) => l.map((secs) => ({ move: 'plank', secs }));
  assert.equal(d.planksHeld(plan, held(50, 20, 50)), true);
  assert.equal(d.planksHeld(plan, held(50, 20)), false);
  assert.equal(d.planksHeld(plan, held(10, 10, 10, 50)), false); // short ones, then one full
  assert.equal(d.planksHeld(plan, held(10, 50, 50, 20)), true); // a short one repeated in full
  assert.equal(d.planksHeld([{ move: 'squat', reps: 5 }], []), false);
});

test('the phone voice never speaks while the recording is loading, only when it cannot be had', async () => {
  const keep = { w: globalThis.window, f: globalThis.fetch, u: globalThis.SpeechSynthesisUtterance, l: globalThis.location };
  const { SAMPLE } = await import('../js/sound.js');
  const phone = [], played = [], now = Date.now;
  let give, bad = false, asked = 0;
  globalThis.location = { hash: '' };
  class Ctx {
    constructor() { this.state = 'running'; this.currentTime = 0; }
    decodeAudioData() { return Promise.resolve({}); }
    createBufferSource() { return { connect() {}, stop() {}, start: (t, at) => played.push(at) }; }
  }
  globalThis.window = { AudioContext: Ctx, speechSynthesis: { cancel() {}, speak: (u) => phone.push(u.text) } };
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.fetch = (url) => (asked += 1, bad ? Promise.reject(new Error('offline')) : new Promise((ok) => {
    const reply = { ok: true, arrayBuffer: async () => new ArrayBuffer(4), json: async () => ({ Squat: [5, 1], 3: [9, 1], [SAMPLE]: [20, 3] }) };
    if (/m4a/.test(url)) give = () => ok(reply); else ok(reply);
  }));
  try {
    const s = await import('../js/sound.js?waiting');
    s.unlock();
    const ready = s.configure({ voice: true, voiceWho: 'woman2', sound: true });
    s.say('Squat');
    assert.deepEqual([phone, played], [[], []]);
    give(); await ready;
    assert.deepEqual([phone, played], [[], [5]], 'the name comes as soon as the recording is there');
    const again = s.configure({ voice: true, voiceWho: 'man1', sound: true });
    s.say(3);
    give(); await again;
    assert.deepEqual([phone, played], [[], [5]], 'a number is never spoken late');
    s.configure({ voice: true, voiceWho: 'woman1', sound: true });
    s.say('Squat'); s.hush(); give(); await new Promise((ok) => setTimeout(ok, 5));
    assert.deepEqual([phone, played], [[], [5]], 'a word is dropped when the screen is left');
    asked = 0;
    const one = s.configure({ voice: true, voiceWho: 'man1', sound: true }), two = s.sample();
    give(); await one; await two;
    assert.equal(asked, 2, 'a new voice is fetched once, not twice');
    assert.equal(played.at(-1), 20, 'and the sample is heard');
    globalThis.location.hash = '#/settings';
    s.configure({ voice: true, voiceWho: 'woman1', sound: true });
    const gone = s.sample(), n = played.length;
    globalThis.location.hash = '#/player';
    give(); await gone;
    assert.equal(played.length, n, 'the sample is not spoken on another screen');
    s.configure({ voice: true, voiceWho: 'man1', sound: true });
    Date.now = () => now() + 16000;
    s.say('Squat');
    assert.deepEqual(phone, ['Squat'], 'a line that hangs: silent for 15 seconds at most');
    Date.now = now; phone.length = 0;
    const tap = await import('../js/sound.js?tap'), before = tap.configure({ voice: true, voiceWho: 'woman1', sound: true });
    give(); await before;
    Date.now = () => now() + 20000;
    tap.unlock(); tap.say('Squat');
    await new Promise((ok) => setTimeout(ok, 5));
    assert.deepEqual([phone, played.at(-1)], [[], 5], 'first tap long after the page was opened');
    Date.now = now;
    bad = true;
    await s.configure({ voice: true, voiceWho: 'woman1', sound: true });
    s.say('Squat');
    assert.deepEqual(phone, ['Squat'], 'no internet and nothing stored');
  } finally { globalThis.window = keep.w; globalThis.fetch = keep.f; globalThis.SpeechSynthesisUtterance = keep.u; globalThis.location = keep.l; Date.now = now; }
});

test('compliments: once per win, never for food, weight, fasting or medicine, no line twice in a round', async () => {
  const { LINES, wins, pick, best, createPraise } = await import('../js/praise.js');
  const { createStore } = await import('../js/store.js');
  const { dateKey } = await import('../js/core.js');
  const box = new Map(), day = dateKey(new Date());
  const store = createStore({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) });
  const shown = [];
  const praise = createPraise({ store, read: () => null, write: () => {}, show: (t) => shown.push(t) });
  for (const id of ['firstmeal', 'lastmeal', 'eatclose', 'water', 'weigh', 'med-a-1']) store.put(day, `item-${id}`, { status: 'done' });
  store.put(day, 'weight', { kg: 80 }); store.put(day, 'breath-1', { secs: 90, target: 60 }); store.put(day, 'longfast-1', { hours: 24 });
  store.put(day, 'item-evening', { status: 'skipped' });
  assert.deepEqual(shown, []);
  store.put(day, 'item-morning', { status: 'done' });
  assert.equal(shown.length, 1); assert.ok(LINES.session.includes(shown[0]));
  store.remove(day, 'item-morning'); store.put(day, 'item-morning', { status: 'done' });
  assert.equal(shown.length, 1);
  store.put(day, 'item-meditate', { status: 'done' }); assert.ok(LINES.calm.includes(shown[1]));
  store.put(day, 'water-1', { ml: 1500 }); assert.equal(shown.length, 2);
  store.set('waterGoal', 1400); assert.equal(shown.length, 2); // a smaller goal is no win
  store.put(day, 'steps', { n: 9000 }); assert.ok(LINES.steps.includes(shown[2]));
  praise.hush(true); store.put(day, 'eyes-1', { n: 0 }); assert.equal(shown.length, 3); assert.equal(praise.line('set'), '');
  praise.hush(false); store.put(day, 'eyes-2', { n: 0 }); assert.equal(shown.length, 4);
  store.set('praise', false); store.put(day, 'eyes-3', { n: 0 }); assert.equal(shown.length, 4);
  assert.equal(wins(store.state, '2020-01-01').size, 0);
  assert.equal(best(['session', 'pushups', 'break']), 'pushups');
  const memory = {};
  for (const kind of Object.keys(LINES)) {
    const n = LINES[kind].length, got = Array.from({ length: n + 1 }, () => pick(kind, memory));
    assert.equal(new Set(got.slice(0, n)).size, n); assert.notEqual(got[n], got[n - 1]);
    for (const t of LINES[kind]) assert.ok(t.length <= 80 && !/\b(weight|thin|slim|calor|fat|kilo|diet)/i.test(t), t);
  }
});
