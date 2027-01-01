// Network first, so a new version shows at once; the saved copy is only for offline play
const PREFIX = 'city-drive-app-', CACHE = PREFIX + 'v6';
const FILES = ['./', 'index.html', 'style.css', 'dist/game.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
addEventListener('install', e => {
  // a file that is not there (single-file build) is simply skipped
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(FILES.map(f => c.add(f)))).then(() => skipWaiting()));
});
addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => clients.claim()));
});
addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(registration.scope)) return; // only this game's own files
  const key = url.origin + url.pathname; // every ?seed= shares one saved copy
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
    return res;
  }).catch(async () => (await caches.match(key, { cacheName: CACHE })) || Response.error()));
});
