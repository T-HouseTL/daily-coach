import { h, button, icon, hhmm, check, toast } from '../ui.js';
import { schedule, dueNow, dateKey, daysBetween, addDays, toMin } from '../core.js';
import { medsOpen } from '../meds.js';
import { openReminders, whenText, doneWord, markId } from '../reminders.js';
import { settingsOf, statusOf, dayRecord, waterLastHour, latestTest, allDays } from '../data.js';
import { tiles, chosen, moved, week, TILES } from '../tiles.js';
import { lastBackup, saveBackup } from '../backup.js';
import { longState } from '../longfast.js';
import { dayArc, drawArc } from '../arc.js';
import { weekChart } from './weekchart.js';
import { ownHabits, ownState } from '../own.js';
import { cycleState } from '../cycle.js';
import { habitLine } from './habits.js';
import { letterOnHome } from '../letter.js';

let dayOpen = false;
let moreOpen = false;
let answered = 0;
let tilesOpen = false;
const ICON = { breath: 'breathe', habits: 'week', meditate: 'sun', med: 'done', period: 'water' };
const STILL = { pushups: 'pushup', breathe: 'bellyBreath', kegel: 'kegel', lymph: 'lymphNeck', stretch: 'hipFlexor' };
const iconFor = (i) => ({ morning: 'pushups', evening: 'pushups', calisthenics: 'pushups', weigh: 'weight', lymph: 'lymph', breathe: 'breathe', walk: 'walk', dance: 'dance', ground: 'ground', meditate: 'sun', flow: 'flow', pilates: 'flow', hips: 'flow', soft: 'stretch', stretch: 'stretch',
  water: 'water', firstmeal: 'meal', lastmeal: 'meal', eatclose: 'fast' }[i.id] || (/^kegel/.test(i.id) ? 'kegel' : 'done'));

