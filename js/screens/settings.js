import { h, button, field, check, section, hhmm, toast } from '../ui.js';
import { buildICS, buildBreakICS, dateKey, switchGentle } from '../core.js';
import { marksOf } from '../reminders.js';
import { settingsOf } from '../data.js';
import { VOICES, configure, unlock, sample, signal, canBuzz, feedbackOf, FEEDBACK } from '../sound.js';
import { backupPanel } from '../backup.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const HEALTH = [
  ['under18', 'I am under 18'], ['pregnant', 'Pregnant or breastfeeding'], ['diabetes', 'Diabetes or blood-sugar medicine'],
  ['eating', 'A past eating disorder'], ['heart', 'A heart condition'], ['lung', 'A lung condition'], ['epilepsy', 'Epilepsy'],
  ['fainting', 'Fainting'], ['clot', 'A blood clot'], ['infection', 'An infection or fever'],
  ['organ', 'Heart or kidney failure'], ['cancer', 'Cancer or cancer treatment'],
];

export const healthList = (health, onchange) => h('div', null,
  HEALTH.map(([key, label]) => check(label, health[key], (on) => { health = { ...health, [key]: on }; onchange(health); })),
  h('p', { class: 'quiet' }, 'These switch off fasting, breath holds, the wall sit or lymph work where they are not safe. Ask your doctor.'));

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const source = (text, href) => h('li', null, text, ' ', href ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, 'Source') : null);

