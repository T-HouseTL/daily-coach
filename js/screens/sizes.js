// The weekly measurements on Progress.
import { h, button, field, section, toast } from '../ui.js';
import { settingsOf } from '../data.js';
import { sizeId, noSizes, SIZES, sizeList, thisWeek, cleanSizes, under18, bodyNumbers } from '../sizes.js';

const short = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
let opened = false; // so does an open form
const draft = {}; // what is typed stays when the screen redraws

export function sizeSection(ctx, day) {
  if (ctx.fresh) opened = false;
  const st = ctx.store.state, set = settingsOf(st);
  if (noSizes(settingsOf(st), day)) return '';
  const note = h('p', { class: 'quiet', role: 'status' });
  const num = (key, min, max) => h('input', { type: 'number', inputmode: 'decimal', min, max, step: 0.5, value: draft[key] ?? '', oninput: (e) => { draft[key] = e.target.value; } });
  const latest = SIZES.map(([name, label]) => [label, sizeList(st, name).at(-1), name]).filter(([, x]) => x);
  const due = SIZES.filter(([name]) => !thisWeek(st, name, day));
  const numbers = bodyNumbers(st, day);
  const save = () => {
    const r = cleanSizes(draft);
    if (r.error) { note.textContent = r.error; return; }
    for (const [id, cm] of r.list) if (!ctx.store.put(day, id, { cm })) { note.textContent = ctx.store.lastError; return; }
    for (const [name] of SIZES) delete draft[name];
    ctx.rerender();
  };
  const height = !set.height && !under18(set, day) ? h('div', null, field('Height in cm, for waist to height', num('height', 120, 230)), button('Save height', () => {
    const v = Number(draft.height);
    if (!(v >= 120 && v <= 230)) { note.textContent = 'Type your height in cm, between 120 and 230.'; return; }
    if (!ctx.store.set('height', v)) { note.textContent = ctx.store.lastError; return; }
    delete draft.height;
    ctx.rerender();
  })) : null;
  return section('Measurements, once a week',
    latest.length ? h('ul', { class: 'rows' }, latest.map(([label, x, name]) => h('li', null, h('span', { class: 'grow' }, label, h('span', { class: 'quiet block-text' }, short(x.day))), h('span', null, `${x.cm} cm`),
      button('Remove', () => { if (!ctx.store.remove(x.day, sizeId(name))) toast(ctx.store.lastError); ctx.rerender(); }, 'plain', { 'aria-label': `Remove ${label}, ${x.cm} cm` }))))
      : h('p', null, 'Measure in the morning. Waist at the navel, after breathing out.'),
    numbers.ratio ? h('p', null, `Waist to height ${numbers.ratio}. Aim for a waist under half your height.`) : null,
    numbers.bmi ? h('p', { class: 'quiet' }, `BMI ${numbers.bmi}. BMI cannot tell muscle from fat.`) : null,
    due.length ? h('details', { open: opened || !latest.length || Object.values(draft).some(Boolean), ontoggle: (e) => { opened = e.target.open; } }, h('summary', null, 'Measure this week'),
      h('div', { class: 'four' }, due.map(([name, label]) => field(`${label}, cm`, num(name, 20, 250)))), button('Save measurements', save))
      : h('p', { class: 'quiet' }, 'Done for this week. Next on Monday.'),
    height, note);
}
