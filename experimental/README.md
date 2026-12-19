# experimental/ — ledger no activo

Módulos del ledger por tombstones que **no** forman parte de la app:
ningún módulo de runtime los importa, no van en ASSETS del service
worker ni en `modulepreload`, y moverlos aquí (aine-v198, fase 6 de
la auditoría v192) **no los activa**. Activar el ledger sigue
necesitando el OK explícito de Adri y los gates de
[`docs/tombstone-ledger-rollout-gates.md`](../docs/tombstone-ledger-rollout-gates.md).

- `ledger-auth-lifecycle.js`, `ledger-batches.js`, `ledger-commit.js`,
  `ledger-coordinator.js`, `ledger-legacy-inventory.js`,
  `ledger-queue-runner.js`, `ledger-read.js`, `ledger-rehearsal.js`.

Los cubren sus tests en `tests/ledger-*.test.mjs` (importan desde
`../experimental/`) y el harness PostgreSQL de CI. `ledger-legacy-inventory.js`
y `ledger-rehearsal.js` importan `../ledger-rollout.js`, que sigue en
la raíz porque la observación del ledger sí está en la app
(`ledger-observe.js`, `ledger-sync-observer.js`, `ledger-rollout.js`,
`ledger-rollout-store.js`, `ledger-capabilities.js`, `ledger-queue.js`).

Diseño completo en [`docs/`](../docs/): `tombstone-ledger-*.md` y
`ledger-*.md`.
