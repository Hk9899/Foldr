// Keeps the shop's records in this phone (IndexedDB) and answers the screens in place of the online server.
import { todayIn } from '../public/rules.js';
import { change, empty } from './shop.js';

const FULL = 'Not saved. This phone could not keep it. Free some space on the phone, then try again.';
const NONE = 'This browser does not let Foldr keep records. Open Foldr in Chrome or Safari, and not in a private window.';
let opening;
const open = () => opening ??= new Promise((ok, no) => {
  const r = indexedDB.open('foldr', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { r.result.onclose = () => opening = null; ok(r.result); }; r.onerror = () => no(r.error);
}).catch(e => { opening = null; throw e; });
// Reads the keys, lets f change them, and says yes only when the phone has really kept the change.
// One step at a time, also with Foldr open twice.
// shortcut: all records are written on each change, fine for some years of orders; keep one record per order if saving gets slow
export async function use(keys, f) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction('kv', f ? 'readwrite' : 'readonly', { durability: 'strict' }), kv = t.objectStore('kv'), got = {}; let out = got;
    keys.forEach((k, i) => kv.get(k).onsuccess = e => { got[k] = e.target.result; if (i == keys.length - 1 && f) { out = f(got); for (const [k, v] of Object.entries(out.put ?? {})) kv.put(v, k); } });
    t.oncomplete = () => ok(out); t.onabort = t.onerror = () => no(t.error);
  });
}

export const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || /Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
export const installed = matchMedia('(display-mode: standalone)').matches || !!navigator.standalone || !!window.Phone;
const answer = (status, j) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
window.fetch = async (url, o) => {
  // on an iPhone the home screen app has its own records, so nothing may be typed before it is added
  if (ios && !installed) return answer(403, { error: 'First add Foldr to your phone. Tap the Share button, then "Add to Home Screen". Then open Foldr from its new picture on the home screen.' });
  try {
    if (o.method == 'GET') return answer(200, (await use(['shop'])).shop ?? empty());
    const { res } = await use(['shop'], ({ shop: S = empty() }) => { const res = change(S, url, JSON.parse(o.body), todayIn(S.tz)); return { res, put: res[0] == 200 ? { shop: S } : {} }; });
    return answer(...res);
  } catch (e) { console.error(e); return answer(507, { error: o.method == 'GET' ? NONE : FULL }); }
};
