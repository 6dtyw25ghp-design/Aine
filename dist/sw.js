// Debe coincidir con VERSION de constants.js (test v11 Fase 5.11).
const CACHE = 'aine-v308';
// Todo lo que la app necesita sin conexión. La instalación es atómica
// (cache.addAll): si falta un solo asset, la versión nueva no entra.
// Al añadir un módulo, añádelo aquí o el test de ASSETS fallará.
const ASSETS = [
  '.',
  'actions.js',
  'app.js',
  'boot.js',
  'chrome.js',
  'constants.js',
  'crypto.js',
  'diagnostics.js',
  'dispatch.js',
  'early-tap.js',
  'gestures.js',
  'holidays.js',
  'home-model.js',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'import-csv.js',
  'index.html',
  'ios.css',
  'keypad.js',
  'ledger-capabilities.js',
  'ledger-observe.js',
  'ledger-queue.js',
  'ledger-rollout-store.js',
  'ledger-rollout.js',
  'ledger-sync-observer.js',
  'manifest-light.webmanifest',
  'manifest.webmanifest',
  'migrations.js',
  'model.js',
  'motion.js',
  'nav-cache.js',
  'perf.js',
  'render-restore.js',
  'sheets-dia.js',
  'sheets-dinero.js',
  'sheets-misc.js',
  'sheets.js',
  'storage-adapter.js',
  'store.js',
  'styles.css',
  'sync-ui.js',
  'sync.js',
  'theme-boot.js',
  'toast.js',
  'ui-state.js',
  'util.js',
  'view-ajustes.js',
  'view-calendario.js',
  'view-finanzas.js',
  'view-hoy.js',
];
// Tipos mínimos del service worker para checkJs: la lib WebWorker no
// puede convivir con DOM en el mismo programa tsc, y esto es todo lo
// que este archivo usa de la plataforma.
/** @typedef {{waitUntil: (p: Promise<unknown>) => void}} ExtendableEventLike
 * @typedef {ExtendableEventLike & {request: Request,
 *   respondWith: (r: Promise<Response>|Response) => void}} FetchEventLike
 * @typedef {{skipWaiting: () => Promise<void>,
 *   clients: {claim: () => Promise<void>},
 *   addEventListener: {(type: 'install'|'activate', listener: (e: ExtendableEventLike) => void): void,
 *     (type: 'fetch', listener: (e: FetchEventLike) => void): void,
 *     (type: 'message', listener: (e: MessageEvent) => void): void}}} ServiceWorkerScopeLike */
const swSelf = /** @type {ServiceWorkerScopeLike} */ (/** @type {unknown} */ (self));

swSelf.addEventListener('install', /** @param {ExtendableEventLike} e */ e => {
  // Atómico: cache.addAll o entra la versión entera o no entra nada; la
  // anterior sigue sirviendo. Sin skipWaiting automático: la app avisa y
  // Adri decide cuándo actualizar (mensaje SKIP_WAITING).
  e.waitUntil(caches.open(CACHE).then(c =>
    c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))));
});
swSelf.addEventListener('message', /** @param {MessageEvent} e */ e => {
  if (e.data && e.data.type === 'SKIP_WAITING') swSelf.skipWaiting();
});
swSelf.addEventListener('activate', /** @param {ExtendableEventLike} e */ e => {
  e.waitUntil(caches.keys()
    // Solo cachés aine-* antiguas: en un origen compartido no se borran
    // las ajenas, y las argent-* de la app anterior tampoco (v12 Fase
    // 1.7: sin migración explícita y documentada, no se tocan).
    .then(keys => Promise.all(keys
      .filter(k => k.startsWith('aine-') && k !== CACHE)
      .map(k => caches.delete(k))))
    .then(() => swSelf.clients.claim()));
});
swSelf.addEventListener('fetch', /** @param {FetchEventLike} e */ e => {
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
