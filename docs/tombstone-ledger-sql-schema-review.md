# Revisión del esquema SQL del tombstone ledger

Estado: especificación de tablas, restricciones, índices y permisos. **No es una migración ejecutable** y no debe pegarse en Supabase.

Base inspeccionada: `schema.sql` actual. Este archivo crea únicamente `public.aine_data`, su trigger, políticas RLS y `aine_delete_account()`. Los clientes autenticados tienen ahora SELECT/INSERT/UPDATE/DELETE directos sobre `aine_data`; el corte de esos permisos se reserva para una fase coordinada posterior.

## Decisiones de diseño

1. Un head por usuario serializa todas las operaciones del ledger.
2. El número de secuencia no retrocede, ni siquiera después de resetear los datos.
3. `account_epoch` separa generaciones de datos. El reset incrementa el epoch y elimina lotes/recibos anteriores, pero conserva el head.
4. Los lotes son inmutables y están acotados por tamaño serializado.
5. Los recibos hacen idempotente el commit completo, no solo cada lote.
6. Las tablas internas no son accesibles directamente por el rol `authenticated`; la aplicación solo usa RPC.
7. Las FK eliminan todos los metadatos cuando se elimina la cuenta Auth.

## 1. `public.aine_sync_heads`

Una fila por usuario.

| Columna | Tipo | Regla |
|---|---|---|
| `user_id` | uuid | PK; FK a `auth.users(id) ON DELETE CASCADE` |
| `ledger_version` | bigint | NOT NULL, default 0, CHECK entre 0 y 9007199254740991; máximo seq de batches |
| `snapshot_version` | bigint | NOT NULL, default 0, CHECK entre 0 y 9007199254740991; contador CAS monotónico de commits de snapshot |
| `snapshot_exists` | boolean | NOT NULL, default false; indica si hay fila actual en `aine_data` |
| `account_epoch` | bigint | NOT NULL, default 1, CHECK entre 1 y 9007199254740991 |
| `created_at` | timestamptz | NOT NULL, default now() |
| `updated_at` | timestamptz | NOT NULL, default now() |

No borrar ni recrear el head durante `aine_sync_reset`. La secuencia `ledger_version` es global por usuario y estrictamente creciente. `snapshot_version` aumenta una vez por cada commit que publica snapshot y nunca se usa para contar batches. `snapshot_exists` refleja la presencia actual de la fila `aine_data`; se pone a false en reset y a true al confirmar un commit. No inferir presencia a partir del contador, que se conserva monotónico entre resets. `updated_at` es metadato, no CAS. `account_epoch` se incrementa al resetear. Toda lectura y escritura debe bloquear primero esta fila; si no existe, la RPC debe provisionarla de forma segura antes de operar. Para cuentas legacy, el provisioning se realiza en una fase explícita y verificable, no como efecto lateral de una lectura.

## 2. `public.aine_tombstone_batches`

Registro append-only de fragmentos.

| Columna | Tipo | Regla |
|---|---|---|
| `user_id` | uuid | NOT NULL; FK al head ON DELETE CASCADE |
| `batch_id` | uuid | NOT NULL; identificador opaco estable generado por cliente |
| `account_epoch` | bigint | NOT NULL, CHECK entre 1 y 9007199254740991 |
| `seq` | bigint | NOT NULL, CHECK entre 1 y 9007199254740991 |
| `payload` | jsonb | NOT NULL |
| `created_at` | timestamptz | NOT NULL, default now() |

Restricciones:
- PK `(user_id, batch_id)`: batch IDs no se reutilizan entre epochs.
- UNIQUE `(user_id, seq)`: secuencia monotónica sin duplicados por usuario, incluso tras reset.
- FK compuesta `(user_id, account_epoch)` no es viable contra el head mutable; la RPC valida epoch bajo bloqueo.
- CHECK `pg_column_size(payload) <= 262144` como límite físico aproximado. La RPC debe medir también `octet_length(payload::text)` y aplicar el límite contractual de 256 KiB al JSON serializado transmitido. El límite efectivo es el más estricto.
- No UPDATE permitido a clientes ni a RPC ordinaria. Un lote insertado no se modifica; para corregir, se añade un lote posterior.
- Índice de lectura `(user_id, account_epoch, seq)`; UNIQUE `(user_id,seq)` ya crea un índice global por usuario, pero el índice por epoch facilita paginación filtrada. Evaluar con EXPLAIN antes de mantener ambos.

El payload sin E2E contiene únicamente una lista validada de tombstones. Con E2E contiene un sobre cifrado completo. El SQL no interpreta ni modifica contenido cifrado.

