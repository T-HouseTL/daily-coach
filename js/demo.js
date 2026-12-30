// Every exercise picture goes through here. A video wins; else the 3D stand-in; else the written cues.
// Screens never import figure.js themselves.
import { h } from './ui.js';
import { LIB } from './library.js';

// The studio man and woman. Each file is one repetition as a loop; a move not listed here still uses the stand-in.
const clip = (move) => ({ man: `./assets/video/${move}-man.mp4`, woman: `./assets/video/${move}-woman.mp4` });
export const VIDEOS = Object.fromEntries(['pushup', 'inclinePushup', 'plank', 'calfRaise', 'march', 'soleus', 'bellyBreath', 'lymphNeck', 'lymphBelly', 'hipFlexor', 'kegel', 'lymphArm', 'squat', 'wallSit', 'wallPushup', 'cornerStretch', 'heelToe', 'oneLeg', 'closePushup', 'chairSquat', 'wallBridge', 'catCow', 'clapHands', 'clapCollar', 'clapArmpit', 'clapElbow', 'clapBelly', 'clapGroin', 'clapKnee'].map((m) => [m, clip(m)]));
const REST_AT = { squat: 1.6, wallBridge: 1.6, catCow: 3, wallPushup: 1.5, closePushup: 1.5, chairSquat: 0.7, clapHands: 0.45, clapCollar: 0.45, clapArmpit: 0.45, clapElbow: 0.45, clapBelly: 0.45, clapGroin: 0.45, clapKnee: 0.45 }; // seconds: a paused clip shows the working position, not a person standing
VIDEOS.widePushup = VIDEOS.pushup; // hands a little wide already; until its own clip is made

const fileFor = (move, sex) => LIB[move]?.video?.[sex] || VIDEOS[move]?.[sex] || '';

let current = null; // one picture, and so one Trainer, at a time

export function mountDemo(container, moveId, sex, { playing = true, speed = 1, flip = false, tempo = 0 } = {}) {
  current?.destroy();
  let trainer = null, video = null, dead = false, turn = 0;
  const playBtn = h('button', { type: 'button', class: 'figure-play', onclick: () => (playing ? api.pause() : api.play()) });
  const stage = h('div', { class: 'demo-stage' });
  container.replaceChildren(stage, playBtn);

  // tempo (seconds per repetition) keeps the picture in step with the spoken count
  const apply = () => {
    playBtn.textContent = playing ? 'Pause' : 'Play';
    if (video) {
      // one loop is one repetition, so it keeps step with the spoken count too
      const fit = tempo && video.duration ? video.duration / tempo : 1;
      video.playbackRate = Math.min(4, Math.max(0.25, speed * fit));
      video.classList.toggle('flipped', flip);
      if (playing) video.play().catch(() => {}); else video.pause();
    } else if (trainer) {
      trainer.speed = speed * (tempo && trainer.move?.dur ? trainer.move.dur / tempo : 1);
      trainer.playing = playing;
      trainer.flip = flip;
    }
  };

  const drop = () => {
    try { trainer?.dispose(); trainer?.r?.forceContextLoss(); } catch { /* already gone */ }
    trainer = null;
    video = null;
    stage.replaceChildren();
  };

  const cues = () => {
    drop();
    playBtn.hidden = true;
    stage.replaceChildren(h('div', { class: 'figure-note' },
      h('p', null, 'The moving picture cannot be shown here. Follow the cues.'),
      h('ul', null, (LIB[moveId]?.cues || []).map((c) => h('li', null, c)))));
  };

  async function load(noVideo = false) {
    const mine = ++turn;
    const stale = () => dead || mine !== turn;
    const label = `${LIB[moveId]?.name || moveId}, ${sex}`;
    const src = noVideo ? '' : fileFor(moveId, sex);
    playBtn.hidden = false;
    if (src) {
      drop();
      video = h('video', { src, loop: true, playsinline: true, preload: 'auto', 'aria-label': label });
      video.muted = true;
      video.addEventListener('loadedmetadata', () => {
        if (stale()) return;
        if (!playing && REST_AT[moveId]) video.currentTime = REST_AT[moveId];
        apply();
      });
      // no clip, for example offline: the drawn figure may still be stored on the phone
      video.addEventListener('error', () => { if (!stale()) load(true); });
      stage.append(video);
      apply();
      return;
    }
    try {
      if (!trainer) {
        drop();
        const { Trainer } = await import('./figure.js');
        if (stale()) return;
        const canvas = h('canvas', { role: 'img' });
        const wait = h('p', { class: 'figure-note quiet', role: 'status' }, 'Loading the figure');
        stage.append(canvas, wait);
        trainer = new Trainer(canvas);
      }
      trainer.canvas.setAttribute('aria-label', label);
      trainer.flip = flip;
      trainer.playing = playing;
      await trainer.show(moveId, sex);
      stage.querySelector('p.figure-note')?.remove();
      if (stale()) return;
      if (!playing && !trainer.time) trainer.time = REST_AT[moveId] || 0;
      apply();
    } catch {
      if (!stale()) cues();
    }
  }

  const api = {
    play() { playing = true; apply(); },
    pause() { playing = false; apply(); },
    // Called on every spoken number: the repetition starts when its number is said.
    beat(n) {
      if (!playing) return;
      const length = video ? video.duration : trainer?.move?.dur;
      if (!length) return;
      const t = (video ? video.currentTime : trainer.time) % length;
      const off = Math.min(t, length - t) / (video ? video.playbackRate : trainer.speed);
      if (off < 0.3) return;
      if (video) video.currentTime = 0; else trainer.time = (n - 1) * length; // the figure changes sides on every second one
    },
    setSex(next) { if (next !== sex) { sex = next; load(); } },
    setSpeed(next) { speed = next; apply(); },
    setFlip(next) { flip = !!next; apply(); },
    destroy() {
      dead = true;
      drop();
      container.replaceChildren();
      if (current === api) current = null;
    },
  };
  current = api;
  apply();
  load();
  return api;
}
