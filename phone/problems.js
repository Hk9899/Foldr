// Remembers the last faults of the app in this phone, so the shop can send them to whoever looks after Foldr.
// Only the time and the fault are kept: no customer, no order, no amount.
const KEY = 'foldr-problems', text = e => (e instanceof Error || e?.name ? `${e.name}: ${e.message} ${(e.stack ?? '').match(/\w+\.js:\d+:\d+/)?.[0] ?? ''}` : String(e)).trim().slice(0, 200);
export const problems = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { return []; } };
const keep = e => { try { localStorage.setItem(KEY, JSON.stringify([...problems(), new Date().toISOString().slice(0, 16) + ' ' + text(e)].slice(-10))); } catch { /* the phone is full, which the screen says already */ } };
addEventListener('error', e => keep(e.error ?? e.message)); addEventListener('unhandledrejection', e => keep(e.reason));
// every fault the app catches itself is written with console.error
const write = console.error; console.error = (...a) => { keep(a[0]); write(...a); };
