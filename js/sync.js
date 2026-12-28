// Optional sync through the owner's own secret gist. The token stays in this browser only.
import { merge, sameData, parseWeights, dateKey } from './core.js';
import { parseHealth } from './body.js';
import { validate, empty } from './store.js';

const API = 'https://api.github.com';
export const FILE = 'daily-coach-data.json';
export const WEIGHT_FILE = 'daily-coach-weight.txt'; // written by the iPhone shortcut, only read here
export const HEALTH_FILE = 'daily-coach-health.txt'; // the newer shortcut: weight, sleep and steps
const TOKEN = 'daily-coach-token';
const GIST = 'daily-coach-gist';
const LAST = 'daily-coach-last-sync';

export class SyncError extends Error {}

export function explain(status, remaining) {
  if (status === 401) return 'GitHub refused the token. Make a new one and type it again.';
  if (status === 429 || (status === 403 && remaining === '0')) return 'GitHub limit reached. Sync will work again within an hour.';
  if (status === 403) return 'GitHub refused the token. It needs permission for gists.';
  return `GitHub answered with error ${status}. Try again later.`;
}

export function createSync(store, storage, fetcher = (...a) => fetch(...a)) {
  let timer = null, running = null, again = false;
  const listeners = new Set();
  const read = (k) => { try { return storage.getItem(k) || ''; } catch { return ''; } };
  const write = (k, v) => { try { if (v) storage.setItem(k, v); else storage.removeItem(k); return true; } catch { return false; } };

  async function call(path, options = {}) {
    let res;
    try {
      res = await fetcher(API + path, {
        ...options, cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${read(TOKEN)}` },
      });
    } catch {
      throw new SyncError('You are offline, or GitHub cannot be reached.');
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new SyncError(explain(res.status, res.headers?.get('x-ratelimit-remaining')));
    return res.json();
  }

  // GitHub shortens files above 1 MB; the full text is at the file's own address. No token is sent there.
  async function whole(url) {
    if (new URL(url).origin !== 'https://gist.githubusercontent.com') throw new SyncError('The sync file has an unexpected address.');
    let res;
    try { res = await fetcher(url, { cache: 'no-store' }); } catch { throw new SyncError('You are offline, or GitHub cannot be reached.'); }
    if (!res.ok) throw new SyncError(explain(res.status));
    return res.text();
  }

  async function findGist() {
    for (let page = 1; page <= 10; page++) {
      const list = await call(`/gists?per_page=100&page=${page}`);
      if (!list) throw new SyncError('GitHub refused the token. It needs permission for gists.');
      const hit = list.find((g) => g.files?.[FILE]);
      if (hit) return hit.id;
      if (list.length < 100) return '';
    }
    return '';
  }

  // A typed or removed weight wins over the one from Health.
  function takeHealth(text) {
    const days = {};
    for (const { day, kg } of parseWeights(text, dateKey(new Date()))) {
      const old = store.state.days[day]?.weight;
      if (old && (old.deleted || old.src !== 'health' || old.kg === kg)) continue;
      days[day] = { ...days[day], weight: { id: 'weight', kg, src: 'health', t: Math.max(Date.now(), (old?.t || 0) + 1) } };
    }
    // Steps grow during the day and the first day of the text may be cut, so only a higher number replaces the old one.
    const { sleep, steps, floors } = parseHealth(text, dateKey(new Date()));
    for (const [id, key, list] of [['sleep', 'mins', sleep], ['steps', 'n', steps], ['floors', 'n', floors]]) for (const x of list) {
      const old = store.state.days[x.day]?.[id];
      if (old && (old.deleted || old.src !== 'health' || old[key] >= x[key])) continue;
      (days[x.day] ||= {})[id] = { id, [key]: x[key], src: 'health', t: Math.max(Date.now(), (old?.t || 0) + 1) };
    }
    if (Object.keys(days).length && !store.apply({ ...empty(), days }, { local: false })) throw new SyncError(store.lastError);
  }

  async function round() {
    let id = read(GIST);
    let gist = id ? await call(`/gists/${encodeURIComponent(id)}`) : null;
    if (!gist?.files?.[FILE]) {
      id = await findGist();
      gist = id ? await call(`/gists/${encodeURIComponent(id)}`) : null;
    }
    let remote = empty();
    if (gist) {
      const f = gist.files[FILE];
      const text = f.truncated ? await whole(f.raw_url) : f.content;
      try { remote = validate(JSON.parse(text)); } catch (e) { throw new SyncError(`The sync file cannot be read. ${e.message}`); }
      if (!store.apply(remote, { local: false })) throw new SyncError(store.lastError);
      const f2 = gist.files[HEALTH_FILE] || gist.files[WEIGHT_FILE]; // one source only, so two shortcuts never fight
      if (f2) takeHealth(f2.truncated ? await whole(f2.raw_url) : f2.content || '');
    }
    const merged = merge(store.state, remote);
    if (!gist || !sameData(merged, remote)) {
      const files = { [FILE]: { content: JSON.stringify(merged) } };
      const out = gist
        ? await call(`/gists/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ files }) })
        : await call('/gists', { method: 'POST', body: JSON.stringify({ public: false, description: 'Daily Coach data', files }) });
      if (!out) throw new SyncError('GitHub refused to write. The token needs permission for gists.');
      id = out.id;
    }
    write(GIST, id);
  }

  const api = {
    error: '',
    get on() { return !!read(TOKEN); },
    get gist() { return read(TOKEN) && read(GIST); },
    get last() { return Number(read(LAST)) || 0; },
    onStatus(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    connect(token) {
      if (!write(TOKEN, token.trim())) { api.error = 'This browser will not keep the token.'; return Promise.resolve(false); }
      write(GIST, '');
      return api.run();
    },
    disconnect() {
      for (const k of [TOKEN, GIST, LAST]) write(k, '');
      clearTimeout(timer);
      api.error = '';
      listeners.forEach((f) => f());
    },
    run() {
      if (!api.on) return Promise.resolve(false);
      if (running) { again = true; return running; }
      running = round()
        .then(() => { api.error = ''; write(LAST, String(Date.now())); return true; })
        .catch((e) => { api.error = e instanceof SyncError ? e.message : 'Sync failed. Try again.'; return false; })
        .finally(() => {
          running = null;
          listeners.forEach((f) => f());
          if (again) { again = false; api.soon(); }
        });
      return running;
    },
    soon() {
      if (!api.on) return;
      clearTimeout(timer);
      timer = setTimeout(() => api.run(), 5000);
    },
  };
  return api;
}
