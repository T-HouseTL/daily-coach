// The day as one arc: the line is the time of day, a filled dot is a plan item that is done.
import { toMin } from './core.js';

export function dayArc(items, status, nowMin) {
  if (!items.length) return { share: 0, dots: [] };
  const at = new Map();
  for (const i of items) { const m = toMin(i.time); at.set(m, (at.get(m) ?? true) && status[i.id] === 'done'); }
  const mins = [...at.keys()].sort((a, b) => a - b), first = mins[0], span = Math.max(1, mins.at(-1) - first);
  return { share: Math.min(1, Math.max(0, (nowMin - first) / span)), dots: mins.map((m) => ({ x: (m - first) / span, done: at.get(m) })) };
}

const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const PATH = 'M20 168a150 150 0 0 1 300 0';

export function drawArc({ share, dots }, label) {
  const svg = el('svg', { viewBox: '0 0 340 178', role: 'img', 'aria-label': label, class: 'arc' });
  svg.append(el('path', { d: PATH, class: 'arc-track' }));
  if (share > 0) svg.append(el('path', { d: PATH, class: 'arc-time', pathLength: 100, 'stroke-dasharray': `${(share * 100).toFixed(1)} 101` }));
  for (const { x, done } of dots) {
    const a = Math.PI * (1 - x);
    svg.append(el('circle', { cx: (170 + 150 * Math.cos(a)).toFixed(1), cy: (168 - 150 * Math.sin(a)).toFixed(1), r: 5, class: done ? 'arc-done' : 'arc-open' }));
  }
  return svg;
}
