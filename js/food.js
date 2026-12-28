// Calories and protein. Pure: state in, plain values out.
// Setting food {on, sex, born, active, since}, setting myMeals [{id, name, kcal, protein}], day entries food- {name, kcal, protein, at}.
import { addDays, dateKey, daysBetween, healthFlags, weekday, weightTrend } from './core.js';
import { settingsOf, ofKind, weights } from './data.js';

export const ACTIVE = [[1.3, 'I sit most of the day'], [1.45, 'I sit, and I train or walk daily'], [1.6, 'I am on my feet most of the day']];
export const PLATES = [['Small plate', 300, 15], ['Normal plate', 550, 25], ['Large plate', 800, 35]];
const KG_KCAL = 7700, BLOCK = 14;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function eaten(state, day) {
  const list = [...ofKind(state, day, 'food-'), ...ofKind(state, day, 'kcal-').map((e) => ({ ...e, name: 'Noted in the long fast' }))].sort((a, b) => a.at - b.at);
  return { list, kcal: list.reduce((a, e) => a + (e.kcal || 0), 0), protein: Math.round(list.reduce((a, e) => a + (e.protein || 0), 0)) };
}

// Why the counter is not offered; '' when it is.
export function foodBlocked(state) {
  return healthFlags(settingsOf(state).health).noWeight ? 'Counting food is off because of your health answers. A doctor or dietitian is the right guide here.' : '';
}
export const foodOn = (state) => !!settingsOf(state).food?.on && !foodBlocked(state);

export function foodProblem({ kg, height, born, year }) {
  if (!(kg >= 30 && kg <= 300)) return 'Type your weight in kg, between 30 and 300.';
  if (!(height >= 120 && height <= 230)) return 'Type your height in cm, between 120 and 230.';
  if (!(born >= year - 110 && born <= year)) return 'Type the year you were born, for example 1980.';
  if (year - born <= 18) return 'Counting food here is for adults only.';
  return '';
}

// Energy at rest (Mifflin-St Jeor).
export const atRest = ({ sex, born }, kg, height, year) => 10 * kg + 6.25 * height - 5 * (year - born) + (sex === 'woman' ? -161 : 5);

// Every 14 days the estimate moves half way towards what weight and food really showed, never more than 200 kcal at once.
function learned(state, today, needAt) {
  const set = settingsOf(state), f = set.food, scale = weights(state);
  const fasts = Object.entries(state.days).flatMap(([d]) => ofKind(state, d, 'longfast-')).map((x) => [dateKey(new Date(x.start)), dateKey(new Date(x.end))]);
  let offset = 0, last = null;
  for (let end = addDays(f.since, BLOCK - 1); end < today; end = addDays(end, BLOCK)) {
    const from = addDays(end, -27) > f.since ? addDays(end, -27) : f.since, n = daysBetween(from, end) + 1;
    const est = needAt(end), known = [];
    for (let i = 0; i < n; i++) {
      const d = addDays(from, i), k = eaten(state, d).kcal;
      const low = fasts.some(([a, b]) => d >= a && d <= b) || (set.fastPlan === '5:2' && set.lightDays.includes(weekday(d)) && k > 0);
      if (low || k >= est * 0.4) known.push(k);
    }
    const weighed = (a, b) => scale.filter((x) => x.day >= a && x.day <= b).length;
    if (known.length < n * 0.75 || weighed(from, addDays(from, 6)) < 3 || weighed(addDays(end, -6), end) < 3) continue;
    const perDay = (weightTrend(scale, end) - weightTrend(scale, addDays(from, 6))) / (n - 7);
    const real = known.reduce((a, b) => a + b, 0) / known.length - perDay * KG_KCAL;
    offset = clamp(offset + clamp((real - est - offset) / 2, -200, 200), -est * 0.25, est * 0.25);
    last = end;
  }
  return { offset, last };
}

