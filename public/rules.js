// The shop's rules. The phone and the server both use this file, so they always agree.
export const ITEMS = ['Shirt', 'Pant', 'Saree', 'Chudi', 'Clothes by kg', 'Other'];
export const SERVICES = ['Iron', 'Wash and iron', 'Wash'];
export const CATS = ['Rent', 'Salary', 'Supplies', 'Petrol', 'Tea', 'Electricity', 'Water', 'Other'];
// one button until version 1.9: old entries keep it, new ones cannot use it
export const OLD_CATS = ['Electricity and water'];
export const WHO = { Salary: 'Employee name', Other: 'What was it for?' };

// Dates are 'YYYY-MM-DD' text; noon avoids clock-change problems.
export const D = s => { const [y, m, d] = s.split('-'); return new Date(y, m - 1, d, 12); };
export const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
export const addM = (s, n) => { const d = D(s); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1, 12)); };
export const isDate = s => typeof s == 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(D(s)) == s;
export const todayIn = (tz, now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export const fmt = (s, o) => D(s).toLocaleDateString('en-GB', o);
export const nice = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' });
// the first and last day of the week (Monday to Sunday) or month that holds the day
export function range(mode, at) {
  if (mode == 'month') return [addM(at, 0), add(addM(at, 1), -1)];
  const a = add(at, -(D(at).getDay() + 6) % 7);
  return [a, add(a, 6)];
}

// Money is whole paise. parse: undefined = not a valid amount, null = left empty.
export const parse = v => {
  v = String(v ?? '').trim();
  if (!v) return null;
  // 1,200 and 1,20,000 are whole rupees; 62,50 stays 62.50
  if (/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d{1,2})?$/.test(v)) v = v.replaceAll(',', '');
  if (!/^\d{1,9}([.,]\d{1,2})?$/.test(v)) return;
  const [a, b = ''] = v.split(/[.,]/);
  return +a * 100 + +b.padEnd(2, '0');
};
export const plain = c => c == null ? '' : (c / 100).toFixed(2);
// what stands in a box to type in, and on the screen: paise only when there are some
export const short = c => plain(c).replace('.00', '');
export const money = c => (c / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: c % 100 ? 2 : 0 });
export const sum = (a, f) => a.reduce((t, x) => t + (f(x) || 0), 0);
export const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');

// Weight is whole grams (u: 'kg') with a price per kg.
export const amount = x => x.u ? Math.round(x.q * x.p / 1000) : x.q * x.p;
export const qty = x => x.u ? x.q / 1000 + ' kg' : x.q;
export const total = b => sum(b.items, amount);
export const isKg = g => g == 'Clothes by kg';
export const label = (g, v) => g + ', ' + v.toLowerCase();

const text = v => typeof v == 'string' ? v.trim() : '';
const word = v => /\p{L}/u.test(v);
export const telBad = v => v && !/^\d{10}$/.test(v) ? 'Type exactly 10 numbers. You typed ' + v.replace(/\D/g, '').length + '.' : '';
export const priceBad = v => { const p = parse(v); return p === undefined ? 'Use only numbers, like 60 or 62.50.' : p ? '' : 'Type a price above zero.'; };

// cash the customer gives, typed by the owner; an empty box or the exact amount needs no change, so nothing is kept
export function checkGave(v, bill) {
  const p = parse(v);
  return { err: p === undefined ? 'Use only numbers, like 200.' : p != null && p < bill ? `This is ${money(bill - p)} less than the bill.` : '', gave: p > bill ? p : undefined };
}
export const changeText = b => b.gave ? [`Cash given: ${money(b.gave)}`, `Change: ${money(b.gave - total(b))}`] : [];

