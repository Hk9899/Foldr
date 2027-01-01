import { createHash, randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { auth, db, tx } from './db.js';
import { addM, billTable, changeText, checkGave, checkOrder, checkSpend, esc, isDate, nice, parse, todayIn, total } from './public/rules.js';

const TZ = process.env.SHOP_TIME_ZONE || 'Asia/Kolkata', today = () => todayIn(TZ);
// changes with every release, so open phones know when to load the new one
const version = process.env.VERCEL_DEPLOYMENT_ID || (() => {
  const h = createHash('sha256'), dir = new URL('public/', import.meta.url);
  for (const f of readdirSync(dir).sort()) h.update(readFileSync(new URL(f, dir)));
  return h.digest('hex').slice(0, 12);
})();
const fail = (status, message) => { throw new HTTPException(status, { message }); };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const uuid = v => UUID.test(v) ? v : fail(400, 'Something went wrong. Please try again.');

const bill = r => ({
  no: r.no, token: r.token, who: r.who, tel: r.tel, items: r.items, date: r.date, due: r.due, st: r.st,
  pay: r.pay ?? undefined, paidOn: r.paid_on ?? undefined, gave: r.gave ?? undefined, atPickup: r.at_pickup, done: r.done ?? undefined, told: r.told ?? undefined, void: r.void, voidOn: r.void_on ?? undefined,
});
// open orders always, and everything that happened on or after "from"
async function state(from) {
  const [shop, bills, spend, days] = await Promise.all([
    db.query('select daily from shop'),
    db.query(`select * from orders where (st <> 'collected' and not void) or greatest(date, paid_on, done, void_on) >= $1 order by no`, [from]),
    db.query('select id, date, cat, who, amt, source as "from", note from spend where not deleted and date >= $1 order by date, id', [from]),
    db.query('select * from days'),
  ]);
  return {
    version, tz: TZ, from, daily: shop.rows[0].daily, bills: bills.rows.map(bill), spend: spend.rows,
    days: Object.fromEntries(days.rows.map(r => [r.date, { open: r.open, count: r.count }])),
  };
}

const app = new Hono();
app.use(secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'], objectSrc: ["'none'"], baseUri: ["'none'"], frameAncestors: ["'none'"], formAction: ["'self'"] },
  referrerPolicy: 'no-referrer',
}));
app.use(bodyLimit({ maxSize: 100_000 }));
app.onError((e, c) => {
  if (e instanceof HTTPException) return c.json({ error: e.message }, e.status);
  console.error(e);
  return c.json({ error: 'Not saved. The app has a problem. Please try again.' }, 500);
});
app.on(['GET', 'POST'], '/api/auth/*', c => auth.handler(c.req.raw));

const api = new Hono();
api.use(async (c, next) => {
  c.header('Cache-Control', 'no-store');
  // only JSON is accepted, which other websites cannot send for the owner
  if (c.req.method != 'GET' && !c.req.header('content-type')?.startsWith('application/json')) fail(415, 'Not allowed.');
  if (!await auth.api.getSession({ headers: c.req.raw.headers })) fail(401, 'Please log in.');
  await next();
});
const body = async c => { const b = await c.req.json().catch(() => null); return b && typeof b == 'object' ? b : fail(400, 'Something went wrong. Please try again.'); };
const reply = async c => { const f = c.req.query('from'); return c.json(await state(isDate(f) ? f : addM(today(), -1))); };
const number = c => { const n = +c.req.param('no'); return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : fail(404, 'Order not found.'); };
const CHANGED = 'This order was changed on another phone. Look at it again.';

