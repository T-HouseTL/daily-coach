import { h, button, clock, field, keepAwake, check } from '../ui.js';
import { dateKey, mondayOf, breathPlan, healthFlags } from '../core.js';
import { settingsOf, breathForPlan } from '../data.js';
import { signal, say, hush, beep } from '../sound.js';
import { TONES, HZ, toneSpec, startTone, stopTone, toneOn, toneVolume, toneBreath } from '../tones.js';

const SLOW_MS = 5 * 60000;

export function breathe(root, ctx) {
  const { store } = ctx;
  const day = dateKey(new Date());
  const set = settingsOf(store.state);
  const noHold = healthFlags(set.health).noHold;
  const results = breathForPlan(store.state);

  // The week's starting target limits how fast the hold may rise.
  let week = set.breathWeek;
  if (week?.monday !== mondayOf(day)) {
    week = { monday: mondayOf(day), start: week ? breathPlan({ results, startOfWeekTarget: week.start }).target : 15 };
    if (!noHold) store.set('breathWeek', week);
  }
  const plan = () => breathPlan({ results: breathForPlan(store.state), startOfWeekTarget: week.start, acceptedLevel: settingsOf(store.state).breathLevel });

  const view = h('div', { class: 'breathe' });
  let session = false;
  root.append(h('h1', null, 'Breathe'), view, tonePanel());
  let timer = null, release = null, round = 0;
  const held = [];
  const stop = () => { clearInterval(timer); timer = null; };
  const awake = () => { release ||= keepAwake(); };
  const show = (...kids) => view.replaceChildren(...kids.filter(Boolean));

  // The tone or mix is remembered and starts with the breathing.
  function play() {
    const now = settingsOf(store.state);
    startTone(toneSpec(now.breathTone, now.toneMix), now.toneVolume);
  }
  function tonePanel() {
    const listen = button('Listen', () => { if (toneOn()) stopTone(); else play(); label(); });
    const own = h('fieldset', { class: 'mix' });
    const again = (was) => { if (session || was) play(); label(); };
    const label = () => {
      const now = settingsOf(store.state);
      listen.textContent = toneOn() ? 'Stop' : 'Listen';
      listen.hidden = session || now.breathTone === 'off';
      own.hidden = now.breathTone !== 'own';
    };
    const drawOwn = () => {
      const { tones, beat } = settingsOf(store.state).toneMix;
      const save = (mix) => { const was = toneOn(); store.set('toneMix', mix); stopTone(); drawOwn(); again(was); };
      own.replaceChildren(h('legend', null, 'Up to three tones'), h('div', { class: 'seg' }, HZ.map((hz) => h('button', {
        type: 'button', 'aria-pressed': String(tones.includes(hz)), 'aria-label': `${hz} Hz`, disabled: !tones.includes(hz) && tones.length > 2,
        onclick: () => save({ beat, tones: tones.includes(hz) ? tones.filter((x) => x !== hz) : [...tones, hz] }),
      }, String(hz)))), check('Slow beat', beat, (on) => save({ tones, beat: on })));
    };
    const groups = [...new Set(Object.values(TONES).map((x) => x.group))];
    const pick = h('select', { onchange: (e) => { const was = toneOn(); store.set('breathTone', e.target.value); stopTone(); again(was); } },
      h('option', { value: 'off' }, 'No sound'), groups.map((g) => h('optgroup', { label: g },
        Object.entries(TONES).filter(([, x]) => x.group === g).map(([id, x]) => h('option', { value: id }, x.label)))));
    pick.value = TONES[set.breathTone] ? set.breathTone : 'off';
    const volume = h('input', { type: 'range', min: 10, max: 100, step: 5, value: set.toneVolume,
      oninput: (e) => toneVolume(Number(e.target.value)), onchange: (e) => store.set('toneVolume', Number(e.target.value)) });
    tonePanel.label = label;
    drawOwn();
    label();
    return h('section', { class: 'tones' }, h('h2', null, 'Healing sound'), field('Plays while you breathe', pick), own, field('Loudness', volume), listen,
      h('p', { class: 'quiet' }, 'Many people find these tones calming. No good study shows that a tone heals or cleans the body, so it never replaces a doctor. Keep it soft.'));
  }
  const begin = () => {
    if (session) return;
    session = true;
    play();
    tonePanel.label();
  };
  const end = () => { session = false; stopTone(3); tonePanel.label(); };

  function intro() {
    show(h('p', null, 'Five minutes of slow breathing, then short holds after a normal breath out.'),
      noHold ? h('p', { class: 'note' }, 'Breath holds are off because of your health answers. Slow breathing stays. Ask your doctor.') : null,
      button('Start slow breathing', slow, 'primary big'),
      noHold ? null : button('Go straight to the holds', safety, 'plain'));
  }

  function slow() {
    awake();
    begin();
    const until = Date.now() + SLOW_MS;
    const phase = h('p', { class: 'huge', 'aria-live': 'polite' }, 'In');
    const left = h('p', { class: 'quiet' }, '5:00 left');
    const begun = Date.now();
    let last = '';
    show(h('div', { class: 'circle', 'aria-hidden': 'true' }, h('div', { class: 'circle-fill' })), phase, left,
      button(noHold ? 'Finish' : 'Go to the holds', () => { stop(); hush(); finishSlow(); }, 'big'));
    timer = setInterval(() => {
      const t = (Date.now() - begun) % 10000;
      const word = t < 4000 ? 'In' : 'Out';
      if (word !== last) { last = word; phase.textContent = word; say(word); toneBreath(word); }
      left.textContent = `${clock((until - Date.now()) / 1000)} left`;
      if (Date.now() >= until) { stop(); hush(); signal(); finishSlow(); }
    }, 200);
  }

  function finishSlow() {
    toneBreath('');
    if (!noHold) { safety(); return; }
    end();
    release?.();
    release = null;
    const ok = store.put(day, 'item-breathe', { status: 'done' });
    show(h('h2', null, ok ? 'Saved' : 'Not saved'), ok ? null : h('p', { class: 'warn' }, store.lastError), h('a', { href: '#/' }, 'Back to today'));
  }

  function safety() {
    stop();
    const p = plan();
    let agreed = !p.needsNewSafetyOk;
    const go = button('I have read this', () => {
      if (p.needsNewSafetyOk) store.set('breathLevel', p.level);
      ready();
    }, 'primary big');
    go.disabled = !agreed;
    show(h('h2', null, 'Before you hold your breath'),
      h('ul', { class: 'cues' }, [
        'Sit or lie down.',
        'Never in or near water. Never while driving or standing.',
        'Never breathe fast and deep before a hold.',
        'Stop at the first clear urge, dizziness or tingling. You can faint without warning.',
        'Not alone for holds above 40 seconds.',
      ].map((x) => h('li', null, x))),
      p.needsNewSafetyOk ? check(`Targets are now up to ${p.level} s. I am seated and someone is near.`, false, (on) => { agreed = on; go.disabled = !on; }) : null,
      go);
  }

  function ready() {
    const p = plan();
    show(h('p', { class: 'quiet' }, `Hold ${round + 1} of ${p.rounds}`),
      h('h2', null, p.needsSeat ? 'Sit down for this one. Not alone.' : 'Breathe normally'),
      h('p', null, 'Let one normal breath out, then start. Do not take a big breath first.'),
      button('Start hold', () => hold(p.target), 'primary big'),
      button('Stop for today', done, 'plain'));
  }

  function hold(target) {
    awake();
    begin();
    const begun = Date.now();
    let over = false;
    const finish = (reached) => {
      if (over) return;
      over = true;
      stop();
      const secs = reached ? target : Math.min(target, Math.round((Date.now() - begun) / 1000));
      if (reached) { signal(); say('Stop. Breathe.'); } else beep();
      held.push(secs);
      const ok = store.put(day, `breath-${Date.now()}`, { secs, target });
      round += 1;
      rest(secs, ok, reached);
    };
    show(h('button', { type: 'button', class: 'done-area tall', onclick: () => finish(false) },
      h('span', { class: 'done-word' }, 'Tap at the first urge'), h('span', { class: 'quiet' }, 'A signal tells you when to stop.')));
    timer = setInterval(() => { if (Date.now() - begun >= target * 1000) finish(true); }, 100);
  }

  function rest(secs, ok, reached) {
    const p = plan();
    const result = h('h2', null, reached ? `You reached the signal at ${secs} s` : `You held ${secs} s`);
    const failed = ok ? null : h('p', { class: 'warn', role: 'alert' }, store.lastError);
    if (round >= p.rounds) { done(); return; }
    const end = Date.now() + p.rest * 1000;
    const num = h('p', { class: 'huge' }, clock(p.rest));
    show(result, failed, h('p', { class: 'quiet' }, 'Rest and breathe normally'), num);
    timer = setInterval(() => {
      const left = (end - Date.now()) / 1000;
      num.textContent = clock(left);
      if (left <= 0) { stop(); beep(); ready(); }
    }, 200);
  }

  function done() {
    stop();
    end();
    release?.();
    release = null;
    const ok = held.length ? store.put(day, 'item-breathe', { status: 'done' }) : true;
    show(h('h2', null, held.length ? 'Done for today' : 'No holds today'),
      held.length ? h('p', null, `Holds: ${held.map((x) => `${x} s`).join(', ')}`) : null,
      ok ? null : h('p', { class: 'warn' }, store.lastError),
      h('a', { href: '#/' }, 'Back to today'));
  }

  intro();
  return () => { stop(); hush(); stopTone(0.5); release?.(); };
}
