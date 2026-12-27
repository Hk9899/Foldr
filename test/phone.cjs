// Uses the app in a phone-size browser. Needs Playwright, an empty database, and: DATABASE_URL=... node test/phone.cjs [folder for pictures]
const { chromium, devices } = require('playwright'), A = require('assert'), { spawn, spawnSync } = require('child_process');
const PORT = 3400 + Math.floor(Math.random() * 500), U = 'http://localhost:' + PORT, out = process.argv[2];
const env = { ...process.env, PORT, APP_URL: U, BETTER_AUTH_SECRET: 'x'.repeat(40), OWNER_EMAIL: 'owner@example.com', OWNER_PASSWORD: 'washandiron1' };
(async () => {
  A.equal(spawnSync('node', ['setup.js'], { env, stdio: 'inherit' }).status, 0);
  const srv = spawn('node', ['start.js'], { env, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r));
  const b = await chromium.launch(), errs = [];
  const phone = async () => {
    const c = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }), p = await c.newPage();
    p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() == 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
    return [p, c];
  };
  const login = async p => { await p.goto(U); await p.fill('#lMail', 'owner@example.com'); await p.fill('#lPass', 'washandiron1'); await p.click('#login button'); await p.waitForSelector('#bGo:visible'); };
  const has = (p, s, t) => p.waitForFunction(([s, t]) => document.querySelector(s)?.innerText.includes(t), [s, t]);
  const nav = async (p, h) => { await p.click(`nav a[href="#${h}"]`); await p.waitForSelector(`#${h}:visible`); };
  const Q = '.item label:nth-of-type(3) input', P = '.item label:nth-of-type(4) input';
  const pic = async (p, n) => out && p.screenshot({ path: `${out}/${n}.png` });
  try {
    const [p, c] = await phone();
    await p.goto(U); await p.waitForSelector('#login:visible'); await pic(p, '1-login');
    await p.fill('#lMail', 'owner@example.com'); await p.fill('#lPass', 'nope'); await p.click('#login button'); await has(p, '#lErr', 'not right');
    await login(p);
    A.equal(await p.inputValue(P), '', 'no example price'); A((await p.innerText('#bList')).includes('No orders to iron')); await pic(p, '2-orders'); await p.click('#bGo');
    // wrong entries stay on the phone
    await p.click('#bSave'); A.equal(await p.locator('#bForm [aria-invalid=true]').count(), 3); A((await p.innerText('#bErr')).includes('3 boxes'));
    for (const [t, w] of [['98765432109999', '9876543210'], ['+919876543210', '9876543210'], ['abc', '']]) { await p.fill('#bTel', ''); await p.locator('#bTel').pressSequentially(t); A.equal(await p.inputValue('#bTel'), w); A.equal(await p.evaluate(() => document.activeElement.id), 'bTel'); }
    const fill = async (p, who, q, price) => { if (await p.isHidden('#bForm')) await p.click('#bGo'); await p.fill('#bWho', who); await p.fill('#bTel', '9876543210'); await p.fill(Q, q); if (price) await p.fill(P, price); };
    // picture buttons, the plus and minus, and the total on the save button
    await p.click('.item [data-k=Saree]'); await p.click('.item [data-k=Wash]'); A.deepEqual(await p.$$eval('.item select', a => a.map(x => x.value)), ['Saree', 'Wash']);
    await p.click('.item [data-k="Clothes by kg"]'); await p.fill(Q, '2,5'); await p.fill(P, '80'); A.equal(await p.innerText('#bSave'), 'Save order, ₹200'); A(await p.isHidden('.more'));
    await p.click('.item [data-k=Shirt]'); await p.click('.item [data-k=Iron]'); await p.fill(Q, ''); for (const x of ['more', 'more', 'less', 'less']) await p.click('.' + x); A.equal(await p.inputValue(Q), '1');
    // no internet: nothing is lost, and the retry makes one order
    await fill(p, 'Meena & <b>', '3', '20'); await c.setOffline(true); await p.click('#bSave'); await has(p, '#msg', 'No internet'); A.equal(await p.inputValue('#bWho'), 'Meena & <b>'); await pic(p, '9-no-internet');
    await c.setOffline(false); await p.click('#bSave'); await has(p, '#bill', 'Order no. 1'); A(await p.isHidden('#msg'));
    // the answer gets lost after saving: trying again still makes one order
    await fill(p, 'Ravi', '2'); A.equal(await p.inputValue(P), '20', 'last price comes back');
    let lost = true; await p.route('**/api/orders?*', async r => { if (lost) { lost = false; await r.fetch(); await r.abort(); } else await r.continue(); });
    await p.click('#bSave'); await has(p, '#msg', 'No internet'); await p.click('#bSave'); await has(p, '#bill', 'Order no. 2'); A(/2\s*Not ready/.test(await p.innerText('#bTabs')));
    await p.click('#bill .x'); await p.click('[data-o="1"]'); await has(p, '#bill', 'Meena & <b>'); await pic(p, '3-order');
    // a second phone sees the change
    const [p2] = await phone(); await login(p2); A(/2\s*Not ready/.test(await p2.innerText('#bTabs')));
    await p.click('[data-s=ready]'); await has(p, '#bill', 'Tell customer');
    let h = await p.getAttribute('#bill a.main', 'href'); A(h.startsWith('https://wa.me/919876543210?') && decodeURIComponent(h).includes('Order no. 1') && decodeURIComponent(h).includes('₹60'));
    await p2.click('[data-o="1"]'); await p2.click('[data-s=ready]'); await has(p2, '#msg', 'another phone'); await has(p2, '#bill', 'Tell customer');
    await p.click('[data-p=Cash]'); await has(p, '#bill', 'Paid by Cash'); await has(p, '#bFigs', '₹60'); await has(p, '#bDayT', 'cash ₹60');
    h = decodeURIComponent(await p.getAttribute('#bill .act a', 'href')); const link = h.match(/http\S+\/b\/\S+/)[0];
    const [p3] = await phone(); await p3.goto(link); A((await p3.innerText('main')).includes('Paid by Cash')); A(!(await p3.innerText('main')).includes('9876543210')); await pic(p3, '8-customer-bill');
    // spending
    await nav(p, 'spending'); await p.click('#sGo'); await p.click('#fSave'); A.equal(await p.locator('#form [aria-invalid=true]').count(), 2);
    await p.fill('#fAmt', '15'); await p.click('[data-k=Supplies]'); await p.click('[data-k=drawer]'); await pic(p, '5-add-spending'); await p.click('#fSave'); await has(p, '#sTitle', '₹15'); await pic(p, '5-spending');
    await p.click('[data-e]'); await p.click('#fDel'); await has(p, '#undo', 'Undo'); await p.click('#undoB'); await has(p, '#list', 'Supplies');
    await p.click('[data-e]'); await p.fill('#fAmt', '25'); await p.click('#fSave'); await has(p, '#sTitle', '₹25');
    // daily cash saves by itself, also when leaving at once
    await nav(p, 'daily'); await p.fill('#open', '1000'); await p.fill('#count', '1025'); await has(p, '#tag', '₹10 missing'); await has(p, '#dSaved', 'Saved.'); await p.fill('#count', '1035'); await nav(p, 'reports'); await p.waitForTimeout(900);
    await p.reload(); await has(p, '#sum', 'Cash missing or extra'); await nav(p, 'daily'); A.equal(await p.inputValue('#count'), '1035'); await has(p, '#tag', 'All correct'); await pic(p, '4-daily-cash');
    await p.fill('#count', 'abc'); A(await p.isVisible('#dErr')); await p.fill('#count', '1035'); await has(p, '#dSaved', 'Saved.');
    await p.click('#gear'); await p.click('#dTog'); await p.waitForSelector('nav a[href="#daily"]', { state: 'hidden' }); await p.click('#gear'); await p.click('#dTog'); await p.waitForSelector('nav a[href="#daily"]:visible');
    // reports, older months, and the file
    await nav(p, 'reports'); const f = await p.innerText('#figs'); A(f.includes('₹60') && f.includes('₹25') && f.includes('₹35'), f); await pic(p, '6-reports');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#rCsv')]); const csv = require('fs').readFileSync(await d.path(), 'utf8'); A(csv.includes('"Total","60.00","0.00","25.00","35.00","0.00"') && csv.includes('"Meena & <b>","1","60.00"'), csv);
    const title = await p.innerText('#rTitle'); for (let i = 0; i < 4; i++) { const t = await p.innerText('#rTitle'); await p.click('#rPrev'); await p.waitForFunction(t => document.querySelector('#rTitle').innerText != t, t); } for (let i = 0; i < 4; i++) await p.click('#rNext'); A.equal(await p.innerText('#rTitle'), title);
    // a new version loads by itself, but never while something is half typed
    await nav(p, 'bills'); await p.click('#bGo'); await p.fill('#bWho', 'Half typed');
    let v = 'new'; const fake = async r => { const x = await r.fetch(), j = await x.json(); await r.fulfill({ response: x, json: { ...j, version: v } }); };
    await p.route('**/api/state*', fake); await p.evaluate(() => dispatchEvent(new Event('online'))); await has(p, '#msg', 'new version'); A.equal(await p.inputValue('#bWho'), 'Half typed'); await pic(p, '10-new-version');
    await p.fill('#bWho', ''); await Promise.all([p.waitForNavigation(), p.click('#msg button')]); await p.waitForSelector('#bGo:visible'); v = 'newer';
    await Promise.all([p.waitForNavigation(), p.evaluate(() => dispatchEvent(new Event('online')))]); await p.waitForSelector('#bGo:visible');
    // every screen fits small and large phones, and computers
    for (const w of [320, 390, 1280]) for (const h of ['bills', 'daily', 'spending', 'reports', 'settings']) {
      await p.setViewportSize({ width: w, height: 800 }); await p.click(`header a[href="#${h}"]`); await p.waitForSelector(`#${h}:visible`);
      A.deepEqual(await p.evaluate(() => [document.documentElement.scrollWidth > innerWidth, [...document.querySelectorAll('button,a,input,select')].filter(e => e.offsetParent && !e.matches('.src') && e.getBoundingClientRect().height < 44).map(e => e.id || e.textContent), [...document.querySelectorAll('.scroll')].some(e => e.scrollWidth > e.clientWidth)]), [false, [], false], w + ' ' + h);
    }
    await p.setViewportSize({ width: 390, height: 844 }); await nav(p, 'bills'); await p.evaluate(() => scrollTo(0, 0)); await p.evaluate(() => scrollTo(0, 1e6)); await pic(p, '7-home-screen');
    const m = await (await p.request.get(U + '/manifest.webmanifest')).json(); for (const i of m.icons) A.equal((await p.request.get(U + '/' + i.src)).status(), 200);
    A.equal((await p.request.get(U + '/main.js')).headers()['cache-control'], 'no-cache'); for (const x of ['/db.js', '/.env', '/schema.sql', '/../app.js']) A.equal((await p.request.get(U + x)).status(), 404, x);
    await p.click('#gear'); await p.click('#out'); await p.waitForSelector('#login:visible'); A.equal((await p.request.get(U + '/api/state')).status(), 401);
    let last; for (let i = 0; i < 8; i++) last = await p.request.post(U + '/api/auth/sign-in/email', { headers: { origin: U }, data: { email: 'owner@example.com', password: 'guess' + i } }); A.equal(last.status(), 429, 'guessing is slowed down');
    A.deepEqual(errs, []); console.log('ok');
  } catch (e) { for (const x of b.contexts()) for (const q of x.pages()) console.log('--', (await q.innerText('body').catch(() => '')).slice(0, 900)); console.log('FAIL', e.stack.slice(0, 1500), errs); process.exitCode = 1; }
  await b.close(); srv.kill();
})();
