import { h, button, field, section } from '../ui.js';
import { dateKey, mondayOf } from '../core.js';
import { lastDays, statusOf, waterToday, testHistory, breathMedian, breathResults, allDays, entry } from '../data.js';

const short = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export function testForm(ctx) {
  const day = dateKey(new Date());
  const push = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 300 });
  const plank = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 900 });
  const note = h('p', { class: 'quiet', role: 'status' });
  return h('div', null,
    field('Clean push-ups in a row', push), field('Longest plank, seconds', plank),
    button('Save test', () => {
      if (push.value === '' && plank.value === '') { note.textContent = 'Type at least one result.'; return; }
      const a = push.value === '' || ctx.store.put(day, 'test-pushup', { value: Math.max(0, Math.floor(Number(push.value))) });
      const b = plank.value === '' || ctx.store.put(day, 'test-plank', { value: Math.max(0, Math.floor(Number(plank.value))) });
      if (!(a && b)) note.textContent = ctx.store.lastError;
    }), note);
}

export function progress(root, ctx) {
  const st = ctx.store.state;
  const day = dateKey(new Date());
  const first = allDays(st)[0];
  const rows = lastDays(day, 14).filter((d) => first && d >= first);
  const cell = (status) => (status === 'done' ? 'Yes' : status === 'skipped' || status === 'dropped' ? 'Skipped' : '');

  root.append(h('h1', null, 'Progress'));
  root.append(section('Last 14 days', rows.length
    ? h('div', { class: 'scroll', tabindex: 0 }, h('table', null,
      h('thead', null, h('tr', null, ['Day', 'Morning', 'Evening', 'Calisthenics', 'Walk', 'Water', 'Fasting kept'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', null, rows.map((d) => {
        const s = statusOf(st, d);
        const w = waterToday(st, d);
        return h('tr', null, h('th', { scope: 'row' }, short(d)),
          ['morning', 'evening', 'calisthenics', 'walk'].map((k) => h('td', null, cell(s[k]))),
          h('td', null, w ? `${(w / 1000).toFixed(1)} l` : ''), h('td', null, cell(s.eatclose)));
      }))))
    : h('p', null, 'Nothing recorded yet. Finish something on Today and it shows here.')));

  for (const [kind, title, unit] of [['pushup', 'Push-up tests', 'clean'], ['plank', 'Plank tests', 's']]) {
    const list = testHistory(st, kind).slice().reverse();
    root.append(section(title, list.length
      ? h('ul', { class: 'rows' }, list.map((x) => h('li', null, h('span', { class: 'grow' }, short(x.day)), h('span', null, `${x.value} ${unit}`))))
      : h('p', null, 'No test yet. Add one below.')));
  }
  root.append(section('New test', testForm(ctx)));

  const count = breathResults(st).length;
  root.append(section('Breath hold', count
    ? h('p', null, `Usual first urge: ${Math.round(breathMedian(st))} s, from the last ${Math.min(7, count)} holds.`)
    : h('p', null, 'No holds yet. Start on the Breathe screen.')));

  const waists = allDays(st).map((d) => ({ d, cm: entry(st, d, 'waist')?.cm })).filter((x) => x.cm !== undefined).reverse();
  const thisWeek = waists[0] && waists[0].d >= mondayOf(day);
  const cm = h('input', { type: 'number', inputmode: 'decimal', min: 40, max: 250, step: 0.5 });
  const note = h('p', { class: 'quiet', role: 'status' });
  root.append(section('Waist, once a week',
    waists.length ? h('ul', { class: 'rows' }, waists.slice(0, 12).map((x) => h('li', null, h('span', { class: 'grow' }, short(x.d)), h('span', null, `${x.cm} cm`)))) : h('p', null, 'Measure at the navel, after breathing out, in the morning.'),
    thisWeek ? h('p', { class: 'quiet' }, 'Done for this week. Next on Monday.')
      : h('div', null, field('Waist in cm', cm), button('Save waist', () => {
        const v = Number(cm.value);
        if (!(v >= 40 && v <= 250)) { note.textContent = 'Type a number between 40 and 250.'; return; }
        if (!ctx.store.put(day, 'waist', { cm: v })) note.textContent = ctx.store.lastError;
      }), note)));
}
