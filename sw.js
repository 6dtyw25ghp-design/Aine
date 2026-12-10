const CACHE = 'aine-v7';
const ASSETS = [
  '.', 'index.html', 'styles.css', 'app.js', 'model.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'icon-180.png', 'icon-maskable-512.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(ASSETS.map(a => c.add(a))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Stale-while-revalidate: responde al instante y actualiza en segundo plano,
  // para que una versión nueva no quede atrapada en la caché vieja.
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => {
      const network = fetch(e.request).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      }).catch(() => hit || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()));
      return hit || network;
    })
  );
});
