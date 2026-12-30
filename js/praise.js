// Compliments on screen when something went well. Pure except for watchWins.
// Never for weight, food, fasting, medicine, blood pressure, the period or a longer breath hold: nobody is cheered on to eat less or push further.
import { dateKey } from './core.js';
import { settingsOf, ofKind, statusOf, entry, pushupsOn, squatsOn, waterToday } from './data.js';
import { pushGoal } from './sessions.js';
import { plankOn } from './habits.js';
import { ownHabits, ownState } from './own.js';

export const LINES = {
  set: [
    'Smooth. Very smooth.', 'Textbook. Someone should film this.', 'Look at you go.', 'The floor felt that one.',
    'Strong and good-looking. Unfair.', 'That set had style.', 'Gravity is getting nervous.', 'Beautiful. Again, please.',
    'You make this look easy.', 'Your chair would not recognise you.', 'The couch is getting jealous.', 'Clean work, champion.',
    'Somebody is on fire. Stay calm, it is you.', 'I am clapping. You just cannot hear it.', 'Elegant like a cat. A very strong cat.', 'Your future self says thank you.',
    'One more like that and we need a trophy shelf.', 'Now that is what I call a set.', 'Excuses: 0. You: 1.', 'Even the mirror is impressed.',
  ],
  calmSet: ['Nice and easy. Exactly right.', 'Soft and steady. Lovely.', 'Your body just sighed happily.', 'Gentle hands, good work.', 'No hurry, no worry. Perfect.', 'That looked like a holiday.', 'Smooth as warm butter.', 'Quietly brilliant.'],
  session: [
    'Done. The couch has filed a complaint.', 'You showed up. That is the hard part, and you made it look good.', 'Finished. Please sign autographs calmly.',
    'You did it. Walk around a little and look important.', 'That was excellent. I would hire you as a statue.', 'Session done. Your excuses are still looking for their shoes.',
    'Well done, my friend. I am proud, and I am only an app.', 'You kept your word to yourself. That is rare and very attractive.',
    'Finished. If anyone asks, it was easy.', 'Legend. A slightly sweaty legend.', 'Your muscles held a meeting. They voted for you.', 'All done. You may now brag to one person.',
  ],
  calm: [
    'Lovely. Even your shoulders came down to say hello.', 'So calm. Somewhere a monk is taking notes.', 'Beautifully done. The world waited, as it should.',
    'You did nothing in a hurry. Masterful.', 'Peaceful looks good on you.', 'That was kind of you, to you.', 'Calm level: cat in the sun.', 'Well done. The emails survived without you.',
  ],
  pushups: ['Every push-up done. The floor has been put in its place.', 'Push-up goal reached. Doors will now open out of respect.', 'All push-ups done. Carry the shopping in one trip, you can.', 'Goal done. The Earth moved down a little each time.'],
  squats: ['Squat goal reached. Stairs are afraid of you now.', 'All squats done. Your legs would like a holiday and a medal.', 'Squats finished. Every chair salutes you.', 'Squat goal done. Those legs mean business.'],
  plank: ['Plank goal reached. Tables could learn from you.', 'Two minutes of plank today. Solid as a good friend.', 'Plank done. Longest two minutes in the world, and you won.'],
  water: ['Water goal reached. Your plants are jealous.', 'Fully watered. You are practically blooming.', 'Water goal done. A camel just nodded at you.', 'Goal reached. Your cells are having a pool party.'],
  steps: ['Step goal reached. Your shoes want a raise.', 'All those steps. The map is getting tired, not you.', 'Step goal done. The car is wondering what it did wrong.'],
  stairs: ['Stairs goal reached. The lift feels lonely.', 'All floors done. Mountains are checking their locks.', 'Stairs finished. Going up in the world, my friend.'],
  sleep: ['You slept your hours. The pillow gives you five stars.', 'Sleep goal reached. World class lying down.', 'Well slept. Today does not stand a chance.'],
  break: ['Good break. Your back sends flowers.', 'Eyes rested. They were looking good already.', 'You got up. The chair will be fine without you.', 'Break done. Your neck would like to thank you personally.', 'Nice. The screen missed you, but it will cope.', 'A short break, a big win. Work can wait politely.'],
  habit: ['Habit done. You said it, you did it. Very classy.', 'Goal reached. Somebody here is unstoppable, and it is not me.', 'Done again. Discipline looks great on you.', 'Another one kept. Your past self is cheering.', 'Ticked off. That little tick is proud to know you.'],
};