## 3. `public.aine_sync_commit_receipts`

Registro de commits confirmados.

| Columna | Tipo | Regla |
|---|---|---|
| `user_id` | uuid | NOT NULL; FK al head ON DELETE CASCADE |
| `commit_id` | uuid | NOT NULL; UUID estable por operación |
| `account_epoch` | bigint | NOT NULL, CHECK entre 1 y 9007199254740991 |
| `request_fingerprint` | bytea | NOT NULL; SHA-256 calculado en servidor, exactamente 32 bytes |
| `result` | jsonb | NOT NULL; respuesta confirmada que debe devolverse en reintentos |
| `committed_at` | timestamptz | NOT NULL, default now() |

PK `(user_id, commit_id)`. El ID no se reutiliza por usuario. El recibo se inserta en la misma transacción que el head, los lotes y `aine_data`.

Para un reintento, la RPC bloquea el head y busca el recibo ANTES de comprobar las versiones esperadas. Si existe:
- mismo epoch y misma huella: devuelve `result` sin volver a aplicar cambios;
- huella distinta: error de integridad;
- epoch anterior: el recibo habrá sido eliminado por reset; se rechaza por epoch obsoleto.

La huella se calcula en servidor con SHA-256 de una representación JSONB canónica que incluya versión del contrato, epoch, snapshot_version esperada, snapshot y lotes completos en orden estable. La presencia actual de snapshot se comprueba mediante `snapshot_exists`, no deduciéndola del contador. No confiar en hashes del cliente. La migración debe comprobar la ubicación real de `pgcrypto` antes de crear RPC.

Los recibos no tienen TTL. Se eliminan únicamente en reset (tras incrementar epoch) o al borrar la cuenta. La retención indefinida es necesaria para reintentos que puedan llegar tarde.

## 4. `public.aine_sync_reset_receipts`

Tabla adicional obligatoria para reset idempotente: PK `(user_id, reset_id)`, columnas `from_epoch`, `to_epoch`, `ledger_version` (valor de la secuencia en el reset original, CHECK entre 0 y 9007199254740991), `reset_at`, FK a head con ON DELETE CASCADE. No borrar estos recibos durante resets posteriores; solo desaparecen al eliminar la cuenta. Guardar `ledger_version` permite devolver la respuesta original aunque después se confirmen nuevos batches. Su tamaño es acotado por número de resets y es necesario para reconocer respuestas perdidas.

## 5. Integridad referencial y eliminación de cuenta

- `aine_sync_heads.user_id -> auth.users.id ON DELETE CASCADE`.
- `aine_tombstone_batches.user_id -> aine_sync_heads.user_id ON DELETE CASCADE`.
- `aine_sync_commit_receipts.user_id -> aine_sync_heads.user_id ON DELETE CASCADE`.
- `aine_data.user_id` ya referencia `auth.users` con CASCADE.
- `aine_delete_account()` mantiene la eliminación de Auth como operación separada; las FK deben eliminar head, lotes y recibos sin código adicional.

No añadir FK desde `aine_data` al head mientras el sistema admita clientes legacy y estados previos sin head. Una vez completada la migración y el corte, podría evaluarse, pero no es requisito funcional.

## 6. RLS y privilegios

En las cuatro tablas nuevas:
- activar RLS;
- no conceder `INSERT`, `UPDATE`, `DELETE` ni `SELECT` directo a `anon` o `authenticated`;
- no crear políticas que habiliten acceso directo a los clientes;
- conceder EXECUTE solo sobre RPC concretas a `authenticated`, revocando primero de `PUBLIC` y `anon`.

Las RPC que escriben deben ser `SECURITY DEFINER`, con `SET search_path = ''`, referencias totalmente cualificadas, validación de `auth.uid()`, y sin parámetro `user_id`. Debe verificarse el propietario efectivo de las funciones y el comportamiento RLS del rol propietario en Supabase. No asumir que `SECURITY DEFINER` por sí solo garantiza aislamiento: cada función deriva el usuario exclusivamente de `auth.uid()` y filtra explícitamente todas las operaciones por ese UUID.

No conceder al cliente permisos de escritura en las tablas internas para hacer funcionar una RPC `SECURITY INVOKER`: eso anularía el límite de seguridad. Las RPC de lectura también pueden ser definers para mantener el mismo modelo de privilegios, siempre con validación de identidad y consultas filtradas por `auth.uid()`.

## 7. Orden de bloqueo obligatorio