export function today(root, ctx) {
  const { store } = ctx;
  const now = new Date();
  const day = dateKey(now);
  const st = store.state;
  const set = settingsOf(st);
  const items = schedule(set, day, dayRecord(st, day));
  const status = statusOf(st, day);
  // Medicine has its own lines, so no other item can hide it.
  const due = dueNow(items.filter((i) => i.kind !== 'med'), status, hhmm(now));
  // On the day of setup, what came before the setup was never asked for.
  const setup = new Date(st.settings.setupDone?.t || 0);
  if (dateKey(setup) === day) due.missed = due.missed.filter((i) => toMin(i.time) >= toMin(hhmm(setup)));
  const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const mark = (item, value) => store.put(day, `item-${item.id}`, { status: value });
  const drink = (ml) => store.put(day, `water-${uid()}`, { ml });
  const isSession = (item) => ['session', 'breath', 'sit'].includes(item.kind);
  const start = (item) => {
    if (item.kind === 'session') ctx.go(`#/do/${item.id}`);
    else if (item.kind === 'breath') ctx.go('#/breathe');
    else if (item.kind === 'sit') ctx.go('#/meditate');
    else if (item.kind === 'weigh') ctx.go('#/weight');
    else {
      if (item.kind === 'water') drink(400);
      mark(item, 'done');
    }
  };
  const night = addDays(day, -1);
  const doses = medsOpen({ items, status, now: hhmm(now), before: { day: night, items: schedule(set, night, dayRecord(st, night)), status: statusOf(st, night) } });
  // After an answer the next line moves up under the finger, so a second quick tap is ignored.
  const answer = (list, value) => {
    if (Date.now() - answered < 900) return;
    answered = Date.now();
    for (const i of list) store.put(i.day || day, `item-${i.id}`, { status: value });
  };
  const nextDose = items.find((i) => i.kind === 'med' && i.time > hhmm(now) && !status[i.id]);
  const medicine = doses.length || nextDose ? h('section', { class: doses.length ? 'doses due' : 'doses' },
    doses.length ? [h('h2', { class: 'with-icon' }, icon('done', 22), 'Medicine'), h('ul', { class: 'rows' }, doses.map((i) => h('li', null,
      h('div', { class: 'grow' }, i.title, h('span', { class: 'quiet block-text' }, i.day ? `Yesterday at ${i.time}` : `At ${i.time}`)),
      button('Taken', () => answer([i], 'done'), '', { 'aria-label': `${i.title}: taken` }), button('Not taken', () => answer([i], 'dropped'), 'plain', { 'aria-label': `${i.title}: not taken` })))),
    doses.length > 1 ? button(`All ${doses.length} taken`, () => answer(doses, 'done'), 'primary') : null] : null,
    nextDose ? h('p', { class: 'quiet' }, `Next medicine at ${nextDose.time}: ${items.filter((i) => i.kind === 'med' && i.time === nextDose.time && !status[i.id]).map((i) => i.title).join('. ')}`) : null) : null;
  // Reminders have their own quiet section and never take the place of medicine.
  const note = (r, value) => {
    if (Date.now() - answered < 900) return;
    answered = Date.now();
    if (!store.put(day, markId(r.id, r.occ), value)) toast(store.lastError);
    else if (value.moved) toast('Moved to tomorrow. A calendar file you added before does not know this.');
  };
  const open = openReminders(st, set, day);
  const reminders = open.length ? h('section', { class: 'doses' }, h('h2', null, 'Reminders'), h('ul', { class: 'rows' }, open.map((r) => h('li', null,
    h('div', { class: 'grow' }, r.amount ? `${r.name}, ${r.amount}` : r.name, h('span', { class: 'quiet block-text' }, whenText(r, day))),
    button(doneWord(r), () => note(r, { status: 'done' }), '', { 'aria-label': `${r.name}: ${doneWord(r).toLowerCase()}` }),
    button('Tomorrow', () => note(r, { moved: addDays(day, 1) }), 'plain', { 'aria-label': `${r.name}: tomorrow` }))))) : null;
  const label = (item) => (isSession(item) ? 'Start' : item.kind === 'weigh' ? 'Type my weight' : item.kind === 'water' ? 'I drank it' : 'Done');

  const nextUp = due.current
    ? h('div', { class: 'hero-next' },
      h('p', { class: 'quiet' }, due.due ? `Now, since ${due.current.time}` : `Next, at ${due.current.time}`),
      h('h2', null, due.current.title),
      h('p', { class: 'quiet' }, `About ${due.current.minutes} min`),
      button(label(due.current), () => start(due.current), 'primary big'))
    : h('div', { class: 'hero-next' }, h('h2', null, 'Nothing left for today'), h('p', { class: 'quiet' }, 'Tomorrow starts with water.'));

  const rec = dayRecord(st, day);
  const tired = rec.paused ? null : rec.tired
    ? h('div', { class: 'tired' }, h('p', null, status.tired === 'done' ? 'You kept your day. That is enough, rest well.' : 'Easy day: three minutes, and the day counts.'),
      button('I feel better, show my whole day', () => { store.remove(day, 'tired'); }, 'plain'))
    : button('I am tired today', () => { store.put(day, 'tired', { time: hhmm(new Date()) }); }, 'plain');
  const today7 = week(st, day).at(-1);
  const arc = dayArc(items, status, toMin(hhmm(now)));
  const hero = h('section', { class: 'hero' },
    h('img', { class: 'hero-photo', src: `./assets/still/${STILL[!set.gentle && due.current && iconFor(due.current)] || 'march'}-${set.figure === 'woman' ? 'woman' : 'man'}.jpg`, alt: '' }),
    h('div', { class: 'hero-day' }, drawArc(arc, `Your day until now. ${arc.dots.filter((d) => d.done).length} of ${arc.dots.length} times in the plan are done.`),
      h('div', { class: 'hero-count' }, h('span', null, today7.of ? `${today7.done} of ${today7.of}` : 'Day 1'),
        h('h1', null, `${today7.of ? 'habits done, ' : ''}${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`))),
    nextUp);

  const next = due.next.length
    ? h('ul', { class: 'rows' }, due.next.map((i) => h('li', null, h('span', { class: 'time' }, i.time), icon(iconFor(i), 22), h('span', { class: 'grow' }, i.title))))
    : null;

  const missed = due.missed[0];
  const missedLine = missed
    ? h('div', { class: 'missed' },
      h('span', { class: 'grow' }, `Missed: ${missed.title} at ${missed.time}${due.missed.length > 1 ? `, and ${due.missed.length - 1} more` : ''}`),
      button('Do now', () => start(missed)),
      button('Drop', () => mark(missed, 'dropped'), 'plain'),
      due.missed.length > 1 ? button('Drop all', () => due.missed.forEach((i) => mark(i, 'dropped')), 'plain') : null)
    : null;

  const long = longState(set.longFast, now);
  const lastWater = Object.values(st.days[day] || {}).filter((e) => e.id.startsWith('water-') && !e.deleted).sort((a, b) => b.t - a.t)[0];
  const tile = (t) => {
    const inner = [h('span', { class: 'with-icon' }, icon(ICON[t.id] || t.id), h('span', { class: 'quiet' }, t.name)), h('span', { class: 'num' }, t.value),
      t.share === null ? null : h('span', { class: 'bar', 'aria-hidden': 'true' }, h('span', { style: `transform: scaleX(${t.share.toFixed(3)})` })),
      h('span', { class: 'quiet' }, t.sub)];
    return t.id === 'water' ? h('div', { class: 'tile' }, inner, h('span', { class: 'row' }, button('+250 ml', () => drink(250)), lastWater ? button('Undo', () => store.remove(day, lastWater.id), 'plain') : null))
      : h('a', { class: 'tile', href: t.href }, inner);
  };
  const mine = chosen(st), pick = (list) => store.set('tiles', list);
  const change = h('details', { class: 'more', open: tilesOpen, ontoggle: (e) => { tilesOpen = e.target.open; } },
    h('summary', null, 'Change the dashboard'),
    h('ul', { class: 'rows' }, [...mine, ...Object.keys(TILES).filter((id) => !mine.includes(id))].map((id) => h('li', null,
      h('div', { class: 'grow' }, check(TILES[id], mine.includes(id), (on) => pick(on ? [...mine, id] : mine.filter((x) => x !== id)))),
      mine.indexOf(id) > 0 ? h('button', { type: 'button', class: 'plain', 'aria-label': `Move ${TILES[id]} up`, onclick: () => pick(moved(mine, id)) }, 'Move up') : null))),
    set.tiles ? button('Back to the default view', () => pick(null)) : null);

  const chart = h('section', null, h('h2', { class: 'with-icon' }, icon('week'), 'Last 7 days'), weekChart(st, day), h('a', { class: 'more-link', href: '#/progress' }, 'All habits and goals'));

  const easy = long?.phase === 'running' ? h('p', { class: 'note' }, 'Long fast: half the push-ups, no calisthenics, keep the rest easy. If you feel faint, lie down and end the fast.') : null;
  const tooMuch = waterLastHour(st, day, Date.now()) > 1000
    ? h('p', { class: 'warn', role: 'alert' }, 'More than 1 litre in the last hour. Slow down and wait before drinking more.') : null;

  const test = set.gentle ? null : latestTest(st, 'pushup');
  const retest = test && daysBetween(test.day, day) >= 14
    ? h('p', { class: 'note' }, 'Two weeks since your last test. ', h('a', { href: '#/progress' }, 'Test push-ups and plank again')) : null;
  const backup = !ctx.sync.on && allDays(st).length >= 7 && Date.now() - lastBackup(ctx) > 7 * 86400000
    ? h('div', { class: 'note' }, h('p', null, 'No backup in the last week.'), button('Back up now', async () => { if (await saveBackup(ctx)) ctx.rerender(); })) : null;
  const syncLine = ctx.sync.on
    ? h('p', { class: ctx.sync.error ? 'warn' : 'quiet' }, ctx.sync.error || (ctx.sync.last ? `Last synced ${hhmm(new Date(ctx.sync.last))}` : 'Not synced yet'))
    : null;

  const whole = h('details', { class: 'whole', open: dayOpen, ontoggle: (e) => { dayOpen = e.target.open; } },
    h('summary', null, 'Whole day'),
    h('ol', { class: 'timeline' }, (() => {
      const rows = items.map((i) => {
        const done = status[i.id];
        return h('li', { class: done || false },
          h('span', { class: 'time' }, i.time), icon(iconFor(i), 22),
          h('span', { class: 'grow' }, i.title, done ? h('small', null, done === 'done' ? (i.kind === 'med' ? 'Taken' : 'Done') : done === 'skipped' ? 'Skipped' : 'Dropped') : null),
          done
            ? (i.id === 'weigh' && done === 'done' ? button('Change', () => start(i), 'plain') : button('Undo', () => store.remove(day, `item-${i.id}`), 'plain'))
            : [button(isSession(i) ? 'Start' : i.kind === 'weigh' ? 'Weigh' : i.kind === 'med' ? 'Taken' : 'Done', () => start(i)), button('Skip', () => mark(i, 'skipped'), 'plain')]);
      });
      const at = items.findIndex((i) => toMin(i.time) > toMin(hhmm(now)));
      rows.splice(at < 0 ? rows.length : at, 0, h('li', { class: 'nowline' }, `Now ${hhmm(now)}`));
      return rows;
    })()));

  const late = h('input', { type: 'time', value: rec.lateStart || hhmm(now), 'aria-label': 'Time I got up' });
  const more = h('details', { class: 'more', open: moreOpen, ontoggle: (e) => { moreOpen = e.target.open; } },
    h('summary', null, 'Late start or pause'),
    h('div', { class: 'row' }, h('span', null, 'Started late?'), late,
      button('Shift my morning', () => store.put(day, 'late', { time: late.value })),
      rec.lateStart ? button('Undo', () => store.remove(day, 'late'), 'plain') : null),
    check('Pause today (sick or travelling): only water, meals and medicine', rec.paused,
      (on) => (on ? store.put(day, 'pause') : store.remove(day, 'pause'))));

  // Open ones first, so nothing waits out of sight.
  const own = ownHabits(st).sort((a, b) => ownState(st, a, day).done - ownState(st, b, day).done);
  const mineToo = h('section', null, h('h2', null, 'My habits'),
    own.length ? h('ul', { class: 'rows' }, own.slice(0, 6).map((x) => habitLine(ctx, x, day))) : null,
    h('a', { class: 'more-link', href: '#/habits' }, own.length ? 'All my habits, add another' : 'Add your own habit, for example reading'));
  const sunday = letterOnHome(day, hhmm(now)) ? h('p', { class: 'planlink' }, h('a', { href: '#/letter' }, 'A letter about your week')) : null;
  const links = h('section', null, h('h2', null, 'If you want'), h('ul', { class: 'rows links' }, [['meditate', 'sun', 'Meditate'], ['meds', 'done', 'Medicine reminders'], ['reminders', 'week', 'Reminders'], ['pressure', 'progress', 'Blood pressure'], ['doctor', 'moves', 'For my doctor'], ['friends', 'today', 'Friends'],
    ...(set.figure === 'woman' || cycleState(st, day).day ? [['period', 'water', 'Period']] : []), ['quit', 'quit', 'Quit a habit']]
    .map(([to, pic, name]) => h('li', null, h('a', { href: `#/${to}` }, icon(pic, 22), name)))));

  const careful = set.gentle && !set.gentleSeen
    ? h('div', { class: 'note' }, h('p', null, 'Keep a hand near something steady. Stop with chest pain, dizziness or short breath, and ask your doctor before you start.'),
      button('I understand', () => { store.set('gentleSeen', true); }, 'primary')) : null;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const safari = ios && navigator.standalone === false
    ? h('section', { class: 'note card' }, h('h2', null, 'Put this on your Home Screen'),
      h('p', null, 'Tap the page button beside the address, then Share, then Add to Home Screen. If you do not see it, tap View More first. The Home Screen app keeps its own data, so set it up there.')) : null;

  root.append(
    store.lastError ? h('p', { class: 'warn', role: 'alert' }, store.lastError) : '',
    careful || '',
    h('div', { class: 'cols' }, h('div', null, doses.length ? medicine : '', hero, tired || '', doses.length ? '' : medicine || '', reminders || '', next || '', missedLine || ''), h('div', null, safari || '', ctx.desk.panel(), easy || '', tooMuch || '')),
    h('div', { class: 'strip' }, tiles(st, now).map(tile)), change,
    h('div', { class: 'cols' },
      h('div', null, whole, h('p', { class: 'planlink' }, h('a', { href: '#/plan' }, now.getDay() === 0 ? 'Plan the next week' : 'Choose what you do and when')), more),
      h('div', null, sunday || '', mineToo, chart, links, retest || '', backup || '', syncLine || '')),
  );
}
