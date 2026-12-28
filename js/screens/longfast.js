// The long fast on the Fast screen: choose, run, end.
import { h, button, field, check, section, hhmm, toast } from '../ui.js';
import { buildFastICS, dateKey } from '../core.js';
import { settingsOf, entry } from '../data.js';
import { HOUR, KCAL, longEnd, longState, kcalNow, longHistory, longBlocked, longAdvice, coveredMeals } from '../longfast.js';
import { download } from './settings.js';

const STOP = 'Stop and eat if you feel faint, confused or very weak, if your heart beats irregularly, or if you keep vomiting. If it does not pass quickly, get medical help. Do not drive when dizzy.';
const local = (t) => { const d = new Date(t); return `${dateKey(d)}T${hhmm(d)}`; };
const when = (t) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const hm = (ms) => { const m = Math.ceil(ms / 60000); return `${Math.floor(m / 60)} h ${m % 60} min`; };
const calendarFile = (f) => button('Add to calendar', () => download('long-fast.ics', buildFastICS(f, location.origin + location.pathname), 'text/calendar'));
const refeed = (hours) => (hours === 48
  ? 'First meal: small. Soup, eggs or yoghurt, eaten slowly. Wait an hour or two, then a normal meal. No big plate, no alcohol.'
  : 'First meal: a normal plate with protein and vegetables, eaten slowly. No need to catch up on what you missed.');

let draft = null; // the choices before the start, kept while the screen redraws

export function longRunning(ctx, ring) {
  const { store } = ctx, set = settingsOf(store.state), f = set.longFast, now = Date.now(), x = longState(f, now);
  const finish = () => {
    const end = Date.now(), got = (end - f.start) / HOUR;
    if (got >= 1) {
      if (!store.put(dateKey(new Date(end)), `longfast-${f.start}`, { start: f.start, end, hours: f.hours, got: Math.round(got * 10) / 10, kcal: f.kcal })) { toast(store.lastError); return; }
      for (const [d, id, status] of coveredMeals(set, f.start, end)) if (!entry(store.state, d, `item-${id}`)) store.put(d, `item-${id}`, { status });
    }
    store.set('longFast', null);
    toast(got >= 1 ? `Saved: ${Math.floor(got)} hours. ${refeed(f.hours)}` : 'Fast cancelled');
  };
  const title = `${f.hours} hour fast`;
  if (x.phase === 'planned') {
    return section(title, h('p', null, `Starts ${when(f.start)}, ends ${when(x.end)}.`),
      h('p', { class: 'quiet' }, f.kcal ? `Up to ${f.kcal} kcal in each 24 hours.` : 'Water only. Black coffee and plain tea are fine.'),
      h('div', { class: 'row' }, calendarFile(f), button('Cancel it', finish)));
  }
  const food = kcalNow(store.state, f, now);
  const add = (n) => store.put(dateKey(new Date()), `kcal-${Date.now().toString(36)}`, { kcal: n, at: Date.now() });
  return h('div', { class: 'long' },
    h('h2', null, title),
    ring(x.progress, x.phase === 'reached' ? `${f.hours} h` : hm(x.left), x.phase === 'reached' ? 'Reached. Time to eat' : `left, ends ${when(x.end)}`),
    h('p', { class: 'quiet' }, `Started ${when(f.start)}`),
    x.phase === 'reached' ? h('p', { class: 'note' }, refeed(f.hours)) : null,
    f.kcal ? section('Food in this 24 hours',
      h('p', { class: food.sum > f.kcal ? 'warn' : false }, `${food.sum} of ${f.kcal} kcal${food.sum > f.kcal ? '. Over your limit, no harm done. Carry on or end the fast.' : ''}`),
      h('div', { class: 'row' }, [50, 100, 250].map((n) => button(`+${n}`, () => add(n))),
        food.last ? button('Undo', () => store.remove(food.last.day, food.last.id), 'plain') : null),
      h('p', { class: 'quiet' }, 'Protein and vegetables fill you best: eggs, fish, yoghurt, soup.')) : null,
    button(x.phase === 'reached' ? 'End fast, I eat now' : 'End fast now', finish, 'primary big'),
    h('p', { class: 'quiet' }, 'You can end at any time. It counts the hours you did.'),
    section('While you fast', h('ul', null,
      h('li', null, f.kcal ? 'Drink water through the day.' : 'Drink water through the day. Black coffee and plain tea are fine.'),
      h('li', null, 'Over 24 hours, broth or a pinch of salt in water replaces some of the salt you lose.'),
      h('li', null, 'Easy movement only. No hard training, no long breath holds, no hot bath or sauna.'),
      h('li', null, 'Hunger, headache, tiredness and bad sleep are common.')),
    h('p', { class: 'warn' }, STOP), h('div', { class: 'row' }, calendarFile(f))));
}

export function longSetup(ctx) {
  const { store } = ctx, blocked = longBlocked(store.state), past = longHistory(store.state).slice(-5).reverse();
  const log = past.length ? h('ul', { class: 'rows' }, past.map((p) => h('li', null, h('span', { class: 'grow' }, when(p.start)),
    h('span', null, `${p.got} of ${p.hours} h`), button('Remove', () => store.remove(p.day, p.id), 'plain')))) : null;
  if (blocked) return section('Long fast', h('p', { class: 'note' }, blocked), log);
  draft ||= { hours: 24, kcal: 0, start: null, ok: false };
  const picked = () => ({ start: draft.start ?? Math.floor(Date.now() / 60000) * 60000, hours: draft.hours, kcal: draft.kcal });
  const seg = (label, list, key) => {
    const box = h('div', { class: 'seg wrap', role: 'group', 'aria-label': label }, list.map(([v, text]) => h('button', {
      type: 'button', 'aria-pressed': String(draft[key] === v), onclick: (e) => {
        draft[key] = v;
        for (const b of box.children) b.setAttribute('aria-pressed', String(b === e.target));
        show();
      },
    }, text)));
    return box;
  };
  const from = h('input', { type: 'datetime-local', value: local(picked().start), onchange: (e) => { const t = +new Date(e.target.value); if (t) draft.start = t; show(); } });
  const plan = h('div');
  const go = button('Start fast', () => {
    if (!store.set('longFast', picked())) toast(store.lastError); else { draft = null; window.scrollTo(0, 0); }
  }, 'primary big');
  function show() {
    const f = picked(), over = longEnd(f) <= Date.now();
    plan.replaceChildren(h('p', null, `Ends ${when(longEnd(f))}`), ...longAdvice(store.state, f).map((t) => h('p', { class: 'quiet' }, t)),
      ...(over ? [h('p', { class: 'warn' }, 'This fast would be over already. Choose a later start.')] : []));
    go.textContent = f.start > Date.now() + 60000 ? 'Plan fast' : 'Start fast';
    go.disabled = over || !draft.ok;
  }
  const box = section('Long fast', seg('Length', [[24, '24 hours'], [48, '48 hours']], 'hours'),
    h('h3', null, 'Food allowed'), seg('Food allowed', KCAL, 'kcal'),
    h('p', { class: 'quiet' }, 'With some calories it is a light day, not a full fast, and easier to keep.'),
    field('Starts at the end of your last meal', from), plan,
    check('I feel well, and I take no medicine for blood pressure, heart, diabetes, gout or water retention', draft.ok, (on) => { draft.ok = on; show(); }),
    go,
    h('p', { class: 'quiet' }, 'Talk to a doctor before a 48 hour fast. In studies, fasting did not clearly beat eating a little less every day, and part of the lost weight is water and muscle.'), log);
  show();
  return box;
}
