// Needs an empty database: TEST_DATABASE_URL=postgres://... npm test
import { after, before, test } from 'node:test';
import A from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to an empty database.');
Object.assign(process.env, { DATABASE_URL: process.env.TEST_DATABASE_URL, NODE_ENV: 'test', APP_URL: 'http://localhost', BETTER_AUTH_SECRET: 'x'.repeat(40) });
const { db } = await import('../db.js'), { setup } = await import('../setup.js'), { default: app } = await import('../app.js'), { add, todayIn } = await import('../public/rules.js');
const T = todayIn('Asia/Kolkata'), PASS = 'washandiron1';
let cookie = '';
const go = (method, path, data, h = {}) => app.request('http://localhost' + path, { method, headers: { cookie, origin: 'http://localhost', ...(data && { 'content-type': 'application/json' }), ...h }, body: data && JSON.stringify(data) });
const ok = async (...a) => { const r = await go(...a), j = await r.json(); A.equal(r.status, 200, JSON.stringify(j)); return j; };
const step = (no, from, to, pay) => go('POST', `/api/orders/${no}/step`, { from, to, pay });
const login = password => go('POST', '/api/auth/sign-in/email', { email: 'owner@example.com', password });
const order = x => ({ key: randomUUID(), who: 'Meena <b>', tel: '9876543210', due: add(T, 2), pay: '', items: [{ g: 'Shirt', v: 'Iron', q: '3', p: '20' }], ...x });

before(async () => {
  await setup('owner@example.com', PASS); await setup('owner@example.com', PASS);
  A.equal((await db.query('select 1 from orders limit 1')).rowCount, 0, 'The test database is not empty.');
  await A.rejects(setup('second@example.com', PASS), /already has an owner/);
});
after(() => db.end());

