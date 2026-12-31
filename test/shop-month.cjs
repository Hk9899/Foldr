// Runs the one-phone Foldr like a shop, for many days, and checks every total against its own sums.
// Needs Playwright: node test/shop-month.cjs [folder for pictures]
const { chromium, devices } = require('playwright'), A = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foldr-')), out = process.argv[2]; execFileSync('node', ['phone/build.js', dir]);
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(dir, q.url == '/' ? 'index.html' : path.basename(q.url.split('?')[0])); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'Content-Type': TYPE[path.extname(f).slice(1)] ?? 'text/plain' }).end(fs.readFileSync(f)); });
const Q = '.item label:nth-of-type(1) input', P = '.item label:nth-of-type(2) input', rs = p => (p / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: p % 100 ? 2 : 0 });
const at = (d, h = 10) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00+05:30`), next = (d, n = 1) => new Date(at(d, 12).getTime() + n * 864e5 + 5.5 * 36e5).toISOString().slice(0, 10);
let b, U; const errs = [], names = [], bad = [];
const test = (name, f) => (!process.env.ONLY || name.includes(process.env.ONLY)) && names.push([name, f]);
async function phone(day, o = {}) {
  const c = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 730 }, timezoneId: 'Asia/Kolkata', ...o }), p = await c.newPage(); p.setDefaultTimeout(5000);
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() == 'error' && !/404/.test(m.text()) && errs.push(m.text()));
  await p.addInitScript(() => { window.got = []; window.Phone = { save: (...x) => { got.push(x); setTimeout(() => phoneSaved('ok')); }, copy: x => got.push(['copy', x]), print: x => got.push(['print', x]) }; });
  await p.clock.install({ time: at(day) }); await p.goto(U); await p.waitForSelector('#bNew:visible'); return p;
}
// the app stays open in the phone overnight and is looked at again
const wake = async (p, day, h) => { await p.clock.setSystemTime(at(day, h)); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(60); };
const has = (p, s, t) => p.waitForFunction(([s, t]) => document.querySelector(s)?.innerText.includes(t), [s, t]).catch(async () => A.fail(`${s} should show "${t}", but shows "${(await p.innerText(s)).slice(0, 200)}"`));
// back to the list of orders, then one tap on the bar
const home = async p => { while (await p.isVisible('#hm')) { await p.click('#hm', { timeout: 500 }).catch(() => {}); await p.waitForTimeout(30); if (await p.isVisible('#sureYes')) await p.click('#sureYes'); } await p.click('nav a[href="#bills"]'); await p.waitForSelector('#bNew:visible'); };
const nav = async (p, h) => { await home(p); await p.click(h == 'settings' ? '#gear' : `nav a[href="#${h}"]`); await p.waitForSelector(`#${h}:visible`); };
const more = (p, s) => p.click('#bill [data-more]').then(() => p.click('#bill ' + s));
const cancel = async p => { await p.click('#bill [data-v]'); await p.click('#sureYes'); await p.waitForSelector('#bill', { state: 'hidden' }); };
const tab = (p, t) => p.click(`#bTabs [data-t=${t}]`);
async function clothes(p, items) {
  for (const [i, x] of items.entries()) {
    const twin = items.slice(0, i).findIndex(y => y.g == x.g && y.v == x.v);
    if (twin < 0) { await p.click('[data-step="0"]'); await p.click(`#bKind+.pick [data-k="${x.v}"]`); await p.click(`.pc[data-g="${x.g}"]`); } else { await p.click('[data-step="1"]'); await p.locator('.item').nth(twin).locator('[data-same]').click(); }
    await p.click('[data-step="1"]'); await p.locator(Q).nth(i).fill(x.q); await p.locator(P).nth(i).fill(x.p);
  }
}
async function order(p, { who, tel = '', items, pay = '' }) {
  await home(p); await p.click('#bNew'); await clothes(p, items); await p.click('#bSave');
  await p.fill('#bTel', tel); await p.fill('#bWho', who); if (pay) await p.click(`#bPay+.pick [data-k=${pay}]`);
  await p.click('#bSave'); await p.waitForSelector('#bForm', { state: 'hidden' }); await has(p, '#bill', who);
  return +(await p.innerText('#hT')).match(/^Order (\d+)$/)[1];
}
async function open(p, no, t) { await nav(p, 'bills'); await tab(p, t); await p.click(`[data-o="${no}"]`); await has(p, '#hT', `Order ${no}`); }
async function spend(p, { cat, who, amt, from, note = '' }) {
  await nav(p, 'spending'); await p.click('#sGo'); await p.click(`#form [data-k="${cat}"]`); if (who) await p.fill('#fWho', who); await p.fill('#fAmt', amt); await p.click(`#form [data-k=${from}]`); await p.fill('#fNote', note); await p.click('#fSave'); await p.waitForSelector('#form', { state: 'hidden' });
}