export function settings(root, ctx) {
  const { store, sync } = ctx;
  const set = settingsOf(store.state);
  const redraw = () => ctx.rerender();
  const input = (key, type, attrs = {}) => h('input', {
    type, value: set[key], ...attrs, onchange: (e) => {
      const v = e.target.value;
      if (v === '' || !e.target.checkValidity()) return;
      store.set(key, type === 'number' ? Number(v) : v);
    },
  });
  const sw = (key, label) => check(label, set[key], (on) => store.set(key, on));
  const base = location.origin + location.pathname;

  root.append(h('h1', null, 'Settings'));
  if (store.lastError) root.append(h('p', { class: 'warn', role: 'alert' }, store.lastError));

  root.append(section('Look',
    field('Background', h('select', { onchange: (e) => { if (!window.look.set(e.target.value)) toast('This browser will not keep the choice.'); } },
      [['dark', 'Night'], ['white', 'White'], ['pink', 'Pink'], ['phone', 'Same as my phone or computer']].map(([v, l]) => h('option', { value: v, selected: window.look.read() === v }, l))),
    'Each phone and computer keeps its own choice.')));

  root.append(section('For parents and grandparents', check('Gentle version, bigger text', !!set.gentle, (on) => { if (!store.setAll(switchGentle(settingsOf(store.state), on, dateKey(new Date())))) toast(store.lastError); ctx.rerender(); }),
    h('p', { class: 'quiet' }, 'Chair and standing work. No floor, no breath holds, no long fasts.')));

  root.append(section('Times',
    field('Day starts', input('wake', 'time')), field('Weekend start', input('weekendStart', 'time')),
    h('p', null, h('a', { href: '#/plan' }, 'My plan: choose activities, times and days')),
    h('a', { href: '#/fast' }, 'Meal times are set on the Fast screen')));

  root.append(section('Days without strength work',
    DAYS.map((name, d) => check(name, set.restDays.includes(d), (on) => store.set('restDays', on ? [...set.restDays, d] : set.restDays.filter((x) => x !== d)))),
    h('p', { class: 'quiet' }, 'Sunday is already an easy day with half the push-ups.')));

  root.append(section('Goals and figure',
    h('a', { href: '#/weight' }, 'Weight goal, weigh-in reminder and Health'),
    field('Water goal, ml', input('waterGoal', 'number', { min: 500, max: 4000, step: 100 })),
    field('Squats a day', input('squatGoal', 'number', { min: 0, max: 200, step: 1 })),
    field('Figure', h('select', { onchange: (e) => store.set('figure', e.target.value) },
      ['man', 'woman'].map((x) => h('option', { value: x, selected: set.figure === x }, x === 'man' ? 'Man' : 'Woman')))),
    field('Signals', h('select', { onchange: (e) => { store.set('feedback', e.target.value); unlock(); configure(settingsOf(store.state)); signal(); } },
      Object.entries(FEEDBACK).map(([id, label]) => h('option', { value: id, selected: feedbackOf(set) === id }, label)))),
    button('Try it', () => { unlock(); signal(); }),
    h('p', { class: 'quiet' }, { yes: 'Signals mark the end of a set, a rest or a break. With vibration on, you also feel every count.',
      maybe: 'With vibration on, you also feel every count. Apple allows it only on some iOS versions. If you feel nothing when you tap Try it, choose sound and vibration.',
      no: 'A computer cannot vibrate, so it plays the sound instead. Your phone vibrates.' }[canBuzz()])));

  root.append(section('Voice',
    sw('voice', 'Spoken count and cues'),
    field('Who speaks', h('select', { onchange: (e) => { store.set('voiceWho', e.target.value); unlock(); configure(settingsOf(store.state)); sample(); } },
      Object.entries(VOICES).map(([id, label]) => h('option', { value: id, selected: set.voiceWho === id }, label)))),
    button('Hear it', () => { unlock(); sample(); }),
    h('p', { class: 'quiet' }, 'The voice works offline once it has been heard. No sound on the iPhone? Check the silent switch.')));

  root.append(section('Compliments',
    sw('praise', 'Funny compliments when I do well'),
    h('p', { class: 'quiet' }, 'After a set, a session or a goal. Never about weight, food or fasting.')));

  root.append(section('Computer breaks',
    field('From', input('deskFrom', 'time')), field('To', input('deskTo', 'time')),
    field('Break every, minutes', input('deskEvery', 'number', { min: 15, max: 120, step: 5 })),
    sw('eyeAlerts', 'Also a short eye alert every 20 minutes'),
    h('p', { class: 'quiet' }, 'The times From and To are for the calendar file. On a computer the reminder runs whenever this app is open.')));

  root.append(section('Calendar reminders',
    h('div', { class: 'row wrap' },
      button('Add day to calendar', () => download('daily-coach.ics', buildICS(set, base, dateKey(new Date()), marksOf(store.state)), 'text/calendar'), 'primary'),
      button('Add computer breaks to calendar', () => download('daily-coach-breaks.ics', buildBreakICS(set, base), 'text/calendar'))),
    h('ol', null,
      h('li', null, 'On the Mac, open the downloaded file.'),
      h('li', null, 'Choose New Calendar in iCloud, then the iPhone gets it too.'),
      h('li', null, 'To change times, delete that calendar first.'),
      h('li', null, 'Then add the new file again.')),
    h('p', null, 'When a reminder comes on the iPhone, open Daily Coach from its icon. The link in the reminder opens Safari, which keeps separate data.'),
    h('p', { class: 'quiet' }, 'The weekend start moves only the morning reminder. A late start does not move the calendar.')));

  const token = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false' });
  root.append(section('Computer and phone together',
    h('p', null, 'Optional. Your data goes into a secret gist in your own GitHub account. Anyone who has its link can read a secret gist, so it holds training, water and weight data, no name. The token stays on this device only.'),
    sync.on
      ? h('div', null,
        h('p', { class: sync.error ? 'warn' : 'quiet', role: 'status' }, sync.error || (sync.last ? `Last synced ${hhmm(new Date(sync.last))}` : 'Not synced yet')),
        h('div', { class: 'row' }, button('Sync now', () => sync.run()), button('Turn off on this device', () => { sync.disconnect(); redraw(); }, 'plain')))
      : h('div', null,
        h('p', { class: 'quiet' }, 'In GitHub, make a token that may use gists and nothing else. Type it here on each device; you can copy it on the Mac and paste it on the iPhone.'),
        field('GitHub token', token),
        sync.error ? h('p', { class: 'warn', role: 'alert' }, sync.error) : '',
        button('Connect', () => { const v = token.value.trim(); token.value = ''; if (v) sync.connect(v); }, 'primary'))));

  root.append(section('Backup and restore', ...backupPanel(ctx, redraw)));

  root.append(section('Health answers', healthList(set.health, (v) => store.set('health', v))));

  root.append(section('What this app can and cannot do',
    h('p', null, 'From friend to friend: a few simple exercises for everyday people. For full workouts, use a workout app.'),
    h('ul', { class: 'facts' },
      source('Training one place does not take the fat from that place (13 studies, 1,158 people; one small 2023 trial disagrees). Targeted moves firm the muscle.', 'https://doi.org/10.5114/HM.2022.110373'),
      source('The small trial that disagrees.', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10680576/'),
      source('Short walks every 30 minutes help blood sugar (11 people).', 'https://pubmed.ncbi.nlm.nih.gov/36728338/'),
      source('Seated heel lifts raise muscle metabolism. Not proven for fat loss.', 'https://pubmed.ncbi.nlm.nih.gov/36034224/'),
      source('Looking far eases eye strain while you do it. Eye exercises are not shown to improve eyesight.', 'https://pubmed.ncbi.nlm.nih.gov/35963776/'),
      source('Six breaths a minute steadied the heart rhythm more than box or 4, 7, 8 breathing. Mood and blood pressure did not change much (84 students).', 'https://pubmed.ncbi.nlm.nih.gov/39864026/'),
      source('Five minutes a day with a double breath in and a long breath out lifted the mood more than meditation did (one study).', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9873947/'),
      source('Breath holds are a skill. We found no study showing that they raise testosterone. In men with sleep apnoea, where breathing stops at night, severe cases go with lower testosterone.', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8350060/'),
      source('A 90 second hold after breathing out is far past the usual 40 seconds. Blackout can come without warning.'),
      source('Lymph strokes move fluid, not fat.'))));
}
