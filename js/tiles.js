// The dashboard tiles: what each one shows. Pure: state in, plain values out. Every tile has something to show on the first day.
import { fastState, eatingWindow, flagsOf, dateKey, weightTrend, schedule, addDays, hhmmOf } from './core.js';
import { settingsOf, waterToday, pushupsOn, squatsOn, ofKind, weights, entry, breathResults, statusOf, dayRecord } from './data.js';
import { plankOn, habitDay } from './habits.js';
import { pushGoal, plankFor } from './sessions.js';
import { activeQuits, quitState, since } from './quit.js';
import { eaten, foodOn, foodPlan, foodBlocked } from './food.js';
import { longState } from './longfast.js';
import { hm, floorsText } from './body.js';
import { ownHabits, ownState } from './own.js';
import { cycleState } from './cycle.js';

export const TILES = {
  pushups: 'Push-ups', squats: 'Squats', water: 'Water', eyes: 'Computer breaks', fast: 'Fasting', weight: 'Weight', food: 'Food', steps: 'Steps', stairs: 'Stairs', sleep: 'Sleep',
  plank: 'Plank', breath: 'Breath hold', kegel: 'Kegels', quit: 'Quit a habit', habits: 'My habits', meditate: 'Meditation', med: 'Medicine', period: 'Period',
};
export const DEFAULT_TILES = ['pushups', 'water', 'eyes', 'fast', 'weight', 'food', 'steps', 'sleep'];

const num = (n) => n.toLocaleString('en-GB');
const part = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : null);
const span = (mins) => `${Math.floor(mins / 60)} h ${Math.floor(mins % 60)} min`;

