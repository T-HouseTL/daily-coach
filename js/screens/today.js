import { h, button, clock, hhmm, check } from '../ui.js';
import { schedule, dueNow, fastState, eatingWindow, healthFlags, dateKey, daysBetween, toMin, weightTrend } from '../core.js';
import { settingsOf, statusOf, dayRecord, waterToday, waterLastHour, pushupsOn, latestTest, allDays, weights, entry } from '../data.js';
import { activeQuits, quitState, since } from '../quit.js';
import { hm } from '../body.js';
import { eaten, foodOn, foodPlan } from '../food.js';
import { pushupsFor } from '../sessions.js';
import { longState } from '../longfast.js';
import { LIB } from '../library.js';

let dayOpen = false;
let moreOpen = false;

export function today(root, ctx) {
  const { store } = ctx;
  const now = new Date();
  const day = dateKey(now);
  const st = store.state;
  const set = settingsOf(st);
  const items = schedule(set, day, dayRecord(st, day));
  const status = statusOf(st, day);
  const due = dueNow(items, status, hhmm(now));
  // On the day of setup, what came before the setup was never asked for.
  const setup = new Date(st.settings.setupDone?.t || 0);
  if (dateKey(setup) === day) due.missed = due.missed.filter((i) => toMin(i.time) >= toMin(hhmm(setup)));
  const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const mark = (item, value) => store.put(day, `item-${item.id}`, { status: value });
  const drink = (ml) => store.put(day, `water-${uid()}`, { ml });
  const isSession = (item) => item.kind === 'session' || item.kind === 'breath';
  const start = (item) => {
    if (item.kind === 'session') ctx.go(`#/do/${item.id}`);
    else if (item.kind === 'breath') ctx.go('#/breathe');
    else if (item.kind === 'weigh') ctx.go('#/weight');
    else {
      if (item.kind === 'water') drink(400);
      mark(item, 'done');
    }
  };
  const label = (item) => (isSession(item) ? 'Start' : item.kind === 'weigh' ? 'Type my weight' : item.kind === 'water' ? 'I drank it' : 'Done');

  const nowCard = due.current
    ? h('section', { class: 'now' },
      h('p', { class: 'quiet' }, due.due ? `Now, since ${due.current.time}` : `Next, at ${due.current.time}`),
      h('h2', null, due.current.title),
      h('p', { class: 'quiet' }, `About ${due.current.minutes} min`),
      button(label(due.current), () => start(due.current), 'primary big'))
    : h('section', { class: 'now' }, h('h2', null, 'Nothing left for today'), h('p', { class: 'quiet' }, 'Tomorrow starts with water.'));

  const next = due.next.length
    ? h('ul', { class: 'rows' }, due.next.map((i) => h('li', null, h('span', { class: 'time' }, i.time), h('span', { class: 'grow' }, i.title))))
    : null;

  const missed = due.missed[0];
  const missedLine = missed
    ? h('div', { class: 'missed' },
      h('span', { class: 'grow' }, `Missed: ${missed.title} at ${missed.time}${due.missed.length > 1 ? `, and ${due.missed.length - 1} more` : ''}`),
      button('Do now', () => start(missed)),
      button('Drop', () => mark(missed, 'dropped'), 'plain'),
      due.missed.length > 1 ? button('Drop all', () => due.missed.forEach((i) => mark(i, 'dropped')), 'plain') : null)
    : null;

  // strip: fasting, water, push-ups
  const flags = healthFlags(set.health);
  let fast = null;
  const long = longState(set.longFast, now);
  if (long) {
    const left = Math.ceil((long.phase === 'planned' ? set.longFast.start - now : long.left) / 60000);
    fast = h('a', { class: 'tile', href: '#/fast' }, h('span', { class: 'num' }, long.phase === 'reached' ? 'Reached' : `${Math.floor(left / 60)} h ${left % 60} min`),
      h('span', { class: 'quiet' }, long.phase === 'planned' ? `until your ${set.longFast.hours} hour fast` : long.phase === 'reached' ? `${set.longFast.hours} hour fast. End it here` : `left of your ${set.longFast.hours} hour fast`));
  } else if (!flags.noFast) {
    const plan = set.fastPlan === '5:2' ? { type: '5:2', lightDays: set.lightDays } : eatingWindow(set);
    const f = fastState(plan, now);
    const left = (f.until - now) / 60000;
    const text = f.progress === null ? (f.phase === 'light' ? 'Light day' : 'Usual day')
      : `${Math.floor(left / 60)} h ${Math.floor(left % 60)} min`;
    const sub = f.progress === null ? '5:2 plan' : f.phase === 'eating' ? `Eating until ${hhmm(f.until)}` : `Fasting until ${hhmm(f.until)}`;
    fast = h('a', { class: 'tile', href: '#/fast' }, h('span', { class: 'num' }, text), h('span', { class: 'quiet' }, sub));
  }
  const water = waterToday(st, day);
  const lastWater = Object.values(st.days[day] || {}).filter((e) => e.id.startsWith('water-') && !e.deleted).sort((a, b) => b.t - a.t)[0];
  const waterTile = h('div', { class: 'tile' },
    h('span', { class: 'num' }, `${(water / 1000).toFixed(2)} l`),
    h('span', { class: 'quiet' }, `Water, goal ${(set.waterGoal / 1000).toFixed(1)} l`),
    h('span', { class: 'row' }, button('+250 ml', () => drink(250)), lastWater ? button('Undo', () => store.remove(day, lastWater.id), 'plain') : null));
  const target = pushupsFor(st, day).target;
  const pushTile = h('div', { class: 'tile' }, h('span', { class: 'num' }, `${pushupsOn(st, day)} of ${target}`), h('span', { class: 'quiet' }, 'Push-ups today'), h('a', { href: '#/progress' }, 'All habits and goals'));

  const scale = weights(st);
  const kg = weightTrend(scale, scale.at(-1)?.day);
  const weightTile = flags.noWeight || !kg ? null
    : h('a', { class: 'tile', href: '#/weight' }, h('span', { class: 'num' }, `${kg.toFixed(1)} kg`), h('span', { class: 'quiet' }, set.weightGoal ? `Weight, goal ${set.weightGoal.toFixed(1)} kg` : 'Weight, 7-day average'));

  const steps = entry(st, day, 'steps'), sleep = entry(st, day, 'sleep');
  const bodyTile = h('a', { class: 'tile', href: '#/body' }, h('span', { class: 'num' }, steps ? steps.n.toLocaleString('en-GB') : sleep ? hm(sleep.mins) : 'Sleep, steps'),
    h('span', { class: 'quiet' }, steps ? `Steps${sleep ? `, slept ${hm(sleep.mins)}` : ''}` : sleep ? 'Slept last night' : 'From your phone or watch'));
  const plan = foodOn(st) ? foodPlan(st, day) : null, ate = plan && eaten(st, day);
  const foodTile = plan ? h('a', { class: 'tile', href: '#/food' }, h('span', { class: 'num' }, `${ate.kcal.toLocaleString('en-GB')} kcal`),
    h('span', { class: 'quiet' }, `Food, goal ${plan.goal.toLocaleString('en-GB')}. Protein ${ate.protein}${plan.protein ? ` of ${plan.protein}` : ''} g`)) : null;
  const quits = activeQuits(st), q = quits[0];
  const quitTile = h('a', { class: 'tile', href: '#/quit' }, h('span', { class: 'num' }, q ? since(quitState(st, q, Date.now()).free) : 'Quit a habit'),
    h('span', { class: 'quiet' }, q ? `Free of: ${q.name}${quits.length > 1 ? `, and ${quits.length - 1} more` : ''}` : 'Smoking, sugar, anything'));

  const easy = long?.phase === 'running' ? h('p', { class: 'note' }, 'Long fast: half the push-ups, no calisthenics, keep the rest easy. If you feel faint, lie down and end the fast.') : null;
  const tooMuch = waterLastHour(st, day, Date.now()) > 1000
    ? h('p', { class: 'warn', role: 'alert' }, 'More than 1 litre in the last hour. Slow down and wait before drinking more.') : null;

  const test = latestTest(st, 'pushup');
  const retest = test && daysBetween(test.day, day) >= 14
    ? h('p', { class: 'note' }, 'Two weeks since your last test. ', h('a', { href: '#/progress' }, 'Test push-ups and plank again')) : null;
  const lastBackup = Number(ctx.read('daily-coach-backup')) || 0;
  const backup = !ctx.sync.on && allDays(st).length >= 7 && Date.now() - lastBackup > 7 * 86400000
    ? h('p', { class: 'note' }, 'No backup in the last week. ', h('a', { href: '#/settings' }, 'Save a backup file')) : null;
  const syncLine = ctx.sync.on
    ? h('p', { class: ctx.sync.error ? 'warn' : 'quiet' }, ctx.sync.error || (ctx.sync.last ? `Last synced ${hhmm(new Date(ctx.sync.last))}` : 'Not synced yet'))
    : null;

  const whole = h('details', { class: 'whole', open: dayOpen, ontoggle: (e) => { dayOpen = e.target.open; } },
    h('summary', null, 'Whole day'),
    h('ol', { class: 'timeline' }, (() => {
      const rows = items.map((i) => {
        const done = status[i.id];
        return h('li', { class: done || false },
          h('span', { class: 'time' }, i.time),
          h('span', { class: 'grow' }, i.title, done ? h('small', null, done === 'done' ? 'Done' : done === 'skipped' ? 'Skipped' : 'Dropped') : null),
          done
            ? (i.id === 'weigh' && done === 'done' ? button('Change', () => start(i), 'plain') : button('Undo', () => store.remove(day, `item-${i.id}`), 'plain'))
            : [button(isSession(i) ? 'Start' : i.kind === 'weigh' ? 'Weigh' : 'Done', () => start(i)), button('Skip', () => mark(i, 'skipped'), 'plain')]);
      });
      const at = items.findIndex((i) => toMin(i.time) > toMin(hhmm(now)));
      rows.splice(at < 0 ? rows.length : at, 0, h('li', { class: 'nowline' }, `Now ${hhmm(now)}`));
      return rows;
    })()));

  const rec = dayRecord(st, day);
  const late = h('input', { type: 'time', value: rec.lateStart || hhmm(now), 'aria-label': 'Time I got up' });
  const more = h('details', { class: 'more', open: moreOpen, ontoggle: (e) => { moreOpen = e.target.open; } },
    h('summary', null, 'Late start or pause'),
    h('div', { class: 'row' }, h('span', null, 'Started late?'), late,
      button('Shift my morning', () => store.put(day, 'late', { time: late.value })),
      rec.lateStart ? button('Undo', () => store.remove(day, 'late'), 'plain') : null),
    check('Pause today (sick or travelling): only water and meals', rec.paused,
      (on) => (on ? store.put(day, 'pause') : store.remove(day, 'pause'))));

  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const safari = ios && navigator.standalone === false
    ? h('section', { class: 'note card' }, h('h2', null, 'Put this on your Home Screen'),
      h('p', null, 'Tap the page button beside the address, then Share, then Add to Home Screen. If you do not see it, tap View More first. The Home Screen app keeps its own data, so set it up there.')) : null;

  root.append(
    safari || '',
    store.lastError ? h('p', { class: 'warn', role: 'alert' }, store.lastError) : '',
    h('div', { class: 'cols' },
      h('div', null, nowCard, next || '', missedLine || '', whole,
        h('p', { class: 'planlink' }, h('a', { href: '#/plan' }, now.getDay() === 0 ? 'Plan the next week' : 'Choose what you do and when')), foodTile || flags.noWeight ? '' : h('p', { class: 'planlink' }, h('a', { href: '#/food' }, 'Count calories and protein')), more),
      h('div', null,
        h('div', { class: 'strip' }, fast || '', waterTile, pushTile, weightTile || '', foodTile || '', bodyTile, quitTile),
        easy || '', tooMuch || '',
        h('div', { class: 'desk' }, ctx.desk.panel()),
        retest || '', backup || '', syncLine || '')),
  );
}