// Both checks take what was typed. ok is false when any message in err is not empty.
// dueWas: the day an order being changed already had; it may stay, also when it has passed.
export function checkOrder(raw, today, dueWas) {
  const who = text(raw.who), tel = text(raw.tel), due = text(raw.due), rows = Array.isArray(raw.items) ? raw.items.slice(0, 50) : [];
  const err = {
    who: !who ? 'Type the customer name.' : who.length > 60 ? 'This name is too long.' : word(who) ? '' : 'The name needs letters, not only numbers.',
    tel: telBad(tel),
    items: [],
    none: rows.length ? '' : 'Not saved. Add at least one item.',
    due: !isDate(due) ? 'Choose the day it will be ready.' : due < today && due != dueWas ? 'This day is in the past.' : due > add(today, 365) ? 'This is more than a year away. Check the year.' : '',
  };
  const items = rows.map(r => {
    const q = text(r?.q), kg = isKg(r?.g), known = ITEMS.includes(r?.g) && SERVICES.includes(r?.v);
    const n = (kg ? /^\d{1,3}([.,]\d{1,3})?$/ : /^\d{1,4}$/).test(q) ? +q.replace(',', '.') : 0;
    err.items.push({ q: !known ? 'Choose the item again.' : n ? '' : kg ? 'Type the weight in kg, like 2.5.' : 'Type a whole number, like 3.', p: priceBad(r?.p) });
    return known && { s: label(r.g, r.v), q: kg ? Math.round(n * 1000) : n, p: parse(r.p), ...(kg && { u: 'kg' }) };
  });
  const pay = ['Cash', 'UPI'].includes(raw.pay) ? raw.pay : null, right = err.items.every(e => !e.q && !e.p);
  const cash = pay == 'Cash' && right ? checkGave(raw.gave, total({ items })) : { err: '' }; err.gave = cash.err;
  return { err, ok: !err.who && !err.tel && !err.due && !err.none && !err.gave && right, value: { who, tel, due, items, pay, gave: cash.gave } };
}
export function checkSpend(raw, today) {
  const cat = raw.cat, date = text(raw.date), note = text(raw.note).slice(0, 80), who = WHO[cat] ? text(raw.who).slice(0, 60) : '';
  const err = {
    cat: CATS.includes(cat) ? '' : 'Choose what it was for.',
    who: !WHO[cat] || word(who) ? '' : cat == 'Salary' ? 'Type the employee name.' : 'Type what it was for, so you remember later.',
    amt: priceBad(raw.amt).replace('a price', 'an amount'),
    date: !isDate(date) ? 'Choose a date.' : date > today ? 'This day has not come yet.' : date < add(today, -365) ? 'This is more than a year ago. Check the year.' : '',
  };
  if (!['drawer', 'bank'].includes(raw.from)) err.from = 'Choose where the money came from.';
  return { err, ok: !Object.values(err).some(Boolean), value: { cat, who, amt: parse(raw.amt), date, from: raw.from, note } };
}

