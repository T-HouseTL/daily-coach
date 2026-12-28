import { h } from '../ui.js';
import { week } from '../tiles.js';

// Seven bars, one a day. A day with every habit done stands in the signal colour.
export const weekChart = (st, day) => h('ol', { class: 'week' }, week(st, day).map((d) => {
  const name = new Date(`${d.day}T12:00`).toLocaleDateString('en-GB', { weekday: 'short' });
  return h('li', { 'aria-label': `${name}: ${d.of ? `${d.done} of ${d.of} habits done` : 'nothing planned'}` },
    h('span', { class: d.of && d.done >= d.of ? 'col full' : 'col' }, h('span', { style: `transform: scaleY(${d.of ? (d.done / d.of).toFixed(3) : 0})` })),
    h('span', { class: 'quiet' }, d.of ? `${d.done}/${d.of}` : '0'), h('span', { class: 'quiet' }, name));
}));
