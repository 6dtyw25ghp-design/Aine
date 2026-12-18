# Fase 3.2 · Ledger en el bundle: propuesta (sin ejecutar)

**Necesita OK de Adri.** Este documento es la propuesta que pide la
auditoría v170; no se ha aplicado nada. El ledger sigue en modo
observación, sin activar, sin migración ni grants, y los seis
módulos de observación siguen en `ASSETS` y en `modulepreload`.

## Estado medido (aine-v172)

En el bundle de arranque (ASSETS + modulepreload), 67.231 bytes:

- `ledger-observe.js`, `ledger-sync-observer.js`,
  `ledger-rollout.js`, `ledger-rollout-store.js`,
  `ledger-capabilities.js`, `ledger-queue.js`.

En la práctica solo cuentan una cola vacía, leen la configuración de
rollout y pintan el diagnóstico de Ajustes; en modo legacy no hacen
ninguna llamada de red del ledger. Fuera del runtime ya están los
otros ocho `ledger-*.js` (coordinator, commit, read, batches,
queue-runner, rehearsal, auth-lifecycle, legacy-inventory), los
documentos `docs/tombstone-*` / `docs/ledger-*` y el harness
`tests/postgres/`, que CI sigue ejecutando.

## Diff propuesto si Adri da el OK (congelarlo)

1. Quitar los seis módulos de `ASSETS` en `sw.js` y de los
   `modulepreload` de `index.html`.
2. Quitar la llamada de observación en `sync-ui.js` (el diagnóstico
   de Ajustes pasaría a decir «ledger congelado» o desaparecería).
3. Mover los catorce `ledger-*.js` a `experimental/ledger/` con un
   README de estado (qué está validado, qué gates faltan y cómo
   reactivarlo), conservando sus tests y el harness en CI.
4. `tests/reachability.test.mjs` ya clasifica los ocho experimentales;
   con el OK, los seis de observación pasarían a esa misma lista y el
   test fijaría que ninguno vuelve al bundle sin decisión expresa.

Ganancia: ~67 KB menos de precache y arranque. Coste: reactivar el
piloto exigiría revertir el movimiento (git conserva la historia) y
revalidar observación/E2E antes de cualquier activación; los gates
pendientes (inventario real, evidencia fresca, autorización separada
de piloto/migración/grants) no cambian.

## Alternativa

Dejarlo como está: el coste es solo peso de arranque, sin riesgo
funcional, y el camino a piloto queda corto. Es lo que hay hoy.

## Decisión pendiente

- [ ] Congelar según el diff de arriba.
- [ ] Mantener la observación en el bundle.
