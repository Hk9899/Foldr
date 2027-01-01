import { add, addM, amount, backOn, billTable, billText, changeText, checkGave, checkOrder, checkSpend, day, esc, find, fmt, isKg, ITEMS, label, lastTyped, money, nice, paid, parse, plain, qty, range, readyText, report, SERVICES, short, signed, sum, telBad, todayIn, total, wa, waNo, WHO } from './rules.js';
import { billPicture } from './picture.js';

const $ = i => document.getElementById(i), on = (i, f, e = 'click') => $(i).addEventListener(e, f);
const SCREENS = ['bills', 'daily', 'spending', 'reports', 'settings'], F = ['open', 'count'];
let S, version, busy = false;
const today = () => todayIn(S.tz), uid = () => crypto.randomUUID();

// ---- choices as pictures ----
const PIC = { Shirt: 'shirt', Pant: 'pant', Saree: 'saree', Chudi: 'chudi', 'Clothes by kg': 'kg', Other: 'other', Iron: 'iron', 'Wash and iron': 'both', Wash: 'wash', Rent: 'shop', Salary: 'person', Supplies: 'soap', Petrol: 'petrol', Tea: 'tea', Electricity: 'bolt', 'Electricity and water': 'bolt', Water: 'water', '': 'later', Cash: 'cash', UPI: 'upi', bank: 'bank', drawer: 'box' };
const SAY = { 'Clothes by kg': 'By kg', '': 'Pays later', Cash: 'Paid cash', UPI: 'Paid UPI' };
const ic = k => `<svg class="ic" aria-hidden="true"><use href="#i-${k}"/></svg>`;
// draws picture buttons for a list; the list keeps the value, so everything else works the same
function pick(s) {
  if (!s.classList.contains('src')) { s.classList.add('src'); s.insertAdjacentHTML('afterend', '<span class="pick" aria-hidden="true"></span>'); s.addEventListener('change', () => pick(s)); }
  s.nextElementSibling.innerHTML = [...s.options].map(o => `<button type="button" tabindex="-1" data-k="${o.value}" aria-pressed="${o.selected}">${ic(PIC[o.value])}${SAY[o.value] ?? o.text}</button>`).join('');
}
addEventListener('click', e => {
  const b = e.target.closest?.('.pick button'); if (!b) return;
  const s = b.parentNode.previousElementSibling; s.value = b.dataset.k; s.dispatchEvent(new Event('change', { bubbles: true }));
});
// a form opens over its list
function openForm(i, open) { if (open) say(''); $(i).classList.toggle('shut', !open); bar(); scrollTo(0, 0); }

// while the phone's keypad is open there is no room for the bottom buttons
let tall = 0, wide = 0;
function keypad() {
  const v = visualViewport, h = v.height * v.scale; tall = wide == innerWidth ? Math.max(tall, h) : h; wide = innerWidth;
  const el = document.activeElement, open = tall - h > 150 && el.matches('input'), was = document.body.classList.contains('kb');
  document.body.classList.toggle('kb', open); if (open && !was) el.scrollIntoView({ block: 'center' });
}
if (window.visualViewport) { keypad(); visualViewport.addEventListener('resize', keypad); }

// ---- talking to the server ----
const NO_NET = 'No internet. Not saved. What you typed is still here.';
let msgDo, msgT;
// an offer to undo goes away by itself; a problem stays until it is read
function say(t, label = 'OK', f, ms = label == 'Undo' && 3000) { clearTimeout(msgT); if (ms) msgT = setTimeout(say, ms, ''); $('msg').firstChild.textContent = t; $('msg').lastChild.textContent = label; msgDo = f; $('msg').hidden = !t; }
on('msg', e => { if (e.target.tagName == 'BUTTON') { const f = msgDo; say(''); f?.(); } });

async function call(method, path, data, keepalive) {
  let r;
  try {
    r = await fetch('/api' + path + (path.startsWith('/auth') ? '' : '?from=' + (S?.from ?? '')), { method, keepalive, signal: keepalive ? undefined : AbortSignal.timeout(20000), ...(data && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }) });
  } catch { throw Object.assign(new Error(data ? NO_NET : 'No internet. Check the connection and try again.'), { net: true }); }
  const j = await r.json().catch(() => null);
  if (r.status == 401 && !path.startsWith('/auth')) { showLogin(); throw new Error('Please log in again. What you typed is still here.'); }
  if (!r.ok || !j) throw Object.assign(new Error(j?.error || 'Not saved. The app has a problem. Please try again.'), { err: j?.err, status: r.status });
  return j;
}
function take(s) {
  // an older, slower answer must not hide what is being typed in Daily cash
  for (const [d, p] of Object.entries(pend)) s.days[d] = { ...s.days[d], ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, parse(v)])) };
  S = s; version ??= s.version;
  if (s.version != version) newVersion();
}
// saves one thing at a time, so two quick taps cannot save twice
async function send(btn, method, path, data) {
  if (busy) return false;
  busy = true; btn?.setAttribute('aria-busy', 'true');
  try { const s = await call(method, path, data); say(''); take(s); return true; }
  catch (e) { say(e.message); if (e.status == 409) setTimeout(refresh); return e; }
  finally { busy = false; btn?.removeAttribute('aria-busy'); }
}
async function refresh() {
  if (!S || busy || document.hidden || !$('login').hidden) return;
  try { const s = await call('GET', '/state'); if (busy) return; take(s); if (!(shownScreen() == 'daily' && F.includes(document.activeElement.id)) && document.activeElement.id != 'oGave') draw(); } catch { /* the next tap or visit tries again */ }
}
// loads older months only when they are opened
async function older(d) {
  const was = S.from; S.from = addM(d, 0);
  try { take(await call('GET', '/state')); draw(); } catch (e) { S.from = was; say(e.message, 'Try again', draw); }
}
// a fixed or improved version reaches every open phone; it never throws away something half typed
const typing = () => busy || Object.keys(pend).length || [$('bWho'), $('bTel'), $('fAmt'), $('fWho'), $('fNote')].some(x => x.value) || $('items').children.length || F.includes(document.activeElement.id);
function newVersion() { if (typing()) say('A new version of Foldr is ready.', 'Update now', () => location.reload()); else location.reload(); }

function showLogin() { $('wait').hidden = true; $('login').hidden = false; for (const i of SCREENS) $(i).hidden = true; document.body.dataset.v = 'login'; document.querySelector('header').hidden = document.querySelector('nav').hidden = true; }
async function start() {
  try { take(await call('GET', '/state')); } catch (e) { if (e.net || e.status) { $('wait').textContent = e.message; say(e.message, 'Try again', start); } return; }
  $('wait').hidden = $('login').hidden = true; document.querySelector('header').hidden = false;
  document.querySelectorAll('[data-pick]').forEach(pick);
  if (!$('bDue').value) bringBack();
  cur ??= today(); mon ??= addM(cur, 0); at ??= cur; if (!$('fDate').value) form();
  draw();
}
on('login', async e => {
  e.preventDefault(); $('lErr').hidden = true;
  try { await call('POST', '/auth/sign-in/email', { email: $('lMail').value.trim(), password: $('lPass').value }); $('lPass').value = ''; say(''); await start(); }
  catch (x) { $('lErr').textContent = x.net ? 'No internet. Check the connection and try again.' : x.status == 429 ? 'Too many tries. Wait one minute, then try again.' : 'The email or password is not right.'; $('lErr').hidden = false; }
}, 'submit');
on('out', async () => { if (await flush() === false) return; try { await call('POST', '/auth/sign-out', {}); localStorage.removeItem(HALF); location.reload(); } catch (e) { say(e.message); } });

