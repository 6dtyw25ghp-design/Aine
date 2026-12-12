// Debe coincidir con VERSION de constants.js; test_ui.py comprueba sincronía.
const CACHE = 'aine-3';
// Todo lo que la app necesita sin conexión. La instalación es atómica
// (cache.addAll): si falta un solo asset, la versión nueva no entra.
// Al añadir un módulo, añádelo aquí o el test de ASSETS fallará.
const ASSETS = [
  '.', 'index.html', 'styles.css', 'views.css', 'forms.css',
  'assets/inter.woff2','assets/alex.webp','assets/aine.svg',
  'app.js','model.js','migrations.js','sync.js','util.js','keypad.js','toast.js',
  'sheets.js','gestures.js','store.js','sync-ui.js','dispatch.js',
  'view-hoy.js','home-model.js','view-calendario.js','view-finanzas.js','view-ajustes.js',
  'sheets-dia.js','sheets-dinero.js','sheets-misc.js','constants.js','crypto.js',
  'actions.js','diagnostics.js','boot.js','theme-boot.js','symbols.js','profile.js','demo.js',
  'design.js','navigation.js','overview.js','search.js','interactions.js','manifest.webmanifest','icon-192.png','icon-512.png',
  'icon-180.png','icon-maskable-512.png'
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
  // Atómico: cache.addAll o no entra la versión. Tras precache, skipWaiting
  // para que iOS/Safari no se queden con el worker viejo hasta un toast.
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' }))))
      .then(() => swSelf.skipWaiting())
  );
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
      .filter(k => k !== CACHE && (k.startsWith('aine-alba-') || k.startsWith('aine-') || k === 'Áine' || k.startsWith('Áine')))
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
