// The Sunday letter.
import { h } from '../ui.js';
import { dateKey } from '../core.js';
import { letter } from '../letter.js';

const say = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

export function weekLetter(root, ctx) {
  const x = letter(ctx.store.state, dateKey(new Date()));
  root.append(h('h1', null, 'Your week'), h('p', { class: 'quiet' }, `${say(x.monday)} to ${say(x.sunday)}`),
    h('p', null, x.greeting), ...x.lines.map((line) => h('p', null, line)), h('p', null, x.closing));
}
