import assert from 'node:assert/strict';
import { test } from 'node:test';
import { change, empty, fromBackup, toBackup } from '../phone/shop.js';
import { add, paid } from '../public/rules.js';

const T = '2026-12-26', ID = '00000000-0000-4000-8000-00000000000', order = (key, pay = '') => ({ key, who: 'Meena', tel: '9876543210', due: add(T, 2), pay, items: [{ g: 'Shirt', v: 'Iron', q: '3', p: '20' }] });
const shop = () => { const S = empty(); return [S, (url, b, t = T) => change(S, '/api' + url + '?from=x', b, t)]; };

test('an order goes forward and back, and money counts on the day it is paid', () => {
  const [S, go] = shop();
  assert.equal(go('/orders', order('a'))[0], 200); assert.equal(go('/orders', order('a'))[0], 200); go('/orders', order('b', 'UPI'));
  assert.deepEqual(S.bills.map(b => b.no), [1, 2], 'the same order sent twice is kept once'); assert.equal(paid(S, T, 'UPI'), 6000); assert.equal(S.prices['Shirt, iron'], 2000);
  const step = (no, from, to, pay) => go(`/orders/${no}/step`, { from, to, pay }, add(T, 1))[0];
  assert.equal(step(1, 'ready', 'collected', 'Cash'), 409, 'an old screen changes nothing');
  assert.equal(step(1, 'received', 'ready'), 200); assert.equal(step(1, 'ready', 'collected'), 400, 'payment must be chosen'); assert.equal(step(1, 'ready', 'collected', 'Cash'), 200);
  assert.equal(paid(S, add(T, 1), 'Cash'), 6000); assert.equal(step(1, 'collected', 'back'), 200); assert.equal(paid(S, add(T, 1), 'Cash'), 0);
  assert.equal(step(2, 'received', 'ready'), 200); assert.equal(step(2, 'ready', 'collected', 'Cash'), 400, 'a paid order is not paid twice'); assert.equal(step(2, 'ready', 'collected'), 200); step(2, 'collected', 'back'); assert.equal(paid(S, T, 'UPI'), 6000);
  go('/orders/2/void', { void: true }); assert.equal(paid(S, T, 'UPI'), 0); assert.equal(step(2, 'ready', 'collected'), 409);
  assert.equal(go('/orders', { ...order('c'), tel: '98765432101' })[0], 400); assert.equal(S.bills.length, 2);
});
test('spending and daily cash', () => {
  const [S, go] = shop(), sp = { cat: 'Rent', amt: '6000', date: T, from: 'bank', who: '', note: '' };
  go('/spend/' + ID + 1, sp); go('/spend/' + ID + 1, { ...sp, amt: '6500' }); assert.deepEqual(S.spend.map(x => x.amt), [650000]);
  assert.equal(go('/spend/' + ID + 2, { ...sp, cat: 'Petrol', from: '' })[0], 400, 'where the money came from must be chosen');
  go(`/spend/${ID}1/deleted`, { deleted: true }); assert.equal(S.spend.length, 0); go(`/spend/${ID}1/deleted`, { deleted: false }); go(`/spend/${ID}1/deleted`, { deleted: false }); assert.equal(S.spend.length, 1);
  go('/days/' + T, { open: '100' }); go('/days/' + T, { count: '' }); assert.deepEqual(S.days[T], { open: 10000, count: null });
  assert.equal(go('/days/' + T, { open: 'x' })[0], 400); assert.equal(go('/days/' + add(T, 1), { open: '1' })[0], 400); assert.equal(S.days[T].open, 10000);
});
test('a backup brings everything back, and a wrong file is refused', () => {
  const [S, go] = shop();
  go('/orders', order('a')); go('/orders', order('b', 'Cash')); go('/orders/1/step', { from: 'received', to: 'ready' }); go('/orders/1/told', {}); go('/orders/2/void', { void: true });
  go('/spend/' + ID + 1, { cat: 'Salary', who: 'Asha', amt: '8000', date: T, from: 'drawer', note: 'x' }); go('/days/' + T, { open: '100', count: '' }); go('/daily', { on: false });
  const text = toBackup(S, T), back = fromBackup(text), same = x => JSON.parse(JSON.stringify(x, (k, v) => v === null ? undefined : v));
  assert.deepEqual(same(back.S), same(S)); assert.equal(back.saved, T);
  const bad = f => { const j = JSON.parse(text); f(j); return fromBackup(JSON.stringify(j)); };
  for (const x of ['', 'hello', '{}', '[]', 'null', text.slice(0, -5)]) assert.equal(fromBackup(x), null);
  for (const f of [j => j.app = 'x', j => j.bills[0].no = '1"><img>', j => j.bills[1].no = 1, j => j.bills[0].st = '<b>', j => j.bills[0].items[0].p = -5, j => j.bills[0].items = [], j => j.bills[0].date = '2026-02-31', j => j.spend[0].id = '"', j => j.spend[0].cat = 'x', j => j.days.x = {}, j => delete j.spend]) assert.equal(bad(f), null, String(f));
});
