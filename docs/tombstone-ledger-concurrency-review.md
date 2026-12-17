# Revisión de concurrencia y plan de pruebas del tombstone ledger

Este documento corrige y complementa:
- `tombstone-ledger-sql-schema-review.md`
- `tombstone-ledger-rpc-signatures.md`
- `tombstone-ledger-rpc-contract.md`

Tiene prioridad en los puntos donde difiera de esos documentos. Sigue siendo diseño: no es SQL ejecutable y no se ha conectado a Supabase.

## 1. Corrección: no usar updated_at como versión de concurrencia

El diseño anterior usaba `aine_data.updated_at` como CAS. No es una base suficientemente sólida para el protocolo nuevo.

El trigger actual asigna `now()`, que en PostgreSQL representa el inicio de la transacción, no el instante en que se ejecuta el trigger. Dos transacciones pueden empezar en orden A/B, bloquearse en el head y completar en orden B/A respecto a su timestamp de inicio; el segundo commit puede dejar una marca temporal que no refleja el orden serializado. Incluso `clock_timestamp()` es una marca de tiempo, no un contador de versión lógico.

**Decisión:** `aine_sync_heads` incorpora `snapshot_version bigint NOT NULL DEFAULT 0 CHECK (snapshot_version >= 0)` y `snapshot_exists boolean NOT NULL DEFAULT false`.

- `snapshot_version` aumenta exactamente en uno por cada commit que inserta o reemplaza `aine_data`; nunca se reinicia en reset.
- `snapshot_exists` indica si hay una fila actual en `aine_data`. Commit lo pone a true; reset lo pone a false.
- `ledger_version` solo representa el máximo `seq` asignado a batches y no se usa como versión de snapshot.
- `updated_at` se conserva como metadato de presentación/auditoría, nunca como autoridad de concurrencia.
- La primera carga inicial pasa de versión 0 a 1. Después de un reset, la siguiente carga incrementa el contador histórico desde su último valor.
- Un commit con snapshot sin nuevos batches incrementa snapshot_version igualmente.
- Una operación que solo añadiese batches sin cambiar snapshot no está permitida en la primera versión; el contrato actual exige snapshot + ledger en una única operación.

Cambiar firma de commit:

```sql
aine_sync_commit(
  p_commit_id uuid,
  p_expected_account_epoch bigint,
  p_expected_snapshot_version bigint,
  p_snapshot jsonb,
  p_batches jsonb default '[]'::jsonb
) returns jsonb
```

El cliente debe enviar la versión que recibió en la última lectura completa. En el servidor, después de bloquear el head:
- si la versión esperada difiere de `head.snapshot_version`, devolver `AINE_SNAPSHOT_CONFLICT`;
- `head.snapshot_exists` debe coincidir con la existencia real de la fila `aine_data`; si no, `AINE_SYNC_INVARIANT_BROKEN`;
- la comparación de `snapshot_version` es independiente de `snapshot_exists`: tras reset puede haber `snapshot_version > 0` y `snapshot_exists = false`;
- no deducir presencia de snapshot a partir de la versión.

Al confirmar, incrementar snapshot_version y devolver el valor nuevo. El recibo idempotente almacena ese resultado. Un replay devuelve la misma versión original, aunque después haya habido commits posteriores; el cliente debe leer de nuevo antes de usarla como base de otra escritura.

## 2. Estado completo de la tabla head

La definición lógica vigente queda:

| Columna | Tipo | Regla |
|---|---|---|
| `user_id` | uuid | PK y FK Auth ON DELETE CASCADE |
| `ledger_version` | bigint | NOT NULL, default 0, CHECK >= 0 |
| `snapshot_version` | bigint | NOT NULL, default 0, CHECK >= 0; contador monotónico |
| `snapshot_exists` | boolean | NOT NULL, default false; presencia actual de `aine_data` |
| `account_epoch` | bigint | NOT NULL, default 1, CHECK >= 1 |
| `created_at` | timestamptz | NOT NULL, default now() |
| `updated_at` | timestamptz | NOT NULL, default now() |

Reset incrementa `account_epoch`, mantiene `ledger_version` y `snapshot_version` monotónicos, elimina snapshot, batches y recibos de commit, y establece `snapshot_exists = false`. La versión de snapshot se mantiene como contador histórico; la nueva generación se distingue por epoch. Un commit posterior establece `snapshot_exists = true` y vuelve a incrementar `snapshot_version`. Una primera snapshot tras reset incrementa snapshot_version de nuevo.

La lectura devuelve ambos contadores. El cliente compara snapshot_version y account_epoch; nunca usa updated_at para CAS.

## 3. Invariante transaccional

Todas las mutaciones usan `FOR UPDATE` sobre el head como primer bloqueo de datos y el mismo orden:
1. head;
2. recibos idempotentes;
3. snapshot;
4. batches;
5. actualización del head;
6. recibos de resultado.

