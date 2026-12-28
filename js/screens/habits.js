// My habits: add as many as you want, in your own words, and count them in your own unit.
import { h, button, field, section, toast } from '../ui.js';
import { dateKey } from '../core.js';
import { settingsOf } from '../data.js';
import { listOf, withVersion, ended } from '../dated.js';
import { ownHabits, everOwn, spanOf, ownState, ownOn, lastOwn, streak, quickStep, isTick, goalText, cleanHabit, EXAMPLES, PER } from '../own.js';

export function addOwn(ctx, x, n) {
  const ok = ctx.store.put(dateKey(new Date()), `own-${Date.now()}`, { h: x.id, n });
  if (!ok) toast(ctx.store.lastError);
  return ok;
}
// One line for Home and for this screen: the name, how far you are and one tap to add.
export function habitLine(ctx, x, day) {
  const s = ownState(ctx.store.state, x, day), step = quickStep(x);
  return h('li', null, h('div', { class: 'grow' }, x.name, h('span', { class: 'quiet block-text' }, isTick(x) ? (s.done ? 'Done' : goalText(x)) : `${s.got} of ${goalText(x)}`),
    h('span', { class: 'bar', 'aria-hidden': 'true' }, h('span', { style: `transform: scaleX(${s.share.toFixed(3)})` }))),
  isTick(x) && s.done ? null : button(isTick(x) ? 'Done' : `Add ${step}`, () => { addOwn(ctx, x, step); ctx.rerender(); }, '', { 'aria-label': isTick(x) ? `${x.name}: done` : `${x.name}: add ${step} ${x.unit}` }));
}

const open = new Set();
let drafts = {}; // half-typed forms outlive a redraw of the page
export function habits(root, ctx) {
  const { store } = ctx, day = dateKey(new Date()), list = ownHabits(store.state);
  if (ctx.fresh) { drafts = {}; open.clear(); }
  const save = (x) => { if (!store.set(`habit-${x.id}`, x)) toast(store.lastError); delete drafts[x.id]; ctx.rerender(); };
  const whole = (id) => listOf(settingsOf(store.state), 'habit-').find((o) => o.id === id);
  root.append(h('h1', null, 'My habits'));

  const form = (key, saved, label, done) => {
    const x = drafts[key] || saved;
    const name = h('input', { type: 'text', maxlength: 40, value: x.name || '', placeholder: 'Anything, in your own words' });
    const goal = h('input', { type: 'number', inputmode: 'decimal', min: 0.1, step: 'any', value: x.goal || 1 });
    const unit = h('input', { type: 'text', maxlength: 20, value: x.unit || '', placeholder: 'minutes, pages, books' });
    const per = h('select', null, Object.entries(PER).map(([id, t]) => h('option', { value: id }, t)));
    per.value = x.per || 'day';
    const note = h('p', { class: 'quiet', role: 'status' });
    const keep = () => { drafts[key] = { name: name.value, goal: goal.value, unit: unit.value, per: per.value }; };
    return { fill: (e) => { name.value = e.name; goal.value = e.goal; unit.value = e.unit; per.value = e.per; keep(); }, el: h('div', { class: 'more', oninput: keep, onchange: keep }, field('Name', name),
      h('div', { class: 'four' }, field('Goal', goal), field('Unit, if any', unit)), field('How often', per),
      button(label, () => { const v = cleanHabit({ name: name.value, goal: goal.value, unit: unit.value, per: per.value }); if (v.error) note.textContent = v.error; else { delete drafts[key]; done(v); } }, 'primary'), note) };
  };

  for (const x of list) {
    const n = h('input', { type: 'number', inputmode: 'decimal', step: 'any', min: 0 });
    const last = lastOwn(store.state, x.id, ...spanOf(x.per, day)), run = streak(store.state, x, day);
    let sure = false;
    const gone = button('Remove from my list', () => { if (!sure) { sure = true; gone.textContent = 'Tap again to remove'; return; } save(ended(whole(x.id), day)); }, 'plain');
    root.append(h('section', { class: 'habit' }, h('ul', { class: 'rows' }, habitLine(ctx, x, day)),
      run > 1 ? h('p', { class: 'quiet' }, `${run} days in a row.`) : null,
      h('details', { open: open.has(x.id), ontoggle: (e) => (e.target.open ? open.add(x.id) : open.delete(x.id)) }, h('summary', null, 'Another amount, or change it'),
        h('div', { class: 'more' }, isTick(x) ? null : h('div', { class: 'row' }, field(`Add ${x.unit || 'times'}`, n), button('Add', () => { const v = Math.round(Number(n.value) * 10) / 10; if (!(v > 0)) { toast('Type an amount of 0.1 or more.'); return; } addOwn(ctx, x, v); ctx.rerender(); })),
          last ? button(`Undo the last ${isTick(x) ? 'tick' : `${last.n} ${x.unit}`}${last.day === day ? '' : `, ${new Date(`${last.day}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}`, () => { store.remove(last.day, last.id); ctx.rerender(); }, 'plain') : null,
          x.per !== 'day' && !isTick(x) ? h('p', { class: 'quiet' }, `Today: ${ownOn(store.state, x.id, day)} ${x.unit}`) : null,
          form(x.id, x, 'Save changes', (v) => save(withVersion(whole(x.id), v, day))).el, gone))));
  }
  const fresh = form('fresh', {}, 'Add habit', (v) => save(withVersion({ id: `h${Date.now()}`, versions: [] }, v, day)));
  const gone = everOwn(store.state, day).filter((x) => x.off);
  root.append(section(list.length ? 'Add another' : 'Add your first habit', h('div', { class: 'row wrap ideas' }, EXAMPLES.filter((e) => !list.some((x) => x.name === e.name)).map((e) => button(`${e.name}, ${goalText(e).toLowerCase()}`, () => fresh.fill(e)))), fresh.el),
    gone.length ? h('details', { class: 'more' }, h('summary', null, 'Removed habits'), h('ul', { class: 'rows' }, gone.map((x) => h('li', null, h('span', { class: 'grow' }, x.name),
      button('Bring back', () => { const { id, off, from, ...v } = x; save(withVersion(whole(id), v, day)); }, '', { 'aria-label': `Bring back ${x.name}` }))))) : '',
    h('p', null, h('a', { href: '#/quit' }, 'Quit a habit instead')));
}
