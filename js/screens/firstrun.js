import { h, button, field } from '../ui.js';
import { dateKey } from '../core.js';
import { restoreField } from '../backup.js';
import { healthList } from './settings.js';

export function firstrun(root, ctx) {
  const { store } = ctx;
  const answers = { figure: 'man', water: 2000, push: '', plank: '', health: {} };
  const view = h('div', { class: 'firstrun' });
  root.append(view);
  const head = (n, title) => [h('p', { class: 'quiet' }, `Step ${n} of 3`), h('h1', null, title)];

  function one() {
    const water = h('input', { type: 'number', inputmode: 'numeric', min: 500, max: 4000, step: 100, value: answers.water, oninput: (e) => { answers.water = Number(e.target.value); } });
    const inSafari = /iPad|iPhone|iPod/.test(navigator.userAgent) && navigator.standalone === false;
    view.replaceChildren(...head(1, 'Who is training?'),
      inSafari ? h('p', { class: 'note card' }, 'Already set up on your Home Screen? Then close this page and open Daily Coach from its icon.') : '',
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Figure' }, ['man', 'woman'].map((x) => h('button', {
        type: 'button', 'aria-pressed': String(answers.figure === x), onclick: () => { answers.figure = x; answers.water = x === 'man' ? 2000 : 1600; one(); },
      }, x === 'man' ? 'Man' : 'Woman'))),
      field('Drink goal per day, ml', water),
      button('Next', two, 'primary big'),
      button('I already use this on another device', other, 'plain'));
  }

  // Take the plan from the first device before anything new is written here.
  function other() {
    const token = h('input', { type: 'password', autocomplete: 'off', 'aria-label': 'GitHub token' });
    const note = h('p', { class: 'warn', role: 'alert' });
    view.replaceChildren(h('h1', null, 'Bring your data here'),
      restoreField(ctx, () => {
        if (!store.state.settings.setupDone?.v) { note.textContent = 'This backup holds no finished plan. Set this device up instead.'; return; }
        ctx.desk.auto();
        ctx.go('#/');
        ctx.rerender();
      }),
      h('h2', null, 'Or connect to the other device'),
      h('p', null, 'On the first device, open Settings and turn on Computer and phone together. Then paste the same GitHub token here.'),
      field('GitHub token', token),
      button('Connect', async (e) => {
        if (!token.value.trim()) return;
        const go = e.target;
        go.disabled = true;
        note.textContent = '';
        const ok = await ctx.sync.connect(token.value);
        go.disabled = false;
        if (!ok) { note.textContent = ctx.sync.error; ctx.sync.disconnect(); return; }
        if (!store.state.settings.setupDone?.v) { note.textContent = 'Connected, but no plan was found there. Set this device up instead.'; return; }
        ctx.desk.auto();
        ctx.go('#/');
        ctx.rerender();
      }, 'primary big'), button('Back', one, 'plain'), note);
  }

  function two() {
    const num = (key) => h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 900, value: answers[key], oninput: (e) => { answers[key] = e.target.value; } });
    view.replaceChildren(...head(2, 'Where you are now'),
      field('Clean push-ups in a row', num('push')), field('Longest plank, seconds', num('plank')),
      h('p', { class: 'quiet' }, 'Leave a box empty if you do not know: the plan then starts with 6 push-ups and a 20 second plank.'),
      button('Next', three, 'primary big'), button('I don\'t know', () => { answers.push = ''; answers.plank = ''; three(); }), button('Back', one, 'plain'));
  }

  function three() {
    const note = h('p', { class: 'warn', role: 'alert' });
    view.replaceChildren(...head(3, 'Any of these?'), healthList(answers.health, (v) => { answers.health = v; }),
      button('Finish', () => {
        const day = dateKey(new Date());
        const value = (v, fallback) => (v === '' ? fallback : Math.max(0, Math.floor(Number(v))));
        const ok = [
          store.set('figure', answers.figure), store.set('waterGoal', answers.water || 2000), store.set('health', answers.health),
          store.put(day, 'test-pushup', { value: value(answers.push, 6), guess: answers.push === '' }), store.put(day, 'test-plank', { value: value(answers.plank, 20), guess: answers.plank === '' }),
          store.set('setupDone', true),
        ].every(Boolean);
        if (!ok) { note.textContent = store.lastError; return; }
        ctx.desk.auto();
        ctx.go('#/');
        ctx.rerender();
      }, 'primary big'), button('Back', two, 'plain'), note);
  }

  one();
}
