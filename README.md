# Áine (PWA)

Tus finanzas y tu calendario laboral en una web instalable. Cada persona
la usa con **sus propios datos**: sin cuenta viven solo en su
dispositivo; con cuenta opcional (correo y contraseña) se sincronizan
vía Supabase, una fila por persona protegida por RLS.

Vanilla HTML/CSS/JS con módulos ES, sin framework ni bundler. El dinero
va siempre en céntimos enteros. `app.js` es la raíz de composición;
modelo (`model.js` fachada de dinero/turnos/pagos, sin DOM), vistas (`view-*.js`), hojas
(`sheets-*.js`), almacén (`store.js`, clave `aine-data-v1` con espejo
localStorage e IndexedDB), sync (`sync.js` + `sync-ui.js`), cifrado E2E
opcional (`crypto.js`) y gestos (`gestures.js`) viven en módulos
factory con contexto inyectado y sin capturar el estado (cada módulo lo
pide fresco con `getState()`).

## Qué hay en el repo

- Raíz: el código fuente de la app (`index.html`, `styles.css`
  —base en `@layer aine` y capa iOS sin capa al final, unidas en
  v317 sin reordenar la cascada; `ios.css` es stub vacío—, módulos
  de runtime, `sw.js`, manifiesto e iconos); en producción Pages sirve solo `dist/` (ver «Publicar») y la raíz queda como rollback.
  Más `schema.sql` y [`SUPABASE.md`](SUPABASE.md) (contrato de `aine_data`, RLS,
  claves y endurecimiento; el SQL se pega en el SQL Editor de Supabase).
- `tests/` — suite Node sin dependencias y herramientas (`seed.mjs`, `sources.mjs`,
  `count-tests.mjs`, `check-cache-version.mjs`, `bench.mjs`); E2E en `tests/e2e/`.
- `experimental/` — ledger por tombstones **no activo**: ningún módulo
  de runtime lo importa y moverlo ahí no lo activa (ver su README).
  Desde aine-v314 (Fase 4a) también viven ahí los seis módulos de observación del ledger, retirados del runtime con OK de Adri.
- `docs/` — diseño del ledger (`tombstone-ledger-*.md`,
  `ledger-*.md`), propuestas y la copia documentada del workflow
  de Pages (`pages-workflow.yml`).
- `scripts/package-audit.mjs` — zip de auditoría sin dependencias,
  sin `node_modules`, `dist/` ni PNG de capturas (solo iconos).
- `scripts/build.mjs` — build sin dependencias: calcula el runtime
  desde el grafo de imports con su propio recorrido, copia solo eso
  a `dist/` e inyecta VERSION/ASSETS/huella. Sin bundler ni
  minificación. `tests/reachability.test.mjs` fija que ningún módulo
  muerto entra en ASSETS, `modulepreload` ni `dist/`.
- `CHANGELOG.md` — cambios recientes (Hecho/Parcial/No hecho); el
  histórico vive en [`CHANGELOG-archive.md`](CHANGELOG-archive.md) y
  `CAMBIOS.md` se genera con `node scripts/build.mjs --cambios`.
- `PRUEBAS-MANUALES.md` — checklist QA en dispositivo.

## Probar en local

```bash
python3 -m http.server 8080   # abre http://localhost:8080
node --test tests/*.test.mjs
node tests/count-tests.mjs    # conteo generado: comportamiento vs [texto]
npx -y -p typescript@5.9.3 tsc --checkJs --noEmit -p jsconfig.json
cd tests/e2e && npm install && npx playwright-core install chromium
npm test                      # E2E; AINE_E2E_BROWSER=webkit; AINE_E2E_ROOT=dist sirve dist/
node tests/e2e/capturas-version.mjs --version v251 --out /tmp/aine-v251-capturas # --widths/--themes/--tabs/--font; sustituye a capturas-vNNN.mjs (desde la raíz; playwright-core vive en tests/e2e)
```

TypeScript fijado a **5.9.3** en README y en `docs/*-workflow.yml`.

> La PWA necesita HTTPS (o localhost) para instalarse y para el
> service worker. Cada versión sube la caché (`aine-vNN` en `sw.js` y
> `VERSION` en `constants.js`; al subirla, ejecuta
> `node tests/check-cache-version.mjs --write`). La instalación es
> atómica: la versión nueva entra entera o no entra, y la app avisa
> («Nueva versión · Actualizar») para actualizar cuando tú decidas.

## Publicar

### GitHub Pages (modo vigente)

1. Sube los archivos a un repositorio de GitHub. Si falta un solo
   módulo JS, la caché atómica no activa la versión nueva y la anterior
   sigue sirviendo: comprueba en Ajustes que la versión ha cambiado.
2. «Settings» → «Pages» → Source: «GitHub Actions». La URL será
   `https://tu-usuario.github.io/tu-repo/` y no cambia al actualizar;
   los datos de cada persona se quedan en su dispositivo.
