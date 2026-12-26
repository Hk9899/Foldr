// Keeps the app's files in the phone, so Foldr opens without internet. build.js fills in the names.
const NAME = 'foldr-VERSION', FILES = [];
addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('foldr-') && k != NAME).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method != 'GET' || new URL(e.request.url).origin != location.origin) return;
  e.respondWith(caches.open(NAME).then(async c => await c.match(e.request.mode == 'navigate' ? './' : e.request, { ignoreSearch: true }) ?? fetch(e.request)));
});