Las lecturas usan `FOR SHARE` sobre el head antes de leer snapshot y batches. No hay ninguna ruta de escritura legacy permitida una vez realizado el corte. Mientras el cliente antiguo pueda hacer REST directo, la coherencia global no está garantizada; por eso el ledger no se puede activar antes de revocar las escrituras directas.

## 4. Pruebas de dos sesiones PostgreSQL

Estas pruebas requieren PostgreSQL real con dos conexiones independientes. No se pueden simular con tests unitarios de Node ni con mocks de fetch. En la fase de implementación se recomienda un harness aislado (base temporal) con roles equivalentes a Supabase y fixtures por usuario.

### C1 — Dos commits para el mismo usuario

- Sesión A inicia commit con snapshot_version 7 y obtiene `FOR UPDATE`.
- Sesión B inicia commit con snapshot_version 7 y queda esperando el head.
- A inserta snapshot, actualiza snapshot_version a 8, escribe recibo y confirma.
- B obtiene el bloqueo y observa snapshot_version 8.

Esperado: B devuelve `AINE_SNAPSHOT_CONFLICT`; no inserta lotes ni recibo; no altera snapshot. No hay pérdida silenciosa.

### C2 — Dos commits de usuarios distintos

- A bloquea head de usuario A.
- B bloquea head de usuario B.
- Ambas transacciones completan sin esperar entre sí (salvo contención física incidental).

Esperado: secuencias y versiones independientes por usuario.

### C3 — Lectura frente a commit

- A inicia read, bloquea head con `FOR SHARE` y lee snapshot.
- B intenta commit y queda esperando `FOR UPDATE`.
- A lee batches hasta through_seq y confirma.
- B continúa y confirma.

Esperado: A devuelve un snapshot y batches coherentes hasta su límite; el commit B no aparece parcialmente en esa lectura.

### C4 — Commit frente a lectura

- A bloquea head con `FOR UPDATE`, cambia snapshot, batches y recibo.
- B inicia read y espera `FOR SHARE`.
- A confirma.
- B continúa.

Esperado: B observa todo el commit A, nunca solo snapshot o solo batches.

### C5 — Reset frente a commit

Caso A gana el bloqueo:
- Commit A obtiene head y confirma.
- Reset B obtiene después el bloqueo, incrementa epoch y elimina snapshot, batches y recibos del epoch anterior.

Esperado: estado vacío en nuevo epoch; el commit anterior no reaparece.

Caso B gana el bloqueo:
- Reset B incrementa epoch y confirma.
- Commit A continúa y compara epoch antiguo.

Esperado: commit A falla `AINE_EPOCH_CHANGED`, sin efectos parciales.

### C6 — Reset frente a paginación

- Lectura página 1 devuelve epoch 3 y through_seq 40.
- Reset incrementa epoch a 4.
- Lectura página 2 se solicita con epoch 3.

Esperado: `AINE_EPOCH_CHANGED`; el cliente descarta la lectura parcial y reinicia desde página 1.

### C7 — Legacy writer durante transición

- Una sesión simula cliente antiguo escribiendo directamente en `aine_data` sin bloquear head.
- Otra sesión ejecuta commit RPC.

Esperado antes del corte: demostrar que el escenario puede violar el invariante (por eso no activar ledger aún).
Esperado después del corte: el rol authenticated recibe permiso denegado en INSERT/UPDATE/DELETE directos.

Esta prueba no se debe “arreglar” añadiendo compatibilidad silenciosa: el cliente antiguo debe actualizarse antes del corte.

## 5. Pruebas de idempotencia

### I1 — Commit confirmado, respuesta perdida

- Cliente persiste commit_id y petición.
- Servidor confirma snapshot + batches + recibo.
- Simular pérdida de respuesta.
- Cliente reenvía exactamente el mismo commit_id y payload.

Esperado: respuesta con `replayed=true`, mismo resultado almacenado, sin nueva versión, secuencia ni lote.

### I2 — Reutilización de commit_id

Reenviar el mismo commit_id con snapshot o lote distinto.

Esperado: `AINE_COMMIT_ID_REUSED`; no cambiar ningún dato.

### I3 — Batch ID duplicado en commit distinto

Reenviar batch_id existente con payload idéntico bajo un commit_id nuevo.

Decisión: rechazar como `AINE_BATCH_ALREADY_COMMITTED` en lugar de tratarlo como un nuevo lote. Un lote solo puede pertenecer a un commit confirmado. El cliente debe resolverlo consultando el recibo original o regenerando una operación correcta, nunca duplicar secuencia.

Reenviar batch_id existente con payload distinto: `AINE_BATCH_ID_REUSED`.

### I4 — Dos reintentos simultáneos

Dos conexiones envían el mismo commit_id y payload.

Esperado: una confirma; la segunda espera el head, encuentra recibo y devuelve replay. Solo existe una mutación.

### I5 — Reset confirmado, respuesta perdida

- Reset con reset_id R incrementa epoch 4 a 5 y confirma recibo de reset.
- Simular pérdida de respuesta.
- Reenviar R.