// S = { bills, spend, days }. A sale counts on the day it was paid; cancelled orders count for nothing.
// money given back for a cancelled order counts on the day it was given back, so a day that was already counted never changes
export const backOn = b => b.void && b.pay ? b.voidOn ?? b.paidOn : undefined;
const back = (S, d, pay) => sum(S.bills.filter(b => backOn(b) == d && b.paidOn != d && b.pay == pay), total);
export const paid = (S, d, pay) => sum(S.bills.filter(b => b.paidOn == d && backOn(b) != d && b.pay == pay), total) - back(S, d, pay);
// cash that came into the box, less what was spent from it, on the days from a to b
const moved = (S, a, b) => {
  const inside = d => d >= a && d <= b;
  return sum(S.bills.filter(x => x.pay == 'Cash'), x => total(x) * (inside(x.paidOn) - inside(backOn(x)))) - sum(S.spend.filter(x => x.from == 'drawer' && inside(x.date)), x => x.amt);
};
// the last day before d on which somebody typed what was in the box
export const lastTyped = (S, d) => Object.keys(S.days).filter(k => k < d && (S.days[k].count ?? S.days[k].open) != null).sort().pop();
// what the box starts the day with: the last count, and the cash of the days since then that nobody counted
function boxStart(S, d) {
  const k = lastTyped(S, d); if (!k) return 0;
  const { open, count } = S.days[k];
  return Math.max(0, (count ?? open) + moved(S, count == null ? k : add(k, 1), add(d, -1)));
}
export function day(S, d) {
  const r = S.days[d] || {};
  const open = r.open ?? boxStart(S, d), count = r.count ?? null;
  const [drawer, bank] = ['drawer', 'bank'].map(k => sum(S.spend.filter(x => x.date == d && x.from == k), x => x.amt));
  const cash = paid(S, d, 'Cash'), upi = paid(S, d, 'UPI'), expected = open + cash - drawer;
  return { open, count, cash, upi, back: back(S, d, 'Cash'), backUpi: back(S, d, 'UPI'), drawer, bank, expected, diff: count == null ? null : count - expected };
}
export function report(S, a, b) {
  const items = S.spend.filter(x => x.date >= a && x.date <= b), rows = [], customers = {}, groups = {};
  for (let d = a; d <= b; d = add(d, 1)) {
    const spend = sum(items.filter(x => x.date == d), x => x.amt);
    if (S.days[d] || spend || S.bills.some(x => x.pay && (x.paidOn == d) != (backOn(x) == d))) { const r = day(S, d); rows.push({ d, ...r, spend, diff: r.expected < 0 ? null : r.diff, box: !!(S.days[d] || r.cash || r.back || r.drawer) }); }
  }
  // the same phone number is the same customer; without a phone, the same name is
  const inside = d => d >= a && d <= b;
  for (const x of S.bills) if (inside(x.paidOn) != inside(backOn(x))) {
    const c = customers[x.tel || x.who.toLowerCase()] ??= { who: x.who, n: 0, Cash: 0, UPI: 0 };
    if (inside(x.paidOn)) { c.n++; c[x.pay] += total(x); } else c[x.pay] -= total(x);
  }
  for (const x of items) { const k = x.cat + (x.who ? ', ' + x.who : ''); groups[k] = (groups[k] || 0) + x.amt; }
  const T = {}; for (const k of ['cash', 'upi', 'spend', 'diff']) T[k] = sum(rows, r => r[k]);
  return {
    rows, ...T, sales: T.cash + T.upi, left: T.cash + T.upi - T.spend, salary: sum(items.filter(x => x.cat == 'Salary'), x => x.amt),
    groups: Object.entries(groups).sort((x, y) => y[1] - x[1]), customers: Object.values(customers).sort((x, y) => y.Cash + y.UPI - x.Cash - x.UPI),
  };
}
export const signed = c => c == null ? 'Not counted' : (c > 0 ? '+' : '') + money(c);

export const billText = (b, link) => `🧾 Foldr bill no. ${b.no}\n${fmt(b.paidOn || b.date, { day: 'numeric', month: 'long', year: 'numeric' })}\nCustomer: ${b.who}\n\n${b.items.map(x => `${x.s}: ${qty(x)} x ${money(x.p)} = ${money(amount(x))}`).join('\n')}\n\nTotal: ${money(total(b))} 💰\n${b.pay ? ['Paid by ' + b.pay + ' ✅', ...changeText(b)].join('\n') : 'To pay when collecting'}${link ? '\nSee your bill: ' + link : ''}\nThank you! 🙏`;
export const readyText = b => `Hello ${b.who} 👋\nYour clothes are ready 👕✨\nTotal: ${money(total(b))} ${b.pay ? '(already paid ✅)' : '💰'}\nPlease come and collect them. Thank you! 🙏\nFoldr`;
// what was typed in "Find an order": part of a name, 4 or more numbers of a phone, or the whole order number
export function find(bills, text) {
  const q = text.trim().toLowerCase(), n = /^[\d\s+-]+$/.test(q) ? q.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '') : '';
  return bills.filter(b => b.who.toLowerCase().includes(q) || n && (String(b.no) == n || n.length > 3 && b.tel.includes(n))).sort((a, b) => (b.no == n) - (a.no == n) || b.no - a.no);
}
// opens the customer's chat when it is an Indian mobile number, otherwise WhatsApp asks who to send to
export const waNo = b => /^[6-9]\d{9}$/.test(b.tel) ? '91' + b.tel : '';
export const wa = (b, msg) => `https://wa.me/${waNo(b)}?text=${encodeURIComponent(msg)}`;
export const billTable = b => `<table><thead><tr><th>Item<th>Qty<th>Price<th>Amount</thead><tbody>${b.items.map(x => `<tr><td>${esc(x.s)}<td>${qty(x)}<td>${money(x.p)}<td>${money(amount(x))}`).join('')}</tbody><tfoot><tr><td colspan="2">Total<td colspan="2">${money(total(b))}</tfoot></table>`;
