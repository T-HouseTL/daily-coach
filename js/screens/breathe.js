import { h, button, clock, field, keepAwake, check } from '../ui.js';
import { dateKey, mondayOf, breathPlan, flagsOf, healthFlags } from '../core.js';
import { settingsOf, breathForPlan } from '../data.js';
import { MINUTES, techniques, inWords, cyclesFor, phaseAt, fullAfter } from '../breathing.js';
import { signal, say, hush, beep } from '../sound.js';
import { TONES, HZ, toneSpec, startTone, stopTone, toneOn, toneVolume, toneBreath } from '../tones.js';

export function breathe(root, ctx) {
  const { store } = ctx;
  const day = dateKey(new Date());
  const set = settingsOf(store.state);
  const noHold = flagsOf(set).noHold;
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
  const voiceOn = () => settingsOf(store.state).voice;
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

  const list = () => techniques(settingsOf(store.state).breathOwn, noHold);
  const wantsHolds = () => !noHold && (settingsOf(store.state).breathHolds ?? results.length > 0);

  function intro() {
    const all = list();
    const now = settingsOf(store.state);
    const id = all[now.breathTech] ? now.breathTech : 'calm';
    const t = all[id];
    const mins = MINUTES.includes(now.breathMins?.[id]) ? now.breathMins[id] : t.mins;
    const press = (on, attrs, ...kids) => h('button', { type: 'button', 'aria-pressed': String(on), ...attrs }, ...kids);
    show(
      h('div', { class: 'picks', role: 'group', 'aria-label': 'Technique' }, Object.entries(all).map(([key, x]) => press(key === id, { class: 'pick', onclick: () => { store.set('breathTech', key); intro(); } },
        h('span', { class: 'pick-name' }, x.name), h('span', { class: 'quiet' }, inWords(x))))),
      h('p', null, t.why),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Minutes' }, MINUTES.map((m) => press(m === mins, { onclick: () => { store.set('breathMins', { ...now.breathMins, [id]: m }); intro(); } }, `${m} min`))),
      button('Start breathing', () => guided(t, mins), 'primary big'),
      t.own ? button('Delete this pattern', () => { store.set('breathOwn', now.breathOwn.filter((o) => o.id !== id)); store.set('breathTech', 'calm'); intro(); }, 'plain') : null,
      ownForm(now.breathOwn),
      noHold ? h('p', { class: 'note' }, healthFlags(set.health).noHold ? 'Patterns with a hold are off because of your health answers. Ask your doctor.' : 'Patterns with a hold are off in the gentle version.') : h('section', { class: 'holds' },
        h('h2', null, 'Long holds'), h('p', { class: 'quiet' }, 'A separate training: short holds after a normal breath out, a little longer each week.'),
        check('Do the holds after my breathing', wantsHolds(), (on) => store.set('breathHolds', on)),
        button('Start the holds', safety)));
  }

  function ownForm(own) {
    const name = h('input', { type: 'text', maxlength: 30, placeholder: 'My pattern' });
    const parts = [['In', 3, 10, 4], ['Hold', 0, 10, 0], ['Out', 3, 15, 6], ['Hold after out', 0, 10, 0]];
    const picks = parts.map(([label, from, to, start]) => {
      const box = h('select', null, Array.from({ length: to - from + 1 }, (_, i) => h('option', { value: from + i }, from + i ? `${from + i} s` : 'None')));
      box.value = start;
      return { label, box };
    });
    const shown = noHold ? picks.filter((x) => !x.label.startsWith('Hold')) : picks;
    if (own.length >= 8) return h('p', { class: 'quiet' }, 'You have eight patterns of your own. Delete one to make another.');
    return h('details', { class: 'more' }, h('summary', null, 'Make your own pattern'), field('Name', name),
      h('div', { class: 'four' }, shown.map((x) => field(x.label, x.box))),
      button('Save pattern', () => {
        const id = `own-${Date.now()}`;
        store.set('breathOwn', [...own, { id, name: name.value.trim(), secs: picks.map((x) => Number(x.box.value)) }]);
        store.set('breathTech', id);
        intro();
      }));
  }

  // The circle grows and shrinks with the breath; the number counts the seconds of this step.
  function guided(t, mins) {
    awake();
    begin();
    const cycles = cyclesFor(t, mins);
    const fill = h('div', { class: 'breath-fill' });
    const word = h('p', { class: 'breath-word', 'aria-live': voiceOn() ? 'off' : 'polite' }, 'Get ready');
    const num = h('p', { class: 'huge', 'aria-hidden': 'true' }, '3');
    const bar = h('span', { style: 'transform: scaleX(0)' });
    const left = h('p', { class: 'quiet' }, inWords(t));
    let from = Date.now() + 3000, pausedAt = 0, last = '';
    const grow = (size, secs) => { fill.style.transitionDuration = `${secs}s`; fill.style.transform = `scale(${size})`; };
    const pause = button('Pause', () => {
      if (pausedAt) { from += Date.now() - pausedAt; pausedAt = 0; last = ''; } else { pausedAt = Date.now(); hush(); fill.style.transform = getComputedStyle(fill).transform; fill.style.transitionDuration = '0s'; }
      pause.textContent = pausedAt ? 'Go on' : 'Pause';
    });
    show(h('h2', null, t.name), h('div', { class: 'breath-stage' }, fill, h('div', { class: 'breath-text' }, word, num)),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, bar), left,
      h('div', { class: 'row' }, pause, button('Finish', () => finishBreathing(Date.now() - from > 60000))));
    timer = setInterval(() => {
      if (pausedAt) return;
      const secs = (Date.now() - from) / 1000;
      if (secs < 0) { num.textContent = String(Math.ceil(-secs)); return; }
      const p = phaseAt(t, cycles, secs);
      if (p.done) { hush(); signal(); finishBreathing(true); return; }
      num.textContent = String(p.left);
      bar.style.transform = `scaleX(${(secs / p.total).toFixed(4)})`;
      left.textContent = `Breath ${p.round + 1} of ${cycles}, ${clock(p.totalLeft)} left`;
      const key = `${p.round}-${p.i}`;
      if (key !== last) {
        last = key;
        word.textContent = p.word;
        grow(fullAfter(t, p.i), p.long * (1 - p.share));
        say(p.word);
        toneBreath(p.word === 'A little more' ? 'In' : p.word);
      }
    }, 100);
  }

  function finishBreathing(counts) {
    stop();
    hush();
    toneBreath('');
    if (counts && wantsHolds()) { store.put(day, 'item-breathe', { status: 'done' }); safety(); return; }
    end();
    release?.();
    release = null;
    if (!counts) { intro(); return; }
    const ok = store.put(day, 'item-breathe', { status: 'done' });
    show(h('h2', null, ok ? 'Done for today' : 'Not saved'), ok ? null : h('p', { class: 'warn' }, store.lastError), button('Breathe again', intro), h('a', { href: '#/' }, 'Back to today'));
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
