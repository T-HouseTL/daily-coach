// A guided eye break: five steps, spoken, because the person looks away from the screen. Then one move away from the desk.
import { h, button, clock, keepAwake } from '../ui.js';
import { dateKey } from '../core.js';
import { ofKind } from '../data.js';
import { EYE_STEPS, breakMoves } from '../sessions.js';
import { settingsOf } from '../data.js';
import { LIB } from '../library.js';
import { beep, hush, say, signal } from '../sound.js';

export function eyes(root, ctx, [turn]) {
  const n = Number(turn) || 0, day = dateKey(new Date()), panel = h('div', { class: 'breathe' });
  let at = 0, end = 0, timer = null, release = null;
  const stop = () => { clearInterval(timer); timer = null; release?.(); release = null; hush(); };

  function step() {
    const x = EYE_STEPS[at], num = h('p', { class: 'huge' }, clock(x.secs));
    end = Date.now() + x.secs * 1000;
    let shown = x.secs;
    panel.replaceChildren(h('p', { class: 'quiet' }, `${at + 1} of ${EYE_STEPS.length}`), h('h2', null, x.name), h('p', null, x.how),
      x.dot ? h('div', { class: `dot-track ${x.dot}`, 'aria-hidden': 'true' }, h('div', { class: 'dot' })) : '', num,
      h('div', { class: 'row' }, button('Skip', next), button('Stop', () => { stop(); start(); }, 'plain')));
    say(x.say);
    clearInterval(timer);
    timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (left === shown) return;
      shown = left;
      num.textContent = clock(left);
      if (!left) { beep(520, 0.3); next(); }
    }, 200);
  }

  function next() {
    at += 1;
    if (at < EYE_STEPS.length) { step(); return; }
    stop();
    signal();
    store();
  }

  function store() {
    const ok = ctx.store.put(day, `eyes-${Date.now()}`, { n: EYE_STEPS.length }), moves = breakMoves(settingsOf(ctx.store.state)), move = LIB[moves[n % moves.length]].name;
    panel.replaceChildren(h('h2', null, 'Eyes done. Now get up.'), h('p', null, `One minute away from the chair: ${move}.`),
      ok ? '' : h('p', { class: 'warn', role: 'alert' }, ctx.store.lastError),
      button('Show me the move', () => ctx.go(`#/do/break/${n}`), 'primary big'), button('Back to today', () => ctx.go('#/'), 'plain'));
  }

  function start() {
    at = 0;
    const done = ofKind(ctx.store.state, day, 'eyes-').length;
    panel.replaceChildren(h('p', null, 'About a minute and a half. The voice tells you when to change, so you can look away.'),
      button('Start', () => { release = keepAwake(); step(); }, 'primary big'),
      h('ol', { class: 'cues' }, EYE_STEPS.map((x) => h('li', null, `${x.name}, ${x.secs} seconds`))),
      done ? h('p', { class: 'quiet' }, `Done today: ${done}`) : '',
      h('p', { class: 'quiet' }, 'This rests tired eyes. It does not improve eyesight. Stop if it hurts or you feel dizzy.'));
  }
  root.append(h('h1', null, 'Eye exercises'), panel);
  start();
  return stop;
}
