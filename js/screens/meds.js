// Medicine: what, how much, when. Several can be typed in one go when they share their times.
import { h, button, field, section, toast, hhmm } from '../ui.js';
import { dateKey } from '../core.js';
import { settingsOf } from '../data.js';
import { feedbackOf } from '../sound.js';
import { cleanMed, fromRows, medTitle, medsAt, stamp, saveMed } from '../meds.js';
import { listOf, ended } from '../dated.js';

const WEEK = [[1, 'Mo', 'Monday'], [2, 'Tu', 'Tuesday'], [3, 'We', 'Wednesday'], [4, 'Th', 'Thursday'], [5, 'Fr', 'Friday'], [6, 'Sa', 'Saturday'], [0, 'Su', 'Sunday']];
const daysText = (d) => (d.length === 7 ? 'every day' : WEEK.filter(([n]) => d.includes(n)).map((x) => x[1]).join(' '));
let serial = 0;
let typed = null; // the new rows, kept until they are saved, also when you leave the page
const key = () => `${Date.now().toString(36)}${serial++}`;

export function meds(root, ctx) {
  const { store } = ctx, today = dateKey(new Date()), set = settingsOf(store.state);
  const now = medsAt(set, today), whole = (id) => listOf(settingsOf(store.state), 'med-').find((m) => m.id === id);
  const save = (list, text) => {
    const ok = store.setAll(list.map((m) => [`med-${m.id}`, m]));
    toast(ok ? `${text} If you use the calendar file, delete the old calendar and add the file again.` : store.lastError);
    if (ok) ctx.rerender();
    return ok;
  };
  root.append(h('h1', null, 'Medicine'), h('p', null, 'The app reminds you. It does not know your medicine: the dose and the times come from your doctor or the leaflet.'));
  if (feedbackOf(set) === 'off') root.append(h('p', { class: 'warn' }, 'Sound and vibration are off, so a reminder is only shown on the screen. ', h('a', { href: '#/settings' }, 'Change it in Settings')));

  const fresh = (time) => ({ k: key(), time });
  const stamped = (slots) => stamp(slots, today, hhmm(new Date()));
  const text = (value, label, hint) => h('input', { type: 'text', maxlength: 40, value: value || '', 'aria-label': label, placeholder: hint });
  // Days and last day are the same for one medicine and for many.
  const when = (m) => {
    let days = m ? [...m.days] : [0, 1, 2, 3, 4, 5, 6];
    const until = h('input', { type: 'date', value: m?.until || '', min: today }), week = h('div', { class: 'week7', role: 'group', 'aria-label': 'Days' });
    const draw = () => week.replaceChildren(...WEEK.map(([d, t, full]) => h('button', { type: 'button', 'aria-pressed': String(days.includes(d)), 'aria-label': full, onclick: () => { days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d]; draw(); } }, t)));
    draw();
    return { el: [week, field('Last day, if it ends', until)], days: () => days, until: () => until.value };
  };
  const clock = (slot, label) => h('input', { type: 'time', value: slot.time, 'aria-label': label, oninput: (e) => { slot.time = e.target.value; } });

  const edit = (m) => {
    const slots = m.slots.map((x) => ({ ...x })), w = when(m), times = h('div', { class: 'times' }), note = h('p', { class: 'quiet', role: 'status' });
    const name = text(m.name, 'Name of the medicine', 'Name'), dose = text(m.dose, 'How much', '1 tablet');
    const draw = () => times.replaceChildren(...slots.map((x, i) => h('div', { class: 'row' }, clock(x, `Time ${i + 1}`),
      slots.length > 1 ? button('Remove', () => { slots.splice(i, 1); draw(); }, 'plain', { 'aria-label': `Remove time ${i + 1}` }) : null)), slots.length < 6 ? button('Add a time', () => { slots.push(fresh('20:00')); draw(); }) : '');
    draw();
    return h('div', { class: 'more' }, h('div', { class: 'medline' }, name, dose), times, w.el, button('Save changes', () => {
      const v = cleanMed({ name: name.value, dose: dose.value, slots: stamped(slots), days: w.days(), until: w.until() }, today);
      if (v.error) note.textContent = v.error; else save([saveMed(whole(m.id), v, today)], 'Saved.');
    }, 'primary'), note);
  };

  // New ones: a row for each reminder, with its own time and name.
  const add = () => {
    typed ||= { w: when(null), rows: null };
    const w = typed.w, list = h('div', { class: 'medlines' }), note = h('p', { class: 'quiet', role: 'status' });
    const row = (time, name, dose) => ({ slot: fresh(time), name: text(name, 'Name of the medicine', 'Name'), dose: text(dose, 'How much', '1 tablet') });
    const rows = typed.rows ||= [row('08:00')];
    const draw = () => list.replaceChildren(...rows.map((r, i) => h('div', { class: 'medrow' }, clock(r.slot, `Time of row ${i + 1}`), r.name, r.dose,
      rows.length > 1 ? button('Remove', () => { rows.splice(i, 1); draw(); }, 'plain', { 'aria-label': `Remove row ${i + 1}` }) : null)));
    const more = (extra) => { if (rows.length + extra.length > 24) { note.textContent = 'Save these first, then add more.'; return; } rows.push(...extra); draw(); extra[0].name.focus(); };
    draw();
    return h('div', { class: 'more' }, h('p', null, 'Type as many as you need, then save them all at once.'), list,
      h('div', { class: 'row' }, button('Add another', () => more([row(rows.at(-1).slot.time)])),
        button('Repeat all at another time', () => { const time = rows.some((r) => r.slot.time >= '14:00') ? '14:00' : '20:00'; more(rows.map((r) => row(time, r.name.value, r.dose.value))); })), w.el,
      button('Save', () => {
        const r = fromRows(rows.map((x) => ({ slot: stamped([x.slot])[0], name: x.name.value, dose: x.dose.value })), w.days(), w.until(), today);
        if (r.error) { note.textContent = r.error; return; }
        const kept = typed;
        typed = null;
        if (!save(r.list.map((v) => saveMed({ id: `m${key()}`, versions: [] }, v, today)), r.list.length > 1 ? `${r.list.length} medicines saved.` : 'Saved.')) typed = kept;
      }, 'primary'), note);
  };

  for (const m of now) {
    let sure = false;
    const gone = button('Remove', () => { if (!sure) { sure = true; gone.textContent = 'Tap again to remove'; return; } save([ended(whole(m.id), today)], 'Removed.'); }, 'plain');
    root.append(section(medTitle(m), h('p', null, `${m.slots.map((x) => x.time).join(', ')}, ${daysText(m.days)}${m.until ? `, until ${new Date(`${m.until}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''}`),
      m.until && m.until < today ? h('p', { class: 'quiet' }, 'This one has ended.') : null,
      h('details', null, h('summary', null, 'Change'), edit({ ...m, until: m.until < today ? '' : m.until }), gone)));
  }
  root.append(section(now.length ? 'Add more' : 'Add your medicines', add()),
    h('section', { class: 'note' }, h('h2', null, 'Good to know'), h('ul', { class: 'facts' },
      h('li', null, 'This page rings only while the app is open. For an alarm on a closed phone, add the calendar file in ', h('a', { href: '#/settings' }, 'Settings'), '. The name of the medicine then shows in your calendar.'),
      h('li', null, 'After each change here, delete the old Daily Coach calendar and add the file again. Otherwise old times keep ringing.'),
      h('li', null, 'Missed one? Look in the leaflet or ask a pharmacist. Do not take two to catch up.'),
      h('li', null, 'If you take medicine every day, ask your doctor before you fast.'))));
}
