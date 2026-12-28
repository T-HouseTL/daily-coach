// Device storage. Every write is checked; "saved" is only reported after it worked.
import { merge } from './core.js';

export const KEY = 'daily-coach';
export const SCHEMA = 1;
export const empty = () => ({ v: SCHEMA, days: {}, settings: {} });

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isRecord = (r) => isObj(r) && Number.isFinite(r.t);

// Returns a clean state or throws an Error with a plain message.
export function validate(data) {
  if (!isObj(data) || !isObj(data.days) || !isObj(data.settings)) throw new Error('This is not a Daily Coach file.');
  if (!Number.isInteger(data.v) || data.v < 1) throw new Error('This is not a Daily Coach file.');
  if (data.v > SCHEMA) throw new Error('This file comes from a newer version. Reload the app first.');
  for (const [day, list] of Object.entries(data.days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isObj(list)) throw new Error('The file has a damaged day.');
    for (const [id, r] of Object.entries(list)) if (!isRecord(r) || r.id !== id) throw new Error('The file has a damaged entry.');
  }
  for (const r of Object.values(data.settings)) if (!isRecord(r)) throw new Error('The file has a damaged setting.');
  return { v: data.v, days: data.days, settings: data.settings };
}

export function createStore(storage, clock = () => Date.now()) {
  let state = empty();
  let damaged = false;
  const listeners = new Set();
  try {
    const raw = storage.getItem(KEY);
    if (raw) state = validate(JSON.parse(raw));
  } catch {
    damaged = true;
  }

  const api = {
    get state() { return state; },
    lastError: damaged ? 'The saved data on this device could not be read. It was left untouched; restore a backup in Settings.' : '',
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    commit(next, { local = true } = {}) {
      state = next;
      let ok = true;
      try {
        if (damaged) { storage.setItem(`${KEY}-unreadable`, storage.getItem(KEY) || ''); damaged = false; }
        storage.setItem(KEY, JSON.stringify(state));
        api.lastError = '';
      } catch {
        ok = false;
        api.lastError = 'Not saved: the storage on this device is full or blocked. Export a backup now.';
      }
      for (const fn of listeners) fn({ ok, local });
      return ok;
    },
    // Another tab of the app wrote: take its data in.
    reload() {
      try {
        const raw = storage.getItem(KEY);
        if (raw) state = merge(state, validate(JSON.parse(raw)));
      } catch { /* keep what is in memory */ }
    },
    put(day, id, data = {}) {
      const t = Math.max(clock(), (state.days[day]?.[id]?.t || 0) + 1);
      return api.commit({ ...state, days: { ...state.days, [day]: { ...state.days[day], [id]: { ...data, id, t } } } });
    },
    remove(day, id) { return api.put(day, id, { deleted: true }); },
    // Several settings in one write: all are saved, or the error is told once.
    setAll(list) {
      const settings = { ...state.settings };
      for (const [key, v] of list) settings[key] = { v, t: Math.max(clock(), (settings[key]?.t || 0) + 1) };
      return api.commit({ ...state, settings });
    },
    set(key, v) {
      const t = Math.max(clock(), (state.settings[key]?.t || 0) + 1);
      return api.commit({ ...state, settings: { ...state.settings, [key]: { v, t } } });
    },
    // Merge in data from sync or a backup file.
    apply(other, opts) { return api.commit(merge(state, validate(other)), opts); },
    exportText() { return JSON.stringify({ app: KEY, ...state }, null, 1); },
    importText(text) {
      let data;
      try { data = JSON.parse(text); } catch { throw new Error('The file is not readable JSON.'); }
      if (!api.apply(data)) throw new Error(api.lastError);
    },
  };
  return api;
}

export async function keepStorage() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}
