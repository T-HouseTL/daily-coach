// A nudge to a friend: you tick what goes in, you see the text, you send it with your own apps.
import { h, check, button, section, toast } from '../ui.js';
import { dateKey } from '../core.js';
import { settingsOf } from '../data.js';
import { HELLOS, shared, privateItems, shareText } from '../friends.js';

let secret = []; // private ticks are never remembered
let hello = HELLOS[0];

export function friends(root, ctx) {
  const { store } = ctx, day = dateKey(new Date());
  if (ctx.fresh) secret = [];
  let kept = settingsOf(store.state).friendTicks || [];
  const preview = h('p', { class: 'note written' });
  const text = () => shareText(store.state, day, hello, [...kept, ...secret]);
  const draw = () => { preview.textContent = text(); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(preview.textContent); toast('Copied. Paste it into a message.'); } catch { toast('Copying is blocked here. Hold the text and copy it.'); }
  };
  const send = async () => {
    if (!navigator.share) return copy();
    try { await navigator.share({ text: preview.textContent }); } catch (e) { if (e?.name !== 'AbortError') await copy(); }
  };
  root.append(h('h1', null, 'Friends'), h('p', null, 'This sends one message through your own apps. Nobody sees your app.'),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'First line' }, HELLOS.map((x) => h('button', {
      type: 'button', 'aria-pressed': String(x === hello), onclick: (e) => { hello = x; for (const b of e.target.parentElement.children) b.setAttribute('aria-pressed', String(b === e.target)); draw(); },
    }, x))),
    section('What goes in', ...shared(store.state, day).map(([id, label]) => check(label, kept.includes(id), (on) => {
      kept = on ? [...kept, id] : kept.filter((x) => x !== id);
      if (!store.set('friendTicks', kept)) toast(store.lastError);
      draw();
    }))),
    section('Private, tick each yourself', ...privateItems(store.state).map(([id, label]) => check(label, secret.includes(id), (on) => {
      secret = on ? [...secret, id] : secret.filter((x) => x !== id);
      draw();
    }))),
    section('This will be sent', preview, button('Send', send, 'primary big')));
  draw();
}
