import { h, button, field, section, icon } from '../ui.js';
import { dateKey, mondayOf, addDays, healthFlags } from '../core.js';
import { settingsOf, testHistory, breathMedian, breathResults, allDays, entry } from '../data.js';
import { habitTable, goals } from '../habits.js';
import { PERIODS, review } from '../periods.js';
import { trend } from './trend.js';
import { weekChart } from './weekchart.js';

const short = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export function testForm(ctx) {
  const day = dateKey(new Date());
  const push = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 300 });
  const plank = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 900 });
  const note = h('p', { class: 'quiet', role: 'status' });
  return h('div', null,
    field('Clean push-ups in a row', push), field('Longest plank, seconds', plank),
    button('Save test', () => {
      if (push.value === '' && plank.value === '') { note.textContent = 'Type at least one result.'; return; }
      const a = push.value === '' || ctx.store.put(day, 'test-pushup', { value: Math.max(0, Math.floor(Number(push.value))) });
      const b = plank.value === '' || ctx.store.put(day, 'test-plank', { value: Math.max(0, Math.floor(Number(plank.value))) });
      if (!(a && b)) note.textContent = ctx.store.lastError;
    }), note);
}

let back = 0; // how many weeks, months or years before now, kept while the app is open

const SAY = { done: 'done', part: 'partly', missed: 'not done', open: 'still open', free: 'not planned' };
const cell = (c, day) => h('td', { class: `h-${c.is}` }, h('span', { 'aria-label': `${short(day)}, ${SAY[c.is]}${c.text ? ` ${c.text}` : ''}`, role: 'img' },
  c.is === 'done' ? icon('done') : c.is === 'part' ? c.text : ''));

function goalsTable(st, day) {
  return h('table', { class: 'goals' },
    h('thead', null, h('tr', null, ['Goal', 'Now', 'Target'].map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', null, goals(st, day).map((g) => h('tr', null,
      h('th', { scope: 'row' }, g.href ? h('a', { href: g.href }, g.name) : g.name, h('small', null, g.note),
        g.share === null ? null : h('progress', { max: 1, value: g.share, 'aria-label': `${g.name}, ${Math.round(g.share * 100)} percent of the way` })),
      h('td', null, g.now), h('td', { class: 'quiet' }, g.goal)))));
}

const VIEW = 'daily-coach-progress-view';
const span = (a, b) => { const f = (d, y) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) }); return `${f(a, a.slice(0, 4) !== b.slice(0, 4))} to ${f(b, true)}`; };

function weekTable(st, day) {
  const t = habitTable(st, day, addDays(mondayOf(day), -7 * back));
  return [
    h('p', null, `${t.done} done, ${t.of} planned.`),
    h('table', { class: 'habits' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Habit'),
        t.days.map((d) => h('th', { scope: 'col', 'aria-label': short(d), class: d === day ? 'now-day' : false }, new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'narrow' }))),
        h('th', { scope: 'col' }, 'Week'))),
      h('tbody', null, t.rows.map((r) => h('tr', null,
        h('th', { scope: 'row' }, r.name, r.month === null ? null : h('small', null, `30 days: ${r.month}%`)),
        r.cells.map((c, i) => cell(c, t.days[i])), h('td', { class: 'sum' }, `${r.week.done}/${r.week.of}`))))),
    h('p', { class: 'quiet' }, 'A filled box is done. A number is how far you got. An empty box is not done, a dashed box is still open, a blank was not planned.'),
  ];
}

const longTable = (list) => h('table', { class: 'goals shares' },
  h('thead', null, h('tr', null, ['Habit', 'Kept', 'Before'].map((x) => h('th', { scope: 'col' }, x)))),
  h('tbody', null, list.map((r) => h('tr', null,
    h('th', { scope: 'row' }, r.name, h('small', null, `${r.done} of ${r.of} days`), h('progress', { max: 100, value: r.percent, 'aria-label': `${r.name}, kept on ${r.percent} percent of the days` })),
    h('td', null, `${r.percent}%`), h('td', { class: 'quiet' }, r.before === null ? 'none' : `${r.before}%`)))));

