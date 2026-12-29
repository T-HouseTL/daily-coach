// About how much a finished set burns: kcal = MET x kg x hours. Pure: values in, values out.
import { LIB } from './library.js';
import { settingsOf, allDays, ofKind, weights } from './data.js';
import { healthFlags, weightTrend } from './core.js';

// Values of the 2024 Adult Compendium of Physical Activities (pacompendium.com), read 29 December 2026.
// By library group, or by move where the group's number would be far off. The code of the entry stands behind each.
export const MET = {
  strength: 3.8, // 02022 calisthenics, moderate
  core: 2.8, // 02024 calisthenics, light: crunches, plank
  legs: 3.8, // 02022, which names lunges
  mobility: 2.3, // 02101 stretching, mild
  desk: 2.3, // 02101, nearest
  lymph: 1.5, // 07041 standing, small movements
  breath: 1.0, // 07021 sitting quietly
  dance: 3.8, // 03070 contemporary dancing, general
  climber: 7.5, // 02020 calisthenics, vigorous
  march: 3.8, // 17190 walking, moderate pace, nearest
  soleus: 1.8, // 07023 sitting, feet moving
  legsUp: 1.0, // 07021
  ground: 1.3, // 07040 standing quietly
  chairSquat: 2.8, // 02024, light
  wallSit: 2.8, // 02024, light, nearest (it names the plank)
  wallPushup: 2.8, // 02024, light
};
export const metOf = (move) => MET[move] ?? MET[LIB[move]?.group] ?? 0;

export const NO_WEIGHT = 'Type your weight to see about how much you burn.';
export const ESTIMATE = 'An estimate. It can be 20 to 30 percent off.';
export const about = (kcal) => Math.round(kcal / 5) * 5;
export const aboutText = (kcal) => (about(kcal) ? `about ${about(kcal)} kcal` : 'under 5 kcal');

// A counted set takes its repetitions times the seconds of one; a timed set the seconds that were done.
// `both`: the count is for each side, so the time is double.
const EACH = ['lunge', 'sideLunge', 'innerThigh', 'deadBug', 'bicycle']; // counted for each side also before version 21 wrote it down
export const secondsOf = (set) => set.secs ?? (set.reps || 0) * (LIB[set.move]?.tempo || 0) * (set.both || EACH.includes(set.move) ? 2 : 1);
export const kcalOf = (set, kg) => metOf(set.move) * kg * secondsOf(set) / 3600;

export function burn(sets, kg) {
  const moves = {};
  for (const s of sets) if (LIB[s.move]) moves[s.move] = (moves[s.move] || 0) + kcalOf(s, kg);
  return { total: Object.values(moves).reduce((a, b) => a + b, 0), moves };
}

// null: not shown at all. kg null: there is no weight yet.
export function burnWeight(state) {
  if (healthFlags(settingsOf(state).health).noWeight) return null;
  const all = weights(state);
  return { kg: weightTrend(all, all.at(-1)?.day) };
}
export const setsBetween = (state, from, to) => allDays(state).filter((d) => d >= from && d <= to).flatMap((d) => ofKind(state, d, 'set-'));
