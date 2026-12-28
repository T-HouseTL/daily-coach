// Reminders: a name, a date and how often. Several can be typed in one go.
import { h, button, field, section, toast } from '../ui.js';
import { dateKey } from '../core.js';
import { settingsOf } from '../data.js';
import { listOf, withVersion, ended } from '../dated.js';
import { CATEGORIES, REPEATS, EARLY, cleanReminder, mostBefore, fromReminderRows, remindersAt, marksOf, markId, waiting } from '../reminders.js';

const early = (n) => (n ? `${n} ${n === 1 ? 'day' : 'days'} before` : 'On the day');
const long = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
let serial = 0;
let typed = null; // the new rows, kept until they are saved, also when you leave the page
let shown = 'All';
const forms = new Map(); // open change forms by reminder
const key = () => `r${Date.now().toString(36)}${serial++}`;

export function reminders(root, ctx) {
  const { store } = ctx, today = dateKey(new Date());
  const now = remindersAt(settingsOf(store.state), today), marks = marksOf(store.state);
  const whole = (id) => listOf(settingsOf(store.state), 'remind-').find((x) => x.id === id);
  const save = (list, text) => {
    const ok = store.setAll(list.map((x) => [`remind-${x.id}`, x]));
    toast(ok ? `${text} If you use the calendar file, delete the old calendar and add the file again.` : store.lastError);
    if (ok) ctx.rerender();
    return ok;
  };
  const text = (value, label, hint, max = 40) => h('input', { type: 'text', maxlength: max, value: value || '', 'aria-label': label, placeholder: hint });
  const pick = (value, options, label) => {
    const el = h('select', { 'aria-label': label }, options.map(([v, l]) => h('option', { value: v }, l)));
    el.value = String(value);
    return el;
  };
  const category = (value) => pick(value, CATEGORIES.map((c) => [c, c]), 'Category');
  const shared = (r) => {
    const s = {
      repeat: pick(r?.repeat || 'month', Object.entries(REPEATS), 'How often'),
      time: h('input', { type: 'time', value: r?.time || '09:00', 'aria-label': 'Time' }),
      before: pick(r?.before ?? 0, EARLY.map((n) => [n, early(n)]), 'Tell me'),
    };
    // An early notice longer than the time between two dates cannot be chosen.
    const limit = () => {
      const most = mostBefore(s.repeat.value);
      for (const o of s.before.options) o.disabled = Number(o.value) > most;
      if (Number(s.before.value) > most) s.before.value = String(most);
    };
    s.repeat.addEventListener('change', limit);
    limit();
    return s;
  };
  const fields = (s) => [h('div', { class: 'four' }, field('How often', s.repeat), field('Time', s.time), field('Tell me', s.before))];
  const values = (s) => ({ repeat: s.repeat.value, time: s.time.value, before: Number(s.before.value) });
  // A subscription is worth knowing about some days ahead.
  const kindFor = (s, value) => {
    const el = category(value);
    el.addEventListener('change', () => { if (el.value === 'Subscriptions' && s.before.value === '0' && mostBefore(s.repeat.value) >= 3) s.before.value = '3'; });
    return el;
  };
  const row = (s) => ({ id: key(), name: text('', 'Name', 'Name'), category: kindFor(s, typed?.rows.at(-1)?.category.value || 'Bills'), amount: text('', 'Amount, if any', '12.90 a month', 30), date: h('input', { type: 'date', min: today, 'aria-label': 'Next date' }) });

  const edit = (r, next) => {
    const s = shared(r), kind = kindFor(s, r.category), name = text(r.name, 'Name', 'Name'), amount = text(r.amount, 'Amount, if any', '12.90 a month', 30);
    const date = h('input', { type: 'date', value: next || r.date }), note = h('p', { class: 'quiet', role: 'status' });
    return h('div', { class: 'more' }, field('Name', name), field('Category', kind), field('Amount, if any', amount), field('Next date', date), fields(s), button('Save changes', () => {
      const v = cleanReminder({ name: name.value, amount: amount.value, date: date.value, category: kind.value, ...values(s) }, dateKey(new Date()), next || r.date);
      if (v.error) { note.textContent = v.error; return; }
      // An unchanged date keeps the first one, so a month end stays a month end.
      if (date.value === next && v.repeat === r.repeat) v.date = r.date;
      save([withVersion(whole(r.id), v, dateKey(new Date()))], 'Saved.');
    }, 'primary'), note);
  };

  const add = () => {
    if (!typed) { const s = shared(null); typed = { s, rows: [row(s)] }; }
    const { s, rows } = typed, list = h('div', { class: 'medlines' }), note = h('p', { class: 'quiet', role: 'status' });
    const draw = () => list.replaceChildren(...rows.map((r, i) => h('div', { class: 'medrow' }, h('span', { class: 'quiet' }, 'Name'), r.name, h('span', { class: 'quiet' }, 'Category'), r.category,
      h('span', { class: 'quiet' }, 'Next date'), r.date, h('span', { class: 'quiet' }, 'Amount'), r.amount,
      rows.length > 1 ? button('Remove', () => { rows.splice(i, 1); draw(); }, 'plain', { 'aria-label': `Remove row ${i + 1}` }) : null)));
    draw();
    return h('div', { class: 'more' }, fields(s), list,
      button('Add another', () => { if (rows.length >= 24) { note.textContent = 'Save these first, then add more.'; return; } rows.push(row(s)); draw(); rows.at(-1).name.focus(); }),
      button('Save', () => {
        const r = fromReminderRows(rows.map((x) => ({ name: x.name.value, category: x.category.value, amount: x.amount.value, date: x.date.value })), values(s), today);
        const ids = rows.filter((x) => x.name.value.trim() || x.amount.value.trim() || x.date.value).map((x) => x.id); // the same ones on a second try
        if (r.error) { note.textContent = r.error; return; }
        const kept = typed;
        typed = null;
        if (!save(r.list.map((v, i) => withVersion({ id: ids[i], versions: [] }, v, today)), r.list.length > 1 ? `${r.list.length} reminders saved.` : 'Saved.')) typed = kept;
      }, 'primary'), note);
  };

  root.append(h('h1', null, 'Reminders'), h('p', null, 'Bills, subscriptions and anything with a date. They show on Home when they are due.'));
  if (now.length) {
    root.append(h('div', { class: 'seg', role: 'group', 'aria-label': 'Category' }, ['All', ...CATEGORIES].map((c) => h('button', {
      type: 'button', 'aria-pressed': String(c === shown), onclick: () => { shown = c; ctx.rerender(); },
    }, c))));
  }
  // An open form stays as it was typed while the page is drawn again.
  if (ctx.fresh) forms.clear();
  const changing = (r, next, gone) => {
    const as = JSON.stringify([r, next]);
    if (!forms.get(r.id)?.el.open || forms.get(r.id).as !== as) forms.set(r.id, { as, el: h('details', null, h('summary', null, 'Change'), edit(r, next), gone) });
    return forms.get(r.id).el;
  };
  for (const r of now.filter((x) => shown === 'All' || x.category === shown)) {
    const next = waiting(r, marks, today);
    const answered = Object.values(marks).filter((m) => m.id.startsWith(`rem-${r.id}-`) && m.id === markId(r.id, m.id.slice(-10))).sort((a, b) => b.t - a.t)[0];
    let sure = false;
    const gone = button('Remove', () => { if (!sure) { sure = true; gone.textContent = 'Tap again to remove'; return; } save([ended(whole(r.id), dateKey(new Date()))], 'Removed.'); }, 'plain');
    root.append(section(r.name, h('p', null, [r.category, r.amount, REPEATS[r.repeat].toLowerCase(), next ? `next ${long(next)} at ${r.time}` : 'all done'].filter(Boolean).join(', ')),
      answered ? button(`Undo the last answer, ${long(answered.id.slice(-10))}`, () => { if (!store.remove(answered.day, answered.id)) toast(store.lastError); ctx.rerender(); }, 'plain') : null,
      changing(r, next, gone)));
  }
  root.append(section(now.length ? 'Add more' : 'Add your reminders', add()),
    h('p', { class: 'quiet' }, 'This page rings only while the app is open. For a closed phone, add the calendar file in ', h('a', { href: '#/settings' }, 'Settings'), '.'));
}
