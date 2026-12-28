// Blood pressure and pulse: type them in, see the week's average.
import { h, s, button, field, section, toast } from '../ui.js';
import { dateKey, addDays, daysBetween } from '../core.js';
import { cleanPressure, veryHigh, readings, weekAverage, pressureText, HIGH_TEXT } from '../pressure.js';

const short = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
let draft = {}; // what is typed stays when the screen redraws

// The same shape as the weight chart: the upper number as a solid line, the lower one dashed.
function chart(list, today) {
  const pts = list.filter((x) => x.day >= addDays(today, -89));
  if (pts.length < 2) return null;
  const W = 340, H = 180, L = 34, R = 10, T = 14, B = 24;
  const first = pts[0].day, span = Math.max(1, daysBetween(first, today));
  const lo = Math.floor((Math.min(...pts.map((p) => p.dia)) - 5) / 10) * 10, hi = Math.ceil((Math.max(...pts.map((p) => p.sys)) + 5) / 10) * 10;
  const x = (day) => L + (W - L - R) * daysBetween(first, day) / span;
  const y = (v) => T + (H - T - B) * (hi - v) / (hi - lo);
  const text = (tx, ty, str, anchor = 'start') => s('text', { x: tx, y: ty, 'text-anchor': anchor, class: 'chart-text' }, str);
  const line = (key, cls) => [s('polyline', { points: pts.map((p) => `${x(p.day).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' '), class: cls }),
    ...pts.map((p) => s('circle', { cx: x(p.day), cy: y(p[key]), r: 2.5, class: 'chart-dot' }))];
  return h('div', null, s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `Blood pressure from ${short(first)} to today. The numbers are in the list below.` },
    ...[hi, (hi + lo) / 2, lo].flatMap((v) => [s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'chart-grid' }), text(L - 6, y(v) + 4, String(v), 'end')]),
    text(L, H - 6, short(first)), text(W - R, H - 6, 'Today', 'end'), ...line('sys', 'chart-line'), ...line('dia', 'chart-goal chart-second')),
  h('p', { class: 'quiet' }, 'Solid line: upper number. Dashed line: lower number.'));
}

export function pressure(root, ctx) {
  const { store } = ctx, st = store.state, today = dateKey(new Date());
  if (ctx.fresh) draft = {};
  const all = readings(st), avg = weekAverage(st, today);
  const num = (key, label) => h('input', { type: 'number', inputmode: 'numeric', value: draft[key] ?? '', 'aria-label': label, oninput: (e) => { draft[key] = e.target.value; draft.id = null; } });
  const note = h('p', { class: 'quiet', role: 'status' });
  const last = all.filter((r) => r.day === today).at(-1);
  root.append(h('h1', null, 'Blood pressure'),
    last && veryHigh(last) ? h('p', { class: 'warn', role: 'alert' }, HIGH_TEXT) : '',
    section('New reading',
      field('Upper number', num('sys', 'Upper number')), field('Lower number', num('dia', 'Lower number')), field('Pulse, if shown', num('pulse', 'Pulse')),
      button('Save reading', () => {
        const v = cleanPressure(draft);
        if (v.error) { note.textContent = v.error; return; }
        // A second try after a failed save writes the same reading again, not a new one.
        if (!draft.id) Object.assign(draft, { id: `bp-${Date.now()}`, day: dateKey(new Date()) });
        if (!store.put(draft.day, draft.id, v)) { note.textContent = store.lastError; return; }
        draft = {};
        toast('Reading saved.');
        ctx.rerender();
        document.querySelector('main .warn')?.scrollIntoView({ block: 'center' });
      }, 'primary'), note));
  if (avg) root.append(section('Average of 7 days', h('p', { class: 'num' }, pressureText(avg)), h('p', { class: 'quiet' }, `From ${avg.n} ${avg.n === 1 ? 'reading' : 'readings'}.`)));
  const picture = chart(all, today);
  if (picture) root.append(section('Last 90 days', picture));
  if (all.length) root.append(section('Readings', h('ul', { class: 'rows' }, all.slice(-30).reverse().map((r) => h('li', null,
    h('span', { class: 'grow' }, short(r.day)), h('span', null, pressureText(r)),
    button('Remove', () => { if (!store.remove(r.day, r.id)) toast(store.lastError); ctx.rerender(); }, 'plain'))))));
}
