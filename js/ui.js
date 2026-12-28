// Small DOM helpers. Text goes in as text nodes, never as HTML.
const SVG = 'http://www.w3.org/2000/svg';

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

export function s(tag, attrs, ...kids) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

const PATHS = {
  today: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4',
  breathe: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16 M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  fast: 'M12 5a8 8 0 1 0 0 16a8 8 0 1 0 0-16 M12 9v4l3 2 M10 2h4',
  moves: 'M13 4a2 2 0 1 0 0 .1 M5 20l4-6 3 2v5 M9 14l1-6 4 2 4 1 M10 8L6 11',
  progress: 'M4 20V4 M4 20h16 M8 16v-4 M12 16V8 M16 16v-6',
  settings: 'M4 7h10 M18 7h2 M4 17h2 M10 17h10 M16 5v4 M8 15v4',
  back: 'M15 5l-7 7 7 7',
  done: 'M5 12.5l4.5 4.5L19 7.5',
};

export const icon = (name) => s('svg', { viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
  s('path', { d: PATHS[name] }));

export const button = (label, onclick, cls = '') => h('button', { type: 'button', class: cls || false, onclick }, label);
export const field = (label, input, hint) => h('label', { class: 'field' }, h('span', null, label), input, hint ? h('small', null, hint) : null);
export const check = (label, checked, onchange) => h('label', { class: 'check' },
  h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), h('span', null, label));
export const section = (title, ...kids) => h('section', { class: 'block' }, h('h2', null, title), ...kids);

export const clock = (secs) => {
  const n = Math.max(0, Math.ceil(secs));
  return n < 60 ? String(n) : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};
export const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function toast(text) {
  const box = document.getElementById('toast');
  box.textContent = text;
  box.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { box.hidden = true; }, 5000);
}

// Keeps the screen on while a session runs; taken again when the page comes back.
export function keepAwake() {
  let lock = null, done = false;
  const take = async () => {
    if (done || document.visibilityState !== 'visible') return;
    try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; }
    if (done) lock?.release();
  };
  document.addEventListener('visibilitychange', take);
  take();
  return () => {
    done = true;
    document.removeEventListener('visibilitychange', take);
    lock?.release().catch(() => {});
  };
}
