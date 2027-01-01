// Fills the one-phone Foldr with the hardest records a shop could have, and looks for text that is cut off, pushed out or on top of other text.
// Needs Playwright: node test/worst-case.cjs [folder for pictures]
const { chromium, devices } = require('playwright'), A = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foldr-')), out = process.argv[2]; execFileSync('node', ['phone/build.js', dir]);
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(dir, q.url == '/' ? 'index.html' : path.basename(q.url.split('?')[0])); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'Content-Type': TYPE[path.extname(f).slice(1)] ?? 'text/plain' }).end(fs.readFileSync(f)); });
const day = n => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(Date.now() + n * 864e5), id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LONG = 'Lakshminarasimhan Venkatasubramanian Padmanabha Krishnamurthy', NAMES = [LONG.slice(0, 60), 'J', 'Thiruvenkatanathapuramsubramaniyaswamy', 'மீனாட்சிசுந்தரம் பாலசுப்பிரமணியன்', "<b>Ravi</b> & Son's", '🦊 Fox'];
const EVERY = ['Shirt', 'Pant', 'Saree', 'Chudi', 'Other'].map((g, i) => ({ s: g + ', wash and iron', q: [999, 250, 1, 100, 12][i], p: [2050, 99950, 5, 100000, 2050][i] })).concat({ s: 'Clothes by kg, wash', q: 123750, p: 12050, u: 'kg' });
const order = (no, o) => ({ key: 'k' + no, no, date: day(-3), due: day(0), who: 'Meena', tel: '9876543210', items: [{ s: 'Shirt, iron', q: 1, p: 1000 }], st: 'received', void: false, atPickup: false, ...o });
const paid = { st: 'collected', done: day(0), paidOn: day(0) }, shop = (bills, spend = [], days = {}) => JSON.stringify({ app: 'foldr', saved: day(0), daily: true, bills, spend, days });
const worst = shop([
  ...NAMES.map((who, i) => order(i + 1, { who, items: i ? [EVERY[i - 1]] : EVERY, due: day(i - 2) })), ...NAMES.map((who, i) => order(i + 101, { who, st: 'ready', items: i ? [EVERY[i - 1]] : EVERY, ...(i % 2 && { told: day(0) }) })),
  ...NAMES.map((who, i) => order(i + 12001, { who, ...paid, items: EVERY, pay: i % 2 ? 'UPI' : 'Cash', ...(i % 2 == 0 && { gave: 99999999900 }) })), order(12999, { who: NAMES[0], void: true, voidOn: day(0) }),
], [['Salary', NAMES[0]], ['Other', NAMES[2]], ['Electricity and water', ''], ['Tea', '']].map(([cat, who], i) => ({ id: id(i), date: day(0), cat, who, amt: [12345650, 4500000, 1, 100000][i], from: i % 2 ? 'bank' : 'drawer', note: i ? '' : 'Paid for three months, and the money that was still open from the festival week' })), { [day(0)]: { open: 12500050, count: 100 } });
const DATA = { worst, empty: shop([]), one: shop([order(1), order(2, { st: 'ready' }), order(3, { ...paid, pay: 'Cash' })]) };
// text outside the screen or its own button, and text on top of other text
const faults = () => {
  const W = document.documentElement.clientWidth, bad = [], seen = [], tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  if (document.documentElement.scrollWidth > W) bad.push('the page scrolls sideways');
  while (n = tw.nextNode()) {
    const el = n.parentElement, t = n.data.trim(); if (!t || !el.checkVisibility({ opacityProperty: true }) || el.closest('svg,script,noscript,option,select,#cols')) continue;
    const r = document.createRange(); r.selectNodeContents(n); const box = el.closest('button:not(.day,.no),a,label,li,.none,.now'), b = box?.getBoundingClientRect();
    const fixed = !!el.closest('header,nav,.foot,#msg');
    for (const q of r.getClientRects()) {
      if (q.width < 1) continue;
      if (q.left < -1 || q.right > W + 1) bad.push('off the screen: ' + t.slice(0, 40));
      else if (b && (q.left < b.left - 1 || q.right > b.right + 1 || q.top < b.top - 3 || q.bottom > b.bottom + 3)) bad.push('outside its box: ' + t.slice(0, 40));
      for (const o of seen) if (o.n != n && o.fixed == fixed && Math.min(q.right, o.right) - Math.max(q.left, o.left) > 2 && Math.min(q.bottom, o.bottom) - Math.max(q.top, o.top) > 6) bad.push(`on top of each other: ${t.slice(0, 30)} | ${o.t.slice(0, 30)}`);
      seen.push({ n, t, fixed, left: q.left, right: q.right, top: q.top, bottom: q.bottom });
    }
  }
  return [...new Set(bad)];
};
(async () => {
  await new Promise(r => srv.listen(0, r)); const U = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), found = [], errs = [];
  // big: the phone's own "large text" setting
  const run = async (data, width, big) => {
    const name = `${data}-${width}${big ? '-big' : ''}`, c = await b.newContext({ ...devices['Pixel 7'], viewport: { width, height: 740 }, deviceScaleFactor: 1, reducedMotion: 'reduce' }), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(name + ' ' + e.message));
    await p.addInitScript(() => { window.Phone = { save() {}, copy() {}, print() {} }; });
    if (big) await p.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html{-webkit-text-size-adjust:130%;text-size-adjust:130%}'; document.head.append(s); }));
    const load = async () => { await p.goto('about:blank'); await p.goto(U); await p.waitForSelector('#bNew:visible'); }, tap = s => p.locator(s).first().click();
    const look = async at => { await p.waitForTimeout(40); for (const f of await p.evaluate(faults)) found.push(`${name} ${at}: ${f}`); if (out) await p.screenshot({ path: `${out}/${name}-${at}.png`, fullPage: true }); };
    await load(); await tap('#gear'); await p.setInputFiles('#safeFile', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(DATA[data]) }); await p.waitForSelector('#safeAsk:visible'); await look('settings');
    await Promise.all([p.waitForEvent('load'), tap('#safeYes')]); await p.waitForSelector('#bNew:visible'); await p.evaluate(() => document.fonts.ready); await look('to-do');
    if (data != 'empty') { await tap('#bList .no'); await look('order'); await tap('#bill [data-more]'); await look('order-more'); await tap('#bill [data-ed]'); await look('change-clothes'); await tap('[data-step="1"]'); await look('change-price'); await tap('[data-step="2"]'); await look('change-customer'); await load(); }
    await tap('#bTabs [data-t=ready]'); await look('give-back'); if (data != 'empty') { await tap('#bList .no'); await look('order-ready'); await p.fill('#oGave', '999999999'); await look('give-back-cash'); await p.fill('#oGave', '1'); await look('less-cash'); await tap('#bill [data-photo]'); await p.waitForSelector('#photo canvas:visible'); await p.click('#photoOk'); await tap('#bill [data-v]'); await p.waitForSelector('#sure:visible'); if (out) await p.screenshot({ path: `${out}/${name}-sure.png` }); await p.click('#sureNo'); await tap('#hm'); }
    await tap('#bTabs [data-t=collected]'); await look('collected'); if (data == 'worst') { await tap('#bList .no'); await look('order-collected'); } await load(); await p.fill('#bFind', data == 'worst' ? '9876543210' : 'zzz'); await look('find'); await load();
    await tap('nav a[href="#daily"]'); await look('cash'); await tap('nav a[href="#spending"]'); await look('spending'); if (data == 'worst') { await tap('#list button'); await look('spending-change'); await tap('#hm'); }
    await tap('nav a[href="#reports"]'); for (const f of await p.$$('[data-fold][aria-expanded=false]')) await f.click(); for (const f of await p.$$('.day')) await f.click(); await look('reports'); await tap('#rWeek'); await look('reports-week');
    await c.close();
  };
  try {
    await Promise.all([run('worst', 320), run('worst', 390), run('worst', 360, true), run('empty', 320), run('one', 390)]);
    A.deepEqual(errs, []); A.deepEqual(found, []); console.log('ok');
  } finally { await b.close(); srv.close(); fs.rmSync(dir, { recursive: true }); }
})().catch(e => { console.error((Array.isArray(e.actual) ? e.actual : [e.stack]).join('\n')); process.exit(1); });