function periodBlock(ctx, day, redraw) {
  const st = ctx.store.state, saved = ctx.read(VIEW), kind = PERIODS[saved] ? saved : 'week';
  const r = review(st, kind, day, back);
  const go = (n) => { back = Math.max(0, back + n); redraw(); };
  return [
    h('div', { class: 'seg', role: 'group', 'aria-label': 'How far back' }, Object.entries(PERIODS).map(([id, p]) => h('button', {
      type: 'button', 'aria-pressed': String(id === kind), onclick: () => { ctx.write(VIEW, id); back = 0; redraw(); },
    }, p.name))),
    h('h3', null, span(r.from, r.to)),
    h('div', { class: 'row' }, r.first < r.from ? button('Earlier', () => go(1)) : null, back ? button('Later', () => go(-1)) : null),
    ...(kind === 'week' ? weekTable(st, day) : r.habits.length ? [longTable(r.habits)] : [h('p', null, 'No finished day in this time yet.')]),
    h('div', { class: 'trends' }, r.measures.map((m) => trend(m, PERIODS[kind].unit))),
  ];
}

export function progress(root, ctx) {
  const st = ctx.store.state;
  const day = dateKey(new Date());
  root.append(h('h1', null, 'Progress'));
  if (allDays(st).length) root.append(section('Your week', weekChart(st, day)));
  root.append(section('Goals', goalsTable(st, day)));
  const box = section('Habits and numbers');
  const draw = () => box.replaceChildren(box.firstChild, ...(allDays(st).length ? periodBlock(ctx, day, draw) : [h('p', null, 'Nothing recorded yet. Finish something on Today and it shows here.')]));
  draw();
  root.append(box);

  for (const [kind, title, unit] of [['pushup', 'Push-up tests', 'clean'], ['plank', 'Plank tests', 's']]) {
    const list = testHistory(st, kind).slice().reverse();
    root.append(section(title, list.length
      ? h('ul', { class: 'rows' }, list.map((x) => h('li', null, h('span', { class: 'grow' }, short(x.day)), h('span', null, x.guess ? `${x.value}, starting value` : `${x.value} ${unit}`))))
      : h('p', null, 'No test yet. Add one below.')));
  }
  root.append(section('New test', testForm(ctx)));

  const count = breathResults(st).length;
  root.append(section('Breath hold', count
    ? h('p', null, `Usual first urge: ${Math.round(breathMedian(st))} s, from ${count === 1 ? 'one hold' : `the last ${Math.min(7, count)} holds`}.`)
    : h('p', null, 'No holds yet. Start on the Breathe screen.')));

  const waists = allDays(st).map((d) => ({ d, cm: entry(st, d, 'waist')?.cm })).filter((x) => x.cm !== undefined).reverse();
  const thisWeek = waists[0] && waists[0].d >= mondayOf(day);
  const cm = h('input', { type: 'number', inputmode: 'decimal', min: 40, max: 250, step: 0.5 });
  const note = h('p', { class: 'quiet', role: 'status' });
  root.append(section('Waist, once a week',
    waists.length ? h('ul', { class: 'rows' }, waists.slice(0, 12).map((x) => h('li', null, h('span', { class: 'grow' }, short(x.d)), h('span', null, `${x.cm} cm`)))) : h('p', null, 'Measure at the navel, after breathing out, in the morning.'),
    thisWeek ? h('p', { class: 'quiet' }, 'Done for this week. Next on Monday.')
      : h('div', null, field('Waist in cm', cm), button('Save waist', () => {
        const v = Number(cm.value);
        if (!(v >= 40 && v <= 250)) { note.textContent = 'Type a number between 40 and 250.'; return; }
        if (!ctx.store.put(day, 'waist', { cm: v })) note.textContent = ctx.store.lastError;
      }), note)));
}
