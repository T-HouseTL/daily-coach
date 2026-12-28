// Meditation: a time, quiet music, a bell at both ends and one tap for each thought you notice.
import { h, button, clock, field, keepAwake, check } from '../ui.js';
import { dateKey } from '../core.js';
import { settingsOf, ofKind } from '../data.js';
import { say, hush, signal } from '../sound.js';
import { AMBIENT, startAmbient, stopAmbient, ambientVolume, bell, stopBell } from '../ambient.js';
import { TONES, toneSpec, startTone, stopTone, toneVolume } from '../tones.js';
import { musicPanel } from '../music.js';

const MINS = [3, 5, 10, 15, 20, 30];
export const GUIDE = ['Sit comfortably and close your eyes. Breathe as usual.', 'If a thought came, let it pass. Come back to your breath.', 'Slowly open your eyes.'];

export function meditate(root, ctx) {
  const { store } = ctx;
  const set = () => settingsOf(store.state);
  const view = h('div', { class: 'breathe' });
  const mine = musicPanel(store, 'sitMusic');
  let timer = null, later = null, release = null, listening = false;
  root.append(h('h1', null, 'Meditate'), view, mine.el);
  const quiet = (fade) => { stopAmbient(fade); stopTone(fade); mine.stop(); listening = false; };
  const play = () => { const s = set(); if (s.sitSound === 'mine') mine.start(); else if (AMBIENT[s.sitSound]) startAmbient(s.sitSound, s.toneVolume); else if (TONES[s.sitSound]) startTone(toneSpec(s.sitSound, s.toneMix), s.toneVolume); };

  function intro() {
    const s = set();
    mine.el.hidden = s.sitSound !== 'mine';
    const listen = button('Listen', () => { listening = !listening; if (listening) play(); else quiet(1); listen.textContent = listening ? 'Stop' : 'Listen'; });
    listen.hidden = s.sitSound === 'off' || s.sitSound === 'mine';
    const pick = h('select', { onchange: (e) => { store.set('sitSound', e.target.value); quiet(0.5); intro(); } },
      h('option', { value: 'off' }, 'Silence'), h('optgroup', { label: 'Meditation music' }, Object.entries(AMBIENT).map(([id, x]) => h('option', { value: id }, x))),
      h('optgroup', { label: 'Healing sound' }, Object.entries(TONES).filter(([id]) => id !== 'off' && id !== 'own').map(([id, x]) => h('option', { value: id }, x.label))),
      h('option', { value: 'mine' }, 'My own music or YouTube'));
    pick.value = AMBIENT[s.sitSound] || TONES[s.sitSound] || s.sitSound === 'mine' ? s.sitSound : 'off';
    const did = ofKind(store.state, dateKey(new Date()), 'sit-');
    view.replaceChildren(
      h('p', null, 'Sit quietly without thoughts, as long as it lasts. Thoughts will come. Each time you notice one and return to your breath, you are doing it right.'),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Minutes' }, MINS.map((m) => h('button', { type: 'button', 'aria-pressed': String(m === s.sitMins), onclick: () => { store.set('sitMins', m); quiet(0.5); intro(); } }, `${m} min`))),
      button('Start', sit, 'primary big'),
      field('Sound', pick),
      field('Loudness', h('input', { type: 'range', min: 10, max: 100, step: 5, value: s.toneVolume, oninput: (e) => { ambientVolume(Number(e.target.value)); toneVolume(Number(e.target.value)); }, onchange: (e) => store.set('toneVolume', Number(e.target.value)) })),
      listen,
      check('A voice guides me softly', s.sitVoice, (on) => store.set('sitVoice', on)),
      s.sitVoice && !s.voice ? h('p', { class: 'quiet' }, 'The voice is off for the whole app. ', h('a', { href: '#/settings' }, 'Turn it on in Settings')) : '',
      did.length ? h('p', { class: 'quiet' }, `Today: ${Math.round(did.reduce((a, e) => a + e.secs, 0) / 60)} min.`) : '');
  }

  function sit() {
    const s = set(), total = s.sitMins * 60;
    release ||= keepAwake();
    quiet(0.3);
    play();
    bell();
    if (s.sitVoice) later = setTimeout(() => { if (timer) say(GUIDE[0]); }, 3000);
    const begun = Date.now();
    let thoughts = 0, told = 0;
    const num = h('p', { class: 'huge' }, clock(total));
    const seen = h('span', { class: 'quiet' }, 'Tap when you notice a thought');
    const bar = h('span', { style: 'transform: scaleX(0)' });
    view.replaceChildren(num, h('div', { class: 'bar', 'aria-hidden': 'true' }, bar),
      h('button', { type: 'button', class: 'done-area sit', onclick: () => { thoughts += 1; seen.textContent = `${thoughts} ${thoughts === 1 ? 'thought' : 'thoughts'} noticed`; } }, seen),
      button('Finish', () => end(false), 'plain'));
    timer = setInterval(() => {
      const secs = (Date.now() - begun) / 1000;
      num.textContent = clock(total - secs);
      bar.style.transform = `scaleX(${Math.min(1, secs / total).toFixed(4)})`;
      const part = Math.floor(secs / 240);
      if (s.sitVoice && part > told && total - secs > 60) { told = part; say(GUIDE[1]); }
      if (secs >= total) end(true);
    }, 250);
    function end(full) {
      clearInterval(timer);
      clearTimeout(later);
      timer = null;
      hush();
      const day = dateKey(new Date()); // the day it ended on
      const secs = Math.min(total, Math.round((Date.now() - begun) / 1000));
      quiet(full ? 6 : 1.5);
      release?.();
      release = null;
      if (full) { bell(); signal(); if (s.sitVoice) later = setTimeout(() => say(GUIDE[2]), 1500); }
      if (secs < 60) { intro(); return; }
      const ok = store.put(day, `sit-${Date.now()}`, { secs, thoughts }) && store.put(day, 'item-meditate', { status: 'done' });
      const mins = Math.round(secs / 60);
      view.replaceChildren(h('h2', null, ok ? `${mins} ${mins === 1 ? 'minute' : 'minutes'} of quiet` : 'Not saved'),
        ok ? (thoughts ? h('p', null, `You noticed ${thoughts} ${thoughts === 1 ? 'thought' : 'thoughts'} and came back.`) : '') : h('p', { class: 'warn' }, store.lastError),
        button('Sit again', intro), h('a', { href: '#/' }, 'Back to today'));
    }
  }
  intro();
  return () => { clearInterval(timer); clearTimeout(later); stopBell(); timer = null; hush(); quiet(0.5); release?.(); mine.destroy(); };
}
