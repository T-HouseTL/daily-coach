import { h, s, button, hhmm, section, check } from '../ui.js';
import { PLANS, fastState, eatingWindow, healthFlags, toMin } from '../core.js';
import { settingsOf } from '../data.js';
import { longRunning, longSetup } from './longfast.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function ring(progress, big, small) {
  const r = 90, len = 2 * Math.PI * r;
  return h('div', { class: 'ring' },
    s('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true' },
      s('circle', { cx: 100, cy: 100, r, class: 'ring-track' }),
      s('circle', { cx: 100, cy: 100, r, class: 'ring-bar', 'stroke-dasharray': `${len * progress} ${len}`, transform: 'rotate(-90 100 100)' })),
    h('div', { class: 'ring-text' }, h('span', { class: 'num' }, big), h('span', { class: 'quiet' }, small)));
}

const WHO = 'Do not fast if you are under 18, pregnant or breastfeeding, have diabetes or take blood-sugar medicine, or have had an eating disorder. If in doubt, ask your doctor.';

export function fast(root, ctx) {
  const { store } = ctx;
  const set = settingsOf(store.state);
  root.append(h('h1', null, 'Fast'));
  if (set.longFast) {
    root.append(longRunning(ctx, ring), section('Who must not fast', h('p', null, WHO)));
    return;
  }
  if (healthFlags(set.health).noFast) {
    root.append(h('p', { class: 'note' }, 'Fasting is off for you because of your health answers. Ask your doctor before changing this.'), h('p', null, WHO));
    return;
  }
  const now = new Date();
  const five = set.fastPlan === '5:2';
  const f = fastState(five ? { type: '5:2', lightDays: set.lightDays } : eatingWindow(set), now);
  if (five) {
    root.append(h('section', { class: 'now' },
      h('h2', null, f.phase === 'light' ? 'Today is a light day' : 'Today is a usual day'),
      h('p', { class: 'quiet' }, `Light days: ${set.lightDays.map((d) => DAYS[d]).join(' and ')}`)));
  } else {
    const left = (f.until - now) / 60000;
    root.append(ring(f.progress, `${Math.floor(left / 60)} h ${Math.floor(left % 60)} min`,
      f.phase === 'eating' ? `Eating, closes ${hhmm(f.until)}` : `Fasting, opens ${hhmm(f.until)}`));
  }

  const plans = h('div', { class: 'seg wrap', role: 'group', 'aria-label': 'Fasting plan' }, Object.keys(PLANS).map((k) => h('button', {
    type: 'button', 'aria-pressed': String(set.fastPlan === k), onclick: () => store.set('fastPlan', k),
  }, k === 'own' ? 'Own window' : k)));
  const win = eatingWindow(set);
  const extra = [];
  if (set.fastPlan === 'own') {
    const start = h('input', { type: 'time', value: set.eatStart, 'aria-label': 'Eating opens' });
    const end = h('input', { type: 'time', value: set.eatEnd, 'aria-label': 'Eating closes' });
    const note = h('p', { class: 'warn', role: 'alert' });
    extra.push(h('div', { class: 'row' }, 'From', start, 'to', end, button('Save window', () => {
      const length = toMin(end.value) - toMin(start.value);
      if (!(length >= 240 && length <= 720)) { note.textContent = 'Choose an eating window of 4 to 12 hours on one day.'; return; }
      store.set('eatStart', start.value);
      store.set('eatEnd', end.value);
    })), note);
  }
  if (five) {
    extra.push(h('div', { class: 'row wrap' }, DAYS.map((name, d) => check(name, set.lightDays.includes(d), (on) => {
      const next = on ? [...set.lightDays, d].slice(-2) : set.lightDays.filter((x) => x !== d);
      store.set('lightDays', next.sort());
    }))));
  }
  root.append(section('Plan', plans, h('p', null, PLANS[set.fastPlan]?.note || ''),
    five ? '' : h('p', { class: 'quiet' }, `Eating from ${win.start} to ${win.end}`), ...extra),
    longSetup(ctx),
    section('Who must not fast', h('p', null, WHO)));
}
