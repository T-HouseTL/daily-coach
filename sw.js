// Offline: the app shell is stored on install; figures, three.js and videos are stored when first used.
const VERSION = 'v31';
const SHELL = `daily-coach-shell-${VERSION}`;
// Clips and figures already on the phone stay there after an update. Raise this number only when a file in
// assets/ or vendor/ changes under the same name; a new file needs no change here.
const RUNTIME = 'daily-coach-runtime-v22';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/tokens.css', './css/app.css',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './js/app.js', './js/praise.js', './js/theme.js', './js/core.js', './js/data.js', './js/habits.js', './js/longfast.js', './js/music.js', './js/plan.js', './js/tones.js', './js/periods.js', './js/body.js', './js/food.js', './js/screens/food.js', './js/screens/eyes.js', './js/quit.js', './js/icons.js', './js/arc.js', './js/breathing.js', './js/screens/weekchart.js', './vendor/geist/geist-400.woff', './vendor/geist/geist-500.woff', './vendor/geist/geist-600.woff', './assets/still/bellyBreath-man.jpg', './assets/still/bellyBreath-woman.jpg', './assets/still/hipFlexor-man.jpg', './assets/still/hipFlexor-woman.jpg', './assets/still/kegel-man.jpg', './assets/still/kegel-woman.jpg', './assets/still/lymphNeck-man.jpg', './assets/still/lymphNeck-woman.jpg', './assets/still/march-man.jpg', './assets/still/march-woman.jpg', './assets/still/pushup-man.jpg', './assets/still/pushup-woman.jpg', './js/tiles.js', './js/backup.js', './js/screens/quit.js', './js/screens/body.js', './js/screens/healthlink.js', './js/screens/trend.js', './js/screens/plan.js', './js/screens/longfast.js', './js/demo.js', './js/desk.js', './js/figure.js', './js/library.js',
  './js/moves.js', './js/nudge.js', './js/sessions.js', './js/sound.js', './js/store.js', './js/sync.js', './js/ui.js', './js/worker.js',
  './js/screens/breathe.js', './js/screens/fast.js', './js/screens/firstrun.js', './js/screens/moves.js',
  './js/own.js', './js/meds.js', './js/dated.js', './js/cycle.js', './js/ambient.js', './js/medalert.js', './js/screens/habits.js', './js/screens/meditate.js', './js/screens/meds.js', './js/screens/cycle.js',
  './js/screens/player.js', './js/screens/progress.js', './js/screens/settings.js', './js/screens/today.js', './js/screens/weight.js',
  './js/reminders.js', './js/pressure.js', './js/sizes.js', './js/burn.js', './js/doctor.js', './js/letter.js', './js/friends.js', './js/screens/reminders.js', './js/screens/pressure.js', './js/screens/sizes.js', './js/screens/doctor.js', './js/screens/letter.js', './js/screens/friends.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('daily-coach-') && k !== SHELL && k !== RUNTIME) await caches.delete(k);
    const kept = await caches.open(RUNTIME); // recordings that no longer exist
    for (const r of await kept.keys()) if (/\/voice\/woman[23]\./.test(r.url)) await kept.delete(r);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

// Safari asks for videos in byte ranges, so the whole file is kept and the asked part is cut from it.
async function video(request) {
  const cache = await caches.open(RUNTIME);
  let full = await cache.match(request.url);
  if (!full) {
    full = await fetch(request.url);
    if (full.status !== 200) return full;
    try { await cache.put(request.url, full.clone()); } catch { /* storage full: play without keeping */ }
  }
  const range = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') || '');
  if (!range || (!range[1] && !range[2])) return full;
  const blob = await full.blob();
  const start = range[1] ? Number(range[1]) : Math.max(0, blob.size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': full.headers.get('Content-Type') || 'video/mp4',
      'Content-Range': `bytes ${start}-${end}/${blob.size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // api.github.com and every other outside address go straight to the network, never to a cache.
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/\.(mp4|webm|mov)$/.test(url.pathname)) { e.respondWith(video(e.request)); return; }
  e.respondWith((async () => {
    const shell = await caches.open(SHELL);
    const hit = await shell.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const cache = /\/(assets|vendor)\//.test(url.pathname) ? await caches.open(RUNTIME) : null;
    const stored = cache && await cache.match(e.request);
    if (stored) return stored;
    const res = await fetch(e.request);
    if (cache && res.ok) {
      const copy = res.clone();
      // A new recording has a new address: the old one goes, so the phone does not fill up.
      if (url.pathname.includes('/voice/')) await cache.delete(e.request, { ignoreSearch: true });
      cache.put(e.request, copy);
    }
    return res;
  })());
});
