// Medicines and own habits: one record for each, with dated versions. Past days keep the rules they had,
// and two devices that each add one lose nothing when they sync.
export const listOf = (set, prefix) => Object.entries(set)
  .filter(([k, v]) => k.startsWith(prefix) && v && v.id && Array.isArray(v.versions) && v.versions.length).map(([, v]) => v)
  .sort((a, b) => (a.id < b.id ? -1 : 1));
export const versionOn = (x, day) => x.versions.filter((v) => v.from <= day).at(-1) || null;
export const withVersion = (x, version, day) => ({ ...x, versions: [...x.versions.filter((v) => v.from < day), { ...version, from: day }] });
export const ended = (x, day) => withVersion(x, { off: true }, day);
export const lastReal = (x) => x.versions.filter((v) => !v.off).at(-1) || null;
