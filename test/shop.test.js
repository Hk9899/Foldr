import assert from 'node:assert/strict';
import { test } from 'node:test';
import { change, empty, fromBackup, toBackup } from '../phone/shop.js';
import { add, CATS, day, find, ITEMS, paid, report, SERVICES, total, WHO } from '../public/rules.js';

const T = '2026-12-26', ID = '00000000-0000-4000-8000-00000000000', order = (key, pay = '') => ({ key, who: 'Meena', tel: '9876543210', due: add(T, 2), pay, items: [{ g: 'Shirt', v: 'Iron', q: '3', p: '20' }] });
const shop = () => { const S = empty(); return [S, (url, b, t = T) => change(S, '/api' + url + '?from=x', b, t)]; };

test('an order goes forward and back, and money counts on the day it is paid', () => {
  const [S, go] = shop();
  assert.equal(go('/orders', order('a'))[0], 200); assert.equal(go('/orders', order('a'))[0], 200); go('/orders', order('b', 'UPI'));
  assert.deepEqual(S.bills.map(b => b.no), [1, 2], 'the same order sent twice is kept once'); assert.equal(paid(S, T, 'UPI'), 6000);
  const step = (no, from, to, pay) => go(`/orders/${no}/step`, { from, to, pay }, add(T, 1))[0];
  assert.equal(step(1, 'ready', 'collected', 'Cash'), 409, 'an old screen changes nothing');
  assert.equal(step(1, 'received', 'ready'), 200); assert.equal(step(1, 'ready', 'collected'), 400, 'payment must be chosen'); assert.equal(step(1, 'ready', 'collected', 'Cash'), 200);
  assert.equal(paid(S, add(T, 1), 'Cash'), 6000); assert.equal(step(1, 'collected', 'back'), 200); assert.equal(paid(S, add(T, 1), 'Cash'), 0);
  assert.equal(step(2, 'received', 'ready'), 200); assert.equal(step(2, 'ready', 'collected', 'Cash'), 400, 'a paid order is not paid twice'); assert.equal(step(2, 'ready', 'collected'), 200); step(2, 'collected', 'back'); assert.equal(paid(S, T, 'UPI'), 6000);
  go('/orders/2/void', { void: true }); assert.equal(paid(S, T, 'UPI'), 0); assert.equal(step(2, 'ready', 'collected'), 409);
  assert.equal(go('/orders', { ...order('c'), tel: '98765432101' })[0], 400); assert.equal(S.bills.length, 2);
});
test('a day that was counted never changes: going back and cancelling later', () => {
  const [S, go] = shop(), T2 = add(T, 1), step = (no, from, to, pay, t) => go(`/orders/${no}/step`, { from, to, pay }, t)[0];
  go('/orders', order('a')); step(1, 'received', 'ready'); step(1, 'ready', 'collected', 'Cash');
  assert.equal(step(1, 'collected', 'back', undefined, T2), 200); assert.equal(paid(S, T, 'Cash'), 6000, 'still paid'); assert.equal(step(1, 'ready', 'collected', undefined, T2), 200);
  assert.equal(go('/orders/1/void', { void: true }, T2)[0], 200); assert.deepEqual([paid(S, T, 'Cash'), paid(S, T2, 'Cash')], [6000, -6000]);
  assert.equal(go('/orders/1/void', { void: false }, T2)[0], 200, 'a mistake can be undone the same day'); assert.equal(paid(S, T2, 'Cash'), 0);
  go('/orders/1/void', { void: true }, T2); assert.equal(go('/orders/1/void', { void: false }, add(T, 2))[0], 409); assert.equal(paid(S, T2, 'Cash'), -6000);
  go('/orders', order('b')); go('/orders/2/void', { void: true }); assert.equal(go('/orders/2/void', { void: false }, T2)[0], 200, 'an unpaid order can come back any day');
});
test('told on WhatsApp is remembered only while the order is ready', () => {
  const [S, go] = shop(), told = () => { go('/orders/1/told', {}); return S.bills[0].told; };
  go('/orders', order('a')); assert.equal(told(), undefined); go('/orders/1/step', { from: 'received', to: 'ready' }); assert.equal(told(), T);
  go('/orders/1/step', { from: 'ready', to: 'back' }); assert.deepEqual([S.bills[0].st, S.bills[0].told], ['received', undefined]);
});
test('300 made-up shops: totals match a plain sum, and a backup keeps them', () => {
  let seed = 1; const r = n => (seed = seed * 48271 % 2147483647) % n, pick = l => l[r(l.length)]; // the same shops on every run
  for (let run = 0; run < 300; run++) {
    const [S, go] = shop(), first = add(T, -9); let t = T; go('/days/' + first, { open: '1000000' });
    for (let i = 0; i < 120; i++) {
      if (!r(6)) t = add(t, 1 + r(3));
      const x = S.bills.length ? pick(S.bills) : { no: 1 }, g = pick(ITEMS), cat = pick(CATS), step = (to, pay) => go(`/orders/${x.no}/step`, { from: x.st, to, pay }, t);
      const [status] = [
        () => go('/orders', { key: 'k' + i, who: pick(['Meena', 'ரவி', 'O\'Neil <b>']), tel: pick(['', '9876543210']), due: add(t, r(5)), pay: pick(['', 'Cash', 'UPI']), items: [{ g, v: pick(SERVICES), q: g == 'Clothes by kg' ? pick(['2,5', '0.125']) : pick(['1', '9999']), p: pick(['20', '62.5', '99999']) }] }, t),
        () => step('ready'), () => step('collected', x.pay ? undefined : pick(['Cash', 'UPI'])), () => step('back'),
        () => go(`/orders/${x.no}/void`, { void: !r(2) }, t),
        () => go('/spend/' + ID.slice(0, -3) + String(i).padStart(4, '0'), { cat, who: WHO[cat] ? 'Raju' : '', date: add(t, -r(3)), from: pick(['drawer', 'bank']), amt: pick(['10', '5.5']) }, t),
        // every second shop also counts its box now and then
        () => run % 2 ? go('/days/' + add(t, -r(3)), { [pick(['open', 'count'])]: pick(['', '500', '12.5']) }, t) : [200],
      ][r(7)]();
      assert([200, 400, 404, 409].includes(status));
    }
    const a = report(S, first, t), plus = (l, f) => l.reduce((s, x) => s + f(x), 0), kept = pay => plus(S.bills.filter(b => b.pay == pay && !b.void), total), where = 'shop ' + run;
    assert.deepEqual([a.cash, a.upi, a.spend], [kept('Cash'), kept('UPI'), plus(S.spend, x => x.amt)], where);
    assert.equal(plus(a.customers, c => c.Cash + c.UPI), a.sales, where); assert.equal(plus(a.groups, x => x[1]), a.spend, where);
    if (run % 2 == 0) assert.equal(day(S, t).expected, 100000000 + kept('Cash') - plus(S.spend.filter(x => x.from == 'drawer'), x => x.amt), where + ', cash in the box');
    assert.deepEqual(report(fromBackup(toBackup(S, t)).S, first, t), a, where + ', after a backup');
  }
});
test('cash given and change stand on the order, and sales count only the bill', () => {
  const [S, go] = shop(), step = (from, to, x, t) => go('/orders/1/step', { from, to, ...x }, t), x = () => S.bills[0];
  go('/orders', order('a')); step('received', 'ready');
  assert.deepEqual(step('ready', 'collected', { pay: 'Cash', gave: '50' }), [400, { error: 'This is ₹10 less than the bill.', err: undefined }]); assert.equal(step('ready', 'collected', { pay: 'Cash', gave: 'x' })[0], 400); assert.equal(x().st, 'ready');
  for (const [pay, gave, kept] of [['Cash', '200', 20000], ['Cash', '', undefined], ['Cash', undefined, undefined], ['Cash', '60', undefined], ['UPI', '50', undefined], ['UPI', '200', undefined]]) {
    assert.equal(step('ready', 'collected', { pay, gave })[0], 200); assert.deepEqual([x().gave, paid(S, T, pay)], [kept, 6000], pay + gave); step('collected', 'back'); assert.deepEqual([x().gave, x().pay], [undefined, undefined]);
  }
  assert.equal(go('/orders', { ...order('b', 'Cash'), gave: '50' })[1].err.gave, 'This is ₹10 less than the bill.'); assert.equal(S.bills.length, 1);
  go('/orders', { ...order('b', 'Cash'), gave: '100' }); go('/orders', { ...order('c', 'UPI'), gave: '100' }); go('/orders', { ...order('d'), gave: '100' }); assert.deepEqual(S.bills.map(b => b.gave), [undefined, 10000, undefined, undefined]); assert.equal(day(S, T).cash, 6000);
  const text = toBackup(S, T); assert.equal(fromBackup(text).S.bills[1].gave, 10000); for (const f of [b => b.gave = 100, b => b.gave = '<b>', b => b.pay = 'UPI']) { const j = JSON.parse(text); f(j.bills[1]); assert.equal(fromBackup(JSON.stringify(j)), null, String(f)); }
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
test('an order is changed until it is paid, and never after', () => {
  const [S, go] = shop(), put = (no, x, t) => go('/orders/' + no, { ...order('z'), ...x }, t)[0];
  go('/orders', order('a')); go('/orders', order('b', 'Cash'));
  assert.equal(put(1, { who: 'Asha', tel: '', items: [{ g: 'Chudi', v: 'Wash', q: '2', p: '45.50' }] }), 200);
  assert.deepEqual([S.bills[0].who, S.bills[0].tel, S.bills[0].items, S.bills[0].st, S.bills[0].date, S.bills[0].key], ['Asha', '', [{ s: 'Chudi, wash', q: 2, p: 4550 }], 'received', T, 'a']);
  assert.equal(put(1, {}, add(T, 9)), 200, 'a ready day that has passed may stay'); assert.equal(put(1, { due: add(T, 3) }, add(T, 9)), 400, 'but not a new day in the past');
  assert.equal(put(1, { who: '' }), 400); assert.equal(put(2, {}), 409, 'paid'); go('/orders/1/void', { void: true }); assert.equal(put(1, {}), 409, 'cancelled'); assert.equal(put(9, {}), 404);
  assert.equal(paid(S, T, 'Cash'), 6000);
});
test('an old electricity and water entry stays in the reports and in a backup', () => {
  const [S, go] = shop(), sp = { cat: 'Electricity and water', amt: '900', date: T, from: 'bank', who: '', note: '' };
  assert.equal(go('/spend/' + ID + 1, sp)[0], 400, 'not for new entries');
  S.spend.push({ id: ID + 1, date: T, cat: sp.cat, who: '', amt: 90000, from: 'bank', note: '' }); for (const [i, cat] of ['Electricity', 'Water', 'Tea'].entries()) assert.equal(go('/spend/' + ID + (i + 2), { ...sp, cat })[0], 200);
  const { S: B } = fromBackup(toBackup(S, T)); assert.equal(B.spend.length, 4); assert.equal(report(B, T, T).spend, 360000); assert.equal(report(B, T, T).groups.length, 4);
});
test('finding an order', () => {
  const b = (no, who, tel = '') => ({ no, who, tel }), l = [b(1, 'Meena', '9876543210'), b(2, 'Arjun', '9000000012'), b(12, 'meenakshi'), b(13, 'முருகன்')], nos = q => find(l, q).map(x => x.no);
  assert.deepEqual(nos('MEENA'), [12, 1]); assert.deepEqual(nos('12'), [12]); assert.deepEqual(nos('+91 98765 43210'), [1]); assert.deepEqual(nos('0012'), [2]); assert.deepEqual(nos('முரு'), [13]); assert.deepEqual(nos('xyz'), []);
});