Todas las RPC mutadoras usan este orden:
1. Validar sesión.
2. Obtener/provisionar head de forma segura (solo en migración/provisioning controlado).
3. `SELECT ... FOR UPDATE` sobre el head.
4. Comprobar primero recibo idempotente.
5. Comprobar `account_epoch`, `snapshot_exists` frente a la fila real de `aine_data` y `snapshot_version` esperado.
6. Validar tamaños y lotes; detectar batch IDs ya existentes y comparar payload exacto.
7. Insertar solo lotes nuevos, asignando secuencias consecutivas desde `ledger_version + 1`.
8. Actualizar snapshot y `ledger_version`.
9. Insertar recibo con la respuesta final.
10. Commit de la transacción.

No permitir rutas alternativas de escritura que no adquieran el mismo bloqueo. Para lecturas paginadas, la primera RPC adquiere `FOR SHARE` sobre head, devuelve snapshot, epoch y `through_seq` en la misma operación; las páginas posteriores incluyen epoch y `through_seq`. Si el epoch cambia, se descarta la lectura completa. Las escrituras append-only no pueden añadir secuencias <= `through_seq`.

## 8. RPC implementadas en el fixture de pruebas

- `aine_sync_capabilities()`: informa de protocolo y provisioning.
- `aine_sync_read(...)`: snapshot inicial, epoch y cursor fijo; páginas posteriores devuelven batches hasta `through_seq`.
- `aine_sync_commit(...)`: operación atómica e idempotente de snapshot + batches + recibo.
- `aine_sync_reset(p_reset_id)`: bloquea head, reconoce reintentos mediante recibo histórico, incrementa epoch, borra snapshot/batches/recibos de commit previos y conserva head y contadores monotónicos.

Las cuatro funciones solo existen en `tests/postgres/` como fixtures del harness. `aine_sync_migrate_legacy(...)` no está implementada; la migración E2E debe realizarse desde el cliente ya desbloqueado, sin descifrar en servidor.

## 9. Preguntas de implementación que bloquean SQL ejecutable

1. **Representación de recibos:** resuelto; SHA-256 de servidor en `bytea` (32 bytes), con disponibilidad de `pgcrypto` comprobada en el fixture PostgreSQL.
2. **Provisioning de heads:** decidir si se hace con una migración por lotes de usuarios o una RPC controlada por usuario; debe cubrir cuentas que no hayan iniciado sesión recientemente.
3. **Snapshot de lectura:** concretar un retorno estable para primera página y páginas siguientes, evitando que el cliente mezcle epochs.
4. **Tamaño máximo del commit:** fijar límite total de petición, además del límite individual de cada lote y de `aine_data`.
5. **Reset y recibos:** definir la respuesta de reset y el tratamiento del commit ID del reset; el incremento de epoch debe ser idempotente ante timeout.

## 10. Pruebas SQL previas a producción

- Dos commits simultáneos para el mismo usuario reciben secuencias distintas y no pierden lotes.
- Dos commits de usuarios distintos no se bloquean entre sí.
- Reintento idéntico devuelve el mismo recibo sin duplicar lotes ni volver a escribir snapshot.
- Reutilización de commit ID con argumentos distintos falla.
- Reutilización de batch ID con payload distinto falla.
- Reset concurrente con commit serializa; los commits del epoch anterior fallan después del reset.
- Reset concurrente con paginación invalida la lectura al detectar cambio de epoch.
- Cuenta A no puede consultar ni mutar datos de B, ni siquiera manipulando parámetros RPC.
- Rol `anon` no puede ejecutar RPC ni leer tablas.
- `authenticated` no puede acceder directamente a las tablas nuevas.
- Eliminar Auth elimina todas las filas asociadas.
- Los límites de tamaño se verifican en bytes y la transacción revierte completamente al excederlos.

**Estado (2026-12-17):** esquema lógico, fixtures SQL de las cuatro RPC y harness PostgreSQL implementados. `sync.js` contiene un adaptador de bajo nivel cubierto por tests unitarios, pero el flujo activo aún usa REST legacy. No se ha modificado `schema.sql` para activar el ledger, no existe migración de producción y no se ha tocado Supabase.


## 11. Prevalencia de la revisión de concurrencia

La versión de snapshot para CAS es `snapshot_version`; cualquier referencia anterior a `updated_at` como precondición queda obsoleta. La especificación normativa es `tombstone-ledger-concurrency-review.md`. `aine_sync_reset_receipts` es tabla obligatoria, no opcional. Las funciones SQL ejecutables actuales están confinadas al harness desechable `tests/postgres/`; no son migraciones ni RPC instaladas en producción.