api.get('/state', reply);
api.post('/orders', async c => {
  const b = await body(c), key = uuid(b.key), t = today(), { ok, err, value: v } = checkOrder(b, t);
  if (!ok) return c.json({ error: 'Not saved. Please fix the boxes marked in red.', err }, 400);
  await tx(async q => {
    // the lock on this row gives each order the next number, one at a time
    const { rows: [{ next_no: no }] } = await q.query('select next_no from shop for update');
    const r = await q.query(`insert into orders (no, key, token, who, tel, items, date, due, pay, paid_on, gave) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict (key) do nothing`,
      [no, key, randomBytes(16).toString('base64url'), v.who, v.tel, JSON.stringify(v.items), t, v.due, v.pay, v.pay && t, v.gave]);
    if (r.rowCount) await q.query('update shop set next_no = next_no + 1');
  });
  return reply(c);
});
// an order can be changed until it is paid, so sales that were counted never change
api.put('/orders/:no', async c => {
  const no = number(c), b = await body(c), { rows: [o] } = await db.query('select due from orders where no = $1', [no]);
  if (!o) fail(404, 'Order not found.');
  const { ok, err, value: v } = checkOrder(b, today(), o.due);
  if (!ok) return c.json({ error: 'Not saved. Please fix the boxes marked in red.', err }, 400);
  const r = await db.query('update orders set who = $2, tel = $3, due = $4, items = $5 where no = $1 and pay is null and not void', [no, v.who, v.tel, v.due, JSON.stringify(v.items)]);
  if (!r.rowCount) fail(409, CHANGED);
  return reply(c);
});
api.post('/orders/:no/step', async c => {
  const no = number(c), { from, to, pay, gave: typed } = await body(c), t = today(), { rows: [o] } = await db.query('select items from orders where no = $1', [no]);
  const { err, gave } = to == 'collected' && pay == 'Cash' && o ? checkGave(typed, total(o)) : {}; if (err) fail(400, err);
  const r = to == 'ready' && from == 'received' ? await db.query(`update orders set st = 'ready' where no = $1 and st = 'received' and not void`, [no])
    : to == 'collected' && from == 'ready' && ['Cash', 'UPI'].includes(pay) ? await db.query(`update orders set st = 'collected', done = $2, pay = $3, paid_on = $2, at_pickup = true, gave = $4 where no = $1 and st = 'ready' and not void and pay is null`, [no, t, pay, gave])
    : to == 'collected' && from == 'ready' ? await db.query(`update orders set st = 'collected', done = $2 where no = $1 and st = 'ready' and not void and pay is not null`, [no, t])
    // going back also removes a payment taken when collecting, but only on the same day: a day that was counted never changes
    : to == 'back' && from == 'collected' ? await db.query(`update orders set st = 'ready', done = null, told = null, pay = case when at_pickup and paid_on = $2 then null else pay end, paid_on = case when at_pickup and paid_on = $2 then null else paid_on end, gave = case when at_pickup and paid_on = $2 then null else gave end, at_pickup = false where no = $1 and st = 'collected' and not void`, [no, t])
    : to == 'back' && from == 'ready' ? await db.query(`update orders set st = 'received', told = null where no = $1 and st = 'ready' and not void`, [no])
    : fail(400, 'Something went wrong. Please try again.');
  if (!r.rowCount) fail(409, CHANGED);
  return reply(c);
});
api.post('/orders/:no/void', async c => {
  const no = number(c), v = (await body(c)).void === true;
  const t = today(), { rows: [o] } = await db.query('select void, pay, void_on from orders where no = $1', [no]);
  if (!v && o?.void && o.pay && o.void_on != t) fail(409, 'The money was given back on another day. Please make a new order.');
  await db.query('update orders set void = $2, void_on = $3 where no = $1 and void <> $2', [no, v, v ? t : null]);
  return reply(c);
});
api.post('/orders/:no/told', async c => {
  await db.query(`update orders set told = $2 where no = $1 and st = 'ready' and not void`, [number(c), today()]);
  return reply(c);
});
api.put('/spend/:id', async c => {
  const id = uuid(c.req.param('id')), { ok, err, value: v } = checkSpend(await body(c), today());
  if (!ok) return c.json({ error: 'Not saved. Please fix the boxes marked in red.', err }, 400);
  await db.query(`insert into spend (id, date, cat, who, amt, source, note) values ($1,$2,$3,$4,$5,$6,$7)
    on conflict (id) do update set date = $2, cat = $3, who = $4, amt = $5, source = $6, note = $7, deleted = false`, [id, v.date, v.cat, v.who, v.amt, v.from, v.note]);
  return reply(c);
});
api.post('/spend/:id/deleted', async c => {
  await db.query('update spend set deleted = $2 where id = $1', [uuid(c.req.param('id')), (await body(c)).deleted === true]);
  return reply(c);
});
api.put('/days/:date', async c => {
  const d = c.req.param('date'), b = await body(c);
  if (!isDate(d) || d > today()) fail(400, 'Not saved. Choose another day.');
  for (const f of ['open', 'count']) if (f in b) {
    const n = parse(b[f]);
    if (n === undefined) fail(400, 'Not saved. Use only numbers, like 1200 or 1200.50.');
    await db.query(`insert into days (date, ${f}) values ($1, $2) on conflict (date) do update set ${f} = $2`, [d, n]);
  }
  return reply(c);
});
api.put('/daily', async c => { await db.query('update shop set daily = $1', [(await body(c)).on === true]); return reply(c); });
app.route('/api', api);

// the customer's own bill: no login, only this one order, and no phone number on it
app.get('/b/:token', async c => {
  const { rows: [r] } = await db.query('select * from orders where token = $1', [c.req.param('token')]), b = r && bill(r);
  c.header('Cache-Control', 'no-store'); c.header('X-Robots-Tag', 'noindex');
  return c.html(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Foldr bill</title><link rel="stylesheet" href="/style.css"></head><body><main class="in" style="max-width:520px;padding-top:24px">${b
    ? `<div class="wrap"><div class="tag"><h1 class="mark"><img class="logo" src="/icon-192.png" alt="">Foldr</h1><p>Order no. ${b.no}<br>Received ${nice(b.date)}<br><b>${esc(b.who)}</b></p>${billTable(b)}<p style="margin:14px 0 0"><b>${b.void ? 'This order was cancelled.' : b.st == 'received' ? 'Not ready yet. Promised for ' + nice(b.due) : b.st == 'ready' ? 'Ready to collect' : 'Collected on ' + nice(b.done)}</b>${b.void ? '' : '<br>' + (b.pay ? ['Paid by ' + b.pay, ...changeText(b)].join('<br>') : 'Not paid yet')}</p></div></div>`
    : '<h1>Bill not found</h1><p>Please ask the shop to send the link again.</p>'}</main></body></html>`, b ? 200 : 404);
});

export default app;
