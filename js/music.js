// Music for a session: a built-in beat, files saved on this device, or a YouTube link in YouTube's own player.
import { h, button, field } from './ui.js';
import { context, unlock } from './sound.js';
import { settingsOf } from './data.js';

const BPM = 120, BEAT = 60 / BPM;

/* ---------- the built-in beat ---------- */
let loop = null;
export function stopBeat() { if (loop) { clearInterval(loop.timer); loop.out.gain.value = 0; loop.out.disconnect(); loop = null; } }
export function startBeat() {
  stopBeat();
  unlock();
  const ctx = context();
  if (!ctx) return;
  const out = ctx.createGain();
  out.gain.value = 0.35;
  out.connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const tone = (t, f0, f1, secs, vol, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + secs);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + secs);
    o.connect(g).connect(out); o.start(t); o.stop(t + secs);
  };
  const hiss = (t, freq, secs, vol) => {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + secs);
    n.connect(f).connect(g).connect(out); n.start(t, 0, secs);
  };
  const BASS = [55, 55, 65.4, 49], CHORD = [[220, 261.6, 329.6], [220, 261.6, 329.6], [261.6, 329.6, 392], [196, 246.9, 293.7]];
  let n = 0, next = ctx.currentTime + 0.05;
  // n counts half beats; sixteen bars of variation come from the bar number.
  const fill = () => {
    if (next < ctx.currentTime - 1) next = ctx.currentTime + 0.05; // the phone slept
    while (next < ctx.currentTime + 0.6) {
      const half = n % 8, bar = Math.floor(n / 8) % 4;
      if (half % 2 === 0) tone(next, 140, 45, 0.22, 0.9); else hiss(next, 7000, 0.06, 0.3);
      if (half === 2 || half === 6) hiss(next, 1500, 0.13, 0.4);
      if (half % 2 || half === 0) tone(next, BASS[bar] * 2, BASS[bar] * 2, 0.2, 0.35, 'triangle');
      if ([0, 3, 6].includes(half)) for (const f of CHORD[bar]) tone(next, f, f, 0.28, 0.09, 'triangle');
      next += BEAT / 2; n += 1;
    }
  };
  fill();
  loop = { out, timer: setInterval(fill, 150) };
}

/* ---------- files saved on this device ---------- */
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('daily-coach-music', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  const d = await db();
  try {
    return await new Promise((ok, no) => {
      const t = d.transaction('files', mode), r = fn(t.objectStore('files'));
      t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
    });
  } finally { d.close(); }
}
export const songs = () => run('readonly', (s) => s.getAll());
const addSong = (file) => run('readwrite', (s) => s.add({ name: file.name.replace(/\.[^.]+$/, ''), blob: file }));
const dropSong = (id) => run('readwrite', (s) => s.delete(id));

