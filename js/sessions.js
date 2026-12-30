// Turns a session id into the list of steps the player walks through. Pure.
import { LIB } from './library.js';
import { gentleOn, schedule, pushupPlan, plankPlan, circuitFor, CIRCUITS, weekday, healthFlags, daysBetween } from './core.js';
import { raised } from './pressure.js';
import { settingsOf, latestTest, plankCleanDays, circuitLevel, entry, allDays, testHistory, ofKind } from './data.js';

const step = (move, extra) => ({ move, mode: extra.reps ? 'reps' : 'time', side: '', rest: 20, ...extra });
const sided = (move, extra) => ['Left side', 'Right side'].map((side) => step(move, { ...extra, side }));

// Any part of the day inside a long fast counts.
export function inLongFast(state, day) {
  const f = settingsOf(state).longFast;
  return !!f && +new Date(`${day}T23:59`) >= f.start && +new Date(`${day}T00:00`) < f.start + f.hours * 3600000;
}

export function pushupsFor(state, day) {
  const gentle = gentleOn(settingsOf(state), day);
  const pain = allDays(state).filter((d) => d <= day && entry(state, d, 'pain')).at(-1);
  const plan = pushupPlan({
    test: latestTest(state, 'pushup')?.value ?? 6,
    base: testHistory(state, 'pushup')[0]?.day || day,
    date: day,
    painUntil: pain ? entry(state, pain, 'pain').until : null,
    easyDay: weekday(day) === 0 || inLongFast(state, day),
  });
  if (!gentle) return plan;
  // Gentle: ten wall push-ups a time, five when it hurts or on an easy day.
  const n = plan.pain || weekday(day) === 0 || inLongFast(state, day) ? 5 : 10;
  return { ...plan, variation: 'wallPushup', setSize: n, rest: 30, target: 2 * n, morning: { reps: n, sets: [n] }, evening: { reps: n, sets: [n] } };
}

export const plankFor = (state, day) => plankPlan({ best: latestTest(state, 'plank')?.value ?? 20, cleanDays: plankCleanDays(state, day) });

// Half of the squat goal goes to each strength set. A circuit A day brings its own squats.
export function squatShare(state, day, part) {
  const s = settingsOf(state);
  if (s.restDays.includes(weekday(day))) return 0;
  const plan = schedule(s, day).map((i) => i.id), sets = ['morning', 'evening'].filter((x) => plan.includes(x));
  const own = (circuitFor(day) || 'A') === 'A' && plan.includes('calisthenics')
    ? circuit(state, day, 'A').filter((x) => x.move === 'squat').reduce((a, x) => a + x.reps, 0) : 0;
  const left = Math.max(0, s.squatGoal - own);
  if (sets.length === 1 && sets[0] === part) return left; // the only set of the day takes it all
  return part === 'morning' ? Math.ceil(left / 2) : Math.floor(left / 2);
}

function strength(state, day, part) {
  const p = pushupsFor(state, day);
  // Sets take turns: hands wide for the chest, then hands close for the triceps.
  const pair = p.variation === 'inclinePushup' ? ['inclinePushup', 'inclineClosePushup'] : ['widePushup', 'closePushup'];
  const steps = p[part].sets.map((reps, i) => step(pair[i % 2], { reps, rest: p.rest, label: `${i % 2 ? 'Triceps' : 'Chest'}, set ${i + 1} of ${p[part].sets.length}` }));
  const plank = plankFor(state, day);
  plank.sets.forEach((secs, i) => steps.push(step('plank', { secs, rest: plank.rest, label: `Plank ${i + 1} of ${plank.sets.length}` })));
  const squats = squatShare(state, day, part);
  if (squats) steps.push(step('squat', { reps: squats, rest: 30, label: 'Squats' }));
  for (let i = 1; i <= 3; i++) steps.push(step('calfRaise', { reps: 20, rest: 20, label: `Calf raise set ${i} of 3` }));
  if (part === 'evening' && wallSitOk(state, day)) steps.push(step('wallSit', { secs: 30, rest: 30, label: 'Keep breathing, come up any time. Skip it with high blood pressure, unless your doctor agrees.' }));
  steps.push(step('cornerStretch', { secs: 30, rest: 0 }));
  return steps;
}

