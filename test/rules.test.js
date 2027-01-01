import { test } from 'node:test';
import A from 'node:assert/strict';
import { amount, billText, checkOrder, checkSpend, day, money, parse, range, readyText, report, signed, todayIn, wa, waNo } from '../public/rules.js';

const o = (no, p, x) => ({ no, who: 'C' + no, tel: '', items: [{ s: 'Shirt, iron', q: 1, p }], date: '2026-03-01', ...x });
const S = {
  bills: [
    o(1, 60000, { pay: 'Cash', paidOn: '2026-03-10' }), o(2, 40000, { pay: 'UPI', paidOn: '2026-03-12' }), o(3, 30000), o(4, 25000, { pay: 'Cash', paidOn: '2026-03-10', void: true }),
    o(5, 9900, { date: '2026-03-31', pay: 'Cash', paidOn: '2026-04-01' }), // handed in one month, paid in the next
  ],
  spend: [{ date: '2026-03-10', cat: 'Supplies', who: '', amt: 15000, from: 'drawer' }, { date: '2026-03-01', cat: 'Rent', who: '', amt: 50000, from: 'bank' }, { date: '2026-03-05', cat: 'Salary', who: 'Asha', amt: 20000, from: 'bank' }],
  days: { '2026-03-10': { open: 100000, count: 144000 } },
};
test('worked example', () => {
  const r = report(S, '2026-03-01', '2026-03-31');
  A.deepEqual([r.cash, r.upi, r.sales, r.spend, r.left, r.salary, r.diff], [60000, 40000, 100000, 85000, 15000, 20000, -1000]);
  for (const k of ['cash', 'upi', 'spend']) A.equal(r.rows.reduce((t, x) => t + x[k], 0), r[k]);
  const x = r.rows.find(x => x.d == '2026-03-10'); A.equal(x.expected, 145000); A.equal(x.count, 144000);
  const d = day(S, '2026-03-10'); A.equal(d.expected, 145000); A.equal(d.diff, -1000);
  A.equal(day(S, '2026-03-11').open, 144000); // this morning starts from the last count
  A.equal(day(S, '2026-03-11').diff, null);
  A.equal(report(S, '2026-04-01', '2026-04-30').cash, 9900);
});
test('a day that nobody counted is not lost', () => {
  const S = { days: { '2026-03-10': { open: 0, count: 100000 }, '2026-03-13': { open: 20000 } }, bills: [o(1, 50000, { pay: 'Cash', paidOn: '2026-03-11' }), o(2, 7000, { pay: 'UPI', paidOn: '2026-03-11' }), o(3, 3000, { pay: 'Cash', paidOn: '2026-03-10' }), o(4, 1000, { pay: 'Cash', paidOn: '2026-03-13' }), o(5, 900, { pay: 'Cash', paidOn: '2026-03-11', void: true, voidOn: '2026-03-12' })], spend: [{ date: '2026-03-12', cat: 'Tea', who: '', amt: 2000, from: 'drawer' }, { date: '2026-03-12', cat: 'Rent', who: '', amt: 9000, from: 'bank' }] };
  A.equal(day(S, '2026-03-11').open, 100000); A.equal(day(S, '2026-03-12').open, 150900); A.equal(day(S, '2026-03-14').open, 21000, 'from the typed morning cash');
  delete S.days['2026-03-13']; A.equal(day(S, '2026-03-13').open, 148000);
  S.days['2026-03-13'] = { count: 149000 }; A.equal(day(S, '2026-03-13').diff, 0);
  S.spend.push({ date: '2026-03-12', cat: 'Salary', who: 'Ravi', amt: 900000, from: 'drawer' }); A.equal(day(S, '2026-03-13').open, 0, 'never less than nothing');
});
test('money given back counts on the day it is given back', () => {
  const at = (paidOn, voidOn) => o(9, 60000, { pay: 'Cash', paidOn, void: true, voidOn }), S = { days: { '2026-03-10': { open: 0, count: 60000 } }, spend: [], bills: [at('2026-03-10', '2026-04-02')] };
  let d = day(S, '2026-03-10'); A.deepEqual([d.cash, d.back, d.diff], [60000, 0, 0], 'the counted day stays right');
  d = day(S, '2026-04-02'); A.deepEqual([d.cash, d.back, d.expected], [-60000, 60000, 0]);
  const m = (a, b) => { const r = report(S, a, b), c = r.customers[0]; return [r.cash, r.rows.length, c?.n, c?.Cash]; };
  A.deepEqual(m('2026-03-01', '2026-03-31'), [60000, 1, 1, 60000]); A.deepEqual(m('2026-04-01', '2026-04-30'), [-60000, 1, 0, -60000]); A.deepEqual(m('2026-03-01', '2026-04-30'), [0, 2, undefined, undefined]);
  S.days = {}; S.bills = [at('2026-03-10', '2026-03-10'), at('2026-03-11')]; A.deepEqual(m('2026-03-01', '2026-03-31'), [0, 0, undefined, undefined], 'given back on the same day, or an old record without the day');
});
test('customers match by phone, else by name', () => {
  const p = { pay: 'Cash', paidOn: '2026-03-10' }, c = report({ days: {}, spend: [], bills: [o(1, 100, { ...p, who: 'Meena', tel: '9876543210' }), o(2, 100, { ...p, who: 'Meena K', tel: '9876543210' }), o(3, 100, { ...p, who: 'Ravi' }), o(4, 100, { ...p, who: 'ravi' }), o(5, 100, { ...p, who: 'Meena' })] }, '2026-03-01', '2026-03-31').customers;
  A.deepEqual(c.map(x => x.n).sort(), [1, 2, 2]);
});
test('the customer list has the first and last day, and who paid most comes first', () => {
  const at = (no, p, paidOn, pay = 'Cash') => o(no, p, { pay, paidOn }), r = report({ days: {}, spend: [{ date: '2026-03-02', cat: 'Tea', who: '', amt: 100, from: 'bank' }, { date: '2026-03-03', cat: 'Rent', who: '', amt: 900, from: 'bank' }, { date: '2026-03-04', cat: 'Tea', who: '', amt: 200, from: 'bank' }],
    bills: [at(1, 100, '2026-03-01'), at(2, 300, '2026-03-31', 'UPI'), at(3, 200, '2026-03-15'), at(4, 9000, '2026-02-28'), at(5, 9000, '2026-04-01')] }, '2026-03-01', '2026-03-31');
  A.deepEqual(r.customers, [{ who: 'C2', n: 1, Cash: 0, UPI: 300 }, { who: 'C3', n: 1, Cash: 200, UPI: 0 }, { who: 'C1', n: 1, Cash: 100, UPI: 0 }]);
  A.deepEqual(r.groups, [['Rent', 900], ['Tea', 300]]);
});
test('the bill and the messages say the right amounts', () => {
  const b = { no: 7, who: 'Meena', tel: '', date: '2026-03-01', items: [{ s: 'Shirt, iron', q: 3, p: 2000 }, { s: 'Clothes by kg, wash', q: 2500, p: 8050, u: 'kg' }] }, line = t => t.replaceAll('\u00a0', ' ').split('\n');
  A.deepEqual(line(billText(b)), ['🧾 Foldr bill no. 7', '1 March 2026', 'Customer: Meena', '', 'Shirt, iron: 3 x ₹20 = ₹60', 'Clothes by kg, wash: 2.5 kg x ₹80.50 = ₹201.25', '', 'Total: ₹261.25 💰', 'To pay when collecting', 'Thank you! 🙏']);
  const p = line(billText({ ...b, pay: 'UPI', paidOn: '2026-03-04' }, 'https://x/1')); A.equal(p[1], '4 March 2026'); A.deepEqual(p.slice(-3), ['Paid by UPI ✅', 'See your bill: https://x/1', 'Thank you! 🙏']);
  A.deepEqual(line(billText({ ...b, pay: 'Cash', paidOn: '2026-03-04', gave: 50000 })).slice(-4), ['Paid by Cash ✅', 'Cash given: ₹500', 'Change: ₹238.75', 'Thank you! 🙏']);
  A.deepEqual(line(readyText(b)), ['Hello Meena 👋', 'Your clothes are ready 👕✨', 'Total: ₹261.25 💰', 'Please come and collect them. Thank you! 🙏', 'Foldr']); A.equal(line(readyText({ ...b, pay: 'Cash' }))[2], 'Total: ₹261.25 (already paid ✅)');
  A.deepEqual([500, -500, 0, null].map(signed), ['+' + money(500), money(-500), money(0), 'Not counted']);
});
test('weeks, months, and the shop clock', () => {
  A.deepEqual(range('week', '2026-03-01'), ['2026-02-23', '2026-03-01']); // a Sunday ends its week
  A.deepEqual(range('week', '2026-12-31'), ['2026-12-28', '2027-01-03']);
  A.deepEqual(range('month', '2028-02-10'), ['2028-02-01', '2028-02-29']);
  A.equal(todayIn('Asia/Kolkata', new Date('2026-03-31T18:29:59Z')), '2026-03-31');
  A.equal(todayIn('Asia/Kolkata', new Date('2026-03-31T18:30:00Z')), '2026-04-01');
});
test('money and weight', () => {
  A.equal(amount({ q: 2500, p: 8000, u: 'kg' }), 20000);
  A.deepEqual(['62.5', '62,50', '0', '', '1.234', '-1', 'abc', '1,000', '1,20,000.50', '1,2000', '12,34', '1,000,5'].map(parse), [6250, 6250, 0, null, undefined, undefined, undefined, 100000, 12000050, undefined, 1234, undefined]);
  A.match(wa({ tel: '9876543210' }, 'a&b'), /me\/919876543210\?text=a%26b$/);
  A.match(wa({ tel: '' }, 'x'), /me\/\?text=x$/);
  A.deepEqual(['9876543210', '1234567890', ''].map(tel => waNo({ tel })), ['919876543210', '', '']);
});
test('wrong entries in every box', () => {
  const t = '2026-03-10', ok = { who: 'மீனா', tel: '9876543210', due: t, pay: '', items: [{ g: 'Shirt', v: 'Iron', q: '2', p: '20' }] };
  A.equal(checkOrder(ok, t).ok, true);
  for (const [k, bad] of Object.entries({ who: ['', '  ', '55', null, 'a'.repeat(61)], tel: ['987654321', '98765432101', 'abc'], due: ['', '2026-03-09', '2027-03-11', '2026-02-30', 5], items: [[], null, 'x'] }))
    for (const v of bad) A.equal(checkOrder({ ...ok, [k]: v }, t).ok, false, k + ' ' + v);
  for (const [k, bad] of Object.entries({ g: ['Hat', undefined], v: ['Fold'], q: ['', '0', '-1', '1.5', '10000', 3], p: ['', '0', '-1', '1.234', 'x'] }))
    for (const v of bad) A.equal(checkOrder({ ...ok, items: [{ ...ok.items[0], [k]: v }] }, t).ok, false, k + ' ' + v);
  for (const q of ['0', '0.0004', '1000', 'x']) A.equal(checkOrder({ ...ok, items: [{ g: 'Clothes by kg', v: 'Iron', q, p: '80' }] }, t).ok, false, 'kg ' + q);
  const sp = { cat: 'Rent', amt: '500', date: t, from: 'bank', who: '', note: '' };
  A.equal(checkSpend(sp, t).ok, true);
  for (const x of [{ amt: '0' }, { amt: '' }, { amt: '-5' }, { date: '2026-03-11' }, { date: '2025-03-09' }, { cat: 'Tax' }, { cat: 'Salary' }, { cat: 'Other', who: '12' }]) A.equal(checkSpend({ ...sp, ...x }, t).ok, false, JSON.stringify(x));
});
