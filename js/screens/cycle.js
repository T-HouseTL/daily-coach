// Period tracker: tap the days, see the cycle day and when the next one is likely.
import { h, button, field, section, toast } from '../ui.js';
import { addDays, dateKey } from '../core.js';
import { mondayOf } from '../plan.js';
import { settingsOf, entry } from '../data.js';
import { cycleState, FLOW, FEEL } from '../cycle.js';

const date = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
let month = null, picked = null, opened = '';

export function cycle(root, ctx) {
  const { store } = ctx, today = dateKey(new Date()), set = settingsOf(store.state);
  if (ctx.fresh || opened !== today) { month = today.slice(0, 7); picked = today; opened = today; }
  const s = cycleState(store.state, today, set.cycleUsual);
  const note = () => words.value.trim();
  // A note that is typed but not saved goes along with the next tap.
  const keep = () => { if (note() !== (feel.note || '')) store.put(picked, 'feel', { list, note: note() }); };
  const put = (id, data) => { if (id !== 'feel') keep(); if (!(data ? store.put(picked, id, data) : store.remove(picked, id))) toast(store.lastError || 'Not saved'); ctx.rerender(); };

  root.append(h('h1', null, 'Period'),
    s.day ? h('section', { class: 'now' }, h('h2', null, s.now ? `Period, day ${s.day}` : `Cycle day ${s.day}`),
      s.typical ? h('p', null, s.late ? `Later than usual by ${s.late} ${s.late === 1 ? 'day' : 'days'}.` : `Next period: likely ${date(s.from)} to ${date(s.to)}.`) : h('p', null, 'Mark the next period too, or set your usual length below, and you see when the next one is likely.'),
      s.lengths.length ? h('p', { class: 'quiet' }, `Usual length ${s.typical} days, from ${s.lengths.length} ${s.lengths.length === 1 ? 'cycle' : 'cycles'}.`) : null)
      : h('p', null, 'Tap the first day of your last period, then choose how heavy it was.'));

  const [y, m] = month.split('-').map(Number), first = `${month}-01`, end = dateKey(new Date(y, m, 0, 12));
  const move = (n) => { keep(); month = dateKey(new Date(y, m - 1 + n, 1, 12)).slice(0, 7); ctx.rerender(); };
  const days = [];
  for (let d = mondayOf(first); d <= end || days.length % 7; d = addDays(d, 1)) days.push(d);
  root.append(h('section', { class: 'cal' }, h('div', { class: 'row' }, button('Back', () => move(-1), '', { 'aria-label': 'Month before' }), h('h2', { class: 'grow' }, new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })),
    month <= today.slice(0, 7) ? button('Next', () => move(1), '', { 'aria-label': 'Month after' }) : null),
  h('div', { class: 'month' }, ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((x) => h('span', { class: 'quiet', 'aria-hidden': 'true' }, x)), days.map((d) => {
    const flow = entry(store.state, d, 'period')?.flow, likely = s.next && !s.late && d >= s.from && d <= s.to && d > today;
    return h('button', { type: 'button', class: flow ? `flow ${flow}` : likely ? 'likely' : '', disabled: d.slice(0, 7) !== month || d > today, 'aria-pressed': String(d === picked), 'aria-label': `${date(d)}${flow ? `, ${FLOW[flow]}` : likely ? ', period likely' : ''}`, onclick: () => { keep(); picked = d; ctx.rerender(); } }, String(Number(d.slice(8))));
  })), h('p', { class: 'quiet' }, 'Filled is a period day. A dashed ring is when the next one is likely.')));

  const flow = entry(store.state, picked, 'period')?.flow, feel = entry(store.state, picked, 'feel') || {};
  const words = h('input', { type: 'text', maxlength: 120, value: feel.note || '', placeholder: 'Anything else', 'aria-label': 'Note for this day' });
  const list = feel.list || [];
  const seg = (name, items, on, tap) => h('div', { class: 'seg', role: 'group', 'aria-label': name }, items.map(([id, t]) => h('button', { type: 'button', 'aria-pressed': String(on(id)), onclick: () => tap(id) }, t)));
  root.append(section(picked === today ? 'Today' : date(picked), h('p', null, 'Bleeding'), seg('Bleeding', Object.entries(FLOW), (id) => id === flow, (id) => put('period', id === flow ? null : { flow: id })),
    h('p', null, 'How you feel'), seg('How you feel', FEEL.map((x) => [x, x]), (x) => list.includes(x), (x) => put('feel', { note: note(), list: list.includes(x) ? list.filter((o) => o !== x) : [...list, x] })),
    h('div', { class: 'row' }, words, button('Save note', () => put('feel', { list, note: note() })))));

  const usual = h('input', { type: 'number', inputmode: 'numeric', min: 15, max: 60, value: set.cycleUsual || '' });
  const saveUsual = () => { const n = Math.round(Number(usual.value)); if (usual.value && !(n >= 15 && n <= 60)) { toast('Type a number from 15 to 60.'); return; } keep(); store.set('cycleUsual', usual.value ? n : null); ctx.rerender(); };
  if (s.list.length > 1) root.append(section('Past periods', h('ul', { class: 'rows' }, s.list.slice(-6).reverse().map((p) => h('li', null, h('span', { class: 'grow' }, date(p.start)), h('span', null, `${p.days} ${p.days === 1 ? 'day' : 'days'}`))))));
  root.append(field('Your usual cycle in days, if you know it', usual), button('Save length', saveUsual),
    h('p', { class: 'quiet' }, `This is an estimate. Never use it to avoid or plan a pregnancy. ${ctx.sync.on ? 'Sync is on, so your days also go to your private sync file on GitHub.' : 'Your days stay in this app and in the backups you make.'} See a doctor if bleeding is very heavy, if it stops for three months, or if something worries you.`));
}