Esperado: devuelve from_epoch 4/to_epoch 5 con replay; no incrementa a 6. Si ya hubo otro reset con ID distinto, la respuesta de replay R no debe hacer que el cliente asuma que 5 es el epoch actual: debe leer capacidades/head de nuevo.

### I6 — Reutilización de reset_id

Con el contrato actual reset no tiene parámetros semánticos adicionales, por lo que un reset_id identifica una única operación. Si se amplía la firma con parámetros, guardar fingerprint y rechazar la misma ID con contenido diferente.

## 6. Pruebas de aislamiento y privilegios

- Usuario A no puede leer head, snapshot, batches ni recibos de B.
- Manipular parámetros de cursor, epoch o UUID nunca permite elegir user_id.
- `auth.uid() IS NULL` impide todas las RPC.
- `anon` no puede ejecutar las RPC privadas.
- `authenticated` no puede SELECT/INSERT/UPDATE/DELETE directo sobre tablas internas.
- `authenticated` no puede INSERT/UPDATE/DELETE directo sobre `aine_data` tras el corte.
- `aine_delete_account()` elimina head y todos los datos asociados por cascada.
- La función SECURITY DEFINER tiene propietario esperado, search_path vacío y todas las tablas/funciones cualificadas.

## 7. Pruebas de límites y rollback

- Lote exactamente en límite aceptado.
- Lote un byte por encima rechazado.
- Petición total supera máximo rechazado antes de cualquier INSERT.
- Snapshot supera límite actual de 5 MiB rechazado.
- UUID mal formado, payload no objeto, array inesperado, batch duplicado dentro de la misma petición y campos desconocidos rechazados.
- Forzar error después de insertar primer batch pero antes de actualizar snapshot: transacción completa revierte.
- Forzar error al insertar recibo: snapshot, batches y contadores revierten.
- Contadores próximos a Number.MAX_SAFE_INTEGER (9007199254740991): fallo controlado antes de perder precisión en JSON/JavaScript o desbordar bigint.

## 8. Resultado de cada fase

1. **Tests de contrato puros:** Node, sin DB, para validar normalización de respuestas, errores, IDs estables y cursores.
2. **Tests PostgreSQL:** dos sesiones reales para C1–C7, I1–I6 y rollback.
3. **PostgREST local:** smoke de JWT/role switching, `auth.uid()`, RPC HTTP y denegación de acceso directo. La verificación del proyecto Supabase gestionado sigue pendiente.
4. **E2E cliente:** Chromium y WebKit, incluyendo offline, reload, migración y reset.
5. **Ensayo de despliegue:** provisioning y corte en entorno separado con una copia anonimizada de datos.

Ninguna fase sustituye a la siguiente. Tests Node verdes no demuestran aislamiento RLS ni serialización PostgreSQL.

## 9. Estado verificado (2026-12-17)

- El CAS usa `snapshot_version`; `updated_at` es solo metadato.
- `tests/postgres/` contiene fixtures aislados para esquema/RLS/privilegios y las cuatro RPC: `aine_sync_capabilities`, `aine_sync_read`, `aine_sync_commit` y `aine_sync_reset`.
- Las pruebas PostgreSQL cubren identidad derivada de `auth.uid()`, aislamiento de cuentas, permisos de `anon`, provisioning de signup con rollback, paginación, límites, commits atómicos, recibos/replay, reset, epochs y contadores seguros para JavaScript.
- `concurrency.sh` prueba CAS, replay concurrente del mismo commit, reset/commit en ambos órdenes, lectura/commit en ambos órdenes e independencia entre cuentas. El test también confirma que un reset entre páginas cerca el cursor antiguo.
- `sync.js` incluye un adaptador de bajo nivel para las cuatro RPC, cubierto por tests unitarios. El flujo de sincronización activo aún usa REST sobre `aine_data`; no negocia ni activa el ledger.
- Los fixtures SQL siguen siendo exclusivamente de pruebas. No hay migración de producción, no se ha conectado Supabase y no se ha desplegado nada.

El harness ya demuestra: dos peticiones simultáneas con el mismo `commit_id` producen un commit y un replay; reset y commit se serializan en ambos órdenes; lectura y commit se serializan en ambos órdenes; y un reset entre página 1 y página 2 hace que la página antigua falle con `AINE_EPOCH_CHANGED`. El fixture también reproduce deliberadamente el peligro previo al corte: una escritura REST legacy cambia `aine_data` sin incrementar `snapshot_version`, y un commit ledger posterior con la versión antigua la sobrescribe. Aún falta probar la denegación de INSERT/UPDATE/DELETE directos después del corte. El smoke local `tests/postgres/postgrest-smoke.sh` ya valida JWT, cambio de rol, `auth.uid()`, capabilities/read/commit por HTTP y denegación de acceso directo. Sigue pendiente validar el propietario `SECURITY DEFINER`, GoTrue, roles, extensiones y políticas del proyecto Supabase gestionado; junto con el corte de clientes legacy, bloquea cualquier activación.