// Chair and standing work beside a steady chair: nothing on the floor, no breath held.
// With one strength set in the plan, the gentle day asks for one set.
export function pushGoal(state, day) {
  const s = settingsOf(state), goal = pushupsFor(state, day).target;
  return gentleOn(s, day) && schedule(s, day).filter((i) => ['morning', 'evening'].includes(i.id)).length === 1 ? goal / 2 : goal;
}
function gentleStrength(state, day, part) {
  const p = pushupsFor(state, day), squats = squatShare(state, day, part);
  return [
    // Never more than 15 in one go.
    ...Array.from({ length: Math.ceil(squats / 15) }, (_, i) => step('chairSquat', { reps: Math.min(15, squats - 15 * i), rest: 30, label: 'Use a steady chair' })),
    step('wallPushup', { reps: p[part].reps, rest: 30 }),
    step('march', { secs: 60, label: 'Beside the chair' }),
    step('calfRaise', { reps: 10, label: 'Hold on to the chair' }),
    ...sided('heelToe', { secs: 20, label: 'Hand on the counter' }),
    ...sided('oneLeg', { secs: 10, label: 'Hand on the counter' }),
    step('bellyBreath', { secs: 60, rest: 0 }),
  ];
}
const gentleMobility = () => [step('march', { secs: 120 }), step('chestOpener', { reps: 10 }), step('neck', { secs: 60 })];
const GENTLE_BREAKS = ['march', 'chestOpener', 'cornerStretch', 'twist', 'neck', 'calfRaise', 'chairSquat'];

// A wall sit raises the blood pressure while it lasts, so it stays out where breath holds do,
// with a blood clot, with raised readings this week, and inside a long fast.
const wallSitOk = (state, day) => { const h = settingsOf(state).health; return !healthFlags(h).noHold && !h?.clot && !raised(state, day) && !inLongFast(state, day); };
export const breakMoves = (state, day) => (settingsOf(state).gentle ? GENTLE_BREAKS : BREAK_MOVES.filter((x) => x !== 'wallSit' || wallSitOk(state, day)));

const mobility = () => [step('march', { secs: 120 }), step('chestOpener', { reps: 10 }), ...sided('hipFlexor', { secs: 30 }), step('neck', { secs: 60 })];

function circuit(state, day, letter) {
  const level = circuitLevel(state, letter, day);
  const steps = [];
  for (let round = 1; round <= 3; round++) {
    for (const [move, , n, each] of CIRCUITS[letter]) {
      const timed = LIB[move].mode === 'time';
      const extra = { ...(timed ? { secs: n + 5 * level } : { reps: n + 2 * level }), label: `Round ${round} of 3`, rest: 30 };
      // timed moves are done side by side; counted moves alternate and are counted per side
      if (each && timed) steps.push(...sided(move, extra));
      else steps.push(step(move, { ...extra, side: each ? 'Each side' : '' }));
    }
  }
  return steps;
}

// Light cupped claps, nine on each spot, from the collarbones down; then the slow strokes.
const claps = () => {
  const nine = { reps: 9, rest: 5 };
  return [step('clapHands', nine), ...sided('clapCollar', nine), ...sided('clapArmpit', nine), ...sided('clapElbow', nine),
    step('clapBelly', nine), step('clapGroin', nine), step('clapKnee', nine)];
};

function lymph() {
  return [...claps(), step('lymphNeck', { secs: 60, rest: 5 }), ...sided('lymphArm', { secs: 30, rest: 5 }),
    step('lymphBelly', { secs: 60, rest: 5 }), ...sided('lymphLeg', { secs: 30, rest: 5 })];
}

function kegels(state, day) {
  const first = allDays(state).find((d) => ofKind(state, d, 'set-').some((e) => e.move === 'kegel')) || day;
  const hold = daysBetween(first, day) >= 28 ? 5 : 3;
  return [1, 2, 3].map((i) => step('kegel', { reps: 10, rest: 20, hold, tempo: hold * 2, label: `Set ${i} of 3, hold ${hold} s, rest ${hold} s` }));
}

