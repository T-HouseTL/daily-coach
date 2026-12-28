// The one iPhone shortcut that brings weight, sleep and steps. The web cannot read Health by itself.
import { h, button, section, toast } from '../ui.js';
import { HEALTH_FILE } from '../sync.js';

export function healthLink({ sync }) {
  const copy = (text, what) => button(`Copy ${what}`, async () => {
    try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch { toast('Copying is blocked here. Hold the text and copy it.'); }
  });
  const address = sync.gist ? `https://api.github.com/gists/${sync.gist}` : '';
  const li = (...x) => h('li', null, ...x);
  return section('iPhone Health and Apple Watch, automatic',
    h('p', null, 'Only installed apps may read Health, so Apple\'s own Shortcuts app does it. One shortcut brings weight, sleep, steps and floors. The watch writes into Health by itself.'),
    address
      ? h('details', null, h('summary', null, 'Set it up once'),
        h('p', { class: 'code' }, address), h('div', { class: 'row wrap' }, copy(address, 'address'), copy(HEALTH_FILE, 'file name')),
        h('ol', { class: 'steps' },
          li('On the iPhone, open Shortcuts and make a new shortcut. Wherever a date is used, tap it and choose the ISO 8601 format with time.'),
          li('Weight: add Find Health Samples, type Weight, sort by Start Date, Latest First, limit 1. Add Text: Value, space, Unit, space, Start Date.'),
          li('Sleep: add Find Health Samples, type Sleep, Start Date is in the last 2 days. Add Repeat with Each. Inside it, Text: the word sleep, space, Value, space, Start Date, space, End Date.'),
          li('Steps: add Find Health Samples, type Steps, Start Date is in the last 2 days. Add Repeat with Each. Inside it, Text: the word steps, space, Value, space, Start Date, space, End Date, space, Source.'),
          li('Stairs: add Find Health Samples, type Flights Climbed, Start Date is in the last 2 days. Add Repeat with Each. Inside it, Text: the word floors, space, Value, space, Start Date, space, End Date, space, Source.'),
          li('Add a last Text with four lines: the weight text, then the three Repeat Results for sleep, steps and floors.'),
          li('Add Get Contents of URL and paste the address. Method PATCH. Add the header Authorization with the text Bearer, a space and your GitHub token.'),
          li(`Request Body is JSON. Add a dictionary named files. In it, a dictionary named ${HEALTH_FILE}. In that, a text named content, holding the last Text.`),
          li('Press play once and allow Health. Then open this app: the numbers should be here. Compare the steps with the Health app.'),
          li('Under Automation, add Time of Day: one 15 minutes after you get up, one in the evening. Choose Run Immediately and this shortcut.')),
        h('p', { class: 'quiet' }, 'The iPhone must be unlocked at that time, because Health is closed while it is locked. Your token is inside the shortcut: never share it.'))
      : h('p', null, 'First turn on Computer and phone together in ', h('a', { href: '#/settings' }, 'Settings'), '. The numbers travel through the same private file.'));
}
