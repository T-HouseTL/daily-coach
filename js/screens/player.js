import { h, button, clock, keepAwake } from '../ui.js';
import { dateKey, addDays } from '../core.js';
import { settingsOf, ofKind, statusOf, isPush, planksHeld } from '../data.js';
import { buildSession } from '../sessions.js';
import { LIB } from '../library.js';
import { burn, burnWeight, aboutText, NO_WEIGHT, ESTIMATE } from '../burn.js';
import { mountDemo } from '../demo.js';
import { musicPanel } from '../music.js';
import { kindOf } from '../praise.js';
import { beep, buzz, signal, say, hush } from '../sound.js';

const LEAD = 3000;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const cues = (m) => [
  h('ul', { class: 'cues' }, m.cues.map((c) => h('li', null, c))),
  h('p', { class: 'mistake' }, h('strong', null, 'Common mistake: '), m.avoid),
];

export function player(root, ctx, [id, turn]) {
  const { store } = ctx;
  const day = dateKey(new Date());

  if (['firstmeal', 'lastmeal', 'eatclose', 'water'].includes(id)) {
    const titles = { firstmeal: 'Eating opens, protein first', lastmeal: 'Last meal', eatclose: 'Eating closes', water: 'Water' };
    root.append(h('h1', null, titles[id]),
      statusOf(store.state, day)[id] ? h('p', null, 'Marked done today.') : button('Done', () => { store.put(day, `item-${id}`, { status: 'done' }); ctx.go('#/'); }, 'primary big'));
    return undefined;
  }

  const session = buildSession(store.state, day, id, Number(turn) || 0);
  if (!session) {
    root.append(h('h1', null, 'Not available'), h('p', null, 'This session is switched off or does not exist.'), h('a', { href: '#/' }, 'Back to today'));
    return undefined;
  }

  // Sets already finished today are not asked for again.
  let steps = [...session.steps];
  if (id !== 'break') {
    const done = {};
    for (const e of ofKind(store.state, day, 'set-')) if (e.session === id) done[e.move] = (done[e.move] || 0) + 1;
    const left = steps.filter((x) => !(done[x.move] > 0 && done[x.move]--));
    if (left.length) steps = left;
  }

  let sex = settingsOf(store.state).figure;
  let at = 0, phase = 'preview', startAt = 0, endAt = 0, said = -1, release = null, timer = null, skipped = 0, message = '', cheer = '';
  const log = [];
  const figure = h('div', { class: 'figure' });
  let demo = null;
  const panel = h('div', { class: 'player-panel' });
  const sexRow = h('div', { class: 'seg', role: 'group', 'aria-label': 'Figure' }, ['man', 'woman'].map((x) => h('button', {
    type: 'button', 'aria-pressed': String(x === sex), onclick: (e) => {
      sex = x;
      store.set('figure', x);
      for (const b of e.target.parentElement.children) b.setAttribute('aria-pressed', String(b === e.target));
      demo?.setSex(sex);
    },
  }, x === 'man' ? 'Man' : 'Woman')));
  const music = musicPanel(store, id === 'dance' ? 'music' : 'musicOther');
  root.append(h('div', { class: 'player' }, h('h1', null, session.title), figure, panel), music.el);

  const tempoOf = (x) => x.tempo || LIB[x.move].tempo;
  let shown = '';
  function show() {
    const x = steps[Math.min(at, steps.length - 1)];
    const flip = LIB[x.move].sides && x.side === 'Right side';
    const tempo = x.mode === 'reps' ? tempoOf(x) : 0;
    const key = `${x.move}|${tempo}`;
    if (key !== shown) {
      shown = key;
      demo = mountDemo(figure, x.move, sex, { playing: !still(), flip, tempo });
    } else demo.setFlip(flip);
  }

  function preview() {
    const x = steps[0], m = LIB[x.move];
    const names = [...new Set(steps.map((y) => LIB[y.move].name))];
    panel.replaceChildren(sexRow, h('h2', null, m.name),
      button('Start', () => { release = keepAwake(); music.start(); timer = setInterval(tick, 200); beginSet(); }, 'primary big'),
      ...cues(m), h('p', { class: 'quiet' }, `${steps.length} ${steps.length === 1 ? 'set' : 'sets'}: ${names.join(', ')}`));
  }

  function beginSet() {
    const x = steps[at], m = LIB[x.move];
    phase = 'set';
    said = -1;
    startAt = Date.now() + LEAD;
    endAt = x.mode === 'time' ? startAt + x.secs * 1000 : 0;
    show();
    if (!still()) demo.play();
    const num = h('span', { class: 'huge' }, x.mode === 'time' ? clock(x.secs) : '0');
    const share = h('span', { style: 'transform: scaleX(0)' });
    const goal = x.mode === 'time' ? 'seconds left, tap when you stop' : `of ${x.reps}, tap when done`;
    panel.replaceChildren(
      h('p', { class: 'quiet' }, [x.label, x.side].filter(Boolean).join(', ')),
      h('h2', null, m.name),
      h('button', { type: 'button', class: 'done-area', onclick: () => finishSet(false), 'aria-label': 'Done' },
        num, h('span', { class: 'quiet' }, goal), h('span', { class: 'bar', 'aria-hidden': 'true' }, share), h('span', { class: 'done-word' }, 'Done')),
      h('div', { class: 'row' },
        button('It hurts', pain),
        button('Skip set', () => { skipped += 1; advance(x); }, 'plain'),
        x.move === 'widePushup' || x.move === 'closePushup' ? button('Go to knees', () => {
          steps = steps.map((y, i) => (i >= at && isPush(y.move) ? { ...y, move: 'kneePushup' } : y));
          beginSet();
        }, 'plain') : null),
      h('p', { class: 'mistake' }, m.cues[0]));
    tick.num = num;
    tick.bar = (v) => { share.style.transform = `scaleX(${Math.min(1, Math.max(0, v)).toFixed(3)})`; };
    say(x.side ? `${m.name}, ${x.side}` : m.name);
  }

  function tick() {
    const now = Date.now();
    if (phase === 'set') {
      const x = steps[at];
      if (now < startAt) { tick.num.textContent = x.mode === 'time' ? clock(x.secs) : '0'; return; }
      if (x.mode === 'time') {
        const left = Math.ceil((endAt - now) / 1000);
        tick.num.textContent = clock(left);
        tick.bar(1 - left / x.secs);
        if (left !== said) {
          said = left;
          if (left === 10 && x.secs > 20) say('Ten seconds');
          else if (left > 0 && left <= 3) beep();
        }
        if (left <= 0) finishSet(true);
      } else {
        const n = Math.min(x.reps, Math.floor((now - startAt) / (tempoOf(x) * 1000)) + 1);
        tick.num.textContent = String(n);
        tick.bar(n / x.reps);
        if (n !== said) { said = n; demo.beat(n); say(n); buzz(30); }
      }
    } else if (phase === 'rest') {
      const left = Math.ceil((endAt - now) / 1000);
      tick.num.textContent = clock(left);
      if (left <= 0) { signal(); beginSet(); }
    }
  }

  function finishSet(timedOut) {
    if (phase !== 'set') return;
    const x = steps[at];
    hush();
    if (timedOut) signal(); else beep();
    const secs = x.mode === 'time' ? Math.max(0, Math.min(x.secs, Math.round((Date.now() - startAt) / 1000))) : undefined;
    const data = x.mode === 'time' ? { move: x.move, secs, session: id } : { move: x.move, reps: x.reps, session: id, ...(x.side === 'Each side' ? { both: true } : {}) };
    const setId = `set-${uid()}`;
    if (store.put(day, setId, data)) log.push({ ...data, setId, full: x.mode !== 'time' || secs >= x.secs });
    else message = store.lastError;
    // Only a set held to its end is praised, and nothing more is said once something hurt.
    if (log.at(-1)?.setId === setId && log.at(-1).full && at + 1 < steps.length) cheer = ctx.praise.line(kindOf(id) === 'calm' ? 'calmSet' : 'set');
    advance(x);
  }

  function pain() {
    const x = steps[at];
    const push = isPush(x.move);
    ctx.praise.hush(true);
    if (push) store.put(day, 'pain', { until: addDays(day, 2) });
    steps = steps.filter((y, i) => i < at || (push ? !isPush(y.move) : y.move !== x.move));
    message = push ? 'Push-ups stop for now and are halved for 3 days. If the pain stays, see a doctor.'
      : 'This movement is left out. If the pain stays, see a doctor.';
    hush();
    skipped += 1;
    if (at >= steps.length) end(); else rest(x, 20);
  }

  function advance(prev) {
    hush();
    at += 1;
    if (at >= steps.length) end(); else rest(prev, prev.rest);
  }

  // The count assumes the planned number; fewer is put right here, so the record stays true.
  function counted(prev) {
    const last = log.at(-1);
    if (!last?.reps || last.move !== prev.move) return '';
    const text = h('span', null, `Counted ${last.reps}`);
    return h('div', { class: 'row' }, text, button('One less', () => {
      if (last.reps <= 1) return;
      const { move, reps, both, session: s } = last;
      if (store.put(day, last.setId, { move, reps: reps - 1, session: s, ...(both ? { both } : {}) })) { last.reps -= 1; text.textContent = `Counted ${last.reps}`; }
    }, 'plain'));
  }

  function rest(prev, secs) {
    phase = 'rest';
    endAt = Date.now() + secs * 1000;
    const x = steps[at];
    show();
    const num = h('span', { class: 'huge' }, clock(secs));
    panel.replaceChildren(
      message ? h('p', { class: 'warn', role: 'alert' }, message) : '',
      cheer ? h('p', { class: 'cheer-line', role: 'status' }, cheer) : '',
      h('p', { class: 'quiet' }, 'Rest'), num, counted(prev),
      h('h2', null, `Next: ${LIB[x.move].name}${x.side ? `, ${x.side.toLowerCase()}` : ''}`),
      x.move === 'wallSit' ? h('p', { class: 'quiet' }, x.label) : '',
      h('div', { class: 'row' }, button('+15 s', () => { endAt += 15000; tick(); }), button('Skip rest', beginSet, 'primary')));
    tick.num = num;
    message = '';
    cheer = '';
  }

  function burned() {
    const who = burnWeight(store.state);
    if (!who || !log.length) return '';
    if (!who.kg) return h('p', { class: 'quiet' }, NO_WEIGHT);
    return h('div', null, h('p', null, `Burned ${aboutText(burn(log, who.kg).total)}.`), h('p', { class: 'quiet' }, ESTIMATE));
  }

  function end() {
    phase = 'end';
    music.stop();
    clearInterval(timer);
    hush();
    release?.();
    demo?.pause();
    const tally = new Map();
    for (const e of log) {
      const t = tally.get(e.move) || { sets: 0, reps: 0, secs: 0 };
      t.sets += 1; t.reps += e.reps || 0; t.secs += e.secs || 0;
      tally.set(e.move, t);
    }
    let saved = !store.lastError;
    const praise = log.some((e) => e.full) ? ctx.praise.line(kindOf(id)) : '';
    ctx.praise.hush(true); // said here, not a second time on top
    if (log.length && id !== 'break') {
      saved = store.put(day, `item-${id}`, { status: 'done' });
      if (planksHeld(session.steps, ofKind(store.state, day, 'set-').filter((e) => e.session === id))) store.put(day, `plankok-${id}`);
    }
    const rate = (value, ev) => {
      if (store.put(day, `rate-${id}`, { value, circuit: session.circuit })) ctx.go('#/');
      else ev.target.textContent = 'Not saved';
    };
    panel.replaceChildren(
      message ? h('p', { class: 'warn' }, message) : '',
      praise && saved ? h('p', { class: 'cheer-line', role: 'status' }, praise) : '',
      h('h2', null, log.length ? (saved ? 'Saved' : 'Not saved') : 'Nothing done this time'),
      saved ? '' : h('p', { class: 'warn', role: 'alert' }, store.lastError),
      h('ul', { class: 'rows' }, [...tally].map(([move, t]) => h('li', null, h('span', { class: 'grow' }, LIB[move].name),
        h('span', null, `${t.sets} ${t.sets === 1 ? 'set' : 'sets'}, ${t.reps ? `${t.reps} reps` : clock(t.secs) + (t.secs < 60 ? ' s' : '')}`)))),
      skipped ? h('p', { class: 'quiet' }, `Left out: ${skipped}`) : '',
      burned(),
      log.length && id !== 'break'
        ? h('div', null, h('p', null, 'How was it?'), h('div', { class: 'row' },
          button('Easy', (e) => rate('easy', e)), button('Right', (e) => rate('right', e), 'primary'), button('Hard', (e) => rate('hard', e))))
        : button('Back to today', () => ctx.go('#/'), 'primary big'));
    message = '';
  }

  show();
  preview();
  return () => { ctx.praise.hush(false); music.destroy(); clearInterval(timer); hush(); release?.(); demo?.destroy(); };
}