const CALM = /^(breathe|meditate|lymph|ground|soft|kegel|tired)/;
const FOOD = ['water', 'weigh', 'firstmeal', 'lastmeal', 'eatclose'];

// What went well on this day so far: key -> which kind of compliment fits.
export function wins(st, day) {
  const set = settingsOf(st), won = new Map();
  for (const [id, s] of Object.entries(statusOf(st, day))) {
    if (s === 'done' && !FOOD.includes(id) && !/^med-/.test(id)) won.set(`item-${id}`, kindOf(id));
  }
  for (const e of ofKind(st, day, 'eyes-')) won.set(e.id, 'break');
  for (const x of ownHabits(st)) if (ownState(st, x, day).done) won.set(`own-${x.id}`, 'habit');
  const goals = {
    pushups: [pushupsOn(st, day), pushGoal(st, day)], squats: [squatsOn(st, day), set.squatGoal], plank: [plankOn(st, day), 120],
    water: [waterToday(st, day), set.waterGoal], steps: [entry(st, day, 'steps')?.n, set.stepGoal],
    stairs: [entry(st, day, 'floors')?.n, set.floorGoal], sleep: [entry(st, day, 'sleep')?.mins, set.sleepGoal * 60],
  };
  for (const [k, [n, goal]] of Object.entries(goals)) if (goal > 0 && n >= goal) won.set(k, k);
  return won;
}
export const kindOf = (id) => (id === 'break' ? 'break' : CALM.test(id) ? 'calm' : 'session');

// Every line of a kind is shown once before one comes back. `memory` holds the lines already used.
export function pick(kind, memory, random = Math.random) {
  const all = LINES[kind].map((_, i) => i);
  let left = all.filter((i) => !(memory[kind] || []).includes(i));
  if (!left.length) { const last = memory[kind].at(-1); memory[kind] = []; left = all.filter((i) => i !== last); }
  const i = left[Math.min(left.length - 1, Math.floor(random() * left.length))];
  memory[kind] = [...(memory[kind] || []), i];
  return LINES[kind][i];
}

const RANK = ['pushups', 'squats', 'plank', 'water', 'steps', 'stairs', 'sleep', 'habit', 'session', 'calm', 'break'];
export const best = (kinds) => [...kinds].sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b))[0];

export function createPraise({ store, read, write, show }) {
  const KEY = 'daily-coach-praise';
  let memory = {}, quiet = false;
  try { memory = JSON.parse(read(KEY)) || {}; } catch { memory = {}; }
  const today = () => dateKey(new Date());
  let day = today(), last = store.state, had = wins(last, day);
  const on = () => settingsOf(store.state).praise !== false && !quiet;
  const line = (kind) => { if (!on()) return ''; const text = pick(kind, memory); write(KEY, JSON.stringify(memory)); return text; };
  store.onChange(({ ok, local }) => {
    const now = today();
    if (now !== day) { day = now; had = wins(last, day); }
    const won = wins(store.state, day), fresh = [...won].filter(([k]) => !had.has(k)).map(([, kind]) => kind);
    const did = store.state.days !== last.days; // a goal made smaller in Settings is no win
    last = store.state;
    // A win undone and done again is not cheered twice; news from the other device was cheered there.
    had = new Map([...had, ...won]);
    if (ok && local && did && fresh.length) { const text = line(best(fresh)); if (text) show(text); }
  });
  return { line, hush(is) { quiet = is; } };
}
