// Food: calories and protein. Own meals in one tap, a quick number, a short list. Off until it is turned on.
import { h, button, field, section, toast } from '../ui.js';
import { addDays, dateKey } from '../core.js';
import { settingsOf, weights } from '../data.js';
import { ACTIVE, FOODS, PLATES, eaten, foodBlocked, foodPlan, foodProblem } from '../food.js';

const num = (n) => n.toLocaleString('en-GB');
const long = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
const SIZES = [[0.5, 'Half'], [1, 'One'], [1.5, 'One and a half'], [2, 'Two']];

export function food(root, ctx) {
  const { store } = ctx;
  let today = dateKey(new Date());
  let back = 0, size = 1, setupOpen = false; // yesterday or today, and how many portions the next tap adds
  const set = () => settingsOf(store.state), meals = () => set().myMeals || [];
  const save = (ok) => { if (!ok) toast(store.lastError); draw(); return ok; };
  const input = (value, min, max, attrs = {}) => h('input', { type: 'number', inputmode: 'numeric', min, max, value: value ?? '', ...attrs });
  const seg = (label, list, now, pick) => h('div', { class: 'seg wrap', role: 'group', 'aria-label': label }, list.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === now), onclick: () => pick(v) }, t)));

  function add(name, kcal, protein) {
    today = dateKey(new Date()); // the screen may have been open since yesterday
    const day = addDays(today, back), many = size;
    const e = { name: many === 1 ? name : `${name}, x ${many}`, kcal: Math.round(kcal * many), protein: Math.round((protein || 0) * many), at: back ? +new Date(`${day}T12:00`) : Date.now() };
    size = 1;
    if (save(store.put(day, `food-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, e))) toast(`Added: ${e.name}, ${num(e.kcal)} kcal`);
  }

  function setup(f) {
    const scale = weights(store.state), note = h('p', { class: 'warn', role: 'alert' });
    const sex = h('select', null, [['man', 'Man'], ['woman', 'Woman']].map(([v, t]) => h('option', { value: v, selected: (f?.sex || set().figure) === v }, t)));
    const born = input(f?.born, 1900, 2020), height = input(set().height, 120, 230), kg = scale.length ? null : input('', 30, 300, { inputmode: 'decimal', step: 0.1 });
    const active = h('select', null, ACTIVE.map(([v, t]) => h('option', { value: v, selected: (f?.active || 1.45) === v }, t)));
    return h('div', null, field('Body for the estimate', sex), field('Year of birth', born), field('Height in cm', height), kg ? field('Weight in kg', kg) : null, field('My usual day', active),
      button(f?.on ? 'Save' : 'Turn on', () => {
        const x = { kg: kg ? Number(kg.value) : scale.at(-1).kg, height: Number(height.value), born: Number(born.value), year: Number(today.slice(0, 4)) };
        note.textContent = foodProblem(x);
        if (note.textContent) return;
        if (kg && !store.put(today, 'weight', { kg: Math.round(x.kg * 10) / 10, src: 'me' })) { note.textContent = store.lastError; return; }
        store.set('height', x.height);
        save(store.set('food', { on: true, sex: sex.value, born: x.born, active: Number(active.value), since: f?.since || today }));
        window.scrollTo(0, 0);
      }, 'primary'), note);
  }

  function quick() {
    const name = h('input', { type: 'text', maxlength: 40, placeholder: 'Eggs and toast' }), kcal = input('', 1, 5000), protein = input('', 0, 300), note = h('p', { class: 'warn', role: 'alert' });
    const read = () => {
      const k = Math.round(Number(kcal.value)), p = Math.round(Number(protein.value) || 0);
      note.textContent = !(k >= 1 && k <= 5000) ? 'Type the calories, between 1 and 5,000.' : !(p >= 0 && p <= 300) ? 'Type the protein, between 0 and 300 g.' : '';
      return note.textContent ? null : [name.value.trim(), k, p];
    };
    return h('details', null, h('summary', null, 'Type a number or save a meal'), field('Name, if you like', name),
      h('div', { class: 'pair' }, field('Calories', kcal), field('Protein, g', protein)),
      h('div', { class: 'row' }, button('Add', () => { const x = read(); if (x) add(x[0] || 'Food', x[1], x[2]); }, 'primary'),
        button('Save as my meal', () => {
          const x = read();
          if (!x) return;
          if (!x[0]) { note.textContent = 'Give the meal a name first.'; return; }
          if (save(store.set('myMeals', [...meals().filter((m) => m.name !== x[0]), { id: `m${Date.now()}`, name: x[0], kcal: x[1], protein: x[2] }]))) toast('Saved. Tap it any day to add it.');
        })), note);
  }

  function list() {
    const box = h('div'), find = h('input', { type: 'search', placeholder: 'Find a food', 'aria-label': 'Find a food', oninput: () => show() });
    const show = () => {
      const q = find.value.trim().toLowerCase();
      const groups = Object.entries(FOODS).map(([g, all]) => [g, all.filter(([n]) => n.toLowerCase().includes(q))]).filter(([, x]) => x.length);
      box.replaceChildren(...(groups.length ? groups.flatMap(([g, all]) => [h('h3', null, g), h('ul', { class: 'rows' }, all.map(([n, k, p]) => h('li', null,
        h('span', { class: 'grow' }, n, h('small', null, `${num(k)} kcal, ${p} g protein`)), button('Add', () => add(n, k, p)))))]) : [h('p', null, 'Not in the list. Type its number above.')]));
    };
    show();
    return h('details', null, h('summary', null, 'Common foods'), find, h('p', { class: 'quiet' }, 'About values for home portions. A big hawker plate can hold twice as much. A number on the packet is better.'), box);
  }

  function draw() {
    root.replaceChildren(h('h1', null, 'Food'));
    const stop = foodBlocked(store.state), f = set().food, plan = stop || !f?.on ? null : foodPlan(store.state, today);
    if (stop) { root.append(h('p', { class: 'note' }, stop)); return; }
    if (!f?.on || !plan) {
      root.append(h('p', null, 'Count calories and protein, if you want to. Tap a meal, and the app shows what is left for today.'),
        section('Turn it on', setup(f), h('p', { class: 'quiet' }, 'Do not count if it makes you anxious about food, or if you had an eating disorder. With diabetes medicine or kidney disease, ask your doctor first.')));
      return;
    }
    const day = addDays(today, back), got = eaten(store.state, day), left = plan.goal - got.kcal, mine = meals();
    root.append(h('section', { class: 'now' },
      h('p', { class: 'quiet' }, back ? 'Yesterday' : plan.light ? 'Today, a light day' : 'Today'),
      h('p', { class: 'weight-now' }, `${num(got.kcal)} kcal`),
      h('p', null, back ? `Goal ${num(plan.goal)}` : left >= 0 ? `${num(left)} left of ${num(plan.goal)}` : `${num(-left)} over ${num(plan.goal)}. One day does not matter, the week does.`),
      h('p', null, `Protein ${got.protein}${plan.protein ? ` of ${plan.protein}` : ''} g`)));

    root.append(section('Add food',
      seg('Day', [[0, 'Today'], [1, 'Yesterday']], back, (v) => { back = v; draw(); }),
      h('h3', null, 'Portions'), seg('Portions', SIZES, size, (v) => { size = v; draw(); }),
      mine.length ? h('h3', null, 'My meals') : null,
      mine.length ? h('div', { class: 'row' }, mine.map((m) => button(`${m.name}, ${num(m.kcal)}`, () => add(m.name, m.kcal, m.protein), 'song'))) : null,
      h('h3', null, 'Not sure? Pick a plate'),
      h('div', { class: 'row' }, PLATES.map(([n, k, p]) => button(`${n}, ${k}`, () => add(n, k, p)))),
      quick(), list()));

    if (got.list.length) root.append(section(back ? 'Eaten yesterday' : 'Eaten today', h('ul', { class: 'rows' }, got.list.map((e) => h('li', null,
      h('span', { class: 'grow' }, e.name, h('small', null, `${num(e.kcal)} kcal${e.protein ? `, ${e.protein} g protein` : ''}`)),
      button('Remove', () => save(store.remove(day, e.id)), 'plain'))))));

    root.append(section('My goal',
      h('p', null, `You use about ${num(plan.need)} kcal a day. ${plan.light ? 'On a light day the goal is lower.' : plan.losing ? `The goal is ${num(plan.goal)}, so that you lose weight.` : 'The goal holds your weight.'}`),
      plan.slower ? h('p', { class: 'quiet' }, 'Your chosen pace would mean too little food, so the goal is higher and the weight goes down more slowly.') : null,
      set().weightGoal ? null : h('p', null, h('a', { href: '#/weight' }, 'Set a goal weight')),
      h('p', { class: 'quiet' }, plan.last ? `Corrected on ${long(addDays(plan.last, 1))} from your own weight and food. Next check ${long(plan.check)}.` : `This is an estimate. On ${long(plan.check)} it is checked against your real weight. For that, log most days and weigh in at least three times a week.`),
      h('details', { open: setupOpen, ontoggle: (e) => { setupOpen = e.target.open; } }, h('summary', null, 'Change my details'), setup(f)),
      mine.length ? h('details', null, h('summary', null, 'Remove a saved meal'), h('ul', { class: 'rows' }, mine.map((m) => h('li', null, h('span', { class: 'grow' }, m.name), button('Remove', () => save(store.set('myMeals', meals().filter((x) => x.id !== m.id))), 'plain'))))) : null,
      button('Turn food off', () => save(store.set('food', { ...f, on: false })), 'plain'),
      h('p', { class: 'quiet' }, 'What you noted stays saved.')));
  }
  draw();
  const wake = () => { if (document.visibilityState === 'visible' && today !== dateKey(new Date())) { today = dateKey(new Date()); back = 0; draw(); } };
  document.addEventListener('visibilitychange', wake);
  return () => document.removeEventListener('visibilitychange', wake);
}