const SHOW = {
  pushups(st, day) {
    const n = pushupsOn(st, day), goal = pushGoal(st, day);
    return { value: `${n} of ${goal}`, sub: n >= goal ? 'Done for today' : `${goal - n} left today`, share: part(n, goal), href: '#/do/morning' };
  },
  squats(st, day, now, set) {
    const n = squatsOn(st, day), goal = set.squatGoal;
    return { value: goal ? `${n} of ${goal}` : String(n), sub: !goal ? 'No goal set' : n >= goal ? 'Done for today' : `${goal - n} left today`, share: goal ? part(n, goal) : null, href: '#/do/morning' };
  },
  water(st, day, now, set) {
    const ml = waterToday(st, day);
    return { value: `${(ml / 1000).toFixed(2)} l`, sub: `Goal ${(set.waterGoal / 1000).toFixed(1)} l`, share: part(ml, set.waterGoal) };
  },
  eyes(st, day) {
    const n = ofKind(st, day, 'eyes-').length;
    return { value: String(n), sub: n ? 'Eye breaks today' : 'No eye break yet today', href: '#/eyes' };
  },
  fast(st, day, now, set, flags) {
    const f = set.longFast, long = longState(f, now);
    if (long) {
      const left = Math.max(0, Math.ceil((long.phase === 'planned' ? f.start - now : long.left) / 60000));
      return { value: long.phase === 'reached' ? 'Reached' : span(left), href: '#/fast', share: long.phase === 'running' ? 1 - part(left, f.hours * 60) : null,
        sub: long.phase === 'planned' ? `Until your ${f.hours} hour fast` : long.phase === 'reached' ? `${f.hours} hour fast. End it here` : `Left of your ${f.hours} hour fast` };
    }
    if (flags.noFast) return null;
    const x = fastState(set.fastPlan === '5:2' ? { type: '5:2', lightDays: set.lightDays } : eatingWindow(set), now);
    if (x.progress === null) return { value: x.phase === 'light' ? 'Light day' : 'Usual day', sub: '5:2 plan', href: '#/fast' };
    return { value: span((x.until - now) / 60000), sub: `${x.phase === 'eating' ? 'Eating' : 'Fasting'} until ${hhmmOf(x.until)}`, share: x.progress, href: '#/fast' };
  },
  weight(st, day, now, set, flags) {
    if (flags.noWeight) return null;
    const all = weights(st), kg = weightTrend(all, all.at(-1)?.day), first = all[0]?.kg, goal = set.weightGoal;
    if (!kg) return { value: 'Not yet', sub: 'Type your first weight', href: '#/weight' };
    return { value: `${kg.toFixed(1)} kg`, sub: goal ? `Goal ${goal.toFixed(1)} kg` : '7-day average', share: goal ? (kg <= goal ? 1 : part(first - kg, first - goal)) : null, href: '#/weight' };
  },
  food(st, day) {
    if (foodBlocked(st)) return null;
    const plan = foodOn(st) ? foodPlan(st, day) : null;
    if (!plan) return { value: 'Off', sub: 'Count calories and protein', href: '#/food' };
    const ate = eaten(st, day);
    return { value: `${num(ate.kcal)} kcal`, sub: `Goal ${num(plan.goal)}. Protein ${ate.protein}${plan.protein ? ` of ${plan.protein}` : ''} g`, share: part(ate.kcal, plan.goal), href: '#/food' };
  },
  steps(st, day, now, set) {
    const n = entry(st, day, 'steps')?.n;
    return { value: n ? num(n) : 'Not yet', sub: `Goal ${num(set.stepGoal)}`, share: part(n || 0, set.stepGoal), href: '#/body' };
  },
  stairs(st, day, now, set) {
    const n = entry(st, day, 'floors')?.n;
    return { value: n ? floorsText(n) : 'Not yet', sub: `Goal ${set.floorGoal}`, share: part(n || 0, set.floorGoal), href: '#/body' };
  },
  sleep(st, day, now, set) {
    const m = entry(st, day, 'sleep')?.mins;
    return { value: m ? hm(m) : 'Not yet', sub: `Goal ${set.sleepGoal} h`, share: part(m || 0, set.sleepGoal * 60), href: '#/body' };
  },
  plank(st, day) {
    const s = plankOn(st, day), goal = 120;
    return { value: `${s} s`, sub: 'Goal 2 minutes a day', share: part(s, goal), href: '#/progress' };
  },
  breath(st, day, now, set, flags) {
    if (flags.noHold) return null;
    const best = Math.max(0, ...breathResults(st));
    return { value: best ? `${Math.round(best)} s` : 'Not yet', sub: 'Best hold, goal 90 s', share: part(best, 90), href: '#/breathe' };
  },
  kegel(st, day, now, set) {
    const plan = schedule(set, day, dayRecord(st, day)).filter((i) => /^kegel/.test(i.id)), s = statusOf(st, day), n = plan.filter((i) => s[i.id] === 'done').length;
    return { value: `${n} of ${plan.length}`, sub: 'Sets today', share: part(n, plan.length), href: plan.length ? `#/do/${(plan.find((i) => !s[i.id]) || plan[0]).id}` : '#/plan' };
  },
  quit(st, day, now) {
    const all = activeQuits(st), q = all[0];
    return q ? { value: since(quitState(st, q, now.getTime()).free), sub: `Free of: ${q.name}${all.length > 1 ? `, and ${all.length - 1} more` : ''}`, href: '#/quit' }
      : { value: 'None yet', sub: 'Smoking, sugar, anything', href: '#/quit' };
  },
  habits(st, day) {
    const all = ownHabits(st), n = all.filter((x) => ownState(st, x, day).done).length;
    return { value: all.length ? `${n} of ${all.length}` : 'None yet', sub: all.length ? 'Goals reached' : 'Reading, anything', share: part(n, all.length), href: '#/habits' };
  },
  meditate(st, day, now, set) {
    const m = Math.round(ofKind(st, day, 'sit-').reduce((a, e) => a + e.secs, 0) / 60);
    return { value: `${m} min`, sub: `Goal ${set.sitMins} min`, share: part(m, set.sitMins), href: '#/meditate' };
  },
  med(st, day, now, set) {
    const plan = schedule(set, day, dayRecord(st, day)).filter((i) => i.kind === 'med'), s = statusOf(st, day), n = plan.filter((i) => s[i.id] === 'done').length;
    return { value: plan.length ? `${n} of ${plan.length}` : 'None today', sub: 'Taken today', share: part(n, plan.length), href: '#/meds' };
  },
  period(st, day, now, set) {
    const c = cycleState(st, day, set.cycleUsual);
    return { value: c.day ? `Day ${c.day}` : 'Not yet', sub: c.day ? (c.now ? 'Period' : 'Of your cycle') : 'Mark your last period', href: '#/period' };
  },
};

// The chosen tiles in the chosen order. Without a choice: the default eight, and a habit being quit.
export function chosen(st) {
  const own = settingsOf(st).tiles;
  if (Array.isArray(own)) return own.filter((id) => TILES[id]);
  return activeQuits(st).length ? [...DEFAULT_TILES, 'quit'] : DEFAULT_TILES;
}

export function tiles(st, now) {
  const set = settingsOf(st), flags = flagsOf(set), day = dateKey(now);
  return chosen(st).map((id) => { const x = SHOW[id](st, day, now, set, flags); return x && { id, name: TILES[id], share: null, ...x }; }).filter(Boolean);
}

export const moved = (list, id) => { const i = list.indexOf(id), out = [...list]; if (i > 0) [out[i - 1], out[i]] = [out[i], out[i - 1]]; return out; };

// The last seven days: how many of the planned habits were done.
export function week(st, today) {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((day) => {
    const cells = Object.values(habitDay(st, day, today)).filter((c) => c.is !== 'free');
    return { day, done: cells.filter((c) => c.is === 'done').length, of: cells.length };
  });
}
