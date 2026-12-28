// A clean page to show or print for a doctor.
import { h, button, check, section, toast } from '../ui.js';
import { dateKey } from '../core.js';
import { doctorPage, partsFor, startTicks } from '../doctor.js';
import { pressureText } from '../pressure.js';
import { hm } from '../body.js';

const day = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
let days = 30;
let ticks = startTicks();
let notes = ''; // kept while the app is open, never saved

const table = (head, rows) => h('table', { class: 'goals' }, h('thead', null, h('tr', null, head.map((x) => h('th', { scope: 'col' }, x)))),
  h('tbody', null, rows.map(([first, ...rest]) => h('tr', null, h('th', { scope: 'row' }, first), rest.map((x) => h('td', null, x))))));

export function doctor(root, ctx) {
  const page = h('div', { class: 'page' }), parts = partsFor(ctx.store.state, dateKey(new Date())), open = (id) => ticks[id] && parts.some((x) => x[0] === id);
  const send = async () => {
    const text = page.innerText;
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Copied.'); } } catch (e) { if (e?.name !== 'AbortError') toast('Sending is blocked here.'); }
  };
  const draw = () => {
    const p = doctorPage(ctx.store.state, days, dateKey(new Date()));
    const none = () => h('p', null, 'Nothing typed in this time.');
    const part = (id, title, ...kids) => (open(id) ? section(title, ...kids) : null);
    page.replaceChildren(...[
      h('h2', null, `${day(p.from)} to ${day(p.to)}`),
      h('p', null, 'Typed by the user of this app. Not a medical record.'),
      part('meds', 'Medicine', p.meds.length ? table(['Name', 'Dose', 'Times', 'Days'], p.meds.map((m) => [m.name, m.dose, m.times.join(', '), m.days.length === 7 ? 'every day' : m.days.map((d) => NAMES[d]).join(' ')])) : none()),
      part('pressure', 'Blood pressure', p.average ? h('p', null, `Average ${pressureText(p.average)}, from ${p.average.n} ${p.average.n === 1 ? 'reading' : 'readings'}.`) : null,
        p.pressure.length ? table(['Day', 'Pressure'], p.pressure.slice().reverse().map((r) => [day(r.day), pressureText(r)])) : none()),
      part('weight', 'Weight', p.weight.length ? table(['Day', 'kg'], p.weight.slice().reverse().map((w) => [day(w.day), w.kg.toFixed(1)])) : none()),
      part('sizes', 'Measurements', p.sizes.length ? table(['What', 'Day', 'cm'], p.sizes.flatMap((x) => x.list.map((v) => [x.name, day(v.day), String(v.cm)]))) : none()),
      part('sleep', 'Sleep', p.sleep ? h('p', null, `Average ${hm(p.sleep.mins)}, from ${p.sleep.nights} ${p.sleep.nights === 1 ? 'night' : 'nights'}.`) : none()),
      part('period', 'Period', p.period.length ? table(['Started', 'Days'], p.period.slice().reverse().map((x) => [day(x.start), String(x.days)])) : none()),
      ticks.notes && notes.trim() ? section('My notes', h('p', { class: 'written' }, notes)) : null,
    ].filter(Boolean));
  };
  const text = h('textarea', { rows: 4, 'aria-label': 'My notes', placeholder: 'Questions, or anything the doctor should know', value: notes, oninput: (e) => { notes = e.target.value; draw(); } });
  root.append(h('h1', null, 'For my doctor'),
    h('div', { class: 'noprint' },
      h('div', { class: 'seg', role: 'group', 'aria-label': 'How many days' }, [30, 90].map((n) => h('button', {
        type: 'button', 'aria-pressed': String(n === days), onclick: (e) => { days = n; for (const b of e.target.parentElement.children) b.setAttribute('aria-pressed', String(b === e.target)); draw(); },
      }, `${n} days`))),
      parts.map(([id, label]) => check(label, ticks[id], (on) => { ticks = { ...ticks, [id]: on }; draw(); })),
      text, h('p', { class: 'quiet' }, 'Notes are not saved. They go when you close the app.'),
      h('div', { class: 'row' }, button('Print', () => window.print(), 'primary'), button('Send as text', send))),
    page);
  draw();
}