test('nothing opens without a login', async () => {
  for (const [m, p] of [['GET', '/api/state'], ['POST', '/api/orders'], ['PUT', '/api/orders/1'], ['POST', '/api/orders/1/step'], ['POST', '/api/orders/1/void'], ['POST', '/api/orders/1/told'], ['PUT', '/api/spend/' + randomUUID()], ['POST', `/api/spend/${randomUUID()}/deleted`], ['PUT', '/api/days/' + T], ['PUT', '/api/daily']])
    A.equal((await go(m, p, m == 'GET' ? undefined : {})).status, 401, p);
  A.notEqual((await login('wrong password')).status, 200);
  A.notEqual((await go('POST', '/api/auth/sign-up/email', { email: 'x@example.com', password: PASS, name: 'x' })).status, 200);
  const r = await login(PASS); A.equal(r.status, 200);
  cookie = r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  A.match(r.headers.getSetCookie()[0], /HttpOnly/i);
  A.equal((await go('PUT', '/api/daily', undefined, { 'content-type': 'text/plain' })).status, 415);
});
test('an order from start to finish', async () => {
  let s = await ok('GET', '/api/state'); A.deepEqual([s.bills, s.spend, s.daily], [[], [], true]);
  const o = order(); await ok('POST', '/api/orders', o); s = await ok('POST', '/api/orders', o);
  A.equal(s.bills.length, 1, 'saving twice makes one order');
  s = await ok('POST', '/api/orders', order({ pay: 'UPI' })); A.deepEqual(s.bills.map(b => b.no), [1, 2]); A.equal(s.bills[1].paidOn, T);
  const b = async () => (await ok('GET', '/api/state')).bills[0];
  A.equal((await step(1, 'ready', 'collected', 'Cash')).status, 409, 'not ready yet');
  A.equal((await step(1, 'received', 'ready')).status, 200); A.equal((await step(1, 'received', 'ready')).status, 409, 'changed on another phone');
  await ok('POST', '/api/orders/1/told', {}); A.equal((await b()).told, T);
  A.equal((await step(1, 'ready', 'collected')).status, 409, 'unpaid cannot be collected');
  A.equal((await step(1, 'ready', 'collected', 'Cash')).status, 200); let x = await b(); A.deepEqual([x.st, x.pay, x.paidOn, x.done], ['collected', 'Cash', T, T]);
  A.equal((await step(1, 'collected', 'back')).status, 200); x = await b(); A.deepEqual([x.st, x.pay, x.paidOn, x.told], ['ready', undefined, undefined, undefined]);
  const cash = async gave => (await go('POST', '/api/orders/1/step', { from: 'ready', to: 'collected', pay: 'Cash', gave })).status; A.equal(await cash('50'), 400, 'less than the bill');
  A.equal(await cash('200'), 200); A.equal((await b()).gave, 20000); await step(1, 'collected', 'back'); A.equal((await b()).gave, undefined);
  // paid at the start: going back keeps that payment
  await step(2, 'received', 'ready'); A.equal((await step(2, 'ready', 'collected', 'Cash')).status, 409); await step(2, 'ready', 'collected'); await step(2, 'collected', 'back');
  A.equal((await ok('GET', '/api/state')).bills[1].pay, 'UPI');
  await ok('POST', '/api/orders/1/void', { void: true }); A.equal((await step(1, 'ready', 'back')).status, 409); x = await b(); A.deepEqual([x.void, x.voidOn], [true, T]);
  await ok('POST', '/api/orders/1/void', { void: false }); A.equal((await b()).void, false);
});
test('money given back on a later day leaves the counted day alone', async () => {
  const Y = add(T, -1), two = async () => { const x = (await ok('GET', '/api/state')).bills[1]; return [x.st, x.pay, x.paidOn, x.void, x.voidOn]; };
  await db.query(`update orders set st = 'collected', done = $1, paid_on = $1, at_pickup = true where no = 2`, [Y]);
  A.equal((await step(2, 'collected', 'back')).status, 200); A.deepEqual(await two(), ['ready', 'UPI', Y, false, undefined]);
  await ok('POST', '/api/orders/2/void', { void: true }); A.deepEqual(await two(), ['ready', 'UPI', Y, true, T]); await ok('POST', '/api/orders/2/void', { void: false });
  await db.query(`update orders set void = true, void_on = $1 where no = 2`, [Y]); A.equal((await go('POST', '/api/orders/2/void', { void: false })).status, 409);
  await db.query(`update orders set void = false, void_on = null where no = 2`);
});
test('ten phones saving together get ten different numbers', async () => {
  await Promise.all(Array.from({ length: 10 }, () => ok('POST', '/api/orders', order())));
  A.deepEqual((await ok('GET', '/api/state')).bills.map(b => b.no), Array.from({ length: 12 }, (_, i) => i + 1));
});
test('wrong entries are refused and save nothing', async () => {
  const n = async () => { const s = await ok('GET', '/api/state'); return [s.bills.length, s.spend.length]; }, was = await n();
  for (const x of [{ who: '' }, { tel: '123' }, { due: add(T, -1) }, { items: [] }, { items: [{ g: 'Shirt', v: 'Iron', q: '1', p: '0' }] }, { key: 'x' }]) A.equal((await go('POST', '/api/orders', order(x))).status, 400, JSON.stringify(x));
  A.equal((await go('PUT', '/api/spend/' + randomUUID(), { cat: 'Rent', amt: '5', date: add(T, 1), from: 'bank' })).status, 400);
  for (const v of ['-5', 'abc', '1.234']) A.equal((await go('PUT', '/api/days/' + T, { count: v })).status, 400);
  A.equal((await go('PUT', '/api/days/' + add(T, 1), { count: '5' })).status, 400);
  A.equal((await go('POST', '/api/orders/99999999999/void', { void: true })).status, 404);
  A.deepEqual(await n(), was);
});
test('spending, daily cash, and the switch', async () => {
  const id = randomUUID(), p = { cat: 'Supplies', amt: '150', date: T, from: 'drawer', note: 'Soap' };
  await ok('PUT', '/api/spend/' + id, p); let s = await ok('PUT', '/api/spend/' + id, { ...p, amt: '160.5' }); A.deepEqual(s.spend.map(x => x.amt), [16050]);
  A.equal((await ok('POST', `/api/spend/${id}/deleted`, { deleted: true })).spend.length, 0); A.equal((await ok('POST', `/api/spend/${id}/deleted`, { deleted: false })).spend.length, 1);
  await ok('PUT', '/api/days/' + T, { open: '1000' }); s = await ok('PUT', '/api/days/' + T, { count: '1440.50' }); A.deepEqual(s.days[T], { open: 100000, count: 144050 });
  s = await ok('PUT', '/api/days/' + T, { count: '' }); A.deepEqual(s.days[T], { open: 100000, count: null });
  const { version, ...a } = await ok('GET', '/api/state'); await ok('PUT', '/api/daily', { on: false }); const c = await ok('PUT', '/api/daily', { on: true }); delete c.version; A.deepEqual(c, a);
});
test('an order is changed until it is paid', async () => {
  const put = (no, x) => go('PUT', '/api/orders/' + no, order(x));
  const s = await (await put(3, { who: 'Asha', items: [{ g: 'Chudi', v: 'Wash', q: '2', p: '45.50' }] })).json(), b = s.bills.find(x => x.no == 3); A.deepEqual([b.who, b.items, b.date], ['Asha', [{ s: 'Chudi, wash', q: 2, p: 4550 }], T]);
  await db.query('update orders set due = $1 where no = 3', [add(T, -3)]); A.equal((await put(3, { due: add(T, -3) })).status, 200); A.equal((await put(3, { due: add(T, -2) })).status, 400);
  A.equal((await put(2, {})).status, 409, 'paid'); A.equal((await put(999, {})).status, 404);
});
test('the customer sees one bill, without the phone number', async () => {
  const s = await ok('GET', '/api/state'), keep = cookie; cookie = '';
  const r = await go('GET', '/b/' + s.bills[0].token), h = await r.text(); A.equal(r.status, 200);
  A(h.includes('Meena &#60;b&#62;') && h.includes('₹60') && !h.includes('9876543210') && !h.includes('Order no. 2'));
  for (const t of ['1', 'x'.repeat(22)]) A.equal((await go('GET', '/b/' + t)).status, 404);
  cookie = keep;
});
test('old closed orders load only when asked, open ones always', async () => {
  await db.query(`update orders set date = '2026-01-05', due = '2026-01-06' where no in (3, 4)`);
  await db.query(`update orders set st = 'collected', done = '2026-01-06', pay = 'Cash', paid_on = '2026-01-06' where no = 4`);
  const nos = async q => (await ok('GET', '/api/state' + q)).bills.map(b => b.no);
  A(!(await nos('')).includes(4)); A((await nos('')).includes(3)); A((await nos('?from=2026-01-01')).includes(4));
});
test('a new password logs out every phone', async () => {
  await setup('owner@example.com', PASS); A.equal((await go('GET', '/api/state')).status, 200, 'the same password changes nothing');
  await setup('owner@example.com', 'anotherpass22'); A.equal((await go('GET', '/api/state')).status, 401);
  A.notEqual((await login(PASS)).status, 200); A.equal((await login('anotherpass22')).status, 200);
});
