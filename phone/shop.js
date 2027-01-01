// What the online server does, but inside the phone. S is everything the shop has. Changes S and returns [status, answer].
import { backOn, checkGave, checkOrder, checkSpend, isDate, ITEMS, label, parse, SERVICES, total, CATS, OLD_CATS } from '../public/rules.js';

export const empty = () => ({ from: '2000-01-01', version: 'phone', local: true, tz: 'Asia/Kolkata', daily: true, bills: [], spend: [], days: {} });
const no = (status, error, err) => [status, { error, err }], FIX = 'Not saved. Please fix the boxes marked in red.', WRONG = 'Something went wrong. Please try again.';

export function change(S, url, b, t) {
  const [, , what, id, act] = url.split('?')[0].split('/'), x = S.bills.find(x => x.no == id);
  if (what == 'state') return [200, S];
  if (what == 'orders' && !id) {
    const { ok, err, value: v } = checkOrder(b, t); if (!ok) return no(400, FIX, err);
    if (!S.bills.some(y => y.key == b.key)) {
      S.bills.push({ key: b.key, no: (S.bills.at(-1)?.no ?? 0) + 1, date: t, due: v.due, who: v.who, tel: v.tel, items: v.items, st: 'received', void: false, atPickup: false, ...(v.pay && { pay: v.pay, paidOn: t }), ...(v.gave && { gave: v.gave }) });
    }
  } else if (what == 'orders') {
    if (!x) return no(404, 'Order not found.');
    if (!act) {
      if (x.void || x.pay) return no(409, 'This order was changed. Look at it again.');
      const { ok, err, value: v } = checkOrder(b, t, x.due); if (!ok) return no(400, FIX, err);
      Object.assign(x, { who: v.who, tel: v.tel, due: v.due, items: v.items });
    } else if (act == 'void') {
      if (x.void && !b.void && backOn(x) && backOn(x) != t) return no(409, 'The money was given back on another day. Please make a new order.');
      if (x.void != b.void) Object.assign(x, { void: b.void, voidOn: b.void ? t : undefined });
    }
    else if (act == 'told') { if (x.st == 'ready' && !x.void) x.told = t; }
    else if (x.void || x.st != b.from) return no(409, 'This order was changed. Look at it again.');
    else if (b.to == 'ready' && x.st == 'received') x.st = 'ready';
    else if (b.to == 'collected' && x.st == 'ready' && (x.pay ? !b.pay : ['Cash', 'UPI'].includes(b.pay))) {
      const { err, gave } = b.pay == 'Cash' ? checkGave(b.gave, total(x)) : {}; if (err) return no(400, err);
      Object.assign(x, { st: 'collected', done: t }, !x.pay && { pay: b.pay, paidOn: t, atPickup: true, ...(gave && { gave }) });
    }
    // going back also removes a payment taken when collecting, but only on the same day: a day that was counted never changes
    else if (b.to == 'back' && x.st == 'collected') Object.assign(x, { st: 'ready', done: undefined, told: undefined }, x.atPickup && { atPickup: false }, x.atPickup && x.paidOn == t && { pay: undefined, paidOn: undefined, gave: undefined });
    else if (b.to == 'back' && x.st == 'ready') Object.assign(x, { st: 'received', told: undefined });
    else return no(400, WRONG);
  } else if (what == 'spend' && act == 'deleted') {
    // only the last deleted entry is kept, for Undo
    if (b.deleted) { S.gone = S.spend.find(y => y.id == id) ?? S.gone; S.spend = S.spend.filter(y => y.id != id); }
    else if (S.gone?.id == id) { S.spend.push(S.gone); delete S.gone; }
  } else if (what == 'spend') {
    const { ok, err, value } = checkSpend(b, t); if (!ok) return no(400, FIX, err);
    S.spend = S.spend.filter(y => y.id != id).concat({ id, ...value });
  } else if (what == 'days') {
    if (!isDate(id) || id > t) return no(400, 'Not saved. Choose another day.');
    if (Object.values(b).some(v => parse(v) === undefined)) return no(400, 'Not saved. Use only numbers, like 1200 or 1200.50.');
    const d = S.days[id] ??= {}; for (const k of ['open', 'count']) if (k in b) d[k] = parse(b[k]);
  } else if (what == 'daily') S.daily = b.on === true;
  else return no(404, WRONG);
  return [200, S];
}

export const toBackup = (S, t) => JSON.stringify({ app: 'foldr', saved: t, daily: S.daily, bills: S.bills, spend: S.spend, days: S.days });
// A backup file may be cut short, changed, or not ours. Every value is checked, and one wrong value refuses the whole file (null).
export function fromBackup(text) {
  const must = (v, ok) => { if (!ok) throw new Error('bad backup'); return v; };
  const date = v => must(v, isDate(v)), maybe = v => v == null ? undefined : date(v), whole = v => must(v, Number.isSafeInteger(v) && v >= 0), str = (v, n) => must(v, typeof v == 'string' && v.length <= n), one = (v, l) => must(v, l.includes(v)), yes = v => must(v, typeof v == 'boolean');
  const NAMES = ITEMS.flatMap(g => SERVICES.map(v => label(g, v))), pay = v => v == null ? undefined : one(v, ['Cash', 'UPI']);
  try {
    const j = JSON.parse(text), S = empty(); must(j, j.app == 'foldr');
    S.daily = yes(j.daily);
    S.bills = j.bills.map(b => ({
      key: str(b.key, 40), no: must(whole(b.no), b.no > 0), date: date(b.date), due: date(b.due), who: str(b.who, 60), tel: must(b.tel, /^(\d{10})?$/.test(b.tel)),
      items: must(b.items, b.items.length > 0).map(x => ({ s: one(x.s, NAMES), q: whole(x.q), p: whole(x.p), ...(x.u != null && { u: one(x.u, ['kg']) }) })),
      st: one(b.st, ['received', 'ready', 'collected']), void: yes(b.void), voidOn: maybe(b.voidOn), atPickup: yes(b.atPickup), pay: pay(b.pay), paidOn: maybe(b.paidOn), gave: b.gave == null ? undefined : must(whole(b.gave), b.pay == 'Cash' && b.gave > total(b)), done: maybe(b.done), told: maybe(b.told),
    })).sort((a, b) => a.no - b.no);
    must(0, new Set(S.bills.map(b => b.no)).size == S.bills.length);
    S.spend = j.spend.map(x => ({ id: must(x.id, /^[0-9a-f-]{36}$/.test(x.id)), date: date(x.date), cat: one(x.cat, [...CATS, ...OLD_CATS]), who: str(x.who, 60), amt: whole(x.amt), from: one(x.from, ['bank', 'drawer']), note: str(x.note, 80) }));
    for (const [d, r] of Object.entries(j.days)) S.days[date(d)] = { ...(r.open != null && { open: whole(r.open) }), ...(r.count != null && { count: whole(r.count) }) };
    return { S, saved: date(j.saved) };
  } catch { return null; }
}
