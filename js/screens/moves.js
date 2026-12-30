import { h, button } from '../ui.js';
import { LIB } from '../library.js';
import { settingsOf } from '../data.js';
import { mountDemo } from '../demo.js';

const GROUPS = { dance: 'Dance', strength: 'Strength', core: 'Core', legs: 'Legs', mobility: 'Mobility', desk: 'Desk', lymph: 'Lymph', breath: 'Breath and pelvic floor' };

export function moves(root, ctx, [id]) {
  const m = LIB[id];
  if (!m) {
    root.append(h('h1', null, 'Moves'));
    root.append(h('section', { class: 'block' }, h('h2', null, 'Start a session'), h('div', { class: 'row' }, [['dance', 'Dance'], ['flow', 'Body flow'], ['pilates', 'Wall Pilates'], ['hips', 'Hips and glutes'], ['soft', 'Soft stretch'], ['stretch', 'Evening stretch'], ['lymph', 'Lymph wake-up'], ['ground', 'Grounding']]
      .map(([go, name]) => button(name, () => { location.hash = `#/do/${go}`; })))));
    for (const [group, title] of Object.entries(GROUPS)) {
      root.append(h('section', { class: 'block' }, h('h2', null, title),
        h('ul', { class: 'list' }, Object.entries(LIB).filter(([, x]) => x.group === group)
          .map(([key, x]) => h('li', null, h('a', { href: `#/moves/${key}` }, x.name))))));
    }
    return undefined;
  }
  const figure = h('div', { class: 'figure' });
  let sex = settingsOf(ctx.store.state).figure;
  const demo = mountDemo(figure, id, sex, { playing: !window.matchMedia('(prefers-reduced-motion: reduce)').matches });
  let flip = false;
  const other = m.sides ? button('Other side', () => { flip = !flip; demo.setFlip(flip); }) : null;
  const speed = h('div', { class: 'seg', role: 'group', 'aria-label': 'Speed' }, [['Slower', 0.5], ['Normal', 1]].map(([label, x]) => h('button', {
    type: 'button', 'aria-pressed': String(x === 1), onclick: (e) => {
      demo.setSpeed(x);
      for (const b of e.target.parentElement.children) b.setAttribute('aria-pressed', String(b === e.target));
    },
  }, label)));
  const swap = button(sex === 'man' ? 'Show woman' : 'Show man', () => {
    sex = sex === 'man' ? 'woman' : 'man';
    swap.textContent = sex === 'man' ? 'Show woman' : 'Show man';
    demo.setSex(sex);
  });
  root.append(h('div', { class: 'player' }, h('h1', null, m.name), figure,
    h('div', { class: 'player-panel' }, h('div', { class: 'row' }, speed, swap, other),
      h('ul', { class: 'cues' }, m.cues.map((c) => h('li', null, c))),
      h('p', { class: 'mistake' }, h('strong', null, 'Common mistake: '), m.avoid),
      h('p', null, m.why),
      h('a', { href: '#/moves' }, 'All moves'))));
  return () => demo.destroy();
}
