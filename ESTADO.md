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
- **Calidad**: `node:test` sin jsdom (DOM mínimo propio), **ESLint 10**
  (`npm run lint`, solo reglas de bug), E2E opcional con Playwright
  (`tests/e2e/`), contraste/capturas con Python + Playwright, TypeScript
  5.6.3 (`tsc --noEmit -p jsconfig.json` y `tsconfig.json`, checkJs) y CI
  en `.github/workflows/ci.yml` (npm ci + lint + tsc ×2 + suite + conteo).

## Funcionalidades terminadas y archivos clave

Todo el producto está implementado (v91 según `CHANGELOG.md`): Hoy,
Calendario, Finanzas, Ajustes, bote/pagos/previsión, turnos y festivos,
copias de seguridad, sync con conflictos, deshacer en cadena, gestos,
accesibilidad y PWA instalable.

Trabajo de esta rama (commits `1408b47`, `ecd86ab`, `00db735` + el de
cierre, todo verificado en verde):

- **Layout restaurado** — el snapshot estaba plano y los tests no podían
  ejecutarse (importaban `../model.js`):
  - `tests/` — los 28 `*.test.mjs` + `sources.mjs`, `seed.mjs`,
    `count-tests.mjs`, `fixture-v3.json`, `bench.mjs`,
    `check-cache-version.mjs` + `cache-version.json`, `test_ui.py`,
    `capturas_regresion.py`, `requirements.txt`, `regresion-modelo.mjs`.
  - `tests/e2e/` — `helpers.mjs`, `aine.e2e.mjs`, `run.mjs`,
    `capturas.mjs`, `contrast.mjs` + `package.json`/`package-lock.json`.
- **`package.json` en raíz**: `type: module`, scripts `test`, `lint`,
  `test:count`, `test:e2e`, `check:cache`; devDeps `eslint`, `@eslint/js`,
  `globals`, `typescript@5.6.3` (+ lock).
- **`.github/workflows/ci.yml`**: `npm ci` → ESLint → `node --test` →
  conteo → `tsc ×2` (jsconfig y tsconfig).
- **ESLint en verde** (`eslint.config.mjs`): `no-undef`, `no-unused-vars`
  (con `ignoreRestSiblings`), `no-empty`, `no-useless-assignment`… sin
  reglas de estilo. **Ojo**: la config va en `.mjs`, no `.js` — un `.js`
  nuevo en la raíz rompe la paridad `modulepreload` (test 5.1).
- **Código muerto retirado sin cambio de comportamiento**: destructuras
  sin usar en `app.js`/`actions.js`/vistas, imports sin usar, asignaciones
  inútiles, `catch (e)` vacíos. Un caso real cazado por el lint:
  `openBoteSheet` sí se usa en `app.js` (hash `#bote`) y volvió a la
  destructura.
- **`tsconfig.json` arreglado**: `lib` ES2022 → ES2023 (`useGrouping:
  'always'` se tipa desde `lib.es2023.intl`); ambos configs a 0 diagnósticos.
- **`.gitignore`**: `node_modules/`, salidas de capturas/Python.
- **`legacy/`**: 8 módulos muertos (`demo/design/interactions/
  navigation/overview/profile/search/symbols.js`).
- **Barra «Añadir» con el trisquel real del icono (`aine-v87/v88`)**: sin
  caja negra; usa la silueta del propio `icon-192.png`
  (`trisquel-mask.png`) como máscara CSS sobre `currentColor`
  (`ios.css`; el asset está en los ASSETS del SW): mismo dibujo que el
  icono de app, teñido como el resto de botones (estado y tema). En
  `aine-v88` la máscara se regeneró sin recorte (cuadrada, 15 px de
  margen, sin cortar el glow) y el botón mide 28 px. En `aine-v89` las
  cuatro pestañas se rediseñan con aspecto iOS nativo (capa final en
  `styles.css`: títulos grandes, listas agrupadas, hairlines, botones
  y controles con radio de sistema).
- **Versiones `aine-v85` → `aine-v92`**: ASSETS cambiados →
  `VERSION`/`CACHE` subidas, registro de caché reescrito y los tests que
  pineaban la versión actualizados (paso obligatorio de cada release).
- **Docs**: este `ESTADO.md`, entrada en `CAMBIOS.md`, entradas `aine-v85`
  y `aine-v92` en `CHANGELOG.md`, `legacy/` y `npm run lint` en el README.

Verificado: `npm test` → **298/298** (242 comportamiento + 56 `[texto]`);
`npm run lint` → 0; `tsc` ×2 → 0; `check-cache-version` → ok
(`aine-v90`, hash `4a6268bf72d1d8bb`).

## Errores abiertos o tareas a medias

1. **E2E sin ejecutar** — no hay Chromium en el sandbox (el runner se
   salta con código 0). Para correrlo: `cd tests/e2e && npm install &&
   npx playwright-core install chromium`.
2. **Verificación manual pendiente** (según `CHANGELOG.md`): fases iOS
   v78–v84 marcadas «Sin verificar en navegador» y checklist de
   iPhone/Safari.
3. **`strict` de TypeScript pendiente** — con los errores actuales ya
   resueltos, se puede empezar a activar `strictNullChecks` por módulos.
4. **Fases de producto sin probar en dispositivo** — ver `PRUEBAS-MANUALES.md`.

## Siguiente paso exacto

1. **Mirar la pestaña «Checks» del PR #1**
   (<https://github.com/6dtyw25ghp-design/Aine/pull/1>): debe pasar el
   job `CI` (lint + tests + conteo + tsc ×2). Si algo falla, arreglarlo
   en esta rama y volver a hacer push (el PR se actualiza solo).
2. **Decisión del usuario**: fusionar el PR #1 (o pedir cambios). No
   fusionar sin revisar; `main` solo avanza vía PR.
3. **Después**: verificación real en Safari/iPhone de la capa iOS
   v78–v85 (única cosa que este entorno no puede comprobar) y, opcional,
   activar `strictNullChecks` por módulos.
