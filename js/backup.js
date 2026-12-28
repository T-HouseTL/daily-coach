// Backup to the phone's own cloud. A web page may not write to iCloud Drive or Google Drive by itself,
// so the phone's share sheet saves the file there, and the phone's file picker brings it back.
import { h, button, field, toast } from './ui.js';
import { dateKey } from './core.js';
import { allDays } from './data.js';

const MARK = 'daily-coach-backup';
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const phone = () => ios() || /Android/.test(navigator.userAgent);
const cloud = () => (ios() ? 'iCloud Drive' : 'Google Drive');
export const lastBackup = (ctx) => Number(ctx.read(MARK)) || 0;

// A text file, because not every phone browser shares .json. The first line of the name sorts by date.
export async function saveBackup(ctx) {
  const name = `daily-coach-backup-${dateKey(new Date())}.txt`, text = ctx.store.exportText();
  const file = new File([text], name, { type: 'text/plain' });
  if (phone() && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) {
      toast(e.name === 'AbortError' ? 'No backup saved.' : 'The phone did not save the file. Try again.');
      return false;
    }
  } else {
    const url = URL.createObjectURL(file), a = h('a', { href: url, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  ctx.write(MARK, String(Date.now()));
  return true;
}

export function restoreField(ctx, done) {
  const note = h('p', { class: 'warn', role: 'alert' });
  const file = h('input', { type: 'file', accept: '.txt,.json,text/plain,application/json', onchange: async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    note.textContent = '';
    try {
      ctx.store.importText(await f.text());
      const n = allDays(ctx.store.state).length;
      toast(`Restored. ${n} ${n === 1 ? 'day is' : 'days are'} here now.`);
      done();
    } catch (err) { note.textContent = err.message; }
    e.target.value = '';
  } });
  return h('div', null, field('Restore from a backup', file, phone() ? `Choose the newest daily-coach-backup file in ${cloud()}.` : 'Choose the newest daily-coach-backup file.'), note);
}

export function backupPanel(ctx, done) {
  const at = lastBackup(ctx);
  return [
    h('p', null, at ? `Last backup from this device: ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : 'No backup from this device yet.'),
    button(phone() ? `Back up to ${cloud()}` : 'Save a backup file', async () => { if (await saveBackup(ctx)) done(); }, 'primary'),
    phone() ? h('p', { class: 'quiet' }, ios() ? 'Your iPhone asks where to put it: tap Save to Files, then iCloud Drive.' : 'Your phone asks where to put it: tap Drive.')
      : h('p', { class: 'quiet' }, 'Put the file in your iCloud Drive or Google Drive folder.'),
    restoreField(ctx, done),
    h('p', { class: 'quiet' }, 'Restoring adds to what is here, and newer entries win. The file holds your weight and health answers, so keep it private.'),
  ];
}
