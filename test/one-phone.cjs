// Uses the one-phone Foldr in a phone-size browser. Needs Playwright: node test/one-phone.cjs [folder for pictures]
const { chromium, devices } = require('playwright'), A = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foldr-')), out = process.argv[2], build = () => execFileSync('node', ['phone/build.js', dir]);
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const Q = '.item label:nth-of-type(1) input', P = '.item label:nth-of-type(2) input';
(async () => {
  build(); let down = false;
  const srv = http.createServer((q, r) => { const f = path.join(dir, q.url == '/' ? 'index.html' : path.basename(q.url.split('?')[0])); if (down) return q.socket.destroy(); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'Content-Type': TYPE[path.extname(f).slice(1)] }).end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, r)); const U = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), errs = [];
  const phone = async (o = {}) => { const c = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, ...o }), p = await c.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() == 'error' && errs.push(m.text())); await p.addInitScript(() => { navigator.canShare = undefined; }); await p.goto(U); return [p, c]; };
  const pic = (p, n) => out && p.screenshot({ path: `${out}/${n}.png` });
  const has = (p, s, t) => p.waitForFunction(([s, t]) => document.querySelector(s)?.innerText.includes(t), [s, t]);
  const home = async p => { while (await p.isVisible('#hm')) { await p.click('#hm', { timeout: 500 }).catch(() => {}); await p.waitForTimeout(30); if (await p.isVisible('#sureYes')) await p.click('#sureYes'); } await p.click('nav a[href="#bills"]'); await p.waitForSelector('#bNew:visible'); }, nav = async (p, h) => { await home(p); await p.click(h == 'settings' ? '#gear' : `nav a[href="#${h}"]`); await p.waitForSelector(`#${h}:visible`); };
  const fill = async (p, who, q, price) => { await home(p); await p.click('#bNew'); await p.click('.pc[data-g=Shirt]'); await p.click('#bSave'); await p.fill(Q, q); await p.fill(P, price); await p.click('#bSave'); await p.fill('#bWho', who); };
  const order = async (p, who, q, price) => { await fill(p, who, q, price); await p.click('#bSave'); await has(p, '#bill', who); };
  const backup = async p => { const [d] = await Promise.all([p.waitForEvent('download'), nav(p, 'settings').then(() => p.click('#safeSave'))]); A(/^foldr-backup-\d{4}-\d\d-\d\d\.txt$/.test(d.suggestedFilename())); return d.path(); };
  try {
    const [p, c] = await phone(); await p.waitForSelector('#bNew:visible'); A(await p.isHidden('#login')); A(await p.isHidden('#out'));
    await order(p, 'Meena', '3', '20'); await order(p, 'Arjun', '2', '40');
    A(!decodeURIComponent(await p.getAttribute('#bill a[href*="wa.me"]', 'href')).includes('See your bill'), 'no dead web link in the message');
    await p.click('#bill [data-ed]'); await p.click('.pc[data-g=Pant]'); await p.click('#bStop'); await has(p, '#hT', 'Order 2'); A(!(await p.innerText('#bill')).includes('Pant'), 'a cancelled change is not saved'); await p.click('[data-s=ready]');
    // change to give back: too little cash is not saved, a tap on a note fills the box, and a redrawn screen keeps it; the sale stays the bill
    await p.fill('#oGave', '50'); await has(p, '#bill .give', '₹30 less than the bill'); await p.click('[data-s=collected][data-p=Cash]'); await p.waitForTimeout(200); await has(p, '#bill', 'Ready to collect'); await pic(p, '13-less'); await p.fill('#oGave', '80'); await has(p, '#bill .back', 'Nothing to give back'); await p.click('#bill [data-note="100"]'); await has(p, '#bill .back', 'Give back ₹20'); A(!(await p.innerText('#bill .give')).includes('less'));
    await p.evaluate(() => { document.activeElement.blur(); dispatchEvent(new Event('online')); }); await p.waitForTimeout(300); A.equal(await p.inputValue('#oGave'), '100'); await pic(p, '14-give-back');
    await p.click('[data-s=collected][data-p=Cash]'); await has(p, '#bDayT', '₹80'); await has(p, '#bill .state', 'Cash given: ₹100'); await has(p, '#bill .state', 'Change: ₹20'); A(decodeURIComponent(await p.getAttribute('#bill a[href*="text="]', 'href')).includes('Change: ₹20'), 'on the text bill'); await pic(p, '15-collected');
    // petrol paid from the cash box is added in Daily cash and shows there
    await nav(p, 'daily'); await p.fill('#open', '1000'); await p.click('#dAdd'); await p.waitForSelector('#form:visible'); await p.fill('#fAmt', '500');
    A(await p.locator('#fSave').evaluate(e => e.getBoundingClientRect().bottom <= innerHeight), 'the save button is in view'); await p.focus('#fAmt'); await p.setViewportSize({ width: 390, height: 430 }); await p.waitForFunction(() => document.body.classList.contains('kb')); await pic(p, '5-keypad'); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForFunction(() => !document.body.classList.contains('kb')); await pic(p, '6-petrol');
    await p.click('#fSave'); await has(p, '#dSpent', 'Petrol'); await has(p, '#dOut', '₹500'); await has(p, '#tag', '₹580');
    await p.locator('#count').pressSequentially('1,200', { delay: 600 }); await p.waitForFunction(() => document.querySelector('#dSaved').innerText == 'Saved.'); A.equal(await p.evaluate(async () => Object.values((await (await fetch('/api/state', { method: 'GET' })).json()).days)[0].count), 120000, '1,200 is twelve hundred');
    await p.fill('#open', '100'); await p.fill('#count', '1000'); await has(p, '#tag', 'the box had only ₹180'); A(!/extra|-₹/.test(await p.innerText('#tag')), 'no impossible amount'); await p.locator('#tag').scrollIntoViewIfNeeded(); await pic(p, '10-check'); await p.fill('#count', ''); await p.fill('#open', '1000'); await has(p, '#tag', '₹580'); await p.evaluate(() => scrollTo(0, 0)); await pic(p, '7-daily');
    await nav(p, 'spending'); await p.click('#sGo'); await p.fill('#fAmt', '20'); await p.click('#fSave'); await has(p, '#form', 'Choose where the money came from'); await pic(p, '8-choose'); await p.click('[data-k=bank]'); A(!(await p.innerText('#form')).includes('Choose where')); await p.click('#fSave'); await has(p, '#list', 'bank or UPI'); await home(p); await p.click('#bNew'); await pic(p, '9-new-order');
    // closed, no internet, opened again: everything is there and still saves
    await p.waitForFunction(() => navigator.serviceWorker.controller); await p.close(); down = true;
    let q = await c.newPage(); q.setDefaultTimeout(6000); q.on('pageerror', e => errs.push(e.message)); await q.addInitScript(() => { navigator.canShare = undefined; });
    await q.goto(U); await has(q, '#bFigs', '₹80'); await has(q, '#msg', 'Save a backup'); await pic(q, '1-orders'); await q.click('#msg button'); await q.waitForSelector('#settings:visible');
    // the reminder comes once a day and goes away by itself
    await q.goto('about:blank'); await q.goto(U); await has(q, '#bFigs', '₹80'); await q.waitForTimeout(500); A(await q.isHidden('#msg'), 'reminded only once a day'); await q.evaluate(async () => { const { use } = await import('./store.js'); await use(['told'], () => ({ put: { told: '2026-01-01' } })); });
    await q.goto('about:blank'); await q.goto(U); await has(q, '#msg', 'Save a backup'); await q.waitForSelector('#msg', { state: 'hidden', timeout: 9000 });
    await order(q, 'Offline', '1', '50'); await q.evaluate(() => document.fonts.ready); down = false;
    // a full phone says so, and keeps what was typed
    await q.evaluate(() => { const f = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { IDBObjectStore.prototype.put = f; throw new DOMException('full', 'QuotaExceededError'); }; });
    await fill(q, 'Full', '1', '10'); await q.click('#bSave'); await has(q, '#msg', 'Not saved'); A.equal(await q.inputValue('#bWho'), 'Full'); await q.click('#bSave'); await has(q, '#bill', 'Full');
    // backup, then a new phone brings it back; undo works; a wrong file changes nothing
    const file = await backup(q); await has(q, '#safeWhen', 'today'); await q.locator('#safe').scrollIntoViewIfNeeded(); await pic(q, '2-backup');
    const [n] = await phone(); await n.waitForSelector('#bNew:visible'); await order(n, 'New phone', '1', '5');
    await n.setInputFiles('#safeFile', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await has(n, '#safeSaid', 'not a Foldr backup');
    await n.setInputFiles('#safeFile', file); await has(n, '#safeText', '4 orders'); await nav(n, 'settings'); await n.locator('#safeYes').scrollIntoViewIfNeeded(); await pic(n, '3-bring-back');
    await Promise.all([n.waitForEvent('load'), nav(n, 'settings').then(() => n.click('#safeYes'))]); await has(n, '#bList', 'Full'); await home(n); await has(n, '#bFigs', '₹80');
    // undo asks first, because it takes away every order made since
    const undo = async () => { await nav(n, 'settings'); await n.click('#safeUndo'); await has(n, '#safeText', 'before the last backup change'); };
    await undo(); await has(n, '#safeText', '1 order.'); await has(n, '#safeText', '(4 orders)'); await n.click('#safeNo'); await nav(n, 'bills'); await has(n, '#bList', 'Meena');
    await undo(); await Promise.all([n.waitForEvent('load'), n.click('#safeYes')]); await has(n, '#bList', 'New phone'); A(!(await n.innerText('#bList')).includes('Meena'));
    await undo(); await Promise.all([n.waitForEvent('load'), n.click('#safeYes')]); await has(n, '#bList', 'Meena');
    // a new version arrives by itself, and records stay
    await n.waitForFunction(() => navigator.serviceWorker.controller); fs.appendFileSync('public/style.css', '\n/*x*/'); try { build(); } finally { fs.writeFileSync('public/style.css', fs.readFileSync('public/style.css', 'utf8').replace('\n/*x*/', '')); }
    await Promise.all([n.waitForEvent('load'), n.evaluate(() => navigator.serviceWorker.getRegistration().then(r => { r.update(); }))]); await has(n, '#bList', 'Meena'); A.equal(await n.evaluate(async () => (await caches.keys()).length), 1);
    // an iPhone must add it to the home screen first
    const [i] = await phone({ userAgent: devices['iPhone 14'].userAgent }); await has(i, '#wait', 'Add to Home Screen'); A(await i.isHidden('#bNew')); await pic(i, '4-iphone-first');
    // inside the Android app: files, copy and print go to the phone
    const ac = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }), a = await ac.newPage(); a.setDefaultTimeout(6000); a.on('pageerror', e => errs.push(e.message)); a.on('console', m => m.type() == 'error' && errs.push(m.text()));
    await a.addInitScript(() => { window.got = []; window.say = 'ok'; window.Phone = { tap: () => { window.taps = (window.taps ?? 0) + 1; }, save: (...x) => { got.push(x); setTimeout(() => phoneSaved(say)); }, share: (...x) => { window.photo = x; }, copy: x => { got.push(['copy', x]); }, print: x => { got.push([x]); }, hasLock: () => window.locked ?? false, setLock: on => on && !window.pin ? false : (window.locked = on, true) }; });
    await a.goto(U); await a.waitForSelector('#bNew:visible'); A(await a.isHidden('#put')); A.equal(await a.evaluate(() => navigator.serviceWorker.getRegistrations().then(l => l.length)), 0);
    await order(a, 'Divya', '2', '30'); A(await a.evaluate(() => window.taps) >= 4, 'a tick on each tap'); await a.click('#bill [data-more]'); await a.click('#bill [data-c]'); await has(a, '#bill [data-c]', 'Copied');
    // paid at the start: the same box, only for cash, and the photo bill has room for two more lines
    await fill(a, 'Gita', '3', '60'); A(await a.isHidden('#bGive')); await a.click('#bPay+.pick [data-k=Cash]'); await a.fill('#bGave', '100'); await has(a, '#bGive', '₹80 less than the bill'); await a.click('#bSave'); await has(a, '#bErr', 'marked in red'); await a.click('#bGive [data-note="200"]'); await has(a, '#bGive .back', 'Give back ₹20'); await pic(a, '16-new-order-cash');
    await a.click('#bPay+.pick [data-k=UPI]'); A(await a.isHidden('#bGive')); await a.click('#bPay+.pick [data-k=Cash]'); await a.click('#bSave'); await has(a, '#bill .state', 'Change: ₹20'); await a.click('#bill [data-photo]'); await a.waitForFunction(() => window.photo); const two = Buffer.from(await a.evaluate(() => window.photo[1]), 'base64'); A.equal(two.readUInt32BE(20), 1166); if (out) fs.writeFileSync(out + '/bill-change.png', two);
    await a.evaluate(() => { window.photo = undefined; }); await fill(a, 'Next', '1', '10'); A.equal(await a.inputValue('#bGave'), '', 'empty for the next order'); await a.click('#bStop'); await a.click('#bTabs [data-t=received]'); await a.click('[data-o="1"]');
    // the photo bill is a real picture and goes to the phone with the customer's number, if there is one; without the app the picture is shown
    await a.click('#bill [data-photo]'); await a.waitForFunction(() => window.photo); const [pn, png, noTel] = await a.evaluate(() => window.photo), bytes = Buffer.from(png, 'base64'); A.equal(pn, 'foldr-bill-1.png'); A.equal(noTel, ''); A.deepEqual([bytes.toString('latin1', 1, 4), bytes.readUInt32BE(16), bytes.readUInt32BE(20)], ['PNG', 1080, 1042]); if (out) fs.writeFileSync(out + '/bill.png', bytes);
    await a.evaluate(() => { delete Phone.share; }); await a.click('#bill [data-photo]'); await a.waitForSelector('#photo canvas:visible'); await pic(a, '12-photo'); await a.click('#photoOk'); A(await a.isHidden('#photo'));
    const [t] = await phone(); await t.evaluate(() => { window.Phone = { tap() {}, share: (...x) => { window.photo = x; } }; }); await fill(t, 'Esha', '1', '20'); await t.fill('#bTel', '9876543210'); await t.click('#bSave'); await has(t, '#bill', 'Esha');
    await t.click('#bill [data-photo]'); await t.waitForFunction(() => window.photo); A.equal(await t.evaluate(() => window.photo[2]), '919876543210', 'the photo goes to the chat of this customer');
    await a.evaluate(() => window.say = 'cancel'); await nav(a, 'settings').then(() => a.click('#safeSave')); await has(a, '#safeWhen', 'No backup yet');
    await a.evaluate(() => window.say = 'ok'); await nav(a, 'settings').then(() => a.click('#safeSave')); await has(a, '#safeWhen', 'today'); await has(a, '#safeSaid', 'Backup saved');
    // the lock needs the phone's own PIN first; a fault goes into the report, without names
    await a.click('#lock'); await has(a, '#lockSaid', 'First set a screen lock'); A.equal(await a.getAttribute('#lock', 'aria-checked'), 'false'); await a.evaluate(() => window.pin = true); await a.click('#lock'); A.equal(await a.getAttribute('#lock', 'aria-checked'), 'true'); A.equal(await a.innerText('#lockSaid'), ''); await pic(a, '11-settings');
    const said = async () => decodeURIComponent(await a.getAttribute('#helpSend', 'href')); A((await said()).includes('No fault was noticed'));
    await a.evaluate(() => { setTimeout(() => { throw new TypeError('made for the test'); }); }); await a.waitForFunction(() => localStorage.getItem('foldr-problems')); A.equal(errs.pop(), 'made for the test'); await nav(a, 'settings'); A(/wa\.me\/\?text=/.test(await a.getAttribute('#helpSend', 'href'))); A((await said()).includes('TypeError: made for the test')); A(!(await said()).includes('Divya')); await has(a, '#helpText', 'Something went wrong');
    await nav(a, 'reports'); await a.click('#rCsv'); await a.click('#rPrint');
    const got = await a.evaluate(() => window.got); A.deepEqual(got.map(x => x[0].replace(/-\d[\d-]*(to[\d-]+)?/, '#')), ['copy', 'foldr-backup#.txt', 'foldr-backup#.txt', 'foldr#.csv', 'foldr-records#']); A(got[0][1].includes('Divya') && !got[0][1].includes('http')); A.equal(JSON.parse(got[2][2]).bills.length, 2);
    A((await a.textContent('#recs')).includes('Divya')); A(await a.isHidden('#recs')); if (out) await a.pdf({ path: out + '/records.pdf', preferCSSPageSize: true });
    for (const w of [320, 390, 1280]) { await n.setViewportSize({ width: w, height: 800 }); A(await n.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits ' + w); }
    await nav(n, 'settings'); A.deepEqual(await n.$$eval('#safe button', a => a.filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).map(x => x.id)), []);
    A.deepEqual(errs.filter(e => !/QuotaExceeded|full/.test(e)), []); console.log('ok');
  } catch (e) { console.error(errs); throw e; } finally { await b.close(); srv.close(); fs.rmSync(dir, { recursive: true }); }
})().catch(e => { console.error(e); process.exit(1); });
