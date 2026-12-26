// The demo runs the real screens with made-up orders kept in this browser, in place of the server.
{
  const KEY = 'foldr-demo-2', t = todayIn('Asia/Kolkata'), it = (s, q, p, u) => ({ s, q, p, ...(u && { u }) });
  const sample = () => {
    const s = { from: '2000-01-01', version: 'demo', tz: 'Asia/Kolkata', daily: true, bills: [], spend: [], days: {}, prices: {} }, first = addM(t, -1), who = ['Meena', 'Arjun', 'Fatima', 'Joseph', 'Lakshmi', 'Karthik', 'Divya'];
    const sp = (date, cat, amt, from, note = '', w = '') => date <= t && s.spend.push({ id: crypto.randomUUID(), date, cat, amt, from, note, who: w });
    const bill = x => s.bills.push({ no: s.bills.length + 1, token: 'demo', tel: '', void: false, atPickup: false, ...x });
    for (const m of [first, addM(t, 0)]) { sp(m, 'Rent', 600000, 'bank', 'Shop rent'); sp(add(m, 4), 'Salary', 800000, 'bank', '', 'Asha'); sp(add(m, 4), 'Salary', 700000, 'bank', '', 'Ravi'); sp(add(m, 9), 'Electricity and water', 142000, 'bank'); }
    let n = 0;
    for (let d = first; d <= t; d = add(d, 1), n++) {
      if (D(d).getDay() == 0 && d != t) continue;
      const buy = n % 6 == 3 || d == t ? 18500 + n % 4 * 3000 : 0; let got = 0;
      if (buy) sp(d, 'Supplies', buy, 'drawer', 'Detergent and hangers');
      for (let i = 0; i < 4; i++) {
        const c = 5 + (n + i) % 4, items = [[it('Shirt, wash and iron', c, 4000), it('Saree, iron', c, 6000), it('Clothes by kg, wash and iron', c * 1000 - 500, 8000, 'kg'), it('Pant, iron', c, 2500)][i]];
        if (i % 2) items.push(it('Shirt, iron', 8 + n % 4, 2000)); else got += sum(items, amount);
        bill({ date: add(d, -2), due: d, who: who[(n * 3 + i) % 7], items, st: 'collected', pay: i % 2 ? 'UPI' : 'Cash', paidOn: d, done: d, atPickup: true });
      }
      s.days[d] = { open: 100000, count: d == t ? null : 100000 + got - buy + (n % 7 == 4 ? -1500 : n % 11 == 6 ? 500 : 0) };
    }
    for (const [w, ago, due, st, items, tel = ''] of [['Lakshmi', 3, -1, 'received', [it('Saree, wash and iron', 2, 9000)], '9000000001'], ['Joseph', 1, 0, 'received', [it('Shirt, iron', 6, 2000), it('Pant, iron', 4, 2500)]], ['Fatima', 0, 2, 'received', [it('Clothes by kg, wash and iron', 3500, 8000, 'kg')], '9000000002'], ['Arjun', 2, 0, 'ready', [it('Shirt, wash and iron', 5, 4000)], '9000000003'], ['Divya', 2, 0, 'ready', [it('Saree, iron', 3, 6000)]]])
      bill({ date: add(t, -ago), due: add(t, due), who: w, tel, items, st });
    for (const b of s.bills) for (const x of b.items) s.prices[x.s] = x.p;
    return s;
  };
  let S; try { S = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage may be blocked */ } S ??= sample();
  const answer = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  window.fetch = async (url, o) => {
    const [, what, id, act] = url.replace(/^\/api/, '').split('?')[0].split('/'), b = o.body && JSON.parse(o.body), x = S.bills.find(x => x.no == id);
    if (what == 'auth') { S = sample(); }
    if (what == 'orders' && !id) {
      const { ok, err, value: v } = checkOrder(b, t); if (!ok) return answer({ error: 'Not saved.', err }, 400);
      if (!S.bills.some(y => y.key == b.key)) S.bills.push({ key: b.key, token: 'demo', no: S.bills.length + 1, date: t, due: v.due, who: v.who, tel: v.tel, items: v.items, st: 'received', void: false, atPickup: false, ...(v.pay && { pay: v.pay, paidOn: t }) });
      for (const i of v.items) S.prices[i.s] = i.p;
    }
    if (act == 'void') Object.assign(x, { void: b.void, voidOn: b.void ? t : undefined });
    if (act == 'told') x.told = t;
    if (act == 'step') {
      if (b.to == 'back') { if (x.st == 'collected' && x.atPickup) Object.assign(x, { pay: undefined, paidOn: undefined, atPickup: false }); Object.assign(x, { done: undefined, told: undefined, st: x.st == 'collected' ? 'ready' : 'received' }); }
      else { x.st = b.to; if (b.to == 'collected') { x.done = t; if (b.pay) Object.assign(x, { pay: b.pay, paidOn: t, atPickup: true }); } }
    }
    if (what == 'spend' && !act) {
      const { ok, err, value } = checkSpend(b, t); if (!ok) return answer({ error: 'Not saved.', err }, 400);
      S.spend = S.spend.filter(y => y.id != id).concat({ id, ...value });
    }
    if (act == 'deleted') { S.gone ??= {}; if (b.deleted) { S.gone[id] = S.spend.find(y => y.id == id); S.spend = S.spend.filter(y => y.id != id); } else S.spend.push(S.gone[id]); }
    if (what == 'days') { const d = S.days[id] ??= {}; for (const k in b) d[k] = parse(b[k]); }
    if (what == 'daily') S.daily = b.on;
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* the demo still works until it is closed */ }
    return answer(S);
  };
}