// Easy and joint friendly, on the days without calisthenics.
// Dance: easy steps between the figure 8 moves, all on a beat of 120 a minute.
// Barefoot outside; the senses give the mind something to do.
const ground = () => [['Settle in, breathe out slowly', 90], ['Four things you feel, start with your soles', 60], ['Five things you see', 60], ['Three sounds you hear', 60], ['Two smells', 60], ['Stand or walk slowly', 180]]
  .map(([label, secs]) => step('ground', { secs, rest: 3, label }));
const danceMan = () => [
  step('stepTouch', { secs: 60, rest: 5 }), step('bounce', { secs: 45, rest: 5 }), step('shoulders', { secs: 45, rest: 5 }), step('hipRoll', { secs: 40, rest: 5 }),
  step('kneeDance', { secs: 60, rest: 10 }), step('hipWalk', { secs: 60, rest: 5 }), step('figure8', { secs: 48, rest: 5 }),
  step('stepTouch', { secs: 45, rest: 5 }), step('kneeDance', { secs: 60, rest: 10 }), step('hipWalk', { secs: 60, rest: 5 }), step('shoulders', { secs: 45, rest: 5 }),
  step('bounce', { secs: 45, rest: 0 }),
];
const dance = () => [
  step('stepTouch', { secs: 60, rest: 5 }), step('hipSway', { secs: 45, rest: 5 }), step('hipTuck', { secs: 40, rest: 5 }), step('hipRoll', { secs: 48, rest: 5 }),
  step('figure8', { secs: 60, rest: 5 }), step('hipWalk', { secs: 60, rest: 5 }), step('figure8Up', { secs: 48, rest: 10 }),
  step('stepTouch', { secs: 45, rest: 5 }), step('figure8Arms', { secs: 60, rest: 5 }), step('hipWalk', { secs: 45, rest: 5 }), step('figure8', { secs: 60, rest: 5 }),
  step('hipSway', { secs: 40, rest: 0 }),
];
const flow = () => [
  step('hops', { secs: 45, rest: 10 }), step('twist', { secs: 45, rest: 10 }), step('swingSquat', { reps: 12, rest: 20 }),
  step('march', { secs: 60, rest: 10 }), step('plie', { reps: 12, rest: 20 }), step('chairTap', { secs: 45, rest: 15 }),
  step('horse', { secs: 30, rest: 15 }), step('armSwing', { secs: 60, rest: 0 }),
];
// The least that still counts, for a day with no strength left. No kneeling, no floor.
const tired = () => [step('march', { secs: 60, rest: 5 }), step('calfRaise', { reps: 10, rest: 5 }), step('bellyBreath', { secs: 60, rest: 0 })];
// Slow floor work before bed.
const stretch = () => [step('deepSquat', { secs: 40, rest: 10 }), step('kneeFlow', { reps: 6, rest: 10 }),
  ...sided('backTurn', { secs: 32, rest: 5 }), step('hipSwitch', { secs: 60, rest: 0 })];

// Two rounds beside a wall. Nobody lies flat on the back when pregnant, and the wall sit and
// the roll-down (head low, then up) stay out where a wall sit does.
function pilates(state, day) {
  const safe = wallSitOk(state, day) && !gentleOn(settingsOf(state), day), flat = !settingsOf(state).health?.pregnant;
  const round = (n) => [
    ...(flat ? [step('wallBridge', { reps: 10, rest: 10, label: `Round ${n} of 2` }), step('wallSlide', { reps: 10, rest: 15, label: `Round ${n} of 2, left and right in turn` })]
      : [step('wallPushup', { reps: 10, rest: 15, label: `Round ${n} of 2` })]),
    ...sided('legLift', { reps: 10, rest: 10, label: `Round ${n} of 2` }),
    ...(safe ? [step('wallSit', { secs: 30, rest: 20, label: 'Keep breathing, come up any time. Skip it with high blood pressure, unless your doctor agrees.' })] : []),
  ];
  return [...round(1), ...round(2), safe ? step('wallRoll', { reps: 5, rest: 0, label: 'Slowly, the head comes up last' }) : step('cornerStretch', { secs: 30, rest: 0 })];
}
// Both lying moves on one side first, so that you turn over only once.
const hips = () => [
  ...['Left side', 'Right side'].flatMap((side) => ['clamshell', 'sideLegLift'].map((move) => step(move, { reps: 12, rest: 8, side }))),
  ...sided('donkeyKick', { reps: 12, rest: 8 }), ...sided('fireHydrant', { reps: 10, rest: 8 }),
];
const soft = (state) => [step('catCow', { secs: 60, rest: 5 }), step('childPose', { secs: 60, rest: 8 }), step('butterfly', { secs: 60, rest: 8 }),
  ...(settingsOf(state).health?.pregnant ? [] : [step('seatedFold', { secs: 60, rest: 8 })]), step('childPose', { secs: 40, rest: 0, label: 'Once more, breathe out slowly' })];

