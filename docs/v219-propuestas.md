# v219 · Propuestas (F): ledger, registro y archivado — NO ejecutar

**Estado: propuestas sin ejecutar.** Nada de este documento se ha
aplicado en v219. Cada punto necesita el OK explícito y separado de
Adri antes de tocar código, producción, Supabase o el registro. Lo
que sí se hizo en v219 (A4/D/E) va en el informe de la versión, no
aquí; esto es solo el papel para decidir.

## 1. Ledger: congelar el bundle o activar (elegir, no ambas)

Estado hoy: observación en runtime (`ledger-observe.js`,
`ledger-sync-observer.js`, `ledger-rollout.js`,
`ledger-rollout-store.js`, `ledger-capabilities.js`,
`ledger-queue.js`: 67.231 bytes en ASSETS medidos en v219), resto en
`experimental/`, sin escrituras por ledger, sin migración ni grants.
La propuesta detallada ya existe en
`docs/fase3-ledger-bundle-propuesta.md`; v219 no la ejecuta.

Opciones para Adri, con recomendación:

- **A. Congelar (recomendada si no hay fecha de activación):** sacar
  los seis módulos de observación de ASSETS/modulepreload y moverlos
  a `experimental/` con sus tests. Ahorra ~67 KB de precarga
  (~25 KB gzip) y deja de pagar coste de arranque por un diagnóstico.
  Riesgo: reactivar exige reinsertarlos y revalidar gates; el código
  no se borra, solo sale del bundle.
- **B. Activar por fases:** seguir el plan de
  `docs/ledger-phase-e-integration-plan.md` solo cuando los gates
  estén completos (Auth/E2E en interfaz, cutover legacy, inventario
  real de clientes, backup y rollback validados). Sin esos gates, no
  activar: la prioridad sigue siendo la integridad de los datos.
- **C. Dejar como está:** coste conocido (67 KB precargados) y cero
  riesgo de regresión. Es lo que hace v219.

## 2. Registro público de Supabase

Decisión ya tomada por Adri el 2026-12-18: registro abierto para que
otra persona pueda crear su cuenta. **No se reabre como pendiente.**
Propuesta solo de vigilancia, sin ejecutar: si algún día aparece
abuso (cuentas masivas, spam), las palancas serían, en orden,
confirmación de correo obligatoria, captcha en el alta y cerrar el
registro dejando invitaciones manuales. Ninguna se aplica sin OK y
ninguna afecta a las cuentas existentes.

## 3. Archivado: tombstones, CHANGELOG/CAMBIOS y screenshots

- **Tombstones:** hoy no se purgan por antigüedad (un aparato que
  vuelve tras meses no resucita borrados). Propuesta sin ejecutar:
  purgar solo tombstones anteriores a la última sincronización
  confirmada de todos los aparatos conocidos, nunca por edad a secas.
  Requiere inventario de clientes fiable (gate del ledger); hasta
  entonces, conservar: son ~50 caracteres cada uno.
- **CHANGELOG-archive.md (222.660 bytes) y CAMBIOS.md (16.133):**
  valorados en v219 y **se quedan**. CAMBIOS se genera desde
  CHANGELOG (`scripts/build.mjs --cambios`) y varios tests fijan su
  cabecera; el archivo guarda el historial completo enlazado desde
  README. Moverlos a `docs/` rompería enlaces y tests sin ahorrar
  nada en runtime (no van en ASSETS ni en dist). Si algún día pesa
  en el repo, la salida es comprimir el archivo histórico en un
  único fichero por año, con OK y ajustando tests/enlaces a la vez.
- **Screenshots SVG de raíz** (`screenshot-hoy.svg`,
  `screenshot-calendario.svg`: 169.737 bytes entre los dos):
  **no borrados en v219**, propuesta aquí. El manifiesto no los
  referencia (Chrome ignora SVG en `screenshots` y el conector de
  GitHub no sube PNG en el push de texto; ver v216 F7). Opciones:
  A) borrarlos y regenerar capturas PNG reales cuando haya vía de
  subida binaria; B) moverlos a `capturas-auditoria/` como
  referencia histórica; C) dejarlos. Recomendación: B si sirven de
  referencia visual, A si nadie los mira. Necesita OK porque son la
  única captura «de tienda» que hay hoy.

## 4. Coordinación D3: aviso «el espejo no cabe»

Hecho en v219 sin tocar la vista: `store.js` expone
`autoBackupInfo().mirrorWarning` y lo incluye en `.warning`, que
`view-ajustes.js` ya pinta como pie del grupo Datos. Si el agente
visual quiere darle fila propia en Ajustes › Datos (icono, detalle,
acción «Exportar copia»), el hook ya está: basta leer
`mirrorWarning` (texto o `''`). No hace falta estado nuevo.

## 5. E4 · ASSETS medidos (v219, antes del bump de versión)

46 entradas en ASSETS (45 archivos + `.`): **1.107.248 bytes** en
crudo, **444.745 bytes** sumando gzip-9 por archivo.

| Grupo | Archivos | Crudo | Gzip |
| --- | ---: | ---: | ---: |
| JS | 37 | 794.759 | 249.079 |
| CSS | 2 | 152.757 | 39.538 |
| PNG (iconos) | 4 | 154.808 | 154.580 |
| Resto (HTML, manifest) | 2 | 4.924 | 1.548 |

Los iconos PNG son el 35 % del peso gzip y no comprimen: cualquier
reducción seria pasa por iconos (p. ej. no precargar el maskable de
512 en la instalación inicial) o por el ledger en observación
(67.231 bytes, punto 1). Ambas son propuestas con OK, no hechos:
precargar menos iconos puede dejar la PWA sin icono offline en
algún tamaño, y eso se prueba en el iPhone de Adri antes de darlo
por bueno. El test `tests/v219-core.test.mjs` fija que todo ASSET
existe y que el total queda por debajo de 1,2 MB.

## 6. E2 · CI y el posible 403 al publicar

`.github/workflows/ci.yml` local y `docs/ci-workflow.yml` quedan
alineados en v219: TypeScript 5.9.3 (antes 5.6.3 en el workflow),
paso `node tests/check-cache-version.mjs` y paso de build
(`node scripts/build.mjs dist`, sin publicar). Si al subir a GitHub
la integración devuelve 403 al escribir en `.github/workflows/`
(pasó en v203: «Resource not accessible by integration»), el arreglo
es manual una sola vez: pegar `docs/ci-workflow.yml` en
`.github/workflows/ci.yml` desde la web de GitHub. Hasta que se
suba la versión a v219 y se registre el hash
(`node tests/check-cache-version.mjs --write`), el paso de caché
fallará a propósito: es la puerta que impide publicar contenido
nuevo con la caché vieja.
