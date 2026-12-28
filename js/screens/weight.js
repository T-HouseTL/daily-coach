// Weigh-in, goal, trend, and the link to the phone's health app.
import { h, s, button, field, section, toast } from '../ui.js';
import { dateKey, addDays, daysBetween, healthFlags, weightTrend, weightPlan, weightRate, weightGoalProblem, PACES } from '../core.js';
import { settingsOf, weights, entry } from '../data.js';
import { healthLink } from './healthlink.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const show = (kg) => kg.toFixed(1);
const long = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const short = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const draft = {}; // what is typed stays when the screen redraws

function chart(list, goal, today) {
  const pts = list.filter((x) => x.day >= addDays(today, -89));
  if (pts.length < 2) return null;
  const W = 340, H = 180, L = 34, R = 10, T = 14, B = 24;
  const first = pts[0].day, span = Math.max(1, daysBetween(first, today));
  const all = [...pts.map((p) => p.kg), ...(goal ? [goal] : [])];
  const lo = Math.floor(Math.min(...all) - 0.5), hi = Math.ceil(Math.max(...all) + 0.5);
  const x = (day) => L + (W - L - R) * daysBetween(first, day) / span;
  const y = (kg) => T + (H - T - B) * (hi - kg) / (hi - lo);
  const read = h('p', { class: 'quiet', role: 'status' }, 'Line: 7-day average. Dots: each weigh-in. Touch the chart to read a day.');
  const text = (tx, ty, str, anchor = 'start') => s('text', { x: tx, y: ty, 'text-anchor': anchor, class: 'chart-text' }, str);
  const mark = s('line', { y1: T, y2: H - B, class: 'chart-mark', visibility: 'hidden' });
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `Weight from ${short(first)} to today. The numbers are in the list below.` },
    ...[hi, (hi + lo) / 2, lo].flatMap((kg) => [s('line', { x1: L, x2: W - R, y1: y(kg), y2: y(kg), class: 'chart-grid' }), text(L - 6, y(kg) + 4, String(kg), 'end')]),
    ...(goal ? [s('line', { x1: L, x2: W - R, y1: y(goal), y2: y(goal), class: 'chart-goal' }), text(W - R, y(goal) - 5, `Goal ${show(goal)}`, 'end')] : []),
    text(L, H - 6, short(first)), text(W - R, H - 6, 'Today', 'end'), mark,
    ...pts.map((p) => s('circle', { cx: x(p.day), cy: y(p.kg), r: 2.5, class: 'chart-dot' })),
    s('polyline', { points: pts.map((p) => `${x(p.day).toFixed(1)},${y(weightTrend(list, p.day)).toFixed(1)}`).join(' '), class: 'chart-line' }));
  const pick = (e) => {
    const box = svg.getBoundingClientRect(), at = (e.clientX - box.left) * W / box.width;
    const p = pts.reduce((a, b) => (Math.abs(x(b.day) - at) < Math.abs(x(a.day) - at) ? b : a));
    mark.setAttribute('x1', x(p.day)); mark.setAttribute('x2', x(p.day)); mark.setAttribute('visibility', 'visible');
    read.textContent = `${short(p.day)}: ${show(p.kg)} kg, average ${show(weightTrend(list, p.day))} kg`;
  };
  svg.addEventListener('pointerdown', pick);
  svg.addEventListener('pointermove', pick);
  return h('div', null, svg, read);
}

