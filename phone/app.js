// Backup, updates and opening without internet, for the Foldr that lives in one phone.
import { installed, ios, use } from './store.js';
import { newVersion, saveFile, say } from '../public/main.js';
import { add, nice, todayIn } from '../public/rules.js';
import { empty, fromBackup, toBackup } from './shop.js';

const $ = i => document.getElementById(i), today = () => todayIn('Asia/Kolkata'), many = n => n + (n == 1 ? ' order' : ' orders');
if (ios && !installed) document.body.classList.add('add');
navigator.storage?.persist?.();

async function show() {
  const { backup, before } = await use(['backup', 'before']);
  $('safeWhen').textContent = backup ? 'Last backup: ' + (backup == today() ? 'today' : nice(backup)) + '.' : 'No backup yet.';
  $('safeUndo').hidden = !before;
}
async function save() {
  const { shop = empty() } = await use(['shop']), name = `foldr-backup-${today()}.txt`, text = toBackup(shop, today()), file = new File([text], name, { type: 'text/plain' });
  let sent = false;
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ files: [file] }); sent = true; } catch (e) { if (e.name == 'AbortError') return; }
  }
  if (!sent) { const r = await saveFile(name, 'text/plain', text); if (r == 'cancel') return; if (r != 'ok') throw new Error('backup not saved'); }
  await use(['shop'], () => ({ put: { backup: today() } }));
  $('safeSaid').textContent = sent ? 'Backup sent.' : window.Phone ? 'Backup saved. If it is only in this phone, send it to yourself on WhatsApp too.' : 'Backup is in this phone\'s Downloads. Send it to yourself on WhatsApp or email too, so it is safe if the phone is lost.';
  show();
}
const trouble = e => { console.error(e); say('That did not work. Please try again.'); };
$('safeSave').addEventListener('click', () => save().catch(trouble));

let ready;
$('safeBack').addEventListener('click', () => { $('safeFile').value = ''; $('safeFile').click(); });
$('safeFile').addEventListener('change', async e => {
  $('safeSaid').textContent = ''; $('safeAsk').hidden = true;
  ready = fromBackup(await e.target.files[0].text().catch(() => ''));
  if (!ready) { $('safeSaid').textContent = 'This is not a Foldr backup, or the file is damaged. Nothing was changed.'; return; }
  const { shop = empty() } = await use(['shop']);
  $('safeText').textContent = `This backup is from ${nice(ready.saved)} and has ${many(ready.S.bills.length)}. It takes the place of everything in this phone now (${many(shop.bills.length)}).`;
  $('safeAsk').hidden = false; $('safeYes').focus();
});
$('safeNo').addEventListener('click', () => { ready = null; $('safeAsk').hidden = true; });
// what was in the phone is kept, so a wrong backup can be undone
$('safeYes').addEventListener('click', () => use(['shop'], ({ shop = empty() }) => ({ put: { shop: ready.S, before: shop, backup: ready.saved } })).then(() => location.reload(), trouble));
$('safeUndo').addEventListener('click', () => use(['shop', 'before'], ({ shop, before }) => ({ put: { shop: before, before: shop } })).then(() => location.reload(), trouble));

// a new version is loaded in the background and used at once, unless something is half typed
if ('serviceWorker' in navigator && !window.Phone) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => document.hidden || r.update().catch(() => {})), console.error);
  navigator.serviceWorker.addEventListener('controllerchange', () => had && newVersion());
}

const { shop, backup } = await use(['shop', 'backup']).catch(() => ({}));
show().catch(() => {});
const safe = () => $('safe').scrollIntoView();
if (shop?.bills.length && !(backup > add(today(), -7))) say('Save a backup, so nothing is lost if the phone breaks.', 'Show me', safe);