// ---- showing the screens ----
let cur, mon, at, mode = 'month', edit = null, gone = null, shown = null, tab = 'received';
const shownScreen = () => { const h = location.hash.slice(1); return SCREENS.includes(h) && (h != 'daily' || S.daily) ? h : 'bills'; };
const formOpen = v => (v == 'bills' || v == 'spending') && !$(v).classList.contains('shut');
// the top says where you are; the bar at the bottom goes to the four main screens, and an open order or form hides it
function bar() {
  const v = shownScreen(), f = formOpen(v), one = v == 'bills' && !f && shown != null, deep = f || one, back = deep || v == 'settings';
  $('hT').textContent = v == 'bills' ? f ? ord ? 'Change order ' + ord.no : 'New order' : one ? 'Order ' + shown : 'Foldr' : v == 'spending' && f ? edit ? 'Change spending' : 'Add spending' : { daily: 'Daily cash', spending: 'Spending', reports: 'Reports', settings: 'Settings' }[v];
  $('hL').toggleAttribute('hidden', v != 'bills' || back); $('hm').hidden = !back; $('gear').hidden = back; $('bStop').hidden = v != 'bills' || !f;
  const nav = document.querySelector('nav'); nav.hidden = deep; for (const a of nav.querySelectorAll('a')) a.hash == '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  document.body.dataset.v = v; document.body.classList.toggle('deep', deep);
}
// the app stays open for days: what showed the old day moves to the new one, and a day picked by hand stays
let now;
function newDay() {
  const t = today(), was = now; now = t; if (!was || was == t) return;
  if (cur == was) cur = t; if (mon == addM(was, 0)) mon = addM(t, 0);
  const [a, b] = range(mode, at); if (was >= a && was <= b) at = t;
  if (ord) { if (draft.due == add(was, 2)) draft.due = add(t, 2); } else if ($('bDue').value == add(was, 2)) $('bDue').value = add(t, 2);
  if (!edit && !$('fAmt').value && $('fDate').value == was) { const same = spent() == spendWas; $('fDate').value = t; if (same) spendWas = spent(); }
}
function draw() {
  newDay();
  $('nDaily').hidden = !S.daily; $('dTog').setAttribute('aria-checked', S.daily);
  const v = shownScreen();
  for (const i of SCREENS) $(i).hidden = i != v;
  bar(); ({ bills: drawBills, daily: drawDaily, spending: drawSpend, reports: drawReport })[v]?.();
}
function drawTag() {
  // a box cannot hold less than nothing, so one of the entries is wrong and "extra" would mislead
  const r = day(S, cur), d = r.diff, wrong = r.expected < 0;
  $('dCash').textContent = money(r.cash + r.back); $('dBackL').hidden = !r.back; $('dBack').textContent = money(r.back); $('dOut').textContent = money(r.drawer); $('dShould').textContent = wrong ? 'Please check' : money(r.expected); $('dShould').className = wrong ? 'short' : '';
  const [cls, big, tip] = wrong ? ['short', 'Please check', `You spent ${money(r.drawer)} cash, but the box had only ${money(r.open + r.cash)}. Is "Cash in the box this morning" right? Or was something paid from the bank or UPI? Then change it in Spending.`]
    : d == 0 ? ['', 'All correct', 'The cash in the box is right.'] : d < 0 ? ['short', money(-d) + ' missing', 'Did you spend cash and forget to add it here?'] : ['short', money(d) + ' extra', 'Did you forget to mark an order as paid in cash?'];
  $('dRes').hidden = d == null && !wrong; $('dRes').innerHTML = `<p class="big ${cls}">${big}</p><p>${tip}</p>`;
}
function drawDaily() {
  const last = lastTyped(S, cur), from = last < cur ? last : cur;
  if (from < S.from) return older(from);
  $('dTitle').innerHTML = cur == today() ? `Today<small>${fmt(cur, { weekday: 'long', day: 'numeric', month: 'long' })}</small>` : `${fmt(cur, { weekday: 'long' })}<small>${fmt(cur, { day: 'numeric', month: 'long', year: 'numeric' })}</small>`;
  $('dNext').disabled = cur >= today(); const r = day(S, cur);
  $('dHint').textContent = !last ? 'Count it before the first customer.' : S.days[last].count != null && last == add(cur, -1) ? 'Filled in from the last count. Change it if you took money out.' : 'Worked out from the last count and the cash since then. Change it if it is not right.';
  for (const f of F) { $(f).value = short(r[f]); $(f).removeAttribute('aria-invalid'); }
  for (const [i, from] of [['dSpent', 'drawer'], ['uSpent', 'bank']]) $(i).innerHTML = S.spend.filter(x => x.date == cur && x.from == from).map(x => `<li><span>${esc(x.cat)}${x.who ? ', ' + esc(x.who) : ''}${x.note ? '. ' + esc(x.note) : ''}</span><b>${money(x.amt)}</b></li>`).join('');
  // UPI stands apart from the box: it is never counted at night, so it has no "missing" or "extra"
  const left = r.upi - r.bank;
  $('uIn').textContent = money(r.upi + r.backUpi); $('uBackL').hidden = !r.backUpi; $('uBack').textContent = money(r.backUpi); $('uOut').textContent = money(r.bank);
  $('uLeftT').textContent = left < 0 ? 'More paid than came in' : cur == today() ? 'UPI left from today' : 'UPI left from this day'; $('uLeft').textContent = money(Math.abs(left)); $('uLeft').className = left < 0 ? 'short' : '';
  $('dErr').hidden = true; drawTag();
}
function drawSpend() {
  if (mon < S.from) return older(mon);
  const l = S.spend.filter(x => x.date.slice(0, 7) == mon.slice(0, 7)).sort((a, b) => b.date.localeCompare(a.date));
  $('sTitle').innerHTML = `<span ${fit(money(sum(l, x => x.amt)))}>${money(sum(l, x => x.amt))}</span><small>spent in ${fmt(mon, { month: 'long', year: 'numeric' })}</small>`;
  $('sNext').disabled = addM(mon, 1) > today();
  $('list').innerHTML = l.map(x => `<li>${ic(PIC[x.cat])}<b>${esc(x.cat)}${x.who ? ', ' + esc(x.who) : ''}</b><b>${money(x.amt)}</b><small>${fmt(x.date, { day: 'numeric', month: 'short' })}, ${x.from == 'bank' ? 'bank or UPI' : 'cash box'}${x.note ? '. ' + esc(x.note) : ''}</small><button data-e="${x.id}" aria-label="Edit ${esc(x.cat + ' ' + x.who)}">${ic('go')}</button></li>`).join('') || none('cash', 'No spending this month', 'Tap Add spending when you pay for something.');
  $('undo').innerHTML = gone ? 'Entry deleted. <button id="undoB">Undo</button>' : '';
}
// the longest word decides the size
const fit = s => `class="fit" style="--n:${Math.max(...s.split(/\s/).map(w => w.length))}"`;
const none = (k, t, tip) => `<li class="none">${ic(k)}<b>${t}</b><span>${tip}</span></li>`;
function whoField() { const l = WHO[$('fCat').value]; $('whoL').hidden = !l; $('whoL').firstChild.textContent = l || ''; }
let spendKey = uid(), spendWas;
const spent = () => JSON.stringify(['fCat', 'fWho', 'fAmt', 'fDate', 'fFrom', 'fNote'].map(i => $(i).value));
function form(x) {
  edit = x?.id || null; spendKey = uid(); $('fCat').value = x?.cat || 'Rent'; $('fWho').value = x?.who || ''; $('fAmt').value = short(x?.amt); $('fDate').value = x?.date || today(); $('fFrom').value = x?.from || ''; $('fNote').value = x?.note || '';
  $('fSave').textContent = x ? 'Save changes' : 'Add spending'; $('fDel').hidden = !x; $('fDel').dataset.x = x?.id || ''; $('fErr').hidden = true; for (const i of ['fWho', 'fAmt', 'fDate']) mark($(i), ''); whoField(); pick($('fCat')); pick($('fFrom')); for (const i of ['fCat', 'fFrom']) mark($(i).nextElementSibling, ''); spendWas = spent();
}
let rep, col;
// on a phone a report line shows only its name and result; a tap opens the rest. Opened lines stay open when the screen is drawn again
const opened = new Set(), line = (k, name) => matchMedia('(max-width:480px)').matches ? `<tr class="${opened.has(k + name) ? 'open' : ''}"><td><button class="day" data-w="${esc(k + name)}" aria-expanded="${opened.has(k + name)}">${esc(name)}</button>` : `<tr><td>${esc(name)}`;
function drawCols() {
  const { r, a, b } = rep, l = []; for (let d = a; d <= b; d = add(d, 1)) { const x = r.rows.find(x => x.d == d); l.push({ d, cash: x?.cash ?? 0, upi: x?.upi ?? 0, all: x ? x.cash + x.upi : 0 }); }
  const best = l.reduce((m, x) => x.all > m.all ? x : m), on = l.find(x => x.d == col) ?? best;
  $('rDays').hidden = best.all <= 0; if (best.all <= 0) return;
  $('rSays').innerHTML = `${on == best ? 'Best day: ' : ''}<b>${nice(on.d)}, ${money(on.all)}</b><br>Cash ${money(on.cash)}, UPI ${money(on.upi)}`;
  $('cols').innerHTML = l.map((x, i) => `<button type="button" tabindex="-1" data-d="${x.d}" class="${x == on ? 'on' : ''}"><i style="height:${Math.max(0, x.all) / best.all * 100}%"></i><span>${mode == 'week' ? fmt(x.d, { weekday: 'short' }) : i % 7 ? '' : i + 1}</span></button>`).join('');
}
const boxSays = x => x.expected < 0 ? 'Please check' : x.diff == null ? 'Not counted' : x.diff == 0 ? 'All correct' : money(Math.abs(x.diff)) + (x.diff < 0 ? ' missing' : ' extra');
function drawReport() {
  const [a, b] = range(mode, at), o = { day: 'numeric', month: 'short' };
  const last = lastTyped(S, a), from = S.daily && last < a ? last : a;
  if (from < S.from) return older(from);
  const r = report(S, a, b);
  $('rTitle').textContent = mode == 'month' ? fmt(a, { month: 'long', year: 'numeric' }) : fmt(a, o) + ' to ' + fmt(b, o);
  rep = { r, a, b }; drawCols();
  $('rWeek').setAttribute('aria-pressed', mode == 'week'); $('rMonth').setAttribute('aria-pressed', mode == 'month'); $('rNext').disabled = b >= today();
  $('figs').innerHTML = [['Total sales', r.sales], ['Total spending', r.spend], ['Money left after spending', r.left]].map(([k, v]) => `<div>${k}<strong>${money(v)}</strong></div>`).join('');
  $('bars').innerHTML = r.groups.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><b>${money(v)}</b><i style="width:${v / r.groups[0][1] * 100}%"></i></div>`).join('') || '<p>No spending in this period.</p>';
  $('cust').innerHTML = r.customers.map(c => `${line('c', c.who)}<td>${c.n}<td>${money(c.Cash)}<td>${money(c.UPI)}<td>${money(c.Cash + c.UPI)}`).join('') || '<tr class="none"><td colspan="5">No sales in this period.';
  $('rBox').hidden = !S.daily;
  const td = (k, v, c = '') => `<td data-l="${k}" class="${c}">${v}`;
  // cancelled orders stand only here, on the day they were cancelled
  const off = S.bills.filter(x => x.void).map(x => ({ x, d: x.voidOn ?? x.paidOn ?? x.date })).filter(({ d }) => d >= a && d <= b).sort((p, q) => q.d.localeCompare(p.d) || q.x.no - p.x.no); $('offN').textContent = off.length ? `(${off.length})` : '';
  $('off').innerHTML = off.map(({ x, d }) => `${line('v' + x.no + ' ', x.who)}${td('Order', x.no)}${td('Cancelled on', nice(d))}${td('Total', money(total(x)))}${td('Money back', x.pay ? money(total(x)) + ', ' + (x.pay == 'Cash' ? 'cash' : 'UPI') : 'Was not paid')}</tr>`).join('') || '<tr class="none"><td colspan="5">No order was cancelled in this period.';
  $('box').innerHTML = r.rows.filter(x => x.box).map(x => `${line('b', nice(x.d))}${td('In the morning', money(x.open))}${td('Customers paid', money(x.cash + x.back) + (x.back ? `<br>${money(x.back)} given back` : ''))}${td('Cash spent', money(x.drawer))}${td('Should be', x.expected < 0 ? '' : money(x.expected))}${td('Counted at night', x.count == null ? 'Not yet' : money(x.count))}${td('Result', boxSays(x), x.expected < 0 || x.diff ? 'neg' : x.diff == 0 ? 'right' : '')}</tr>`).join('') || '<tr class="none"><td colspan="7">Nothing in Daily cash in this period.';
  $('sum').innerHTML = [['Cash sales', money(r.cash)], ['UPI sales', money(r.upi)], ['Salaries, all employees', money(r.salary)], ...(S.daily ? [['Cash missing or extra', signed(r.diff)]] : [])].map(([k, v]) => `<dt>${k}<dd>${v}`).join('');
  const tr = (n, x, top = `<tr><td>${n}`) => `${top}<td>${money(x.cash)}<td>${money(x.upi)}<td>${money(x.spend)}<td class="${x.cash + x.upi < x.spend ? 'neg' : ''}">${money(x.cash + x.upi - x.spend)}</tr>`;
  $('rows').innerHTML = r.rows.map(x => tr('', x, line('d', nice(x.d)))).join(''); $('foot').innerHTML = tr('Total', r);
}
// gives the person a file; inside the Android app the phone asks where to keep it. Answers ok, cancel or bad
export function saveFile(name, type, text) {
  if (window.Phone) return new Promise(done => { window.phoneSaved = done; Phone.save(name, type, text); });
  const u = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: u, download: name }).click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
  return Promise.resolve('ok');
}
// the PDF is the report plus every order and all spending of the same days; the phone's own "Save as PDF" makes the file
on('rPrint', () => {
  const { a, b } = rep, inside = x => x.date >= a && x.date <= b, d = x => fmt(x, { day: 'numeric', month: 'short' }), ST = { received: 'Not ready', ready: 'Ready', collected: 'Collected' };
  const orders = S.bills.filter(inside), spend = S.spend.filter(inside).sort((x, y) => x.date.localeCompare(y.date));
  $('recs').innerHTML = `<h2>All orders received</h2><table><thead><tr><th>No.<th>Day<th>Customer<th>Clothes<th>Total<th>Payment<th>Now</thead><tbody>${orders.map(x => `<tr><td>${x.no}<td>${d(x.date)}<td>${esc(x.who)}${x.tel ? '<br>' + esc(x.tel) : ''}<td>${x.items.map(i => esc(i.s) + ': ' + qty(i)).join('<br>')}<td>${money(total(x))}<td>${x.pay ? x.pay + '<br>' + d(x.paidOn) : 'Not paid'}<td>${x.void ? 'Cancelled' + (backOn(x) ? '<br>money back ' + d(backOn(x)) : '') : ST[x.st]}</tr>`).join('') || '<tr><td colspan="7">No orders on these days.'}</tbody></table>
<h2>All spending</h2><table><thead><tr><th>Day<th>What for<th>Paid from<th>Note<th>Amount</thead><tbody>${spend.map(x => `<tr><td>${d(x.date)}<td>${esc(x.cat)}${x.who ? ', ' + esc(x.who) : ''}<td>${x.from == 'bank' ? 'Bank or UPI' : 'Cash box'}<td>${esc(x.note)}<td>${money(x.amt)}</tr>`).join('') || '<tr><td colspan="5">No spending on these days.'}</tbody></table>`;
  const name = `foldr-records-${a}-to-${b}`, was = document.title;
  if (window.Phone) Phone.print(name); else { document.title = name; print(); document.title = was; }
});
on('rCsv', () => {
  const { r, a, b } = rep, n = c => c == null ? '' : plain(c);
  // a leading ' stops a spreadsheet from running a name as a formula
  const cell = v => { v = String(v); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+\.\d\d$/.test(v)) v = "'" + v; return '"' + v.replaceAll('"', '""') + '"'; };
  const col = x => [n(x.cash), n(x.upi), n(x.spend), n(x.cash + x.upi - x.spend), ...(S.daily ? [n(x.diff)] : [])];
  const l = [['Day', 'Cash', 'UPI', 'Spending', 'Left', ...(S.daily ? ['Cash missing or extra'] : [])], ...r.rows.map(x => [x.d, ...col(x)]), ['Total', ...col(r)], [], ...(S.daily ? [['Daily cash', 'In the morning', 'Customers paid', 'Cash spent', 'Should be', 'Counted at night', 'Result'], ...r.rows.filter(x => x.box).map(x => [x.d, n(x.open), n(x.cash), n(x.drawer), n(x.expected), n(x.count), boxSays(x)]), []] : []), ['Customer', 'Orders', 'Cash', 'UPI', 'Total'], ...r.customers.map(c => [c.who, c.n, n(c.Cash), n(c.UPI), n(c.Cash + c.UPI)]), [], ['Spending', 'Amount'], ...r.groups.map(([k, v]) => [k, n(v)])];
  saveFile(`foldr-${a}-to-${b}.csv`, 'text/csv', '\ufeff' + l.map(x => x.map(cell).join(',')).join('\r\n')).then(r => r == 'bad' && say('The file was not saved. Please try again.'));
});

// shows each problem under its own box; returns true when there is none
function mark(el, msg) {
  el.setAttribute('aria-invalid', !!msg); let e = el.nextElementSibling;
  if (!e) { if (!msg) return; e = document.createElement('span'); e.className = 'err'; el.after(e); }
  e.textContent = msg; e.hidden = !msg;
}
function check(list, box, extra = '') {
  for (const [el, msg] of list) mark(el, msg);
  const bad = list.filter(x => x[1]);
  box.textContent = extra || (bad.length ? 'Not saved. Please fix the ' + (bad.length == 1 ? 'box' : bad.length + ' boxes') + ' marked in red.' : ''); box.hidden = !box.textContent;
  bad[0]?.[0].focus(); bad[0]?.[0].scrollIntoView({ block: 'center' }); return !bad.length && !extra;
}
// an open order has the whole screen; closing it goes back to the same place in the list
let listY = 0;
const toBill = () => scrollTo(0, 0);
const shutBill = () => { shown = null; drawBills(); scrollTo(0, listY); };
let made = 0;
function addItem(g, v, n = '1', price) {
  const k = 'i' + made++, kg = isKg(g);
  $('items').insertAdjacentHTML('beforeend', `<div class="item"><input type="hidden" value="${g}"><input type="hidden" value="${v}"><h3>${ic(PIC[g])}${label(g, v)}</h3><output></output><label for="${k}q" class="${kg ? 'kg' : ''}"><span>${kg ? 'Weight in kg' : 'How many'}</span><button type="button" class="less" tabindex="-1" aria-label="One less">−</button><button type="button" class="more" tabindex="-1" aria-label="One more">+</button><input id="${k}q" inputmode="decimal" autocomplete="off"></label><label for="${k}p"><span>${kg ? 'Price per kg' : 'Price each'}</span><input id="${k}p" inputmode="decimal" autocomplete="off"></label><div class="row"><button type="button" data-same>Add another price</button><button type="button" data-r>Remove</button></div></div>`);
  // the owner types every price; nothing is filled in by itself
  const [, , q, p] = $('items').lastElementChild.querySelectorAll('input'); q.value = n; p.value = price ?? '';
}
const boxes = () => [...$('items').children].map(r => [...r.querySelectorAll('input')]);
const typed = () => boxes().map(r => { const [g, v, q, p] = r.map(x => x.value); return { g, v, q, p }; });
// one tap on a picture is one piece more; clothes by kg are weighed on the next page
function tap(g, n) {
  const v = $('bKind').value, r = boxes().find(r => r[0].value == g && r[1].value == v), c = (parseInt(r?.[2].value) || 0) + n;
  if (!r) { if (n > 0) addItem(g, v, isKg(g) ? '' : '1'); } else if (n < 0 && (isKg(g) || c < 1)) r[0].parentNode.remove(); else if (!isKg(g)) { r[2].value = Math.min(9999, c); mark(r[2], ''); }
  $('bErr').hidden = true; sumUp();
}
function drawPics() {
  const box = $('bPics'), l = typed();
  // drawn once: new buttons under a finger would lose the tap
  if (!box.children.length) box.innerHTML = ITEMS.map(g => `<div><button type="button" class="pc" data-g="${g}">${ic(PIC[g])}<span>${SAY[g] ?? g}</span><em hidden></em></button><button type="button" class="less1" data-g="${g}" data-less aria-label="One ${SAY[g] ?? g} less" hidden>−</button></div>`).join('');
  for (const d of box.children) {
    const [a, less] = d.children, all = l.filter(x => x.g == a.dataset.g && x.v == $('bKind').value), x = all[0], em = a.lastElementChild;
    d.classList.toggle('on', !!x); em.hidden = less.hidden = !x; em.textContent = !x ? '' : isKg(x.g) ? x.q && !all[1] ? x.q + ' kg' : '✓' : sum(all, x => +x.q) || '?';
  }
  $('bSum').textContent = words(l.map(x => ({ g: x.g, s: x.v.toLowerCase(), n: x.q })));
}
// cash the customer gives: type it or tap a note, and the box says what to give back. Leaving it empty is fine
const giveBox = id => `<label for="${id}">Cash the customer gave <small>Leave empty if they give the exact amount</small><input id="${id}" inputmode="decimal" autocomplete="off"></label><div class="notes"></div><p class="back" role="status"></p>`;
$('bGive').innerHTML = giveBox('bGave');
function showBack(box, bill) {
  const [l, notes, back] = box.children, { err, gave } = checkGave(l.children[1].value, bill);
  if (notes.dataset.bill != bill) { notes.dataset.bill = bill; notes.innerHTML = [10000, 20000, 50000].filter(n => n >= bill).map(n => `<button type="button" data-note="${short(n)}">${money(n)}</button>`).join(''); }
  mark(l.children[1], err); back.textContent = gave ? 'Give back ' + money(gave - bill) : !err && l.children[1].value.trim() ? 'Nothing to give back' : '';
}
// what was typed for the open order; it stays when the screen is drawn again
let given = {};
on('bills', e => { if (e.target.id == 'oGave') { given = { no: shown, v: e.target.value }; drawBack(); } }, 'input');
const drawBack = () => { const b = S.bills.find(x => x.no == shown), el = $('oGave'); if (el) { el.value = given.no == shown ? given.v : ''; showBack(el.closest('.give'), total(b)); } };
// what the save button says: the total of the lines that are filled in
function sumUp() {
  drawDays(); drawPics(); keep();
  const c = checkOrder({ items: typed() }, today()), of = i => c.err.items[i].q || c.err.items[i].p ? 0 : amount(c.value.items[i]), t = sum(c.value.items.map((x, i) => of(i)), x => x);
  [...$('items').children].forEach((r, i) => r.querySelector('output').textContent = of(i) ? money(of(i)) : '');
  $('bGive').hidden = $('bPay').value != 'Cash'; showBack($('bGive'), t);
  $('bSave').textContent = (step < 2 ? 'Next' : ord ? 'Save changes' : 'Save order') + (t ? ', ' + money(t) : '');
}
// clothes, price, customer: a page opens when the page before it is right
let step = 0;
const itemErr = err => boxes().flatMap((f, i) => [[f[2], err.items[i].q], [f[3], err.items[i].p]]);
function toStep(n) {
  const err = checkOrder({ items: typed() }, today()).err, bad = err.items.some(x => x.q || x.p), none = n && err.none;
  step = none ? 0 : n > 1 && bad ? 1 : n;
  document.querySelectorAll('#bForm .s').forEach((s, i) => s.hidden = i != step);
  for (const b of $('bSteps').children) { const i = +b.dataset.step; b.classList.toggle('was', i < step); i == step ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); }
  $('bErr').hidden = true; sumUp(); scrollTo(0, 0);
  if (none) { $('bErr').textContent = 'Tap the clothes first.'; $('bErr').hidden = false; }
  if (n > step && step) { check(itemErr(err), $('bErr')); $('bErr').textContent = $('bErr').textContent.replace('Not saved. ', ''); }
}
// most clothes are ready within three days, so those days are one tap
function drawDays() {
  const t = today(), box = $('bDays');
  // drawn once a day: new buttons under a finger would lose the tap
  if (box.firstChild?.dataset.due != t) box.innerHTML = [0, 1, 2, 3].map(n => { const d = add(t, n); return `<button type="button" data-due="${d}">${n > 1 ? fmt(d, { weekday: 'short' }) : n ? 'Tomorrow' : 'Today'}<small>${fmt(d, { day: 'numeric', month: 'short' })}</small></button>`; }).join('');
  for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.due == $('bDue').value);
}
// an order that is not saved yet is kept in this phone, because the phone may close the app at any time
const HALF = 'foldr-half', sofar = () => ({ who: $('bWho').value, tel: $('bTel').value, due: $('bDue').value, pay: $('bPay').value, gave: $('bGave').value, items: typed() }), begun = o => !!(o.who || o.tel || o.items.length);
function keep() {
  const some = begun(sofar()); if (ord) return;
  $('bNew').lastChild.textContent = some ? 'Finish the new order' : 'New order';
  try { if (some) localStorage.setItem(HALF, JSON.stringify({ key: orderKey, ...sofar() })); else localStorage.removeItem(HALF); } catch (e) { console.error(e); }
}
function bringBack() {
  try {
    const o = JSON.parse(localStorage.getItem(HALF));
    // an order that was saved just before the app closed has the same key, and must not come back
    if (o && !S.bills.some(b => b.key == o.key)) { fillOrder({ ...o, due: o.due < today() ? add(today(), 2) : o.due }); orderKey = o.key; keep(); return; }
  } catch (e) { console.error(e); }
  fillOrder(blank());
}
// Cancel leaves from any step. An order being changed stays as it was saved; a new one is emptied, and Undo opens it again
on('bStop', () => {
  const was = sofar(), old = ord; closeOrder(); if (old) return;
  fillOrder(blank()); if (begun(was)) say('Order cancelled.', 'Undo', () => { fillOrder(was); newOrder(); });
});
// puts an order, or an empty one, in the boxes
const blank = () => ({ who: '', tel: '', due: add(today(), 2), pay: '', gave: '', items: [] });
function fillOrder(o) {
  $('items').innerHTML = ''; for (const x of o.items) addItem(x.g, x.v, x.q, x.p);
  $('bWho').value = o.who; $('bTel').value = telWas = o.tel; $('bDue').value = o.due; $('bPay').value = o.pay; $('bGave').value = o.gave ?? ''; pick($('bPay')); $('bKind').value = o.items[0]?.v ?? 'Iron'; pick($('bKind'));
  for (const i of ['bWho', 'bTel', 'bDue']) mark($(i), ''); known = ''; toStep(0);
}
// changing a saved order uses the same boxes; a new order that was half typed comes back afterwards
let ord = null, draft;
function editOrder(b) {
  if (!ord) draft = sofar();
  if (b) ord = { no: b.no, due: b.due }; else ord = null;
  $('bPay').parentNode.hidden = !!b;
  fillOrder(b ? { ...b, pay: '', gave: '', items: b.items.map(x => { const [g, s] = x.s.split(', '); return { g, v: SERVICES.find(v => v.toLowerCase() == s), q: String(x.u ? x.q / 1000 : x.q), p: short(x.p) }; }) } : draft);
  if (b) ord.was = JSON.stringify(sofar());
}
function closeOrder() { const was = ord; if (was) editOrder(null); openForm('bills', false); if (was) drawBills(); }
function newOrder() { shown = null; drawBills(); openForm('bills', true); toStep(step); }
// the one-phone Foldr has no website for bills, so the bill goes as text
const link = b => S.local ? '' : location.origin + '/b/' + b.token;
function drawBills() {
  drawDays();
  if (tab == 'collected' && cur < S.from) return older(cur);
  const t = today(), live = S.bills.filter(b => !b.void), of = st => live.filter(b => b.st == st).sort((a, b) => a.due.localeCompare(b.due) || a.no - b.no), wait = of('received'), ready = of('ready').sort((a, b) => !!a.told - !!b.told);
  const q = $('bFind').value.trim(), hits = q && find(live, q), l = q ? hits.slice(0, 50) : tab == 'received' ? wait : tab == 'ready' ? ready : live.filter(b => b.done == cur).sort((a, b) => b.no - a.no);
  for (const b of $('bTabs').children) b.setAttribute('aria-pressed', b.dataset.t == tab);
  $('bTabs').children[0].lastChild.textContent = wait.length; $('bTabs').children[1].lastChild.textContent = ready.length;
  $('bFigs').hidden = !!q || tab == 'collected'; $('bFigs').innerHTML = `<span>${fmt(t, { weekday: 'short', day: 'numeric', month: 'long' })}</span>` + ['Cash', 'UPI'].map(k => `<span>${k} today <b>${money(paid(S, t, k))}</b></span>`).join('');
  $('bTabs').hidden = !!q; $('bFound').hidden = !q; if (q) $('bFound').firstChild.textContent = !hits.length ? 'No order found.' : hits.length > 50 ? `${hits.length} orders found. The newest 50 are here.` : hits.length + (hits.length == 1 ? ' order found' : ' orders found');
  $('bDay').hidden = tab != 'collected' || !!q; $('bNext').disabled = cur >= t;
  $('bDayT').textContent = (cur == t ? 'Today' : nice(cur)) + ': cash ' + money(paid(S, cur, 'Cash')) + ', UPI ' + money(paid(S, cur, 'UPI'));
  const b = S.bills.find(x => x.no == shown); $('bill').hidden = !b; $('bills').classList.toggle('one', !!b); bar();
  if (b) { $('bill').innerHTML = oneOrder(b); $('bill').dataset.no = b.no; drawBack(); }
  // the list is the day's work: what is late or due first, and who still has to be told
  const under = x => tab == 'ready' ? x.told ? 'Waiting for the customer' : 'Tell these customers' : x.due < t ? 'Late' : x.due == t ? 'For today' : x.due == add(t, 1) ? 'For tomorrow' : 'For ' + nice(x.due), heads = !q && tab != 'collected';
  const look = x => x.st == 'collected' ? 'done' : x.st == 'ready' ? 'ok' : x.due < t ? 'late' : '';
  const when = x => x.st == 'collected' ? 'Collected ' + fmt(x.done, { day: 'numeric', month: 'short', year: 'numeric' }) : x.st == 'ready' ? 'Ready' : x.due < t ? 'Late, ' + nice(x.due) : 'For ' + nice(x.due);
  $('bList').innerHTML = l.map((x, i) => `${heads && (!i || under(l[i - 1]) != under(x)) ? `<li class="group${under(x) == 'Late' ? ' neg' : ''}"><h2>${under(x)}</h2></li>` : ''}<li class="ticket ${look(x)}"><button class="no" data-o="${x.no}" aria-label="Open order ${x.no}, ${esc(x.who)}">${x.no}</button><b>${esc(x.who)}</b><strong>${money(total(x))}</strong><span class="kit">${x.items.map(i => `<span>${ic(PIC[i.s.split(', ')[0]])}${qty(i)}</span>`).join('')}</span><small>${x.pay ? `<span class="right">Paid ${x.pay == 'Cash' ? 'cash' : x.pay}</span>` : 'Not paid'}${q ? '. ' + when(x) : look(x) == 'late' ? '. For ' + nice(x.due) : ''}</small>${x.st == 'received' ? `<button class="rdy" data-s="ready" data-n="${x.no}" aria-label="Order ${x.no}: clothes are ready">Ready</button>` : x.st == 'ready' ? `<span class="acts">${x.told ? '' : `<a class="rdy" data-m data-n="${x.no}" href="${esc(wa(x, readyText(x)))}" target="_blank" rel="noopener" aria-label="Tell ${esc(x.who)}: clothes are ready">Tell on WhatsApp</a>`}<button class="stop" data-v data-n="${x.no}" aria-label="Cancel order ${x.no}, ${esc(x.who)}">Cancel order</button></span>` : ''}</li>`).join('') || (q ? '' : tab == 'received' ? none('other', 'No orders to do now', 'Tap New order when a customer comes.') : tab == 'ready' ? none('shirt', 'Nothing is waiting', 'Clothes that are ready stand here until the customer comes.') : none('done', 'Nothing was collected on this day', 'Look at another day with the buttons above.'));
}
// clothes in words, like "8 shirts, 1 saree, iron"
const MANY = { Shirt: 'shirts', Pant: 'pants', Saree: 'sarees', Chudi: 'chudis', Other: 'other' };
function words(list) {
  const l = list.map(({ g, s, n }) => ({ s, t: isKg(g) ? n ? n + ' kg' : 'clothes by kg' : `${n} ${n == 1 ? g.toLowerCase() : MANY[g]}` })), same = l.every(x => x.s == l[0].s);
  return !l.length ? '' : l.map(x => same ? x.t : x.t + ' ' + x.s).join(', ') + (same ? ', ' + l[0].s : '');
}
// one open order: what it is, what it costs, and the next thing to do
function oneOrder(b) {
  const gave = backOn(b), step = b.void ? 'Cancelled' + (gave ? `. ${money(total(b))} given back on ${nice(gave)}` : '') : b.st == 'received' ? 'Not ready yet. Promised for ' + nice(b.due) : b.st == 'ready' ? 'Ready to collect' : 'Collected on ' + nice(b.done);
  const tell = `<a data-m href="${esc(wa(b, readyText(b)))}" target="_blank" rel="noopener">${b.told ? 'Tell again on WhatsApp' : 'Tell customer on WhatsApp'}</a>`;
  const go = b.void || b.st == 'collected' ? '' : b.st == 'received' ? '<button class="main" data-s="ready">Clothes are ready</button>'
    : (b.pay ? '<button class="main" data-s="collected">Customer took the clothes</button>' : `<div class="give">${giveBox('oGave')}</div><p><b>How did the customer pay?</b></p><button class="main half" data-s="collected" data-p="Cash" aria-label="Collected, paid cash">${ic('cash')}Cash</button><button class="main half" data-s="collected" data-p="UPI" aria-label="Collected, paid UPI">${ic('upi')}UPI</button>`) + tell + (b.told ? `<p>Message opened on ${nice(b.told)}.</p>` : '');
  const share = b.void ? '' : `<button data-photo>Send photo bill</button><a href="${esc(wa(b, billText(b, link(b))))}" target="_blank" rel="noopener">Send bill as text</a>`;
  const stop = '<button class="stop" data-v>Cancel order</button>', done = b.st == 'collected';
  const more = b.void ? '' : `${done ? '' : stop}<button data-more>More</button><div class="row rest" hidden><button data-c>${S.local ? 'Copy bill' : 'Copy bill link'}</button>${b.st == 'received' ? '' : '<button data-s="back">Go back one step</button>'}${done ? stop : ''}</div>`;
  const way = ['received', 'ready', 'collected'], steps = b.void ? '' : `<ol class="steps">${['Received', 'Ready', 'Collected'].map((x, i) => `<li class="${i <= way.indexOf(b.st) ? 'on' : ''}">${x}</li>`).join('')}</ol>`;
  return `<div class="tag"><h2>${esc(b.who)}</h2><p>Received ${nice(b.date)}${b.tel ? '<br>' + esc(b.tel) : ''}</p>${steps}${billTable(b)}<p class="state"><b>${step}</b><br>${b.pay ? ['Paid by ' + b.pay, ...changeText(b)].join('<br>') : 'Not paid yet'}</p></div><div class="row act">${go}${share}${b.void || b.pay ? '' : '<button data-ed>Change</button>'}${more}</div>`;
}

// ---- Daily cash saves as you type ----
const pend = {}; let timer, saving;
for (const f of F) on(f, e => {
  const c = parse(e.target.value), bad = c === undefined; e.target.setAttribute('aria-invalid', bad);
  $('dErr').hidden = !F.some(k => $(k).getAttribute('aria-invalid') == 'true');
  if (bad) { if (pend[cur]) delete pend[cur][f]; return; }
  (S.days[cur] ??= {})[f] = c; (pend[cur] ??= {})[f] = e.target.value.trim(); drawTag();
  $('dSaved').textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(flush, 500);
}, 'input');
async function flush() {
  clearTimeout(timer);
  if (saving) await saving;
  return saving = (async () => {
    for (const d of Object.keys(pend)) {
      const sent = { ...pend[d] };
      try {
        const s = await call('PUT', '/days/' + d, sent, true);
        for (const k in sent) if (pend[d]?.[k] === sent[k]) delete pend[d][k];
        if (!Object.keys(pend[d]).length) delete pend[d];
        take(s); $('dSaved').textContent = Object.keys(pend).length ? 'Saving…' : 'Saved.';
      } catch (e) { $('dSaved').textContent = 'Not saved yet.'; say(e.message, 'Try again', flush); return false; }
    }
  })().finally(() => saving = null);
}

// ---- taps ----
on('dPrev', () => { cur = add(cur, -1); drawDaily(); }); on('dNext', () => { cur = add(cur, 1); drawDaily(); });
on('sPrev', () => { mon = addM(mon, -1); drawSpend(); }); on('sNext', () => { mon = addM(mon, 1); drawSpend(); });
on('rWeek', () => { mode = 'week'; drawReport(); }); on('rMonth', () => { mode = 'month'; drawReport(); });
const stepR = n => { at = mode == 'month' ? addM(at, n) : add(at, 7 * n); drawReport(); }; on('rPrev', () => stepR(-1)); on('rNext', () => stepR(1));
on('reports', e => {
  const b = e.target.closest('button'), t = b?.dataset; if (!b) return;
  if (t.d) { col = t.d; drawCols(); }
  if (t.w) { const o = !opened.delete(t.w); if (o) opened.add(t.w); b.setAttribute('aria-expanded', o); b.closest('tr').classList.toggle('open', o); }
  if ('fold' in t) { const o = b.closest('.fold').classList.toggle('open'); b.setAttribute('aria-expanded', o); b.textContent = o ? 'Hide' : 'Show'; }
});
on('fCat', whoField, 'change');
on('dTog', async () => { if (await send($('dTog'), 'PUT', '/daily', { on: !S.daily }) === true) draw(); });
// a form opened from Daily cash goes back there
let fromDaily = false;
const shutSpend = () => { form(); openForm('spending', false); if (fromDaily) location.hash = 'daily'; };
for (const [i, cat, from] of [['dAdd', 'Petrol', 'drawer'], ['uAdd', 'Salary', 'bank']]) on(i, () => { form(); $('fCat').value = cat; pick($('fCat')); whoField(); $('fDate').value = cur; $('fFrom').value = from; pick($('fFrom')); spendWas = spent(); fromDaily = true; location.hash = 'spending'; openForm('spending', true); });
for (const i of ['fCat', 'fFrom']) on(i, () => mark($(i).nextElementSibling, ''), 'change');
on('form', async e => {
  e.preventDefault();
  const raw = { cat: $('fCat').value, who: $('fWho').value, amt: $('fAmt').value, date: $('fDate').value, from: $('fFrom').value, note: $('fNote').value };
  const show = err => check([[$('fCat').nextElementSibling, err.cat], [$('fWho'), err.who], [$('fAmt'), err.amt], [$('fDate'), err.date], [$('fFrom').nextElementSibling, err.from]], $('fErr'));
  if (!show(checkSpend(raw, today()).err)) return;
  const r = await send($('fSave'), 'PUT', '/spend/' + (edit || spendKey), raw);
  if (r !== true) { if (r?.err) show(r.err); return; }
  gone = null; mon = addM(raw.date, 0); form(); drawSpend(); shutSpend();
}, 'submit');
on('spending', async e => {
  const b = e.target.closest('button') || e.target;
  if (b.dataset.e) { form(S.spend.find(x => x.id == b.dataset.e)); openForm('spending', true); $('fAmt').focus(); }
  if (b.dataset.x) { const id = b.dataset.x; if (await send(b, 'POST', `/spend/${id}/deleted`, { deleted: true }) === true) { gone = id; if (edit == id) shutSpend(); drawSpend(); $('undoB').focus(); } }
  if (b.id == 'undoB' && await send(b, 'POST', `/spend/${gone}/deleted`, { deleted: false }) === true) { gone = null; drawSpend(); }
});
on('bPrev', () => { shown = null; cur = add(cur, -1); drawBills(); }); on('bNext', () => { shown = null; cur = add(cur, 1); drawBills(); });
on('bNew', newOrder);
on('hm', () => goBack());
// Orders in the bar always opens the work to do, also when another list was open
document.querySelector('nav a').addEventListener('click', () => { tab = 'received'; clearFind(); scrollTo(0, 0); });
on('bAll', () => { clearFind(); scrollTo(0, 0); });
// shortcut: with an online server the first search loads every order; search on the server if that gets slow
on('bFind', () => { shown = null; if (!S.local && S.from > '2000-01-01') older('2000-01-01'); drawBills(); }, 'input');
on('bFind', e => { if (e.key == 'Enter') e.target.blur(); }, 'keydown');
on('sGo', () => openForm('spending', true));
for (const x of ['input', 'change']) on('bForm', sumUp, x);
let orderKey = uid();
on('bForm', async e => {
  e.preventDefault(); if (step < 2) return toStep(step + 1);
  const raw = { key: orderKey, who: $('bWho').value, tel: $('bTel').value, due: $('bDue').value, pay: $('bPay').value, gave: $('bGave').value, items: typed() };
  const show = err => check([[$('bTel'), err.tel], [$('bWho'), err.who], ...itemErr(err), [$('bDue'), err.due], [$('bGave'), err.gave]], $('bErr'), err.none);
  if (!show(checkOrder(raw, today(), ord?.due).err)) return;
  const r = await (ord ? send($('bSave'), 'PUT', '/orders/' + ord.no, raw) : send($('bSave'), 'POST', '/orders', raw));
  if (r !== true) { if (r?.err) show(r.err); return; }
  if (ord) { shown = ord.no; return closeOrder(); }
  listY = 0; shown = Math.max(...S.bills.map(b => b.no)); tab = 'received'; orderKey = uid(); $('bFind').value = '';
  fillOrder(blank()); openForm('bills', false); drawBills(); toBill();
}, 'submit');
// the box holds 10 numbers at most: an extra key does nothing, and a paste that is too long is refused, never cut short
let telWas = '', known = '';
const clearFind = () => { $('bFind').value = ''; shown = null; drawBills(); };
on('bTel', e => telWas = e.target.value, 'focus');
on('bTel', e => { const el = e.target; if (e.inputType == 'insertText' && el.value.length >= 10 && el.selectionStart == el.selectionEnd) e.preventDefault(); }, 'beforeinput');
on('bTel', e => {
  const el = e.target, raw = el.value.trim(); let d = raw.replace(/\D/g, '');
  if (/^\+9?$/.test(raw)) d = raw; else if (/^\+\s*91/.test(raw) || d.length == 12 && d.startsWith('91')) d = d.slice(2); else d = d.replace(/^0+/, '');
  const long = d.length > 10; if (long) d = telWas;
  if (el.value != d) el.value = d;
  if (long && (telWas.length < 10 || e.inputType == 'insertFromPaste')) { mark(el, 'That number is too long. Type exactly 10 numbers.'); e.stopPropagation(); }
  telWas = d;
  // a phone number from an earlier order fills in the name, but never over a name that was typed
  const w = $('bWho'), b = d.length == 10 && S.bills.findLast(x => x.tel == d);
  if (b ? !w.value || w.value == known : known && w.value == known) { w.value = known = b ? b.who : ''; mark(w, ''); }
}, 'input');
on('bTel', e => mark(e.target, telBad(e.target.value)), 'change');
for (const f of ['bForm', 'form']) on(f, e => { if (e.target.matches('input:not(#bGave)')) mark(e.target, ''); }, 'input');
let readyAt = 0;
// a WhatsApp link cannot carry a picture, so the app hands the picture and the customer's number to WhatsApp
async function sendPhoto(b) {
  const pic = await billPicture(b), name = `foldr-bill-${b.no}.png`;
  if (window.Phone?.share) return Phone.share(name, pic.toDataURL('image/png').split(',')[1], waNo(b));
  const file = new File([await new Promise(ok => pic.toBlob(ok))], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name == 'AbortError') return; }
  pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', billText(b)); $('photo').querySelector('.scroll').replaceChildren(pic); $('photo').showModal();
}
on('photoOk', () => $('photo').close());
// what cannot be undone asks first; the answer that changes nothing stands first
let sureDo;
function askFirst(title, text, no, yes, f) { $('sureT').textContent = title; $('sure').querySelector('p').textContent = text; $('sureNo').textContent = no; $('sureYes').textContent = yes; sureDo = f; $('sure').showModal(); $('sureNo').focus(); }
on('sureNo', () => $('sure').close());
on('sureYes', () => { $('sure').close(); sureDo(); });
// after cancelling, the list is shown again without the order
async function cancelOrder(no) {
  if (await send(null, 'POST', `/orders/${no}/void`, { void: true }) !== true) return;
  shown == null ? drawBills() : shutBill(); say(`Order ${no} is cancelled.`, 'OK', null, 3000);
}
on('bills', async e => {
  const b = e.target.closest('button,a') || e.target, t = b.dataset, x = S.bills.find(x => x.no == (t.n ?? $('bill').dataset.no));
  if (t.g) tap(t.g, 'less' in t ? -1 : 1);
  if (t.t) { tab = t.t; shown = null; if (tab == 'collected') cur = today(); drawBills(); }
  if (t.note) { const el = b.closest('.give').querySelector('input'); el.value = t.note; el.dispatchEvent(new Event('input', { bubbles: true })); }
  if (t.step) toStep(+t.step);
  if ('same' in t) { const [g, v] = b.closest('.item').querySelectorAll('input'); addItem(g.value, v.value, isKg(g.value) ? '' : '1'); sumUp(); $('items').lastElementChild.scrollIntoView({ block: 'center' }); }
  if ('r' in t) { b.closest('.item').remove(); $('items').children.length ? sumUp() : toStep(0); }
  if (t.due) { $('bDue').value = t.due; $('bDue').dispatchEvent(new Event('input', { bubbles: true })); }
  if ('more' in t) { b.hidden = true; const r = b.nextElementSibling; r.hidden = false; r.firstElementChild.focus(); }
  if (b.matches('.less,.more')) { const q = b.parentNode.querySelector('input'); q.value = Math.min(9999, Math.max(1, (parseInt(q.value) || 0) + (b.matches('.more') ? 1 : -1))); q.dispatchEvent(new Event('input', { bubbles: true })); }
  if ('ed' in t) { editOrder(x); openForm('bills', true); }
  if (t.o) { listY = scrollY; shown = +t.o; drawBills(); toBill(); }
  if ('v' in t) askFirst(`Cancel order ${x.no}?`, x.who + (x.pay ? ` paid ${money(total(x))} by ${x.pay == 'Cash' ? 'cash' : 'UPI'}. Give this money back.` : ' has not paid. There is no money to give back.') + ' A cancelled order cannot be brought back.', 'No, keep it', 'Yes, cancel it', () => cancelOrder(x.no));
  if ('m' in t) call('POST', `/orders/${x.no}/told`, {}, true).then(s => { shown = x.no; take(s); drawBills(); if (t.n) toBill(); }, () => {});
  // Ready in the list stays in the list. The next order moves up under the finger, so a double tap must not mark that one too
  const cash = t.p == 'Cash' ? $('oGave') : null; if (cash && checkGave(cash.value, total(x)).err) return cash.focus();
  if (t.s && t.n) {
    if (Date.now() - readyAt < 700 || await send(b, 'POST', `/orders/${x.no}/step`, { from: x.st, to: t.s }) !== true) return;
    readyAt = Date.now(); drawBills(); $('bList').querySelector('.rdy,.no')?.focus({ preventScroll: true });
    say(`Order ${x.no}, ${x.who}, is ready.`, 'Undo', async () => { if (await send(null, 'POST', `/orders/${x.no}/step`, { from: 'ready', to: 'back' }) === true) drawBills(); });
  } else if (t.s && await send(b, 'POST', `/orders/${x.no}/step`, { from: x.st, to: t.s, pay: t.p, gave: cash?.value }) === true) {
    const y = S.bills.find(y => y.no == x.no); tab = y.st == 'collected' ? 'ready' : y.st; if (y.done) cur = y.done; shown = y.no;
    drawBills(); $('bill').querySelector('.act button,.act a').focus({ preventScroll: true }); toBill();
  }
  if ('photo' in t) sendPhoto(x).catch(e => { console.error(e); say('The photo did not work. Send the bill as text.'); });
  if ('c' in t) (window.Phone ? Promise.resolve(Phone.copy(billText(x))) : navigator.clipboard.writeText(link(x) || billText(x))).then(() => b.textContent = 'Copied', () => b.textContent = 'Copy was blocked');
});
addEventListener('hashchange', () => { if (shownScreen() != 'spending') fromDaily = false; $('bFind').value = ''; shown = null; if (S) { draw(); scrollTo(0, 0); } });
// other phones' orders, and new versions, show up when this phone is opened again, and every minute while open
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (F.includes(document.activeElement.id)) document.activeElement.blur(); if (Object.keys(pend).length) flush(); } else refresh(); });
// one step back, for the button at the top and Android's own; what is typed stays. On the first list Android closes the app
window.goBack = () => {
  const v = shownScreen();
  const over = document.querySelector('dialog[open]');
  if (over) over.close();
  else if (v == 'bills' && formOpen(v) && step) toStep(step - 1);
  else if (formOpen(v)) {
    // a new order is kept by itself; a change to a saved one, or a spending, would be lost
    const leave = v == 'spending' ? shutSpend : closeOrder, lost = v == 'spending' ? spent() != spendWas : ord && JSON.stringify(sofar()) != ord.was;
    lost ? askFirst('Leave without saving?', 'What you typed here is not saved yet.', 'No, stay here', 'Yes, leave', leave) : leave();
  }
  else if (v == 'bills' && shown != null) shutBill();
  else if (v == 'bills' && $('bFind').value) clearFind();
  else if (v != 'bills') location.hash = 'bills';
  else if (tab != 'received') { tab = 'received'; drawBills(); }
  else return false;
  return true;
};
addEventListener('online', refresh); setInterval(refresh, 60000);

// ---- home screen ----
let ask;
const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone || window.Phone, ios = /iP(hone|ad|od)/.test(navigator.userAgent);
$('put').hidden = app;
$('putHow').textContent = ios ? 'In Safari, tap the Share button, then "Add to Home Screen".' : 'In Chrome, tap the three dots at the top, then "Add to Home screen" or "Install app".';
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('putB').hidden = false; $('putHow').hidden = true; });
on('putB', async () => { await ask.prompt(); $('putB').hidden = true; });
addEventListener('appinstalled', () => $('put').hidden = true);

start();
export { newVersion, say };
