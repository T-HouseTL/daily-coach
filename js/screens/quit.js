// Quit a habit: any name, time free, a helper for the urge, and slips without drama.
import { h, button, field, section, clock, toast } from '../ui.js';
import { dateKey } from '../core.js';
import { settingsOf } from '../data.js';
import { IDEAS, activeQuits, quitState, since } from '../quit.js';
import { signal } from '../sound.js';

const WAIT_S = 180;
const local = (t) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

export function quit(root, ctx) {
  const { store } = ctx, now = Date.now(), timers = new Set();
  const all = () => settingsOf(store.state).quits || [];
  const save = (list) => { if (!store.set('quits', list)) toast(store.lastError); ctx.rerender(); };
  const mark = (kind, q) => { const ok = store.put(dateKey(new Date()), `${kind}-${Date.now()}`, { q: q.id }); if (!ok) toast(store.lastError); return ok; };
  root.append(h('h1', null, 'Quit a habit'));

  for (const q of activeQuits(store.state)) {
    const s = quitState(store.state, q, now), box = h('div', { class: 'urge' });
    const buttons = h('div', { class: 'row wrap' },
      button('I feel the urge', () => {
        let left = WAIT_S;
        const num = h('p', { class: 'huge' }, clock(left));
        const end = Date.now() + WAIT_S * 1000;
        const close = () => { clearInterval(timer); timers.delete(timer); };
        const timer = setInterval(() => { left = (end - Date.now()) / 1000; num.textContent = clock(left); if (left <= 0) { close(); num.textContent = 'Done'; signal(); } }, 250);
        timers.add(timer);
        buttons.hidden = true;
        box.replaceChildren(h('p', null, q.instead ? `Wait three minutes. Instead: ${q.instead}.` : 'Wait three minutes. Stand up, drink a glass of water, breathe out slowly.'), num,
          h('div', { class: 'row wrap' }, button('It passed', () => { close(); if (mark('urge', q)) toast('Well done. That one is counted.'); ctx.rerender(); }, 'primary'),
            button('I did it anyway', () => { close(); mark('slip', q); ctx.rerender(); }), button('Close', () => { close(); ctx.rerender(); }, 'plain')));
      }, 'primary'),
      button('It happened', () => { if (mark('slip', q)) toast('Noted. One time does not undo your clean days. Go on from now.'); ctx.rerender(); }));
    let sure = false;
    const stop = button('Remove from my list', () => {
      if (!sure) { sure = true; stop.textContent = 'Tap again to remove'; return; }
      save(all().map((x) => (x.id === q.id ? { ...x, ended: Date.now() } : x)));
    }, 'plain');
    const instead = h('input', { type: 'text', maxlength: 80, value: q.instead || '', placeholder: 'chew gum, walk, call a friend' });
    const cost = h('input', { type: 'number', inputmode: 'decimal', min: 0, max: 10000, step: 0.1, value: q.cost || '' });
    root.append(section(q.name,
      h('p', { class: 'num' }, `${since(s.free)} free`),
      h('p', null, `${s.clean} clean of ${s.total} ${s.total === 1 ? 'day' : 'days'}. Longest time free: ${since(s.best)}.`,
        s.urges ? ` Urges beaten: ${s.urges}.` : '', s.saved > 0 ? ` Money saved: about ${s.saved.toFixed(0)}.` : ''),
      buttons, box,
      s.last && now - s.last.t < 86400000 ? button('Undo the last "It happened"', () => { store.remove(s.last.day, s.last.id); ctx.rerender(); }, 'plain') : null,
      h('details', null, h('summary', null, 'My plan for this habit'),
        field('What I do instead', instead), field('What it cost me on a usual day, if anything', cost),
        h('div', { class: 'row wrap' }, button('Save plan', () => save(all().map((x) => (x.id === q.id ? { ...x, instead: instead.value.trim(), cost: Math.max(0, Number(cost.value) || 0) } : x)))), stop))));
  }

  const name = h('input', { type: 'text', maxlength: 40, placeholder: 'Any habit, your own words' });
  const from = h('input', { type: 'datetime-local', value: local(now), max: local(now) });
  const note = h('p', { class: 'warn', role: 'status' });
  root.append(section('Add a habit to quit',
    field('Name', name), h('div', { class: 'row wrap ideas' }, IDEAS.filter((x) => !activeQuits(store.state).some((q) => q.name === x)).map((x) => button(x, () => { name.value = x; }))),
    field('Free since', from), button('Start', () => {
      const t = Date.parse(from.value), text = name.value.trim();
      if (!text) { note.textContent = 'Type a name first.'; return; }
      if (!(t <= Date.now() + 60000)) { note.textContent = 'Choose a time that has passed.'; return; }
      save([...all(), { id: `q${Date.now()}`, name: text, since: Math.min(t, Date.now()) }]);
    }, 'primary'), note,
    h('p', { class: 'quiet' }, 'If you drink a lot every day, or take calming or sleeping pills, ask a doctor before you stop. Stopping at once can be dangerous.')));
  return () => timers.forEach(clearInterval);
}