test('twelve days in the shop, over a week and a month end', async () => {
  let seed = 7; const rnd = n => (seed = seed * 48271 % 2147483647) % n, sel = a => a[rnd(a.length)];
  let day = '2026-12-26'; const p = await phone(day), orders = [], sp = [], box = {}; let night = 50000, first = true;
  for (let i = 0; i < 12; i++, day = next(day)) {
    if (i) await wake(p, day);
    for (let n = 1 + rnd(3); n--;) {
      const items = Array.from({ length: 1 + rnd(3) }, () => { const kg = rnd(4) == 0; return { g: kg ? 'Clothes by kg' : sel(['Shirt', 'Pant', 'Saree', 'Other']), v: sel(['Iron', 'Wash and iron', 'Wash']), q: kg ? sel(['2.5', '0.75', '3']) : String(1 + rnd(12)), p: sel(['12', '20.50', '80', '7.05']) }; });
      const pay = sel(['', '', 'Cash', 'UPI']), sumOf = items.reduce((t, x) => t + Math.round(+x.q * Math.round(+x.p * 100)), 0), who = sel(['Meena', 'Arjun', 'Divya']);
      const no = await order(p, { who, items, pay }); await has(p, '#bill tfoot', rs(sumOf)); orders.push({ no, day, sum: sumOf, pay, paidOn: pay ? day : null, st: 'received', who });
    }
    for (const o of orders.filter(o => !o.void && o.st != 'collected')) {
      const a = rnd(5); if (a == 0) continue;
      if (a == 1) { await open(p, o.no, o.st); await p.click('#bill [data-v]'); await has(p, '#sure', o.pay ? rs(o.sum) : 'no money to give back'); await p.click('#sureYes'); await has(p, '#msg', `Order ${o.no} is cancelled`); Object.assign(o, { void: true, voidOn: day }); continue; }
      await open(p, o.no, o.st);
      if (o.st == 'received') { await p.click('#bill [data-s=ready]'); await has(p, '#bill', 'Ready to collect'); o.st = 'ready'; }
      if (a > 2) { const pay = o.pay || sel(['Cash', 'UPI']); await p.click(`#bill [data-s=collected]${o.pay ? '' : `[data-p=${pay}]`}`); await has(p, '#bill', 'Collected on'); if (!o.pay) Object.assign(o, { pay, paidOn: day }); o.st = 'collected'; }
    }
    if (i % 2) { const x = { cat: 'Petrol', amt: 5000 + rnd(9) * 100, from: 'drawer' }; await spend(p, { ...x, amt: String(x.amt / 100) }); sp.push({ ...x, day }); }
    if (i == 5) { await spend(p, { cat: 'Salary', who: 'Asha', amt: '8000', from: 'bank' }); sp.push({ cat: 'Salary', amt: 800000, from: 'bank', day }); }
    const all = (k, f) => orders.filter(o => o.pay == k && f(o)).reduce((t, o) => t + o.sum, 0), paid = k => all(k, o => o.paidOn == day) - all(k, o => o.voidOn == day), spent = sp.filter(x => x.day == day && x.from == 'drawer').reduce((t, x) => t + x.amt, 0);
    await home(p); await has(p, '#bDayT', rs(paid('Cash'))); await has(p, '#bDayT', rs(paid('UPI'))); for (const st of ['received', 'ready']) A.equal(+(await p.innerText(`#bTabs [data-t=${st}] b`)), orders.filter(o => !o.void && o.st == st).length, 'the number on the tab');
    await nav(p, 'daily'); await has(p, '#dTitle', 'Today');
    if (first) { await p.fill('#open', '500'); first = false; } else A.equal(await p.inputValue('#open'), (night / 100).toFixed(2).replace('.00', ''), 'last night is filled in');
    const should = night + paid('Cash') - spent, diff = [0, 0, -500, 1000][rnd(4)]; await has(p, '#dShould', rs(should)); const upi = paid('UPI') - sp.filter(x => x.day == day && x.from == 'bank').reduce((t, x) => t + x.amt, 0); await has(p, '#uLeft', rs(Math.abs(upi))); await has(p, '#uLeftT', upi < 0 ? 'More paid' : 'UPI left');
    await p.fill('#count', String((should + diff) / 100)); await has(p, '#tag .big', diff ? rs(Math.abs(diff)) : 'All correct'); await has(p, '#dSaved', 'Saved.'); box[day] = diff; const was = night; night = should + diff;
    // the same day stands in the report, with every amount of Daily cash
    await nav(p, 'reports'); if (!i) await p.click('#rMonth'); await p.locator('#box .day').last().click(); const line = (await p.locator('#box tr').last().innerText()).replace(/\s+/g, ' '); for (const x of [rs(was), rs(all('Cash', o => o.paidOn == day && o.voidOn != day)), rs(spent), rs(should), rs(night), diff ? rs(Math.abs(diff)) + (diff < 0 ? ' missing' : ' extra') : 'All correct']) A(line.includes(x), `${day}: ${x} is not in the report: ${line}`);
  }
  day = next(day, -1); A(orders.some(o => o.voidOn && o.paidOn && o.voidOn > o.paidOn), 'money was given back on a later day'); const live = orders.filter(o => o.paidOn).flatMap(o => [o, ...(o.void ? [{ ...o, paidOn: o.voidOn, sum: -o.sum }] : [])]);
  const check = async (a, z, title) => {
    const inn = d => d >= a && d <= z, S = k => live.filter(o => inn(o.paidOn) && (!k || o.pay == k)).reduce((t, o) => t + o.sum, 0), T = sp.filter(x => inn(x.day)).reduce((t, x) => t + x.amt, 0);
    await has(p, '#rTitle', title); await has(p, '#figs', rs(S())); await has(p, '#figs', rs(T)); await has(p, '#figs', rs(S() - T)); await has(p, '#sum', rs(S('Cash'))); await has(p, '#sum', rs(S('UPI')));
    await has(p, '#sum', rs(Object.entries(box).filter(([d]) => inn(d)).reduce((t, [, v]) => t + v, 0)));
    await p.click('#rPrint'); const t = await p.textContent('#recs'), rows = await p.locator('#recs table').first().locator('tbody tr').count(); A.equal(rows, orders.filter(o => inn(o.day)).length, 'every order is in the PDF'); if (T) A(t.includes('Petrol'));
  };
  await nav(p, 'reports'); await check('2027-01-01', '2027-01-31', 'January 2027'); await p.click('#rPrev'); await check('2026-12-01', '2026-12-31', 'December 2026');
  await p.click('#rNext'); await p.click('#rWeek'); await p.click('#rPrev'); if ((await p.innerText('#rTitle')).includes('21 Dec')) await p.click('#rNext'); await check('2026-12-28', '2027-01-03', '28 Dec to 3 Jan');
  // the Excel file has the same total; the backup holds everything and brings it back to a new phone
  await p.click('#rCsv'); await nav(p, 'settings').then(() => p.click('#safeSave')); await has(p, '#safeSaid', 'Backup saved'); const got = await p.evaluate(() => window.got), csv = got.find(x => /csv$/.test(x[0]))[2], bak = got.find(x => /backup/.test(x[0]));
  A(csv.includes('"Total","' + (live.filter(o => o.pay == 'Cash' && o.paidOn >= '2026-12-28' && o.paidOn <= '2027-01-03').reduce((t, o) => t + o.sum, 0) / 100).toFixed(2) + '"'));
  const n = await phone(day); await n.setInputFiles('#safeFile', { name: bak[0], mimeType: bak[1], buffer: Buffer.from(bak[2]) }); await has(n, '#safeText', orders.length + ' orders'); await Promise.all([n.waitForEvent('load'), nav(n, 'settings').then(() => n.click('#safeYes'))]); await n.waitForSelector('nav:visible');
  await nav(n, 'reports'); await nav(p, 'reports'); await p.click('#rMonth'); for (const s of ['#figs', '#sum', '#cust', '#rows', '#box']) A.equal(await n.textContent(s), await p.textContent(s), 'the same after bringing back ' + s);
});
test('the app is left open over midnight', async () => {
  const p = await phone('2026-12-31'); await nav(p, 'daily'); await nav(p, 'bills'); await wake(p, '2027-01-01', 8);
  await p.click('#bNew'); A.equal(await p.inputValue('#bDue'), '2027-01-03', 'ready day counts from the new day');
  await nav(p, 'daily'); await has(p, '#dTitle', 'Today\nFriday 1 January'); await nav(p, 'spending'); await has(p, '#sTitle', 'January 2027'); await p.click('#sGo'); A.equal(await p.inputValue('#fDate'), '2027-01-01'); 
  await nav(p, 'reports'); await has(p, '#rTitle', 'January 2027');
  // something half typed stays
  await home(p); await p.click('#bNew'); await clothes(p, [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }]); await p.click('#bSave'); await p.fill('#bWho', 'Half'); await p.fill('#bDue', '2027-01-09'); await wake(p, '2027-01-02', 8); A.equal(await p.inputValue('#bWho'), 'Half'); A.equal(await p.inputValue('#bDue'), '2027-01-09');
});
test('mistakes are put right: back a step, cancel, edit, delete, undo', async () => {
  const p = await phone('2026-12-27'), no = await order(p, { who: 'Meena', items: [{ g: 'Shirt', v: 'Iron', q: '10', p: '10' }] });
  await p.click('#bill [data-s=ready]'); await p.click('#bill [data-p=Cash]'); await has(p, '#bDayT', rs(10000)); await more(p, '[data-s=back]'); await has(p, '#bDayT', '₹0'); await has(p, '#bill', 'Not paid yet');
  await p.click('#bill [data-p=UPI]'); await has(p, '#bill', 'Paid by UPI'); await more(p, '[data-v]'); await has(p, '#sure', 'paid ₹100 by UPI. Give this money back'); if (out) await p.screenshot({ path: out + '/cancel-question.png' });
  await p.click('#sureNo'); await has(p, '#bill', 'Paid by UPI'); await p.click('#bill [data-v]'); A.equal(await p.evaluate(() => goBack()), true); A(await p.isHidden('#sure')); await has(p, '#bill', 'Paid by UPI'); await cancel(p); await has(p, '#bDayT', 'UPI ₹0'); await has(p, '#bList', 'Nothing is waiting'); await tab(p, 'collected'); await has(p, '#bList', 'Nothing was collected');
  // Give back: an order can be cancelled from the list, before and after the customer was told; it is still found, and cannot come back
  const two = await order(p, { who: 'Ravi', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '30' }] }); await p.click('#bill [data-s=ready]'); await home(p); await tab(p, 'ready'); await has(p, '#bList', 'Tell on WhatsApp'); await p.waitForTimeout(400); if (out) await p.screenshot({ path: out + '/give-back.png' });
  await p.click(`#bList [data-v][data-n="${two}"]`); await has(p, '#sure', 'Ravi has not paid'); await p.click('#sureYes'); await has(p, '#bList', 'Nothing is waiting'); await has(p, '#msg', 'is cancelled'); await p.clock.runFor(3500); await p.waitForSelector('#msg', { state: 'hidden' });
  await p.click('#bTabs [data-t=received]'); await p.fill('#bFind', 'Ravi'); await has(p, '#bFound', 'No order found'); await nav(p, 'reports'); await has(p, '#offN', '(2)'); await p.click('#rOff [data-fold]'); await has(p, '#off', 'Ravi'); const off = await p.locator('#off').textContent(); A(off.includes('Was not paid') && off.includes('₹100, UPI')); if (out) { await p.locator('#rOff').scrollIntoViewIfNeeded(); await p.locator('#off .day').first().click(); await p.waitForTimeout(300); await p.screenshot({ path: out + '/cancelled.png' }); }
  await spend(p, { cat: 'Rent', amt: '900', from: 'bank' }); await p.click('[data-e]'); A.equal(await p.inputValue('#fFrom'), 'bank'); await p.click('#form [data-k=drawer]'); await p.click('#fSave'); await nav(p, 'daily'); await has(p, '#dSpent', '₹900');
  await nav(p, 'spending'); await p.click('[data-e]'); await p.click('#fDel'); await p.waitForSelector('#undoB:visible'); await nav(p, 'daily'); await has(p, '#dOut', '₹0'); await nav(p, 'spending'); await p.click('#undoB'); await has(p, '#sTitle', '₹900');
  // Android's back button
  await nav(p, 'daily'); await p.click('#dAdd'); await p.waitForSelector('#form:visible'); A.equal(await p.evaluate(() => goBack()), true); await p.waitForSelector('#daily:visible'); A.equal(await p.evaluate(() => goBack()), true); await p.waitForSelector('#bNew:visible'); await tab(p, 'ready'); A.equal(await p.evaluate(() => goBack()), true); A.equal(await p.getAttribute('#bTabs [data-t=received]', 'aria-pressed'), 'true'); A.equal(await p.evaluate(() => goBack()), false, 'the first list closes the app'); await p.click('#bNew'); await p.click('.pc[data-g=Pant]'); A.equal(await p.evaluate(() => goBack()), true); await p.waitForSelector('#bNew:visible'); await p.click('#bNew'); A.equal(await p.innerText('.on em'), '1', 'what was tapped is still there'); await nav(p, 'spending'); await p.waitForSelector('#sGo:visible');
  // daily cash can be switched off and on, and nothing is lost
  await nav(p, 'settings'); await p.click('#dTog'); await p.waitForSelector('#nDaily', { state: 'hidden' }); await nav(p, 'settings'); await p.click('#dTog'); await nav(p, 'daily'); await has(p, '#dSpent', '₹900'); A(no);
});
test('an order is changed, and found again', async () => {
  const p = await phone('2026-12-27'), pic = async n => out && p.screenshot({ path: `${out}/${n}.png` });
  const no = await order(p, { who: 'Meena', tel: '9876543210', items: [{ g: 'Chudi', v: 'Wash and iron', q: '2', p: '10' }, { g: 'Clothes by kg', v: 'Wash', q: '2.5', p: '80' }] }); await has(p, '#bill', 'Chudi'); await order(p, { who: 'Arjun', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }], pay: 'Cash' }); A.equal(await p.locator('#bill [data-ed]').count(), 0, 'a paid order is not changed');
  // a new order that is half typed is not lost
  await home(p); await p.click('#bNew'); await clothes(p, [{ g: 'Shirt', v: 'Iron', q: '7', p: '10' }, { g: 'Shirt', v: 'Iron', q: '1', p: '25' }]); await p.click('#bSave'); await p.fill('#bWho', 'Half'); await p.click('[data-step="0"]'); A.equal(await p.innerText('.on em'), '8', 'both prices are counted');
  await open(p, no, 'received'); await p.click('#bill [data-ed]'); await has(p, '#hT', 'Change order ' + no); A.equal(await p.innerText('#bPics .on em'), '2'); await p.click('#bSave'); await pic('edit-order');
  A.deepEqual([await p.inputValue('#bWho'), await p.inputValue('#bTel'), await p.locator(Q).nth(0).inputValue(), await p.locator(Q).nth(1).inputValue(), await p.locator(P).nth(1).inputValue(), await p.isVisible('#bPay+.pick')], ['Meena', '9876543210', '2', '2.5', '80', false]);
  A.deepEqual(await p.locator('.item h3').allInnerTexts(), ['Chudi, wash and iron', 'Clothes by kg, wash']);
  await p.locator(P).nth(0).fill('0'); await p.click('#bSave'); await has(p, '#bErr', 'Please fix the box'); await p.locator(P).nth(0).fill('15'); await p.click('#bSave'); await has(p, '#bSave', 'Save changes, ₹230'); await p.click('#bSave'); await has(p, '#bill tfoot', '₹230'); await has(p, '#hT', `Order ${no}`);
  await p.click('#bill [data-ed]'); await p.click('[data-step="2"]'); await p.fill('#bWho', 'Wrong'); for (let i = 0; i < 3; i++) A.equal(await p.evaluate(() => goBack()), true); await has(p, '#bill', 'Meena');
  await home(p); await p.click('#bNew'); await has(p, '#hT', 'New order'); await p.click('[data-step="2"]'); A.deepEqual([await p.inputValue('#bWho'), await p.locator(Q).first().inputValue(), await p.locator('.item').count(), await p.isVisible('#bPay+.pick')], ['Half', '7', 2, true]);
  // a known phone number fills in the name, but not over a typed one
  await p.fill('#bTel', '9876543210'); A.equal(await p.inputValue('#bWho'), 'Half'); await p.fill('#bTel', ''); await p.fill('#bWho', ''); await p.fill('#bTel', '9876543210'); A.equal(await p.inputValue('#bWho'), 'Meena'); await p.fill('#bTel', '9876543211'); A.equal(await p.inputValue('#bWho'), '');
  // paid when collected, then found many days later. The money is the changed total
  await open(p, no, 'received'); await p.click('#bill [data-s=ready]'); await p.click('#bill [data-p=UPI]'); await has(p, '#bDayT', 'UPI ₹230'); await nav(p, 'daily'); await has(p, '#dCash', '₹10');
  await wake(p, '2027-02-20'); await nav(p, 'bills'); for (const q of ['meen', '98765 43210', String(no)]) { await p.fill('#bFind', q); await has(p, '#bFound', '1 order found'); await has(p, '#bList', 'Collected 27 Dec 2026'); } A(await p.isHidden('#bTabs')); await pic('find-order');
  await p.click(`[data-o="${no}"]`); await has(p, '#bill', 'Paid by UPI'); await p.click('#hm'); await p.fill('#bFind', 'nobody'); await has(p, '#bFound', 'No order found'); A.equal(await p.evaluate(() => goBack()), true); A(await p.isVisible('#bTabs')); await p.fill('#bFind', 'a'); await p.click('#bAll'); A.equal(await p.inputValue('#bFind'), '');
});
test('the list is the day\'s work, and a report line opens', async () => {
  const p = await phone('2026-12-27'), one = [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }], a = await order(p, { who: 'Meena', items: one }), day = async n => { await p.click(`#bDays button:nth-child(${n})`); };
  await home(p); await p.click('#bNew'); await clothes(p, [{ g: 'Shirt', v: 'Iron', q: '2', p: '10' }]); await p.click('#bSave'); await p.fill('#bWho', 'Arjun'); await day(1); A.equal(await p.inputValue('#bDue'), '2026-12-27'); await day(2); A.equal(await p.inputValue('#bDue'), '2026-12-28'); await p.fill('#bDue', '2026-12-30'); A.equal(await p.locator('#bDays [aria-pressed=true]').innerText(), 'Wed\n30 Dec'); await day(1); await p.click('#bSave'); await has(p, '#bill', 'Arjun');
  const heads = () => p.locator('#bList h2').allInnerTexts(); A.deepEqual(await heads(), ['For today', 'For Tue 29 Dec']); await wake(p, '2026-12-28'); A.deepEqual(await heads(), ['Late', 'For tomorrow']);
  // Android's back button closes the open order, and Ready in the list is for its own order
  A.equal(await p.evaluate(() => goBack()), true); await p.waitForSelector('#bill', { state: 'hidden' });
  await p.click(`#bList .rdy[data-n="${a + 1}"]`); await has(p, '#msg', `Order ${a + 1}, Arjun, is ready`); A(await p.isVisible('#bList')); A.equal(await p.locator('#bList .ticket').count(), 1);
  // Undo, then a double tap: the next order moves up under the finger and must not be marked too
  await p.click('#msg button'); await p.waitForFunction(() => document.querySelectorAll('#bList .ticket').length == 2); await p.clock.runFor(1000); await p.locator(`#bList .rdy[data-n="${a + 1}"]`).dblclick(); await has(p, '#msg', 'is ready'); await p.waitForTimeout(200); A.equal(await p.locator('#bList .ticket').count(), 1); await tab(p, 'ready'); A.deepEqual(await heads(), ['Tell these customers']); await p.click(`[data-o="${a + 1}"]`); await p.click('#bill [data-p=UPI]'); await has(p, '#bDayT', 'UPI ₹20'); await p.click('#hm'); await p.waitForSelector('#bill', { state: 'hidden' });
  await nav(p, 'reports'); await has(p, '#rSays', 'Mon 28 Dec, ₹20'); await p.click('#cols [data-d="2026-12-27"]'); await has(p, '#rSays', 'Sun 27 Dec, ₹0'); A(await p.isHidden('#cust')); await p.locator('[data-fold]').nth(1).click(); await p.click('#cust .day'); A(await p.locator('#cust td').nth(3).isVisible());
  await wake(p, '2026-12-28', 12); A(await p.locator('#cust td').nth(3).isVisible(), 'an open line stays open'); await p.emulateMedia({ media: 'print' }); await p.setViewportSize({ width: 718, height: 1000 }); A(await p.locator('#rows').isVisible() && await p.locator('#cust .day').isVisible(), 'closed parts are in the PDF');
});
test('five orders are ready with five taps', async () => {
  const p = await phone('2026-12-27'); for (let i = 0; i < 5; i++) await order(p, { who: 'Meena', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }] });
  await nav(p, 'bills'); if (out) await p.screenshot({ path: out + '/list.png' });
  for (let i = 5; i--;) { await p.locator('#bList .rdy').first().click(); await p.waitForFunction(n => document.querySelectorAll('#bList .ticket').length == n, i); if (out && i == 3) await p.screenshot({ path: out + '/ready.png' }); await p.clock.runFor(1000); }
  await tab(p, 'ready'); A.equal(await p.locator('#bList .ticket').count(), 5);
});
test('a half-typed order comes back after the phone closes the app', async () => {
  const p = await phone('2026-12-27'), small = () => p.innerText('#bNew'), again = async () => { await p.reload(); await p.waitForFunction(() => !document.querySelector('header').hidden); await home(p); };
  A.equal(await small(), 'New order'); await p.click('#bNew'); await p.click('#bStop'); A(await p.isHidden('#msg'), 'nothing typed, nothing to undo'); await p.click('#bNew'); await clothes(p, [{ g: 'Shirt', v: 'Wash', q: '3', p: '10' }, { g: 'Clothes by kg', v: 'Iron', q: '2.5', p: '40' }]); await p.click('#bSave'); await p.fill('#bTel', '98765'); await p.fill('#bWho', 'Meena'); await p.click('#bPay+.pick [data-k=UPI]');
  await p.clock.setSystemTime(at('2026-12-31')); await again(); A.equal(await small(), 'Finish the new order'); if (out) await p.screenshot({ path: out + '/home.png' });
  await p.click('#bNew'); await has(p, '#bSum', '3 shirts wash, 2.5 kg iron'); const kept = await p.evaluate(() => localStorage.getItem('foldr-half')); if (out) await p.screenshot({ path: out + '/half.png' });
  await p.click('[data-step="2"]'); await p.click('#bStop'); await p.waitForSelector('#bForm', { state: 'hidden' }); A.equal(await small(), 'New order'); await p.click('#msg button'); await has(p, '#bSum', '3 shirts');
  await p.click('#bStop'); await p.clock.runFor(3500); A(await p.isHidden('#msg'), 'Undo goes away by itself'); await p.click('#bNew'); A.equal(await p.innerText('#bSum'), ''); await p.evaluate(x => localStorage.setItem('foldr-half', x), kept); await again(); await p.click('#bNew');
  await p.click('#bSave'); await p.click('#bSave'); A.deepEqual([await p.inputValue('#bWho'), await p.inputValue('#bTel'), await p.inputValue('#bPay'), await p.inputValue('#bDue')], ['Meena', '98765', 'UPI', '2027-01-02']); await p.fill('#bTel', '');
  // the app closes after the order was saved, but before the boxes were emptied
  const half = await p.evaluate(() => localStorage.getItem('foldr-half')); await p.click('#bSave'); await has(p, '#bill', 'Meena'); A.equal(await p.evaluate(() => localStorage.getItem('foldr-half')), null);
  for (const x of [half, '{', '{}']) { await p.evaluate(x => localStorage.setItem('foldr-half', x), x); await again(); A.equal(await small(), 'New order'); }
  A(errs.splice(0).length, 'the damaged one was reported');
});
test('cash of a day that nobody counted is in the box the next morning', async () => {
  const p = await phone('2026-12-27'); await nav(p, 'daily'); await p.fill('#count', '1000'); await has(p, '#dSaved', 'Saved.');
  await wake(p, '2026-12-28'); await order(p, { who: 'Meena', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '500' }], pay: 'Cash' });
  await wake(p, '2026-12-29'); await nav(p, 'daily'); A.equal(await p.inputValue('#open'), '1500'); await has(p, '#dHint', 'the cash since then'); await p.fill('#count', '1500'); await has(p, '#dRes', 'All correct'); if (out) await p.screenshot({ path: out + '/cash.png' });
});
test('the bar opens every screen, and Back goes one step', async () => {
  const p = await phone('2026-12-27'); for (const h of ['bills', 'daily', 'spending', 'reports', 'settings']) { await nav(p, h); if (h != 'settings') A.equal(await p.getAttribute('nav [aria-current]', 'href'), '#' + h); A.equal(await p.evaluate(() => goBack()), h != 'bills'); await p.waitForSelector('#bNew:visible'); }
  // pages of a new order open only when the page before is right, and each tap is one piece
  await p.click('#bNew'); await p.click('#bSave'); await has(p, '#bErr', 'Tap the clothes first'); for (let i = 0; i < 3; i++) await p.click('.pc[data-g=Shirt]'); await p.click('.on .less1'); A.equal(await p.innerText('.on em'), '2'); await p.click('[data-step="2"]'); await has(p, '#bErr', 'fix the box'); A(await p.isHidden('#bWho')); await p.click('[data-r]'); await p.waitForSelector('#bPics:visible'); await p.click('#hm'); await p.waitForSelector('#bNew:visible'); A(await p.isVisible('nav'));
  // leaving an entry that was opened does not leave it in the form for the next one
  await spend(p, { cat: 'Tea', amt: '20', from: 'drawer' }); await p.click('[data-e]'); A.equal(await p.evaluate(() => goBack()), true); await p.click('#sGo'); await has(p, '#hT', 'Add spending'); A.equal(await p.inputValue('#fAmt'), ''); A(await p.isHidden('#fDel'));
  // Back never throws typing away without asking, and asks nothing when nothing was typed
  await p.fill('#fAmt', '75'); A.equal(await p.evaluate(() => goBack()), true); await has(p, '#sure', 'Leave without saving?'); await p.click('#sureNo'); A.equal(await p.inputValue('#fAmt'), '75'); await p.click('#hm'); await p.click('#sureYes'); await p.waitForSelector('#sGo:visible'); await p.click('#sGo'); A.equal(await p.inputValue('#fAmt'), ''); await p.click('#hm'); await p.waitForSelector('#sGo:visible');
  const saved = await order(p, { who: 'Kavya', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }] }); await p.click('#bill [data-ed]'); await p.click('#hm'); await p.waitForSelector('#bill:visible'); A(await p.isHidden('#sure')); await p.click('#bill [data-ed]'); await p.click('.pc[data-g=Pant]'); await p.click('#hm'); await has(p, '#sure', 'Leave without saving?'); A.equal(await p.evaluate(() => goBack()), true); await has(p, '#hT', 'Change order'); await p.click('#hm'); await p.click('#sureYes'); await has(p, '#bill', 'Kavya'); A(!(await p.innerText('#bill')).includes('Pant')); await p.click('#bill [data-v]'); await has(p, '#sure', `Cancel order ${saved}?`); await p.click('#sureYes'); await p.waitForSelector('#bill', { state: 'hidden' });
  // a long list comes back to the same place after an order is closed
  for (let i = 0; i < 9; i++) await order(p, { who: 'Meena', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }] });
  await nav(p, 'bills'); await p.evaluate(() => scrollTo(0, 400)); const y = await p.evaluate(() => scrollY); A(y > 100); await p.locator('[data-o="8"]').click(); await has(p, '#hT', 'Order 8'); A.equal(await p.evaluate(() => scrollY), 0); await p.click('#hm'); const z = await p.evaluate(() => scrollY); A(z > 100, 'back at the same place: ' + z);
});
test('tea, electricity and water, and an old entry with both', async () => {
  const p = await phone('2026-12-27'); await spend(p, { cat: 'Tea', amt: '20', from: 'drawer' }); await spend(p, { cat: 'Electricity', amt: '500', from: 'bank' }); await spend(p, { cat: 'Water', amt: '100', from: 'bank' }); if (out) { await p.click('#sGo'); await p.screenshot({ path: out + '/spending.png' }) }
  await nav(p, 'daily'); await has(p, '#dSpent', 'Tea'); A(!(await p.innerText('#dSpent')).includes('Water'), 'paid from the bank'); await has(p, '#uSpent', 'Water'); await has(p, '#uOut', '₹600'); await has(p, '#uLeftT', 'More paid than came in');
  // a salary paid by UPI on a day with only UPI leaves the cash box as it was
  await order(p, { who: 'Ravi', pay: 'UPI', items: [{ g: 'Shirt', v: 'Iron', q: '100', p: '10' }] }); await nav(p, 'daily'); const boxWas = await p.innerText('#dShould'); await p.click('#uAdd'); await p.fill('#fWho', 'Asha'); await p.fill('#fAmt', '300'); A.equal(await p.inputValue('#fFrom'), 'bank'); await p.click('#fSave'); await p.waitForSelector('#daily:visible'); await has(p, '#uSpent', 'Salary, Asha'); await has(p, '#uIn', '₹1,000'); await has(p, '#uLeft', '₹100'); await has(p, '#uLeftT', 'UPI left'); A.equal(await p.innerText('#dShould'), boxWas); if (out) await p.screenshot({ path: out + '/cash-upi.png', fullPage: true });
  const old = { app: 'foldr', saved: '2026-12-26', daily: true, bills: [], days: {}, spend: [{ id: '00000000-0000-4000-8000-000000000001', date: '2026-12-20', cat: 'Electricity and water', who: '', amt: 90000, from: 'bank', note: '' }] };
  await p.setInputFiles('#safeFile', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify(old)) }); await Promise.all([p.waitForEvent('load'), nav(p, 'settings').then(() => p.click('#safeYes'))]); await nav(p, 'spending'); await has(p, '#list', 'Electricity and water');
  await p.click('[data-e]'); await p.click('#fSave'); await has(p, '#form', 'Choose what it was for'); await p.click('#form [data-k=Water]'); await p.click('#fSave'); await has(p, '#sTitle', '₹900'); await has(p, '#list', 'Water');
});
test('a backup is saved by itself', async () => {
  const p = await phone('2026-12-27'); A(await p.isHidden('#auto'), 'an app without folders does not offer it');
  const c = await b.newContext({ ...devices['Pixel 7'], timezoneId: 'Asia/Kolkata' }), a = await c.newPage(); a.setDefaultTimeout(5000); a.on('pageerror', e => errs.push(e.message));
  await a.addInitScript(() => { window.files = []; window.works = 'ok'; const on = () => localStorage.folder == 1; window.Phone = { hasFolder: on, pickFolder: () => { localStorage.folder = 1; setTimeout(() => phoneFolder('ok')); }, autoSave: (d, t) => { if (works == 'ok') files.push([d, t]); setTimeout(() => phoneAuto(works)); }, save() {}, copy() {}, print() {} }; });
  const leave = () => a.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }), files = () => a.evaluate(() => files.map(x => JSON.parse(x[1]).bills.length));
  await a.goto(U); await a.waitForSelector('#bNew:visible'); await has(a, '#autoPick', 'Turn on'); await nav(a, 'settings'); await a.click('#autoPick'); await has(a, '#autoText', 'On.'); A.deepEqual(await files(), [], 'an empty app saves nothing');
  await order(a, { who: 'Meena', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }] }); await leave(); await has(a, '#autoText', 'Last saved: today'); A.deepEqual(await files(), [1]); await leave(); await a.waitForTimeout(700); A.deepEqual(await files(), [1], 'nothing new, nothing saved');
  if (out) { await nav(a, 'settings'); await a.locator('#auto').scrollIntoViewIfNeeded(); await a.screenshot({ path: out + '/auto-backup.png' }); }
  await order(a, { who: 'Arjun', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }] }); await a.evaluate(() => window.works = 'bad'); await leave(); await has(a, '#msg', 'automatic backup did not work'); await has(a, '#autoText', 'Choose the folder again'); await a.evaluate(() => window.works = 'ok'); await a.click('#msg button'); await nav(a, 'settings'); await a.click('#autoPick'); await a.waitForFunction(() => files.length == 2); A.deepEqual(await files(), [1, 2]);
});
test('wrong and strange typing', async () => {
  const p = await phone('2026-12-27'), who = '<img src=x onerror=alert(1)> முருகன் "O\'Neil"';
  await p.click('#bNew'); await p.click('.pc[data-g=Shirt]'); await p.click('#bSave'); for (const [q, x] of [['0', '10'], ['-2', '10'], ['1.5', '10'], ['2', '0'], ['2', '1e3'], ['2', '10.123']]) { await p.fill(Q, q); await p.fill(P, x); await p.click('#bSave'); await has(p, '#bErr', 'Please fix'); }
  await p.fill(Q, '2'); await p.fill(P, '10,50'); await p.click('#bSave'); await p.fill('#bWho', '123'); await p.fill('#bTel', '98765'); await p.click('#bSave'); await has(p, '#bErr', '2 boxes');
  await p.fill('#bDue', '2026-12-20'); await p.click('#bSave'); await has(p, '#bForm', 'in the past'); await p.fill('#bDue', '2026-12-29'); await p.fill('#bWho', who); await p.fill('#bTel', '9876543210'); await p.dblclick('#bSave'); await has(p, '#bill', who); await has(p, '#bTabs', 'To do 1'); A.equal(await p.locator('#bList [data-o]').count(), 1, 'two quick taps save one order');
  await p.click('#bill [data-s=ready]'); const u = new URL(await p.getAttribute('#bill a[data-m]', 'href')); A.equal(u.pathname, '/919876543210'); A(u.searchParams.get('text').includes(who) && u.searchParams.get('text').includes('₹21'));
  await spend(p, { cat: 'Other', who: '<b>x</b>', amt: '5', from: 'drawer', note: '<i>n</i>' }); await has(p, '#list', '<b>x</b>'); await nav(p, 'daily'); await has(p, '#dSpent', '<i>n</i>'); A.equal(await p.locator('img').count(), 0);
  await p.fill('#open', '12a'); await has(p, '#dErr', 'Use only numbers'); await p.fill('#open', '1200'); await has(p, '#dSaved', 'Saved.');
});
test('small phones, big text, and long names fit', async () => {
  for (const [w, zoom] of [[320, 1], [360, 1.3], [412, 1]]) {
    const p = await phone('2026-12-27', { viewport: { width: w, height: 640 } }); if (zoom > 1) await p.addStyleTag({ content: `html{font-size:${zoom * 100}%}body{font-size:${17 * zoom}px}` });
    const fits = async h => { await p.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})))); if (out) await p.screenshot({ path: `${out}/fit-${w}-${h}.png` }); const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('main *')].filter(e => e.offsetParent && !e.closest('.scroll,.src') && !e.matches('.src') && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.tagName + '#' + e.id + '.' + e.className).slice(0, 4)]); A(o[0] <= 0 && !o[1].length, `${w} wide, text ${zoom}, ${h}: ${JSON.stringify(o)}`); };
    const names = async s => A.deepEqual(await p.$$eval(s, l => l.filter(e => e.offsetParent && e.scrollWidth > e.clientWidth).map(e => e.textContent)), [], `${w} wide: a name or button runs over: ` + await p.$$eval(s, l => l.filter(e => e.offsetParent && e.scrollWidth > e.clientWidth).map(e => e.id + e.className + e.scrollWidth + ">" + e.clientWidth).join()));
    await order(p, { who: 'Venkatasubramaniansrinivasaraghavan Krishnamoorthy', tel: '9876543210', items: [{ g: 'Clothes by kg', v: 'Wash and iron', q: '125.5', p: '9999.99' }] }); await fits('bill'); await home(p); await p.click('#bNew'); for (const g of ['Shirt', 'Clothes by kg']) await p.click(`.pc[data-g="${g}"]`); await fits('new-1'); await p.click('#bSave'); await p.locator(Q).first().fill('9999'); await p.locator(P).first().fill('9999.99'); await p.locator('[data-r]').last().click(); await fits('new-2'); await p.click('#bSave'); await fits('new-3'); await spend(p, { cat: 'Electricity', amt: '9999999', from: 'drawer' });
    for (const h of ['bills', 'daily', 'spending', 'reports']) { await nav(p, h); await fits(h); await names('#bList b,#list b,button'); }
    await names('nav a');
  }
});
test('three years of orders stay quick', async () => {
  const bills = [], days = {}; let d = '2024-01-01'; for (let i = 1; i <= 15000; i++) { if (i % 15 == 0) { d = next(d); days[d] = { open: 1000, count: 1000 }; } bills.push({ key: 'k' + i, no: i, date: d, due: d, who: 'Customer ' + i % 300, tel: '', items: [{ s: 'Shirt, iron', q: 5, p: 1000 }, { s: 'Pant, iron', q: 2, p: 1500 }], st: 'collected', void: false, atPickup: true, pay: i % 2 ? 'Cash' : 'UPI', paidOn: d, done: d }); }
  const p = await phone(next(d), { reducedMotion: 'reduce' }); await p.setInputFiles('#safeFile', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify({ app: 'foldr', saved: d, daily: true, bills, spend: [], days })) }); await has(p, '#safeText', '15000 orders'); await Promise.all([p.waitForEvent('load'), nav(p, 'settings').then(() => p.click('#safeYes'))]); await p.waitForSelector('nav:visible');
  const t0 = Date.now(); await order(p, { who: 'Fast', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }] }); const t = Date.now() - t0; t0; const t1 = Date.now(); await nav(p, 'reports'); await has(p, '#rTitle', '20'); console.log(`    one order ${t} ms, reports ${Date.now() - t1} ms, ${(bills.length)} orders`); A(t < 3000, 'saving is slow: ' + t);
});

(async () => {
  await new Promise(r => srv.listen(0, r)); U = `http://localhost:${srv.address().port}/`; b = await chromium.launch(); if (out) fs.mkdirSync(out, { recursive: true });
  const run = async ([name, f]) => { const t = Date.now(); try { await f(); console.log(`ok     ${name} (${Date.now() - t} ms)`); } catch (e) { bad.push(name); console.log(`NOT OK ${name}\n    ${e.stack.split('\n').filter(l => !/node_modules|node:/.test(l)).slice(0, 30).join('\n    ')}`); } };
  // this one measures speed, so it runs alone: beside the others it measured how busy the computer was
  const speed = names.filter(([n]) => n.endsWith('stay quick'));
  await Promise.all(names.filter(n => !speed.includes(n)).map(run)); for (const n of speed) await run(n);
  if (errs.length) { bad.push('errors'); console.log('page errors:', [...new Set(errs)]); }
  console.log(`${names.length - bad.length} of ${names.length} passed`); await b.close(); srv.close(); fs.rmSync(dir, { recursive: true }); process.exit(bad.length ? 1 : 0);
})();
