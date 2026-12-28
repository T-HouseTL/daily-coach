// One measure over time: bars for amounts, a line for weight and waist, the goal as a dashed line.
import { h } from '../ui.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...kids); return el; };
const W = 360, H = 132, L = 34, R = 6, T = 10, B = 20;
const day = (d, x) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', x);

export function trend(m, unit) {
  const val = (v) => (v === null ? 'none' : `${m.digits ? v.toFixed(m.digits) : Math.round(v).toLocaleString('en-GB')}${m.unit ? ` ${m.unit}` : ''}`);
  const label = (p) => (unit === 'day' ? day(p.from, { weekday: 'short', day: 'numeric', month: 'short' }) : unit === 'week' ? `Week of ${day(p.from, { day: 'numeric', month: 'short' })}` : day(p.from, { month: 'long', year: 'numeric' }));
  const tick = (p) => (unit === 'month' ? day(p.from, { month: 'short' }) : day(p.from, { day: 'numeric', month: 'short' }));
  const known = m.points.filter((p) => p.value !== null).map((p) => p.value), all = m.goal ? [...known, m.goal] : known;
  let lo = 0, hi = Math.max(...all) * 1.08;
  if (!m.bars) { const pad = Math.max(1, (Math.max(...all) - Math.min(...all)) * 0.15); lo = Math.floor(Math.min(...all) - pad); hi = Math.ceil(Math.max(...all) + pad); }
  const step = (W - L - R) / m.points.length;
  const x = (i) => L + step * (i + 0.5), y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
  const text = (tx, ty, t, anchor) => s('text', { x: tx, y: ty, class: 'chart-text', 'text-anchor': anchor }, t);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `${m.name}. The numbers are in the table below.` },
    s('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, class: 'chart-grid' }));
  const marks = m.bars ? [m.goal || Math.max(...known)] : [Math.min(...known), ...(Math.max(...known) - Math.min(...known) > (hi - lo) * 0.15 ? [Math.max(...known)] : [])];
  for (const v of marks) svg.append(text(L - 4, y(v) + 4, v >= 10000 ? `${v / 1000}k` : v.toFixed(v % 1 && m.digits ? m.digits : 0), 'end'));
  const bars = m.points.map((p, i) => {
    if (p.value === null) return null;
    if (!m.bars) return s('circle', { cx: x(i), cy: y(p.value), r: 4, class: 'chart-point' });
    const w = Math.min(24, step - 2), top = Math.min(y(p.value), H - B - 1), r = Math.min(4, w / 2, H - B - top);
    return s('path', { d: `M${x(i) - w / 2},${H - B}V${top + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${H - B}z`, class: 'chart-bar' });
  });
  if (!m.bars) svg.append(s('polyline', { points: m.points.map((p, i) => (p.value === null ? null : `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)).filter(Boolean).join(' '), class: 'chart-line' }));
  svg.append(...bars.filter(Boolean));
  if (m.goal) svg.append(s('line', { x1: L, x2: W - R, y1: y(m.goal), y2: y(m.goal), class: 'chart-goal' }));
  const last = m.points.length - 1, mid = Math.floor(last / 2);
  svg.append(text(L, H - 5, tick(m.points[0]), 'start'), text(x(mid), H - 5, tick(m.points[mid]), 'middle'), text(W - R, H - 5, tick(m.points[last]), 'end'));

  // Resting text: this time and the time before. A touch shows one bar.
  const read = h('p', { class: 'quiet', role: 'status' });
  const rest = () => { read.textContent = `${m.word || 'Average'} ${val(m.total)}${m.before === null ? '' : `, before ${val(m.before)}`}${m.goal ? `, goal ${val(m.goal)}` : ''}${m.note ? `. Only ${m.note}.` : ''}`; };
  const pick = (e) => {
    const box = svg.getBoundingClientRect(), i = Math.max(0, Math.min(last, Math.floor(((e.clientX - box.left) * W / box.width - L) / step)));
    bars.forEach((b, k) => b?.classList.toggle('dim', k !== i));
    read.textContent = `${label(m.points[i])}: ${val(m.points[i].value)}`;
  };
  svg.addEventListener('pointerdown', pick);
  svg.addEventListener('pointermove', pick);
  svg.addEventListener('pointerleave', () => { bars.forEach((b) => b?.classList.remove('dim')); rest(); });
  rest();
  return h('section', { class: 'trend' }, h('h3', null, m.name), read, svg,
    h('details', null, h('summary', null, 'Numbers'), h('table', { class: 'goals' }, h('tbody', null,
      m.points.filter((p) => p.value !== null).map((p) => h('tr', null, h('th', { scope: 'row' }, label(p)), h('td', null, val(p.value))))))));
}