export function weight(root, ctx) {
  const { store } = ctx;
  const st = store.state, set = settingsOf(st), today = dateKey(new Date());
  root.append(h('h1', null, 'Weight'));
  if (healthFlags(set.health).noWeight) {
    root.append(h('p', null, 'The weight goal and the weigh-in are off because of your health answers. A doctor or dietitian is the right guide here.'),
      h('a', { href: '#/settings' }, 'Health answers in Settings'));
    return;
  }
  const list = weights(st);
  const trend = weightTrend(list, list.at(-1)?.day);
  const num = (key, min, max, value) => h('input', { type: 'number', inputmode: 'decimal', min, max, step: 0.1, value: draft[key] ?? value ?? '', oninput: (e) => { draft[key] = e.target.value; } });
  const val = (key, value) => Number(draft[key] ?? value ?? '');

  if (trend) {
    const plan = set.weightGoal ? weightPlan({ trend, goal: set.weightGoal, pace: set.weightPace, today }) : null;
    const rate = weightRate(list);
    root.append(h('section', { class: 'now' },
      h('p', { class: 'quiet' }, 'Average of the last 7 days'), h('p', { class: 'weight-now' }, `${show(trend)} kg`),
      plan ? h('p', null, plan.done ? `Goal ${show(set.weightGoal)} kg reached. Hold it: same meals, same training.`
        : `${show(plan.left)} kg to go. At ${plan.pace.toFixed(2)} kg a week you reach ${show(set.weightGoal)} kg about ${long(plan.date)}.`) : null,
      rate === null ? null : h('p', { class: 'quiet' }, Math.abs(rate) < 0.05 ? 'Steady over the last weeks.' : `Measured: ${rate < 0 ? 'losing' : 'gaining'} ${Math.abs(rate).toFixed(2)} kg a week.`)),
    rate !== null && rate < -0.01 * trend ? h('p', { class: 'warn', role: 'alert' }, 'You are losing more than 1% a week. That costs muscle. Eat more, protein first.') : '');
  }

  const mine = entry(st, today, 'weight');
  const note = h('p', { class: 'warn', role: 'alert' });
  root.append(section(mine ? 'Weighed today' : 'Weigh-in',
    h('p', { class: 'quiet' }, mine ? `${show(mine.kg)} kg${mine.src === 'health' ? ', from Health' : ''}. Type a new number to change it.` : 'In the morning, after the toilet, before water. One day up or down is mostly water; the average counts.'),
    field('Weight in kg', num('kg', 30, 300)),
    button('Save weight', () => {
      const kg = val('kg');
      if (!(kg >= 30 && kg <= 300)) { note.textContent = 'Type a number between 30 and 300.'; return; }
      if (!store.put(today, 'weight', { kg: Math.round(kg * 10) / 10, src: 'me' })) { note.textContent = store.lastError; return; }
      delete draft.kg;
      toast('Weight saved.');
      ctx.rerender();
    }, 'primary'), note));

  root.append(h('p', { class: 'planlink' }, h('a', { href: '#/food' }, 'Calories and protein')));

  const picture = chart(list, set.weightGoal, today);
  if (picture) root.append(section('Last 90 days', picture));

  const goalNote = h('p', { class: 'warn', role: 'alert' });
  root.append(section('Goal',
    field('Goal weight in kg', num('goal', 30, 300, set.weightGoal)),
    field('Height in cm', num('height', 120, 230, set.height), 'Only used to stop a goal that is too low for you.'),
    field('Pace', h('select', { onchange: (e) => { store.set('weightPace', Number(e.target.value)); ctx.rerender(); } },
      PACES.map(([v, label]) => h('option', { value: v, selected: set.weightPace === v }, label)))),
    h('div', { class: 'row' }, button('Save goal', () => {
      const goal = val('goal', set.weightGoal), height = val('height', set.height);
      const problem = weightGoalProblem({ goal, height, now: trend });
      if (problem) { goalNote.textContent = problem; return; }
      if (!(store.set('height', height) && store.set('weightGoal', goal))) { goalNote.textContent = store.lastError; return; }
      delete draft.goal; delete draft.height;
      toast('Goal saved.');
      ctx.rerender();
    }, 'primary'), set.weightGoal ? button('Remove goal', () => { delete draft.goal; store.set('weightGoal', null); ctx.rerender(); }, 'plain') : null), goalNote,
    h('p', { class: 'quiet' }, 'The plan never goes faster than 1% of your weight a week.')));

  root.append(section('Reminder',
    field('Weigh in', h('select', { onchange: (e) => { store.set('weighEvery', e.target.value); ctx.rerender(); } },
      [['daily', 'Every morning'], ['weekly', 'Once a week'], ['off', 'No reminder']].map(([v, l]) => h('option', { value: v, selected: set.weighEvery === v }, l)))),
    set.weighEvery === 'weekly' ? field('Day', h('select', { onchange: (e) => store.set('weighDay', Number(e.target.value)) }, DAYS.map((d, i) => h('option', { value: i, selected: set.weighDay === i }, d)))) : null,
    h('p', { class: 'quiet' }, 'It is the first item on Today. For an alert on the phone, add the calendar file again: ', h('a', { href: '#/settings' }, 'Settings'), '.')));

  root.append(healthLink(ctx));
  root.append(section('Android Health',
    h('p', null, 'Health Connect opens only to installed Android apps, and this is a web app. On Android, type the weight here.')));

  if (list.length) root.append(section('Weigh-ins', h('ul', { class: 'rows' }, list.slice(-30).reverse().map((w) => h('li', null,
    h('span', { class: 'grow' }, short(w.day), w.src === 'health' ? h('small', null, ' from Health') : null), h('span', null, `${show(w.kg)} kg`),
    button('Remove', () => { store.remove(w.day, 'weight'); ctx.rerender(); }, 'plain'))))));
}
