// Sleep and steps: typed by hand, or from iPhone Health, where the watch writes too.
import { h, button, field, section, toast } from '../ui.js';
import { dateKey } from '../core.js';
import { settingsOf, entry, allDays } from '../data.js';
import { minutesBetween, hm, floorsText } from '../body.js';
import { healthLink } from './healthlink.js';

const short = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

let draft = {}; // numbers typed but not saved yet stay when the screen redraws

export function body(root, ctx) {
  if (ctx.fresh) draft = {};
  const { store } = ctx, st = store.state, set = settingsOf(st), day = dateKey(new Date());
  const put = (id, data) => { if (store.put(day, id, data)) delete draft[id]; else toast(store.lastError); ctx.rerender(); };
  const from = (e) => (e?.src === 'health' ? ', from Health' : '');
  const slept = entry(st, day, 'sleep'), walked = entry(st, day, 'steps'), climbed = entry(st, day, 'floors');
  const bed = h('input', { type: 'time', value: '23:00' }), up = h('input', { type: 'time', value: set.wake });
  const count = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 100000, value: draft.steps ?? walked?.n ?? '', oninput: (e) => { draft.steps = e.target.value; } });
  const floors = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 500, value: draft.floors ?? climbed?.n ?? '', oninput: (e) => { draft.floors = e.target.value; } });
  const goal = (key, options) => h('select', { onchange: (e) => { store.set(key, Number(e.target.value)); ctx.rerender(); } }, options.map(([v, l]) => h('option', { value: v, selected: set[key] === v }, l)));
  const list = (id, show) => allDays(st).filter((d) => entry(st, d, id)).reverse().slice(0, 14).map((d) => h('li', null, h('span', { class: 'grow' }, short(d), entry(st, d, id).src === 'health' ? h('small', null, ' from Health') : null), h('span', null, show(entry(st, d, id)))));
  const rows = (id, show) => { const x = list(id, show); return x.length ? h('details', null, h('summary', null, 'Last days'), h('ul', { class: 'rows' }, x)) : null; };

  root.append(h('h1', null, 'Sleep, steps and stairs'), h('p', null, h('a', { href: '#/progress' }, 'Week, month and year are on Progress')));
  root.append(section('Last night', h('p', { class: 'num' }, slept ? hm(slept.mins) : 'Not known yet'),
    slept ? h('p', { class: 'quiet' }, `Goal ${set.sleepGoal} h${from(slept)}`) : null,
    h('div', { class: 'pair' }, field('Fell asleep', bed), field('Woke up', up)),
    button('Save sleep', () => { const mins = minutesBetween(bed.value, up.value); if (bed.value && up.value && mins >= 10 && mins <= 1080) put('sleep', { mins }); else toast('Check the two times.'); }),
    field('Goal', goal('sleepGoal', [6, 7, 7.5, 8, 8.5, 9].map((x) => [x, `${x} hours`]))), h('p', { class: 'quiet' }, 'Adults need 7 hours or more.'), rows('sleep', (e) => hm(e.mins))));
  root.append(section('Steps today', h('p', { class: 'num' }, walked ? walked.n.toLocaleString('en-GB') : 'Not known yet'),
    walked ? h('p', { class: 'quiet' }, `Goal ${set.stepGoal.toLocaleString('en-GB')}${from(walked)}`) : null,
    field('Steps on your phone or watch', count),
    button('Save steps', () => { const n = Math.floor(Number(count.value)); if (count.value !== '' && n >= 0 && n <= 100000) put('steps', { n }); else toast('Type a number.'); }),
    field('Goal', goal('stepGoal', [4000, 5000, 6000, 7000, 8000, 10000, 12000].map((x) => [x, x.toLocaleString('en-GB')]))),
    h('p', { class: 'quiet' }, 'In a large 2025 review most of the health gain was reached near 7,000 steps a day.'), rows('steps', (e) => e.n.toLocaleString('en-GB'))));
  root.append(section('Stairs today', h('p', { class: 'num' }, climbed ? floorsText(climbed.n) : 'Not known yet'),
    climbed ? h('p', { class: 'quiet' }, `Goal ${set.floorGoal}${from(climbed)}`) : null,
    field('Floors climbed', floors),
    button('Save floors', () => { const n = Math.floor(Number(floors.value)); if (floors.value !== '' && n >= 0 && n <= 500) put('floors', { n }); else toast('Type a number between 0 and 500.'); }),
    field('Goal', goal('floorGoal', [3, 5, 10, 15, 20, 30].map((x) => [x, floorsText(x)]))), rows('floors', (e) => floorsText(e.n))));
  root.append(healthLink(ctx));
  root.append(section('Android', h('p', null, 'Health Connect opens only to installed Android apps, and this is a web app. On Android, type the numbers here.')));
}