3. Pipeline C5 activado (2026-12-23): `.github/workflows/pages.yml`
   (copia en `docs/pages-workflow.yml`) corre los tests, construye
   `dist/` con `scripts/build.mjs` y despliega solo eso: `tests/`,
   `docs/` y `experimental/` ya no se sirven (404). Sin la variable
   `AINE_PAGES_ACTIONS=true` el job deploy se omite. Rollback:
   Source otra vez a la rama `main` (raíz) y borrar la variable.
4. Workflows preparados en `docs/` (escribir `.github/workflows/`
   devuelve 403 a la integración; el CI real aún lleva tsc 5.6.3 y
   Pages aún no exige E2E). Paso manual exacto: en GitHub, abrir
   `.github/workflows/ci.yml` → lápiz (Edit) → sustituir todo por
   el cuerpo de `docs/ci-workflow.yml` desde `name: CI` → Commit a
   `main`; repetir con `.github/workflows/pages.yml` desde
   `docs/pages-workflow.yml` (desde `name: Pages`: tsc 5.9.3 y
   `deploy` depende de `build` **y** `e2e`). Comprobar Actions en
   verde; hasta copiarlos, CI/despliegue reales no han cambiado.

Netlify (deploy manual arrastrando la carpeta) y Vercel (importar el
repo, sin build) también sirven: es HTML/CSS/JS estático. En Netlify,
apaga la insignia «Powered by Netlify» si tu plan lo permite, porque
puede tapar la barra inferior.

## Añadirla a la pantalla de inicio

- **iPhone (Safari)**: abre la URL, pulsa Compartir → «Añadir a
  pantalla de inicio» → «Añadir». Ábrela con conexión la primera vez
  y guarda antes una copia JSON: la app instalada puede usar un
  almacenamiento distinto al del navegador. Sin imagen de arranque
  propia (`apple-touch-startup-image`): iOS exige un PNG exacto por
  tamaño y orientación; en su lugar muestra el fondo negro del
  manifiesto, el mismo de la app, así que la pantalla de arranque no
  destella en blanco.
- **Android (Chrome)**: menú ⋮ → «Añadir a pantalla de inicio» o
  «Instalar aplicación».

## Privacidad y copia de seguridad

- **Sin cuenta**, tus datos no salen de este aparato: viven en
  IndexedDB con espejo en `localStorage` (clave `aine-data-v1`), sin
  publicidad ni rastreadores.
- **Con cuenta** (opcional), se guardan también en Supabase para
  sincronizar entre aparatos, por defecto sin cifrado de extremo a extremo: quien administra el proyecto puede leerlos desde su panel.
  Las demás cuentas no pueden ver los tuyos (RLS: cada sesión solo
  accede a su fila). Con el cifrado de extremo a extremo de Ajustes,
  lo de la nube va cifrado con tu frase y ni quien administra el
  proyecto puede abrirlo; sin frase ni código de recuperación no se
  pueden recuperar los datos de la nube.
- Borrar los datos de la nube no borra la cuenta de acceso: el correo
  y la contraseña siguen existiendo. Para eliminar también la cuenta,
  usa «Borrar mi cuenta» en Ajustes → Cuenta y sincronización.
- Exporta una copia JSON cuando quieras (Ajustes → Copia de
  seguridad); Áine avisa en Hoy si nunca has exportado o si la última
  tiene más de 30 días; con sesión de sincronización activa no avisa
  (la nube ya guarda una copia). Una copia contiene tus cifras en claro:
  guárdala donde guardarías un extracto del banco. Antes de importar
  se guarda una copia automática de lo que había, restaurable desde
  Ajustes, y una copia irreconocible se rechaza sin tocar tus datos.
- Importar el CSV del banco (Ajustes → Datos): Áine adivina columnas,
  enseña cada movimiento antes de guardar y un solo «Deshacer» lo
  quita todo. Solo entra EUR.

## Festivos y notas

- Comunitat Valenciana con tablas oficiales 2026/2027 contrastadas con
  el DOGV; de 2028 en adelante, heurística marcada **estimado** hasta
  que salga el decreto. Los festivos locales se añaden en Ajustes.
  Revisión anual: añadir fecha a fecha la tabla del año siguiente a
  `HOLIDAYS_OFFICIAL` en `holidays.js` con la referencia del decreto;
  `node scripts/check-holidays.mjs` avisa desde octubre si falta y el
  workflow mensual abre un issue.
- La previsión no cuenta un salario medio: cada mes cobras una
  cantidad diferente. El cierre previsto de Hoy es una estimación y la
  app lo dice donde lo muestra.
- QA en dispositivo: `PRUEBAS-MANUALES.md`, sin marcar hasta probarla en el iPhone; los tests no reproducen gestos iOS.