export function foodPlan(state, today) {
  const set = settingsOf(state), f = set.food, scale = weights(state);
  if (!f || !scale.length || !set.height) return null;
  const kgAt = (d) => { const x = scale.filter((w) => w.day <= d).at(-1) || scale[0]; return weightTrend(scale, x.day); };
  const needAt = (d) => atRest(f, kgAt(d), set.height, Number(d.slice(0, 4))) * f.active;
  const { offset, last } = learned(state, today, needAt), kg = kgAt(today), need = needAt(today) + offset;
  const h2 = (set.height / 100) ** 2, ill = !!(set.health.organ || set.health.cancer);
  const losing = !!set.weightGoal && kg - set.weightGoal > 0.05 && kg / h2 >= 20 && !ill;
  const wish = losing ? Math.min(set.weightPace, kg * 0.01) * KG_KCAL / 7 : 0, least = f.sex === 'woman' ? 1200 : 1500;
  // Never more than a quarter below the need, and never under the least.
  const cut = Math.min(wish, need * 0.25, Math.max(0, need - least));
  const light = set.fastPlan === '5:2' && set.lightDays.includes(weekday(today));
  const round = (x) => Math.round(x / 50) * 50;
  return {
    need: round(need), light, losing, last, slower: wish - cut > 50,
    goal: light ? (f.sex === 'woman' ? 500 : 600) : round(need - cut),
    // 1.6 g per kg, counted on no more than the weight at BMI 25.
    protein: ill ? null : Math.round(1.6 * Math.min(kg, 25 * h2) / 5) * 5,
    check: addDays(f.since, BLOCK * (Math.floor(Math.max(0, daysBetween(f.since, today)) / BLOCK) + 1)),
  };
}

// About values for a usual portion: [name, kcal, protein in g].
export const FOODS = {
  'Every day': [
    ['Egg, 1', 80, 6], ['Rye bread, 1 slice', 90, 3], ['Wholemeal bread, 1 slice', 90, 4], ['Butter, 10 g', 70, 0], ['Cheese, 30 g', 120, 7],
    ['Oat porridge, 250 g', 180, 6], ['Greek yoghurt, 150 g', 145, 13], ['Cottage cheese, 150 g', 145, 17], ['Milk, 250 ml', 155, 8], ['Kefir, 250 ml', 150, 8],
    ['Chicken breast, 120 g', 200, 37], ['Minced beef, 120 g', 300, 31], ['Salmon, 120 g', 250, 26], ['Tuna in water, 1 can', 130, 28], ['Tofu, 150 g', 180, 18], ['Lentils, 200 g', 230, 18],
    ['Rice, 1 bowl', 200, 5], ['Potatoes, 200 g', 175, 4], ['Pasta, 200 g cooked', 315, 12], ['Vegetables, 1 bowl', 60, 3], ['Oil, 1 spoon', 120, 0], ['Pizza, 1 large slice', 400, 17],
    ['Banana', 105, 1], ['Apple', 95, 0], ['Avocado, half', 160, 2], ['Almonds, 30 g', 175, 6], ['Dark chocolate, 20 g', 120, 2], ['Protein shake', 120, 24],
    ['Coffee with milk', 80, 4], ['Soft drink, 1 can', 140, 0], ['Beer, 500 ml', 215, 2], ['Wine, 150 ml', 125, 0],
  ],
  Malaysian: [
    ['Nasi lemak, small plate', 340, 8], ['Nasi goreng, 1 plate', 385, 10], ['Briyani rice, 1 plate', 450, 9], ['Fried kuey teow, small plate', 320, 9], ['Fried beehoon, 1 plate', 345, 9],
    ['Curry mee, 1 bowl', 700, 22], ['Noodle soup, 1 bowl', 355, 16], ['Soto ayam, 1 bowl', 510, 22], ['Roti canai, 1', 300, 7], ['Roti telur, 1', 355, 10], ['Thosai, 1', 210, 5], ['Capati, 1', 190, 6],
    ['Murtabak, 1 piece', 230, 10], ['Chicken kurma, 1 piece', 180, 16], ['Satay, 5 sticks', 200, 18], ['Curry puff, 1', 130, 3], ['Pisang goreng, 1', 130, 1], ['Kaya bun, 1', 220, 6], ['Teh tarik, 1 glass', 150, 4],
  ],
  Estonian: [
    ['Kama with kefir', 265, 12], ['Kohuke, 1', 180, 4], ['Sprat sandwich', 180, 10], ['Blood sausage, 100 g', 230, 8], ['Potato salad, 200 g', 300, 7], ['Mulgipuder, 250 g', 300, 7],
    ['Sauerkraut, 150 g', 110, 2], ['Meat jelly, 100 g', 130, 15], ['Cinnamon bun', 290, 6],
  ],
};
