// Backup, updates and opening without internet, for the Foldr that lives in one phone.
import { problems } from './problems.js';
import { installed, ios, use } from './store.js';
import { newVersion, saveFile, say } from '../public/main.js';
import { add, nice, todayIn, wa } from '../public/rules.js';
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
const ask = yes => { $('safeYes').textContent = yes; $('safeAsk').hidden = false; $('safeYes').focus(); };
// the records that came back are shown first
const again = () => { location.hash = 'bills'; location.reload(); };
$('safeBack').addEventListener('click', () => { $('safeFile').value = ''; $('safeFile').click(); });
$('safeFile').addEventListener('change', async e => {
  $('safeSaid').textContent = ''; $('safeAsk').hidden = true;
  ready = fromBackup(await e.target.files[0].text().catch(() => ''));
  if (!ready) { $('safeSaid').textContent = 'This is not a Foldr backup, or the file is damaged. Nothing was changed.'; return; }
  const { shop = empty() } = await use(['shop']);
  $('safeText').textContent = `This backup is from ${nice(ready.saved)} and has ${many(ready.S.bills.length)}. It takes the place of everything in this phone now (${many(shop.bills.length)}).`;
  ask('Use this backup');
});
$('safeNo').addEventListener('click', () => { ready = null; $('safeAsk').hidden = true; });
// what was in the phone is kept, so a wrong backup can be undone
$('safeYes').addEventListener('click', () => use(['shop'], ({ shop = empty() }) => ({ put: { shop: ready.S, before: shop, ...(ready.saved && { backup: ready.saved }) } })).then(again, trouble));
// the button stays for months, and by then most orders are newer than the backup change: so it asks first
$('safeUndo').addEventListener('click', () => use(['shop', 'before']).then(({ shop = empty(), before }) => {
  ready = { S: before }; $('safeSaid').textContent = '';
  $('safeText').textContent = `This brings back what was in this phone before the last backup change: ${many(before.bills.length)}. It takes the place of everything in this phone now (${many(shop.bills.length)}).`;
  ask('Bring it back');
}).catch(trouble));

// a new version is loaded in the background and used at once, unless something is half typed
if ('serviceWorker' in navigator && !window.Phone) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => document.hidden || r.update().catch(() => {})), console.error);
  navigator.serviceWorker.addEventListener('controllerchange', () => had && newVersion());
}

// the report opens in WhatsApp, so the person sees it and chooses who gets it
const report = () => {
  const l = problems();
  $('helpText').textContent = l.length ? 'Something went wrong in the app before. Send a report to the person who looks after Foldr.' : 'If something does not work, send a report to the person who looks after Foldr.';
  $('helpSend').href = wa({ tel: '' }, `Foldr problem report\n${$('ver').textContent}\n${navigator.userAgent.match(/\(([^)]*)\)/)?.[1] ?? ''}\n\n${l.slice(-5).join('\n') || 'No fault was noticed.'}\n\nWhat happened: `);
};
report(); addEventListener('hashchange', report);

// the phone's own fingerprint or PIN, asked by the Android app
if (window.Phone?.setLock) {
  const draw = () => $('lock').setAttribute('aria-checked', Phone.hasLock());
  $('lockCard').hidden = false; draw();
  $('lock').addEventListener('click', () => { const on = !Phone.hasLock(); $('lockSaid').textContent = Phone.setLock(on) ? '' : 'First set a screen lock in the settings of this phone.'; draw(); });
}

// Inside the Android app a backup is also saved every day, in a folder the person chose once. The app keeps the last 7 days.
const canAuto = !!window.Phone?.pickFolder; let last, saving = false;
async function showAuto(bad) {
  const on = Phone.hasFolder(), { auto } = await use(['auto']);
  $('auto').hidden = false; $('autoPick').textContent = on ? 'Choose another folder' : 'Turn on automatic backup';
  $('autoText').textContent = bad ? 'It did not work. Choose the folder again.' : !on ? 'Foldr can save a backup by itself every day. Tap the button, then tap "Use this folder" and "Allow".'
    : (auto ? `On. Last saved: ${auto == today() ? 'today' : nice(auto)}.` : 'On.') + ' These files are in this phone. If the phone is lost they are lost too, so also send yourself a backup every week.';
}
async function auto() {
  if (saving || !Phone.hasFolder()) return;
  const { shop } = await use(['shop']); if (!shop?.bills.length && !shop?.spend.length) return;
  const t = today(), text = toBackup(shop, t); if (saving || text == last) return;
  saving = true; const r = await new Promise(done => { window.phoneAuto = done; Phone.autoSave(t, text); }); saving = false;
  if (r == 'ok') { last = text; await use(['auto'], () => ({ put: { auto: t } })); } else say('The automatic backup did not work.', 'Show me', safe);
  await showAuto(r != 'ok');
}
const quiet = e => console.error(e);
if (canAuto) {
  $('autoPick').addEventListener('click', () => { window.phoneFolder = r => { if (r == 'bad') showAuto(true).catch(quiet); if (r == 'ok') { last = null; showAuto().then(auto).catch(quiet); } }; Phone.pickFolder(); });
  // when the app is left; the short wait lets Daily cash save first
  document.addEventListener('visibilitychange', () => document.hidden && setTimeout(() => auto().catch(quiet), 500));
}

const { shop, backup, asked, told } = await use(['shop', 'backup', 'asked', 'told']).catch(() => ({}));
show().catch(() => {});
const safe = () => { location.hash = 'settings'; };
// a reminder, not a problem: once a day, and it goes away by itself
if (shop?.bills.length && !(backup > add(today(), -7)) && told != today()) { say('Save a backup, so nothing is lost if the phone breaks.', 'Show me', safe, 6000); use(['told'], () => ({ put: { told: today() } })).catch(quiet); }
// told once, when there is something to keep
else if (canAuto && shop?.bills.length && !asked && !Phone.hasFolder()) { say('Foldr can save a backup by itself every day.', 'Show me', safe, 6000); use(['asked'], () => ({ put: { asked: true } })).catch(quiet); }
if (canAuto) showAuto().then(auto).catch(quiet);
