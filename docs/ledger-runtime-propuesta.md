# Propuesta (P3-30, v251): retirar los módulos ledger-* del runtime

**Estado: propuesta, No hecho. Pendiente del OK de Adri.** En v251 no
se ha retirado nada: los seis módulos siguen servidos, en `ASSETS`
del service worker y en `dist/`, y el ledger sigue en modo
observación sin activar. Este documento es la propuesta concreta
para decidir con números.

## Qué hay hoy en el runtime

Seis módulos `ledger-*.js` en la raíz, importados solo desde
`sync-ui.js` (observación) y entre ellos. No escriben en la nube,
no imponen decisiones y la ruta legacy es la única que sincroniza:

| Módulo | bytes | Para qué está en runtime |
| --- | ---: | --- |
| `ledger-queue.js` | 31.934 | Cola local de operaciones; en runtime solo se usa `count(userId)` para el diagnóstico |
| `ledger-sync-observer.js` | 11.271 | Observa la sync legacy y deriva el estado que tendría el ledger |
| `ledger-rollout.js` | 9.483 | Decisión de rollout (qué modo tocaría según config/cuenta) |
| `ledger-rollout-store.js` | 6.610 | Persiste la config de rollout leída |
| `ledger-observe.js` | 4.875 | Orquesta la observación y el texto de diagnóstico de Ajustes |
| `ledger-capabilities.js` | 3.058 | Negocia capabilities con el servidor si la decisión sería escribible |
| **Total** | **67.231 bytes** | ≈16.717 bytes con gzip -9 |

Medido en aine-v251 (`wc -c ledger-*.js`; gzip sobre la
concatenación). Es lo que cada instalación descarga y cachea en el
service worker aunque el ledger no esté activo. Sin contar
`experimental/ledger-*`, que ya no se sirve en `dist/` ni entra en
`ASSETS`.

## Qué saldría si Adri da el OK

1. `sync-ui.js` deja de importar `createLedgerObservation` y
   `createLedgerQueue`; `observeLedger()` y el texto de diagnóstico
   pasan a un stub honesto («Ledger: en observación retirada del
   runtime; sin activar») o la fila sale de Ajustes → Avanzado.
2. Los seis archivos se mueven a `experimental/` (junto al resto del
   ledger no activo) y salen de `ASSETS` en `sw.js`; el build de
   `dist/` los deja fuera solo por el grafo de imports
   (`scripts/reachability.mjs`), sin tocar el build.
3. Subida de versión de caché como siempre (instalación atómica):
   quien actualice deja de descargarlos; quien no, sigue igual.
4. Los tests de ledger (`tests/ledger-*.test.mjs`) seguirían
   probando los módulos en `experimental/` ajustando rutas; la
   cobertura del diseño no se pierde, solo deja de viajar a cada
   teléfono.

Ahorro: **67.231 bytes** por instalación (≈16,7 KB gzip), menos
parseo en el arranque y una superficie menor que mantener en cada
versión. No cambia datos, formato, SCHEMA, SQL ni sincronización:
la observación no escribe nada de lo que la app necesite.

## Qué se pierde

- La **observación** en aparatos reales: dejaríamos de ver en
  Ajustes → Avanzado el diagnóstico de qué haría el ledger con la
  cuenta y los datos de cada persona (decisión de rollout,
  capabilities del servidor, operaciones en cola). Ese diagnóstico
  era la evidencia previa a cualquier activación.
- La señal temprana si el servidor cambiara capabilities o config:
  sin observador en runtime, solo se vería en pruebas de
  laboratorio (harness Postgres y proyecto de prueba).
- El flag de rollback `aine-ledger-observe-v1=off` dejaría de tener
  sentido en runtime.

## Cómo volver atrás

Revertir el commit de la retirada (o reimportar
`createLedgerObservation` en `sync-ui.js`, devolver los seis
archivos a la raíz y a `ASSETS`, y subir la versión de caché). Los
datos locales de observación (config de rollout guardada, cola)
no se borran al retirar: quedan en el aparato y el observador los
retomaría al volver. Ningún dato de la persona depende de ellos.

## Decisión que se pide

- **A (recomendada si el ledger no se va a activar pronto):**
  retirar del runtime como arriba y reactivar la observación solo
  cuando haya fecha de piloto.
- **B:** dejarlo como está hasta decidir el piloto, asumiendo los
  67 KB por instalación a cambio del diagnóstico en real.

Sin OK de Adri no se toca: queda **No hecho** en el CHANGELOG de
v251.
