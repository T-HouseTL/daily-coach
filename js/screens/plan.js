// My plan: choose what you do, at what time and on which days; for every week or for one week.
import { h, button, field, check, toast } from '../ui.js';
import { addDays, dateKey } from '../core.js';
import { activities, changePlan, clearWeek, mondayOf, planFor, usualPlan } from '../plan.js';
import { settingsOf } from '../data.js';

const WEEK = [[1, 'Mo', 'Monday'], [2, 'Tu', 'Tuesday'], [3, 'We', 'Wednesday'], [4, 'Th', 'Thursday'], [5, 'Fr', 'Friday'], [6, 'Sa', 'Saturday'], [0, 'Su', 'Sunday']];
const daysText = (days) => (days.length === 7 ? 'every day' : days.length ? WEEK.filter(([d]) => days.includes(d)).map((x) => x[1]).join(' ') : 'no day chosen');
const short = (date) => new Date(`${date}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

let scope = 'usual';
const open = new Set();

export function plan(root, ctx) {
  const { store } = ctx, set = settingsOf(store.state), today = dateKey(new Date());
  const now = mondayOf(today), next = addDays(now, 7);
  if (scope !== 'usual' && scope !== now && scope !== next) scope = 'usual';
  const save = ({ key, value }) => { if (!store.set(key, value)) toast(store.lastError); ctx.rerender(); };
  const change = (id, x) => save(changePlan(settingsOf(store.state), scope, id, x, today));
  const own = scope !== 'usual' && set.planWeeks?.[scope];
  const list = activities(set, scope === 'usual' ? usualPlan(set, today) : planFor(set, scope));

  root.append(h('h1', null, 'My plan'), h('p', { class: 'quiet' }, 'Choose what you want to do and when. You can change it every week.'),
    h('div', { class: 'seg wrap', role: 'group', 'aria-label': 'Which week' }, [['usual', 'Every week'], [now, 'This week'], [next, 'Next week']].map(([v, label]) => h('button', {
      type: 'button', 'aria-pressed': String(scope === v), onclick: () => { scope = v; ctx.rerender(); },
    }, label))));
  if (scope !== 'usual') {
    root.append(h('p', null, own ? `The week of ${short(scope)} has its own plan.` : `The week of ${short(scope)} follows your usual plan. Change something here and only this week is different.`),
      own ? button('Back to my usual plan', () => save(clearWeek(settingsOf(store.state), scope))) : '');
  }

  root.append(h('ul', { class: 'plan' }, list.map((a) => {
    const time = h('input', { type: 'time', value: a.time, onchange: (e) => { if (e.target.value) change(a.id, { time: e.target.value }); } });
    return h('li', { class: a.on ? false : 'off' },
      check(a.name, a.on, (on) => change(a.id, { on })),
      a.on ? h('details', { open: open.has(a.id), ontoggle: (e) => (e.target.open ? open.add(a.id) : open.delete(a.id)) },
        h('summary', null, `${a.time}, ${daysText(a.days)}`),
        field('Time', time),
        h('div', { class: 'week7', role: 'group', 'aria-label': `Days for ${a.name}` }, WEEK.map(([d, label, name]) => h('button', {
          type: 'button', 'aria-pressed': String(a.days.includes(d)), 'aria-label': name,
          onclick: () => change(a.id, { days: a.days.includes(d) ? a.days.filter((x) => x !== d) : [...a.days, d].sort() }),
        }, label)))) : null,
      h('p', { class: 'quiet' }, a.hint ? `${a.hint}, ` : '', `about ${a.minutes} min`));
  })));
  root.append(h('p', { class: 'quiet' }, 'Weigh-in days are on the ', h('a', { href: '#/weight' }, 'Weight'), ' screen and meals on the ', h('a', { href: '#/fast' }, 'Fast'),
    ' screen. The calendar file follows Every week: add it again in ', h('a', { href: '#/settings' }, 'Settings'), ' after a change.'));
}