// Eye break. `say` is recorded, so a new sentence needs docs/voice/record.py.
export const EYE_STEPS = [
  { name: 'Look far away', secs: 20, how: 'Out of the window, or at the far end of the room, 6 metres or more.', say: 'Look far away, out of the window.' },
  { name: 'Blink slowly', secs: 15, how: 'Close your eyes softly, wait a moment, open them again.', say: 'Now blink slowly. Close your eyes softly, and open them again.' },
  { name: 'Near and far', secs: 20, how: 'Look at your thumb, then at something far behind it. Change every three seconds.', say: 'Look at your thumb, then far away. Keep changing.' },
  { name: 'Follow the dot', secs: 20, how: 'Keep your head still and move only your eyes.', say: 'Look at the screen. Follow the dot, with your head still.', dot: 'round' },
  { name: 'Close and rest', secs: 15, how: 'Eyes closed, shoulders down, breathe out slowly.', say: 'Close your eyes and rest. Drop your shoulders.' },
];
export const BREAK_MOVES = ['march', 'chestOpener', 'twist', 'soleus', 'hops', 'neck', 'chairTap', 'hipFlexor', 'armSwing', 'calfRaise', 'squat', 'cornerStretch', 'wallSit'];
const breakStep = (move) => step(move, LIB[move].mode === 'time' ? { secs: ['wallSit', 'cornerStretch'].includes(move) ? 30 : 60 } : { reps: 10 });

// Returns {id, title, steps} or null when the id is not a movement session.
export function buildSession(state, day, id, turn = 0) {
  const s = settingsOf(state);
  const rest = s.restDays.includes(weekday(day));
  if (id === 'morning' || id === 'evening') {
    return { id, title: `${id === 'morning' ? 'Morning' : 'Evening'} ${rest ? 'mobility' : 'strength'}`, steps: rest ? (s.gentle ? gentleMobility() : mobility()) : (s.gentle ? gentleStrength : strength)(state, day, id) };
  }
  if (id === 'calisthenics') {
    const letter = circuitFor(day) || 'A';
    return { id, title: `Calisthenics ${letter}`, circuit: letter, steps: circuit(state, day, letter) };
  }
  if (id === 'lymph') return healthFlags(s.health).noLymph ? null : { id, title: 'Lymph wake-up', steps: lymph() };
  if (id === 'walk') return { id, title: 'Brisk walk', steps: [step('march', { secs: 25 * 60, label: 'Walk outside if you can' })] };
  if (/^kegel[123]$/.test(id)) return { id, title: 'Kegels', steps: kegels(state, day) };
  if (id === 'tired') return { id, title: 'Three easy minutes', steps: tired() };
  if (id === 'ground') return { id, title: 'Grounding', steps: ground() };
  if (id === 'dance') return { id, title: 'Dance', steps: s.figure === 'man' ? danceMan() : dance() };
  if (id === 'flow') return { id, title: 'Body flow', steps: flow() };
  if (id === 'stretch') return { id, title: 'Evening stretch', steps: stretch() };
  if (id === 'pilates') return { id, title: 'Wall Pilates', steps: pilates(state, day) };
  if (id === 'hips') return { id, title: 'Hips and glutes', steps: hips() };
  if (id === 'soft') return { id, title: 'Soft stretch', steps: soft(state) };
  const breaks = breakMoves(state, day);
  if (id === 'break') return { id, title: 'Desk break', steps: [breakStep(breaks[turn % breaks.length])] };
  return null;
}
