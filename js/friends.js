// The message to a friend: only what is ticked goes into it. Pure: state in, plain text out.
import { healthFlags, schedule } from './core.js';
import { settingsOf, statusOf, dayRecord, entry, pushupsOn, squatsOn, waterToday } from './data.js';
import { habitDay } from './habits.js';
import { ownHabits, ownState, isTick } from './own.js';
import { readings, pressureText } from './pressure.js';
import { cycleState } from './cycle.js';
import { hm } from './body.js';

export const HELLOS = ['I did my day, your turn', 'Three easy minutes together today?'];
export const PRIVATE = [['sleep', 'Sleep'], ['weight', 'Weight'], ['medicine', 'Medicine'], ['period', 'Period'], ['pressure', 'Blood pressure']];
export const shared = (state, day) => [['day', 'My day'], ['pushups', 'Push-ups'], ['squats', 'Squats'], ['steps', 'Steps'], ['stairs', 'Stairs'], ['water', 'Water'],
  ...ownHabits(state, day).map((x) => [`own-${x.id}`, x.name])];
export const privateItems = (state) => PRIVATE.filter(([id]) => !(id === 'weight' && healthFlags(settingsOf(state).health).noWeight));

// The day's count leaves out what is private, so the total gives nothing away.
const HIDDEN = /^(med$|sleep|weigh|quit-)/;

const LINE = {
  day(state, day) {
    const cells = Object.entries(habitDay(state, day, day)).filter(([id, c]) => !HIDDEN.test(id) && c.is !== 'free').map(([, c]) => c);
    return `My day: ${cells.filter((c) => c.is === 'done').length} of ${cells.length} habits done`;
  },
  pushups: (state, day) => `Push-ups: ${pushupsOn(state, day)}`,
  squats: (state, day) => `Squats: ${squatsOn(state, day)}`,
  steps: (state, day) => `Steps: ${entry(state, day, 'steps')?.n.toLocaleString('en-GB') ?? 'not noted'}`,
  stairs: (state, day) => `Floors climbed: ${entry(state, day, 'floors')?.n ?? 'not noted'}`,
  water: (state, day) => `Water: ${(waterToday(state, day) / 1000).toFixed(1)} l`,
  sleep: (state, day) => { const m = entry(state, day, 'sleep')?.mins; return `Sleep: ${m ? hm(m) : 'not noted'}`; },
  weight: (state, day) => { const w = entry(state, day, 'weight'); return `Weight: ${w ? `${w.kg.toFixed(1)} kg` : 'not noted'}`; },
  medicine(state, day) {
    const plan = schedule(settingsOf(state), day, dayRecord(state, day)).filter((i) => i.kind === 'med'), status = statusOf(state, day);
    return `Medicine: ${plan.length ? `${plan.filter((i) => status[i.id] === 'done').length} of ${plan.length} taken` : 'none today'}`;
  },
  period(state, day) {
    const c = cycleState(state, day, settingsOf(state).cycleUsual);
    return `Period: ${c.day ? `day ${c.day} of my cycle` : 'not noted'}`;
  },
  pressure: (state, day) => { const r = readings(state, day, day).at(-1); return `Blood pressure: ${r ? pressureText(r) : 'not noted'}`; },
};

export function shareText(state, day, hello, ticked) {
  const items = [...shared(state, day), ...privateItems(state)].filter(([id]) => ticked.includes(id));
  const own = Object.fromEntries(ownHabits(state, day).map((x) => [`own-${x.id}`, x]));
  const line = (id) => {
    const x = own[id];
    if (!x) return LINE[id](state, day);
    const s = ownState(state, x, day);
    return isTick(x) ? `${x.name}: ${s.done ? 'done' : 'not yet'}` : `${x.name}: ${s.got} of ${x.goal}${x.unit ? ` ${x.unit}` : ''}`;
  };
  return [HELLOS.includes(hello) ? hello : HELLOS[0], ...items.map(([id]) => line(id))].join('\n');
}
