// Runs the one-phone Foldr like a shop, for many days, and checks every total against its own sums.
// Needs Playwright: node test/shop-month.cjs [folder for pictures]
const { chromium, devices } = require('playwright'), A = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foldr-')), out = process.argv[2]; execFileSync('node', ['phone/build.js', dir]);
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(dir, q.url == '/' ? 'index.html' : path.basename(q.url.split('?')[0])); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'Content-Type': TYPE[path.extname(f).slice(1)] ?? 'text/plain' }).end(fs.readFileSync(f)); });
const Q = '.item label:nth-of-type(3) input', P = '.item label:nth-of-type(4) input', rs = p => (p / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
const at = (d, h = 10) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00+05:30`), next = (d, n = 1) => new Date(at(d, 12).getTime() + n * 864e5 + 5.5 * 36e5).toISOString().slice(0, 10);
let b, U; const errs = [], names = [], bad = [];
const test = (name, f) => names.push([name, f]);
async function phone(day, o = {}) {
  const c = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 730 }, timezoneId: 'Asia/Kolkata', ...o }), p = await c.newPage(); p.setDefaultTimeout(5000);
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() == 'error' && !/404/.test(m.text()) && errs.push(m.text()));
  await p.addInitScript(() => { window.got = []; window.Phone = { save: (...x) => { got.push(x); setTimeout(() => phoneSaved('ok')); }, copy: x => got.push(['copy', x]), print: x => got.push(['print', x]) }; });
  await p.clock.install({ time: at(day) }); await p.goto(U); await p.waitForSelector('#bGo:visible'); return p;
}
// the app stays open in the phone overnight and is looked at again
const wake = async (p, day, h) => { await p.clock.setSystemTime(at(day, h)); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(60); };
const has = (p, s, t) => p.waitForFunction(([s, t]) => document.querySelector(s)?.innerText.includes(t), [s, t]).catch(async () => A.fail(`${s} should show "${t}", but shows "${(await p.innerText(s)).slice(0, 200)}"`));
const nav = async (p, h) => { await p.click(`nav a[href="#${h}"]`); await p.waitForSelector(`#${h}:visible`); };
const tab = (p, t) => p.click(`#bTabs [data-t=${t}]`);
async function order(p, { who, tel = '', items, pay = '' }) {
  await nav(p, 'bills'); await p.click('#bGo'); await p.fill('#bWho', who); await p.fill('#bTel', tel);
  for (const [i, x] of items.entries()) {
    if (i) await p.click('#bAdd'); const el = p.locator('.item').nth(i);
    await el.locator(`[data-k="${x.g}"]`).first().click(); await el.locator(`[data-k="${x.v}"]`).click(); await el.locator('label:nth-of-type(3) input').fill(x.q); await el.locator('label:nth-of-type(4) input').fill(x.p);
  }
  if (pay) await p.click(`#bForm .pick [data-k=${pay}]`);
  await p.click('#bSave'); await p.waitForSelector('#bForm', { state: 'hidden' }); await has(p, '#bill', who);
  return +(await p.innerText('#bill')).match(/Order no\. (\d+)/)[1];
}
async function open(p, no, t) { await nav(p, 'bills'); await tab(p, t); await p.click(`[data-o="${no}"]`); await has(p, '#bill', `Order no. ${no}\n`); }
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
      if (a == 1 && !o.pay) { await open(p, o.no, o.st); await p.click('#bill [data-v]'); await has(p, '#bill', 'Cancelled'); o.void = true; continue; }
      await open(p, o.no, o.st);
      if (o.st == 'received') { await p.click('#bill [data-s=ready]'); await has(p, '#bill', 'Ready to collect'); o.st = 'ready'; }
      if (a > 2) { const pay = o.pay || sel(['Cash', 'UPI']); await p.click(`#bill [data-s=collected]${o.pay ? '' : `[data-p=${pay}]`}`); await has(p, '#bill', 'Collected on'); if (!o.pay) Object.assign(o, { pay, paidOn: day }); o.st = 'collected'; }
    }
    if (i % 2) { const x = { cat: 'Petrol', amt: 5000 + rnd(9) * 100, from: 'drawer' }; await spend(p, { ...x, amt: String(x.amt / 100) }); sp.push({ ...x, day }); }
    if (i == 5) { await spend(p, { cat: 'Salary', who: 'Asha', amt: '8000', from: 'bank' }); sp.push({ cat: 'Salary', amt: 800000, from: 'bank', day }); }
    const paid = k => orders.filter(o => !o.void && o.paidOn == day && o.pay == k).reduce((t, o) => t + o.sum, 0), spent = sp.filter(x => x.day == day && x.from == 'drawer').reduce((t, x) => t + x.amt, 0);
    await nav(p, 'bills'); await has(p, '#bFigs', rs(paid('Cash'))); await has(p, '#bFigs', rs(paid('UPI')));
    await nav(p, 'daily'); await has(p, '#dTitle', 'Today, ');
    if (first) { await p.fill('#open', '500'); first = false; } else A.equal(await p.inputValue('#open'), (night / 100).toFixed(2), 'last night is filled in');
    const should = night + paid('Cash') - spent, diff = [0, 0, -500, 1000][rnd(4)]; await has(p, '#tag .t:last-of-type, #tag dd.t', rs(should));
    await p.fill('#count', String((should + diff) / 100)); await has(p, '#tag .big', diff ? rs(Math.abs(diff)) : 'All correct'); await has(p, '#dSaved', 'Saved.'); box[day] = diff; night = should + diff;
  }
  day = next(day, -1); const live = orders.filter(o => !o.void && o.paidOn);
  const check = async (a, z, title) => {
    const inn = d => d >= a && d <= z, S = k => live.filter(o => inn(o.paidOn) && (!k || o.pay == k)).reduce((t, o) => t + o.sum, 0), T = sp.filter(x => inn(x.day)).reduce((t, x) => t + x.amt, 0);
    await has(p, '#rTitle', title); await has(p, '#figs', rs(S())); await has(p, '#figs', rs(T)); await has(p, '#figs', rs(S() - T)); await has(p, '#sum', rs(S('Cash'))); await has(p, '#sum', rs(S('UPI')));
    await has(p, '#sum', rs(Object.entries(box).filter(([d]) => inn(d)).reduce((t, [, v]) => t + v, 0)));
    await p.click('#rPrint'); const t = await p.textContent('#recs'), rows = await p.locator('#recs table').first().locator('tbody tr').count(); A.equal(rows, orders.filter(o => inn(o.day)).length, 'every order is in the PDF'); if (T) A(t.includes('Petrol'));
  };
  await nav(p, 'reports'); await check('2027-01-01', '2027-01-31', 'January 2027'); await p.click('#rPrev'); await check('2026-12-01', '2026-12-31', 'December 2026');
  await p.click('#rNext'); await p.click('#rWeek'); await p.click('#rPrev'); if ((await p.innerText('#rTitle')).includes('21 Dec')) await p.click('#rNext'); await check('2026-12-28', '2027-01-03', '28 Dec to 3 Jan');
  // the Excel file has the same total; the backup holds everything and brings it back to a new phone
  await p.click('#rCsv'); await p.click('#safeSave'); await has(p, '#safeSaid', 'Backup saved'); const got = await p.evaluate(() => window.got), csv = got.find(x => /csv$/.test(x[0]))[2], bak = got.find(x => /backup/.test(x[0]));
  A(csv.includes('"Total","' + (live.filter(o => o.pay == 'Cash' && o.paidOn >= '2026-12-28' && o.paidOn <= '2027-01-03').reduce((t, o) => t + o.sum, 0) / 100).toFixed(2) + '"'));
  const n = await phone(day); await n.setInputFiles('#safeFile', { name: bak[0], mimeType: bak[1], buffer: Buffer.from(bak[2]) }); await has(n, '#safeText', orders.length + ' orders'); await Promise.all([n.waitForEvent('load'), n.click('#safeYes')]); await n.waitForSelector('#bGo:visible');
  await nav(n, 'reports'); await nav(p, 'reports'); await p.click('#rMonth'); for (const s of ['#figs', '#sum', '#cust', '#rows']) A.equal(await n.innerText(s), await p.innerText(s), 'the same after bringing back ' + s);
});
test('the app is left open over midnight', async () => {
  const p = await phone('2026-12-31'); await nav(p, 'daily'); await nav(p, 'bills'); await wake(p, '2027-01-01', 8);
  await p.click('#bGo'); A.equal(await p.inputValue('#bDue'), '2027-01-03', 'ready day counts from the new day'); await p.click('#bClose');
  await nav(p, 'daily'); await has(p, '#dTitle', 'Today, Friday 1 January'); await nav(p, 'spending'); await has(p, '#sTitle', 'January 2027'); await p.click('#sGo'); A.equal(await p.inputValue('#fDate'), '2027-01-01'); await p.click('#fClose');
  await nav(p, 'reports'); await has(p, '#rTitle', 'January 2027');
  // something half typed stays
  await nav(p, 'bills'); await p.click('#bGo'); await p.fill('#bWho', 'Half'); await p.fill('#bDue', '2027-01-09'); await wake(p, '2027-01-02', 8); A.equal(await p.inputValue('#bWho'), 'Half'); A.equal(await p.inputValue('#bDue'), '2027-01-09');
});
test('mistakes are put right: back a step, cancel, restore, edit, delete, undo', async () => {
  const p = await phone('2026-12-27'), no = await order(p, { who: 'Meena', items: [{ g: 'Shirt', v: 'Iron', q: '10', p: '10' }] });
  await p.click('#bill [data-s=ready]'); await p.click('#bill [data-p=Cash]'); await has(p, '#bFigs', rs(10000)); await p.click('#bill [data-s=back]'); await has(p, '#bFigs', '₹0.00'); await has(p, '#bill', 'Not paid yet');
  await p.click('#bill [data-p=UPI]'); await has(p, '#bill', 'Paid by UPI'); await p.click('#bill [data-v]'); await has(p, '#bill', 'Cancelled'); A(!(await p.innerText('#bFigs')).includes('100')); await p.click('#bill [data-v]'); await has(p, '#bFigs', rs(10000));
  await spend(p, { cat: 'Rent', amt: '900', from: 'bank' }); await p.click('[data-e]'); A.equal(await p.inputValue('#fFrom'), 'bank'); await p.click('#form [data-k=drawer]'); await p.click('#fSave'); await nav(p, 'daily'); await has(p, '#dSpent', '₹900.00');
  await nav(p, 'spending'); await p.click('[data-x]'); await nav(p, 'daily'); await has(p, '#dSpent', 'Nothing yet'); await nav(p, 'spending'); await p.click('#undoB'); await has(p, '#sTitle', '₹900.00');
  // Android's back button
  await nav(p, 'daily'); await p.click('#dAdd'); await p.waitForSelector('#form:visible'); A.equal(await p.evaluate(() => goBack()), true); await p.waitForSelector('#daily:visible'); A.equal(await p.evaluate(() => goBack()), false); await nav(p, 'bills'); await p.click('#bGo'); await p.fill('#bWho', 'Typed'); A.equal(await p.evaluate(() => goBack()), true); await p.click('#bGo'); A.equal(await p.inputValue('#bWho'), 'Typed'); await p.click('#bClose'); await nav(p, 'spending'); await p.waitForSelector('#sGo:visible');
  // daily cash can be switched off and on, and nothing is lost
  await p.click('#dTog'); await p.waitForSelector('nav a[href="#daily"]', { state: 'hidden' }); await p.click('#dTog'); await nav(p, 'daily'); await has(p, '#dSpent', '₹900.00'); A(no);
});
test('wrong and strange typing', async () => {
  const p = await phone('2026-12-27'), who = '<img src=x onerror=alert(1)> முருகன் "O\'Neil"';
  await p.click('#bGo'); await p.fill('#bWho', '123'); await p.fill('#bTel', '98765'); for (const [q, x] of [['0', '10'], ['-2', '10'], ['1.5', '10'], ['2', '0'], ['2', '1e3'], ['2', '10.123']]) { await p.fill(Q, q); await p.fill(P, x); await p.click('#bSave'); await has(p, '#bErr', 'Not saved'); }
  await p.fill('#bDue', '2026-12-20'); await p.click('#bSave'); await has(p, '#bForm', 'in the past'); await p.fill('#bDue', '2026-12-29'); await p.fill('#bWho', who); await p.fill('#bTel', '9876543210'); await p.fill(Q, '2'); await p.fill(P, '10,50'); await p.dblclick('#bSave'); await has(p, '#bill', who); await has(p, '#bTabs', '1'); A.equal(await p.locator('#bList li').count(), 1, 'two quick taps save one order');
  await p.click('#bill [data-s=ready]'); const u = new URL(await p.getAttribute('#bill a.main', 'href')); A.equal(u.pathname, '/919876543210'); A(u.searchParams.get('text').includes(who) && u.searchParams.get('text').includes('₹21.00'));
  await spend(p, { cat: 'Other', who: '<b>x</b>', amt: '5', from: 'drawer', note: '<i>n</i>' }); await has(p, '#list', '<b>x</b>'); await nav(p, 'daily'); await has(p, '#dSpent', '<i>n</i>'); A.equal(await p.locator('img').count(), 0);
  await p.fill('#open', '12a'); await has(p, '#dErr', 'Use only numbers'); await p.fill('#open', '1200'); await has(p, '#dSaved', 'Saved.');
});
test('small phones, big text, and long names fit', async () => {
  for (const [w, zoom] of [[320, 1], [360, 1.3], [412, 1]]) {
    const p = await phone('2026-12-27', { viewport: { width: w, height: 640 } }); if (zoom > 1) await p.addStyleTag({ content: `html{font-size:${zoom * 100}%}body{font-size:${17 * zoom}px}` });
    const fits = async h => { if (out) await p.screenshot({ path: `${out}/fit-${w}-${h}.png` }); const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('main *')].filter(e => e.offsetParent && !e.closest('.scroll,.src') && !e.matches('.src') && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.tagName + '#' + e.id + '.' + e.className).slice(0, 4)]); A(o[0] <= 0 && !o[1].length, `${w} wide, text ${zoom}, ${h}: ${JSON.stringify(o)}`); };
    await order(p, { who: 'Venkatasubramaniansrinivasaraghavan Krishnamoorthy', tel: '9876543210', items: [{ g: 'Clothes by kg', v: 'Wash and iron', q: '125.5', p: '9999.99' }] }); await fits('bill'); await spend(p, { cat: 'Electricity and water', amt: '9999999', from: 'drawer' });
    for (const h of ['bills', 'daily', 'spending', 'reports']) { await nav(p, h); await fits(h); }
  }
});
test('three years of orders stay quick', async () => {
  const bills = [], days = {}; let d = '2024-01-01'; for (let i = 1; i <= 15000; i++) { if (i % 15 == 0) { d = next(d); days[d] = { open: 1000, count: 1000 }; } bills.push({ key: 'k' + i, no: i, date: d, due: d, who: 'Customer ' + i % 300, tel: '', items: [{ s: 'Shirt, iron', q: 5, p: 1000 }, { s: 'Pant, iron', q: 2, p: 1500 }], st: 'collected', void: false, atPickup: true, pay: i % 2 ? 'Cash' : 'UPI', paidOn: d, done: d }); }
  const p = await phone(next(d)); await p.setInputFiles('#safeFile', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify({ app: 'foldr', saved: d, daily: true, bills, spend: [], days })) }); await has(p, '#safeText', '15000 orders'); await Promise.all([p.waitForEvent('load'), p.click('#safeYes')]); await p.waitForSelector('#bGo:visible');
  const t0 = Date.now(); await order(p, { who: 'Fast', items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '10' }] }); const t = Date.now() - t0; t0; const t1 = Date.now(); await nav(p, 'reports'); await has(p, '#rTitle', '20'); console.log(`    one order ${t} ms, reports ${Date.now() - t1} ms, ${(bills.length)} orders`); A(t < 3000, 'saving is slow: ' + t);
});

(async () => {
  await new Promise(r => srv.listen(0, r)); U = `http://localhost:${srv.address().port}/`; b = await chromium.launch(); if (out) fs.mkdirSync(out, { recursive: true });
  await Promise.all(names.map(async ([name, f]) => { const t = Date.now(); try { await f(); console.log(`ok     ${name} (${Date.now() - t} ms)`); } catch (e) { bad.push(name); console.log(`NOT OK ${name}\n    ${e.stack.split('\n').filter(l => !/node_modules|node:/.test(l)).slice(0, 8).join('\n    ')}`); } }));
  if (errs.length) { bad.push('errors'); console.log('page errors:', [...new Set(errs)]); }
  console.log(`${names.length - bad.length} of ${names.length} passed`); await b.close(); srv.close(); fs.rmSync(dir, { recursive: true }); process.exit(bad.length ? 1 : 0);
})();
