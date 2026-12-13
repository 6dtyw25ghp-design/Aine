# ESTADO.md — Áine (2026-12-13)

> Resumen técnico para continuidad. Rama de trabajo: `arena/cd111067-aine`.
> La rama `main` no se modifica ni se hace push a ella.

## Objetivo y tecnologías

- **Áine**: PWA instalable de finanzas personales + calendario laboral.
  Cada persona usa sus propios datos: localStorage/IndexedDB sin cuenta;
  con cuenta opcional (correo + contraseña) sincroniza con Supabase
  (Auth + PostgREST sin SDK, una fila por persona protegida por RLS) y
  cifrado E2E opcional de lo que sube (WebCrypto).
- **Stack**: HTML/CSS/JS vanilla con ES modules, **sin build ni
  dependencias en runtime**; service worker atómico versionado (cache-first
  con aviso «Nueva versión · Actualizar»); tema claro/oscuro con tokens y
  contraste AA medido par por par.
- **Calidad**: `node:test` sin jsdom (DOM mínimo propio), E2E opcional con
  Playwright (`tests/e2e/`), contraste/capturas con Python + Playwright,
  tipos con TypeScript 5.6.3 (`tsc --noEmit -p jsconfig.json`, checkJs) y
  CI en `.github/workflows/ci.yml` (aún sin subir).

## Funcionalidades terminadas y archivos clave

Todo el producto está implementado (v84 según `CHANGELOG.md`): Hoy,
Calendario, Finanzas, Ajustes, bote/pagos/prevvisión, turnos y festivos,
copias de seguridad, sync con conflictos, deshacer en cadena, gestos,
accesibilidad y PWA instalable.

Trabajo de esta rama (commit `1408b47`, verificado en verde):

- **Layout restaurado** — el snapshot estaba plano y los tests no podían
  ejecutarse (importaban `../model.js`). Ahora:
  - `tests/` — los 28 `*.test.mjs` + `sources.mjs`, `seed.mjs`,
    `count-tests.mjs`, `fixture-v3.json`, `bench.mjs`,
    `check-cache-version.mjs` + `cache-version.json`, `test_ui.py`,
    `capturas_regresion.py`, `requirements.txt`, `regresion-modelo.mjs`.
  - `tests/e2e/` — `helpers.mjs`, `aine.e2e.mjs`, `run.mjs`,
    `capturas.mjs`, `contrast.mjs` + `package.json`/`package-lock.json`
    (playwright-core).
- **`package.json` en raíz** (nuevo): `type: module` y scripts `test`,
  `test:count`, `test:e2e`, `check:cache`.
- **`.github/workflows/ci.yml`** (nuevo, local): `node --test
  tests/*.test.mjs` + conteo generado + `tsc 5.6.3` con `jsconfig.json`
  (lo exige el test 5.9 de `v11-fase5.test.mjs`).
- **`legacy/`** (nuevo): 8 módulos muertos (`demo/design/interactions/
  navigation/overview/profile/search/symbols.js`) que no cargaba nadie y
  rompían la paridad `modulepreload` (test 5.1) y de ASSETS (test SW).
- **`README.md`**: entrada de `legacy/`; el resto de instrucciones ya
  cuadra con el layout real (`node --test tests/*.test.mjs`, `cd tests/e2e
  && npm install && npm test`, etc.).

Verificado: `npm test` → **298/298** (242 comportamiento + 56 `[texto]`);
`node tests/check-cache-version.mjs` → ok (`aine-v84`, hash
`bc0e892c6ba44bae`); `tsc -p jsconfig.json` → verde con TS 5.6.3.

## Errores abiertos o tareas a medias

1. **Push pendiente** — no se ha subido nada a GitHub. La sesión está
   fijada a la rama `arena/cd111067-aine`; no es posible crear ni
   cambiarse a `borrador-ia` desde aquí (Arena asocia la sesión a su
   rama). Pendiente de decisión: subir la rama de sesión o mantenerlo en
   local. En ningún caso se hará push a `main`.
2. **`tsconfig.json` en rojo** — 2 errores TS2769 en `model.js` (overload
   de `Intl.NumberFormat`, líneas 174 y 191). El verde oficial es
   `jsconfig.json`; este tsconfig no se usa en CI.
3. **E2E sin ejecutar** — no hay Chromium en el sandbox (el runner se
   salta con código 0). Para correrlo: `cd tests/e2e && npm install &&
   npx playwright-core install chromium`.
4. **Verificación manual pendiente** (según `CHANGELOG.md`): fases iOS
   v78–v84 marcadas «Sin verificar en navegador» y checklist de
   iPhone/Safari.
5. **CI inactivo** — `.github/workflows/ci.yml` existe pero solo correrá
   cuando el repositorio se suba.

## Siguiente paso exacto

1. **Resolver el push** (decisión del usuario): subir el commit `1408b47`
   + `ESTADO.md` a la rama de sesión `arena/cd111067-aine` — única vía de
   push disponible desde esta sesión — o dejarlo todo en local. Si se
   quiere una rama llamada `borrador-ia`, puede crearse después desde
   GitHub (o localmente por la persona) partiendo de esa rama, sin tocar
   `main`.
2. **En cuanto haya push**: comprobar en GitHub que la CI pasa (298 tests
   + tsc con jsconfig).
3. **P1 posterior** (una vez estabilizado): ESLint con regla
   `esc()`/`innerHTML` para XSS, subir `strict` en tsconfig arreglando los
   2 errores de `model.js`, y verificación real en Safari/iPhone de la
   capa iOS v78–v84.
