# ESTADO.md — Áine (2026-12-13)

> Resumen técnico para continuidad. Rama de trabajo: `arena/cd111067-aine`
> (PR #1 abierto contra `main`; la rama `main` no se modifica ni se le hace
> push directo).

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
  tipos con TypeScript 5.6.3 (`tsc --noEmit -p jsconfig.json` y
  `tsconfig.json`, checkJs) y CI en `.github/workflows/ci.yml` (ya subida,
  se ejecuta en el PR #1).

## Funcionalidades terminadas y archivos clave

Todo el producto está implementado (v84 según `CHANGELOG.md`): Hoy,
Calendario, Finanzas, Ajustes, bote/pagos/previsión, turnos y festivos,
copias de seguridad, sync con conflictos, deshacer en cadena, gestos,
accesibilidad y PWA instalable.

Trabajo de esta rama (commits `1408b47`, `ecd86ab` + el de esta
actualización, todo verificado en verde):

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
- **`.github/workflows/ci.yml`** (nuevo): `node --test tests/*.test.mjs`
  + conteo generado + `tsc 5.6.3` con `jsconfig.json` **y** `tsconfig.json`.
- **`tsconfig.json` arreglado**: `lib` ES2022 → ES2023 — `useGrouping:
  'always'` de `model.js` se tipa desde `lib.es2023.intl`, así que con
  ES2022 daba 2× TS2769. Ahora **ambos configs pasan a 0 diagnósticos**.
- **`.gitignore`** (nuevo): `node_modules/`, salidas de capturas/Python.
- **`legacy/`** (nuevo): 8 módulos muertos (`demo/design/interactions/
  navigation/overview/profile/search/symbols.js`) que no cargaba nadie y
  rompían la paridad `modulepreload` (test 5.1) y de ASSETS (test SW).
- **Docs**: `ESTADO.md` (este archivo), entrada de `legacy/` en el README
  y entrada de cambio en `CAMBIOS.md`.

Verificado: `npm test` → **298/298** (242 comportamiento + 56 `[texto]`);
`node tests/check-cache-version.mjs` → ok (`aine-v84`, hash
`bc0e892c6ba44bae`); `tsc -p jsconfig.json` y `tsc -p tsconfig.json` →
verdes con TS 5.6.3.

## Errores abiertos o tareas a medias

1. **E2E sin ejecutar** — no hay Chromium en el sandbox (el runner se
   salta con código 0). Para correrlo: `cd tests/e2e && npm install &&
   npx playwright-core install chromium`.
2. **Verificación manual pendiente** (según `CHANGELOG.md`): fases iOS
   v78–v84 marcadas «Sin verificar en navegador» y checklist de
   iPhone/Safari.
3. **CI sin primera ejecución confirmada** — el workflow está subido en
   el PR #1; falta comprobar que pasa en GitHub (298 tests + tsc ×2).
4. **P1 futuro**: ESLint con regla `esc()`/`innerHTML` para XSS y subir
   `strict` en tsconfig (los 2 errores que quedaban ya están resueltos,
   así que `strict` es viable por módulos).

## Siguiente paso exacto

1. **Mirar la pestaña «Checks» del PR #1**
   (<https://github.com/6dtyw25ghp-design/Aine/pull/1>): debe pasar el
   job `CI` (tests + conteo + tsc ×2). Si algo falla, arreglarlo en esta
   rama y volver a hacer push (el PR se actualiza solo).
2. **Decisión del usuario**: fusionar el PR #1 (o pedir cambios). No
   fusionar sin revisar; `main` solo avanza vía PR.
3. **Después**: verificación real en Safari/iPhone de la capa iOS
   v78–v84 (única cosa que este entorno no puede comprobar) y, si se
   quiere, el P1 de ESLint/`strict`.
