# experimental/ — código no activo

Módulos que **no** forman parte de la app: el ledger por tombstones
y `bloque-c-propuestas.js` (bloque C: C1 ya activado en v205 dentro
de `sync.js`, aquí queda como referencia; C2 preparado sin activar,
ver [`docs/bloque-c-diseno.md`](../docs/bloque-c-diseno.md) y los
tests `tests/v204.test.mjs` / `tests/v210.test.mjs`).

Los del ledger por tombstones tampoco forman parte de la app:
ningún módulo de runtime los importa, no van en ASSETS del service
worker ni en `modulepreload`, y moverlos aquí (aine-v198, fase 6 de
la auditoría v192) **no los activa**. Activar el ledger sigue
necesitando el OK explícito de Adri y los gates de
[`docs/tombstone-ledger-rollout-gates.md`](../docs/tombstone-ledger-rollout-gates.md).

- `ledger-auth-lifecycle.js`, `ledger-batches.js`, `ledger-commit.js`,
  `ledger-coordinator.js`, `ledger-legacy-inventory.js`,
  `ledger-queue-runner.js`, `ledger-read.js`, `ledger-rehearsal.js`.
- Observación retirada del runtime en aine-v314 (Fase 4a, OK de Adri):
  `ledger-capabilities.js`, `ledger-observe.js`, `ledger-queue.js`,
  `ledger-rollout.js`, `ledger-rollout-store.js`,
  `ledger-sync-observer.js`. Sin fila de diagnóstico en Ajustes;
  datos locales huérfanos (flag, config, IndexedDB de cola) no se
  borran. El adaptador RPC de `sync.js` y el cifrado de lotes de
  `crypto.js` quedan intactos: sacarlos sería otra decisión.

Los cubren sus tests en `tests/ledger-*.test.mjs` (importan desde
`../experimental/`) y el harness PostgreSQL de CI.

Diseño completo en [`docs/`](../docs/): `tombstone-ledger-*.md` y
`ledger-*.md`.