/* ---------- YouTube ---------- */
// Returns {v, list} from any usual YouTube address, or null.
export function youtubeId(text) {
  let u;
  try { u = new URL(/^https?:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  if (host !== 'youtube.com' && host !== 'youtu.be') return null;
  const v = host === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] || '';
  const list = u.searchParams.get('list') || '';
  const okV = /^[\w-]{11}$/.test(v) ? v : '', okL = /^[\w-]{10,60}$/.test(list) ? list : '';
  return okV || okL ? { v: okV, list: okL } : null;
}
export const youtubeSrc = ({ v, list }) => `https://www.youtube-nocookie.com/embed/${v || 'videoseries'}?playsinline=1&rel=0&autoplay=1&loop=1${list ? `&list=${list}` : `&playlist=${v}`}`;

/* ---------- the panel ---------- */
const KINDS = [['off', 'Off'], ['beat', 'Beat'], ['files', 'My music'], ['youtube', 'YouTube']];

// key: the setting that remembers the choice, 'music' for dance and 'musicOther' for all other sessions.
// The last song or link comes back by itself on Start.
export function musicPanel(store, key) {
  const set = () => settingsOf(store.state);
  let kind = set()[key], started = false, list = [], at = 0, url = '', alive = true;
  const player = h('audio', { preload: 'none' });
  const body = h('div', { class: 'music-body' });
  const note = h('p', { class: 'quiet', role: 'status' });
  player.addEventListener('ended', () => play(at + 1));

  function silence() { stopBeat(); player.pause(); }
  function play(i) {
    if (!list.length) return;
    at = (i + list.length) % list.length;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(list[at].blob);
    player.src = url;
    player.volume = 0.6;
    try { localStorage.setItem('daily-coach-song', list[at].id); } catch { /* starts at the first song next time */ }
    player.play().then(() => { note.textContent = `Playing: ${list[at].name}`; }).catch(() => { note.textContent = `${list[at].name} could not play. Tap it to try again.`; });
  }
  function go() {
    silence();
    if (!started) return;
    if (kind === 'beat') startBeat();
    if (kind === 'files') play(at);
    if (kind === 'youtube') openLast();
  }

  async function files() {
    try {
      list = await songs();
      at = Math.max(0, list.findIndex((x) => String(x.id) === localStorage.getItem('daily-coach-song')));
    } catch { list = []; note.textContent = 'This browser does not let the app keep files.'; }
    if (!alive || kind !== 'files') return;
    const pick = h('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.aac,.wav', multiple: true, onchange: async (e) => {
      let bad = 0;
      for (const f of e.target.files) { try { await addSong(f); } catch { bad += 1; } }
      await files();
      if (bad) note.textContent = `${bad} not saved: the storage is full or blocked.`;
    } });
    body.replaceChildren(
      list.length ? h('ul', { class: 'rows' }, list.map((x, i) => h('li', null, h('button', { type: 'button', class: 'plain grow song', onclick: () => { started = true; play(i); } }, x.name),
        button('Remove', async () => { if (i === at) player.pause(); await dropSong(x.id); at = 0; await files(); }, 'plain')))) : '',
      field('Add music files', pick, 'They stay on this device. Files bought or made without copy protection work; songs rented in Apple Music or Spotify do not.'),
      list.length > 1 ? h('div', { class: 'row' }, button('Next song', () => { started = true; play(at + 1); }), button('Stop', () => { silence(); note.textContent = ''; })) : list.length ? button('Stop', () => { silence(); note.textContent = ''; }) : '', note);
  }

  let openLast = () => {};
  function tube() {
    const links = set().musicLinks;
    const frame = h('div', { class: 'tube', hidden: true });
    const open = (x) => {
      if (set().musicLink !== `${x.v}|${x.list}`) store.set('musicLink', `${x.v}|${x.list}`);
      frame.hidden = false;
      frame.replaceChildren(h('iframe', { src: youtubeSrc(x), title: x.name, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', referrerpolicy: 'strict-origin-when-cross-origin' }));
    };
    openLast = () => { const x = links.find((y) => `${y.v}|${y.list}` === set().musicLink) || links[0]; if (x) open(x); };
    const link = h('input', { type: 'url', inputmode: 'url', placeholder: 'https://youtu.be/...' }), name = h('input', { type: 'text', maxlength: 60 });
    body.replaceChildren(frame,
      links.length ? h('ul', { class: 'rows' }, links.map((x) => h('li', null, h('button', { type: 'button', class: 'plain grow song', onclick: () => open(x) }, x.name),
        button('Remove', () => { store.set('musicLinks', set().musicLinks.filter((y) => y.v !== x.v || y.list !== x.list)); tube(); }, 'plain')))) : '',
      field('YouTube video or playlist link', link), field('Name', name),
      button('Save link', () => {
        const id = youtubeId(link.value);
        if (!id) { note.textContent = 'That is not a YouTube link. Copy it with Share in YouTube.'; return; }
        const item = { ...id, name: name.value.trim() || `Link ${links.length + 1}` };
        if (!store.set('musicLinks', [...set().musicLinks.filter((y) => y.v !== id.v || y.list !== id.list), item])) { note.textContent = store.lastError; return; }
        note.textContent = '';
        store.set('musicLink', `${id.v}|${id.list}`);
        tube();
        openLast();
      }),
      h('p', { class: 'quiet' }, 'Your last link opens by itself when you press Start. If it stays still, tap play once: some phones insist. YouTube needs the internet, may show ads and stops when the screen locks.'), note);
  }

  function draw() {
    note.textContent = '';
    for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
    if (kind === 'files') files(); else if (kind === 'youtube') tube();
    else body.replaceChildren(...(kind === 'beat' ? [h('p', { class: 'quiet' }, 'A simple dance beat, 120 a minute. It works offline.')] : []));
  }
  const seg = h('div', { class: 'seg wrap', role: 'group', 'aria-label': 'Music' }, KINDS.map(([k, label]) => h('button', {
    type: 'button', 'data-kind': k, onclick: () => { kind = k; store.set(key, k); draw(); if (k !== 'files') go(); else silence(); },
  }, label)));
  draw();
  return {
    el: h('section', { class: 'block music' }, h('h2', null, 'Music'), seg, body),
    start() { started = true; go(); },
    stop() { started = false; silence(); if (kind === 'youtube') tube(); },
    destroy() { alive = false; silence(); if (url) URL.revokeObjectURL(url); player.removeAttribute('src'); body.replaceChildren(); },
  };
}
