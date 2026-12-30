// Small DOM helpers. Text goes in as text nodes, never as HTML.
import { ICONS } from './icons.js';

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

export const icon = (name, size = 26) => s('svg', { viewBox: '0 0 256 256', width: size, height: size, fill: 'currentColor', 'aria-hidden': 'true', class: 'icon' },
  ...ICONS[name].map(([d, soft]) => s('path', soft ? { d, opacity: 0.25 } : { d })));

export const button = (label, onclick, cls = '', more = {}) => h('button', { type: 'button', class: cls || false, onclick, ...more }, label);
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

// A compliment: on top, where no button is. It goes away by itself, or with a tap.
export function cheer(text) {
  const box = document.getElementById('cheer');
  clearTimeout(cheer.timer);
  box.hidden = true;
  box.replaceChildren(icon('sun', 28), h('span', null, text));
  box.onclick = () => { box.hidden = true; };
  requestAnimationFrame(() => { box.hidden = false; });
  cheer.timer = setTimeout(() => { box.hidden = true; }, 6000);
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
