// Debe coincidir con VERSION de constants.js (test v11 Fase 5.11).
const CACHE = 'aine-v69';
// Todo lo que la app necesita sin conexión. La instalación es atómica
// (cache.addAll): si falta un solo asset, la versión nueva no entra.
// Al añadir un módulo, añádelo aquí o el test de ASSETS fallará.
const ASSETS = [
  // Documento
  '.', 'index.html',
  // Estilos
  'styles.css',
  // Módulos
  'app.js', 'model.js', 'sync.js', 'util.js', 'keypad.js', 'toast.js',
  'sheets.js', 'gestures.js', 'store.js', 'sync-ui.js', 'dispatch.js',
  'view-hoy.js', 'view-calendario.js', 'view-finanzas.js', 'view-ajustes.js',
  'sheets-dia.js', 'sheets-dinero.js', 'sheets-misc.js', 'constants.js', 'crypto.js',
  'actions.js', 'types.js', 'diagnostics.js', 'boot.js',
  'theme-boot.js',
  // Iconos y manifiesto
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-180.png',
  'icon-maskable-512.png',
];
self.addEventListener('install', e => {
  // Atómico: cache.addAll o entra la versión entera o no entra nada; la
  // anterior sigue sirviendo. Sin skipWaiting automático: la app avisa y
  // Adri decide cuándo actualizar (mensaje SKIP_WAITING).
  e.waitUntil(caches.open(CACHE).then(c =>
    c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))));
});
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    // Solo nuestras cachés: en un origen compartido no se borran las ajenas.
    .then(keys => Promise.all(keys
      .filter(k => (k.startsWith('aine-') || k.startsWith('argent-')) && k !== CACHE)
      .map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Cache-first, pero solo en NUESTRA caché: caches.match a secas mira
  // todas las del origen y una caché vieja que no se pudo borrar en la
  // activación seguiría sirviendo la versión anterior para siempre.
  e.respondWith(
    caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }))
      .then(hit => hit || fetch(e.request).then(res => {
      if (res.ok && !e.request.headers.has('range')) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    }).catch(() => e.request.mode === 'navigate'
      ? caches.open(CACHE).then(c => c.match('index.html').then(m => m || c.match('.')))
      : Response.error()))
  );
});
