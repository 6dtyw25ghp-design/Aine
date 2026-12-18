# Contrato de firmas y respuestas de las RPC del tombstone ledger

Estado: contrato de interfaz para revisión. **No es SQL ejecutable**. No instalar ni activar todavía. Complementa `tombstone-ledger-rpc-contract.md` y `tombstone-ledger-sql-schema-review.md`.

## Convenciones comunes

- Todas las RPC derivan `v_user_id := auth.uid()`; ninguna recibe `user_id`.
- Si `auth.uid()` es NULL: error `AINE_AUTH_REQUIRED`.
- Los UUID de commit, lote y reset son generados y persistidos por el cliente antes de enviar.
- Los objetos JSON se validan estrictamente; rechazar claves inesperadas donde puedan alterar la huella o interpretación.
- Los errores de dominio usan SQLSTATE de aplicación estable (clase `P0001` con mensaje/código `AINE_...`) o un retorno tipado uniforme. No mezclar excepciones PostgREST aleatorias con respuestas de éxito parciales.
- Todas las operaciones tienen una sola transacción PostgreSQL. Cualquier error revierte snapshot, lotes, secuencias y recibos.
- No se permite fallback a REST directo para insertar, actualizar o borrar `aine_data` una vez hecho el corte.

## 1. `aine_sync_read`

### Firma propuesta

```sql
public.aine_sync_read(
  p_expected_account_epoch bigint default null,
  p_after_seq bigint default 0,
  p_through_seq bigint default null,
  p_limit integer default 100
) returns jsonb
```

### Primera página

Se identifica porque `p_through_seq IS NULL`.

1. Validar sesión y `p_limit` (1..200). `p_after_seq` debe estar entre 0 y `head.ledger_version`; si `p_through_seq` se envía, debe estar entre `p_after_seq` y `head.ledger_version` y `p_expected_account_epoch` es obligatorio. Rechazar continuaciones sin epoch o cursores fuera del head con `AINE_INVALID_CURSOR`.
2. Leer el head del usuario con `FOR SHARE`. Si no existe, devolver `AINE_SYNC_NOT_PROVISIONED`; no crear head implícitamente.
3. Si se envió `p_expected_account_epoch` y difiere del actual, devolver `AINE_EPOCH_CHANGED`.
4. Capturar `through_seq := head.ledger_version`, `epoch := head.account_epoch` y `epoch_base_seq := head.epoch_base_seq` (seq del último batch borrado por el reset que abrió el epoch; `seq` no reinicia entre epochs, así que el primer batch del epoch es `epoch_base_seq + 1` y un epoch vacío tras reset tiene `through_seq = epoch_base_seq = next_after_seq`).
5. Leer la fila `aine_data` y su `updated_at` después de adquirir el bloqueo compartido.
6. Leer lotes del mismo usuario y epoch con `seq > p_after_seq AND seq <= through_seq`, ordenados por seq, limitados a `p_limit`.
7. Devolver snapshot y cursor fijado.

La respuesta de primera página:

```json
{
  "ok": true,
  "account_epoch": 4,
  "ledger_version": 83,
  "snapshot_version": 12,
  "snapshot_exists": true,
  "through_seq": 83,
  "epoch_base_seq": 81,
  "snapshot": {
    "exists": true,
    "updated_at": "2026-12-16T18:20:00Z",
    "data": {}
  },
  "batches": [
    {"batch_id": "uuid", "seq": 82, "payload": {}}
  ],
  "next_after_seq": 82,
  "has_more": true
}
```

Cuando no existe snapshot, `exists=false`, `updated_at=null` y `data=null`. La RPC comprueba que `head.snapshot_exists` coincide con la existencia real de `aine_data`; cualquier discrepancia es `AINE_SYNC_INVARIANT_BROKEN`. No confundir snapshot inexistente con una fila que contiene JSON null: la columna actual `data NOT NULL`, por lo que JSON null es un valor posible y cuenta como snapshot existente.

### Páginas siguientes

Se envían `p_expected_account_epoch`, `p_through_seq` devuelto por la primera página y `p_after_seq` igual al `next_after_seq` anterior.

- Volver a bloquear head con `FOR SHARE`.
- Si el epoch cambió, error `AINE_EPOCH_CHANGED`; el cliente descarta snapshot y lotes acumulados y reinicia lectura desde página uno.
- Si `p_through_seq > head.ledger_version`, error `AINE_INVALID_CURSOR`.
- Devolver únicamente lotes del epoch y rango fijados.
- No devolver snapshot otra vez.
- Tampoco devolver `snapshot_version` ni `snapshot_exists` en páginas posteriores: puede confirmarse otro commit del mismo epoch entre dos peticiones HTTP. La primera página conserva los metadatos CAS de la snapshot que se está leyendo; `through_seq` mantiene fijo el conjunto de lotes. La página posterior devuelve epoch, cursor y lotes, no una versión de snapshot más reciente que no corresponda al snapshot inicial.
- `has_more` se calcula con existencia de otro lote <= through_seq; cuando false, lectura completa.

Los lotes son append-only y nunca se insertan con secuencias ya asignadas. Una escritura posterior a la primera página tendrá secuencia mayor que `through_seq` y no se mezcla en esa lectura.

### Seguridad/concurrencia

El head `FOR SHARE` permanece bloqueado hasta terminar la RPC. Toda escritura y reset toma `FOR UPDATE` sobre el mismo head antes de tocar snapshot, batches o recibos. Bajo READ COMMITTED esto da coherencia porque una RPC lectora que espera a una escritura adquiere el bloqueo después de que esa escritura termine, y sus siguientes sentencias observan el commit ya confirmado; las escrituras posteriores esperan hasta finalizar la lectura.

## 2. `aine_sync_commit`

### Firma propuesta

```sql
public.aine_sync_commit(
  p_commit_id uuid,
  p_expected_account_epoch bigint,
  p_expected_snapshot_version bigint,
  p_snapshot jsonb,
  p_batches jsonb default '[]'::jsonb
) returns jsonb
```

La primera versión solo publica/reemplaza una snapshot existente o inexistente según precondición. No implementa borrado de snapshot; el borrado de datos completos es exclusivamente `aine_sync_reset`. Si la app necesita representar snapshot vacía, se envía un estado válido y explícito, no DELETE.

### Validación de entrada

- `p_commit_id` requerido.
- `p_expected_account_epoch` requerido.
- `p_expected_snapshot_version` requerido y no negativo. Se compara solo con `head.snapshot_version`; no codifica presencia. `head.snapshot_exists` debe coincidir con la existencia real de `aine_data`, o devolver `AINE_SYNC_INVARIANT_BROKEN`.
- `p_snapshot` requerido y no JSON null; validar formato de sobre/estado permitido y límite de `aine_data` (5 MiB).
- `p_batches` debe ser array JSON, sin más del máximo de lotes por commit que se fije en implementación; cada elemento contiene exactamente `batch_id` UUID y `payload` JSON.
- Cada payload debe respetar 256 KiB serializados; el tamaño total de petición también debe tener un límite explícito.
- Rechazar batch IDs duplicados dentro de la misma petición.

### Orden transaccional

1. Validar sesión y parámetros básicos.
2. Obtener head `FOR UPDATE`; no crear implícitamente.
3. Buscar recibo por `(user_id, commit_id)` **antes** de comprobar epoch y versión.
4. Si existe, recalcular huella del contenido entrante en servidor. Si huella coincide, devolver el resultado almacenado con `replayed=true`; si no, error `AINE_COMMIT_ID_REUSED`.
5. Si no existe recibo y epoch no coincide, error `AINE_EPOCH_CHANGED`.
6. Comparar `p_expected_snapshot_version` con `head.snapshot_version`. Si difiere, devolver `AINE_SNAPSHOT_CONFLICT`. Comprobar que `head.snapshot_exists` concuerda con la existencia real de `aine_data`; si no, `AINE_SYNC_INVARIANT_BROKEN`.
7. Validar cada batch ID ya almacenado. Si aparece en un commit distinto dentro del mismo epoch con payload idéntico, rechazar con `AINE_BATCH_ALREADY_COMMITTED`; si el payload o epoch difiere, rechazar con `AINE_BATCH_ID_REUSED`. Solo el replay del mismo `commit_id` se acepta mediante el recibo del paso 4.
8. Insertar lotes nuevos asignando `seq = ledger_version + 1...` en orden determinista por el orden de entrada. No aceptar `seq` del cliente.
9. Insertar o actualizar `aine_data`. El trigger existente asigna `updated_at`; capturar el timestamp devuelto por la fila.
10. Incrementar `head.snapshot_version` exactamente una vez, establecer `head.snapshot_exists = true` y actualizar `ledger_version` al último seq asignado (no incrementa si no se añadieron lotes).
11. Insertar recibo con huella calculada en servidor y resultado completo.
12. Devolver resultado.

### Huella de idempotencia

La huella incluye versión del contrato, epoch esperado, precondición de snapshot, snapshot JSONB completo, lista ordenada de batch IDs y payloads JSONB completos. Se calcula en servidor sobre una representación canónica; no aceptar un hash del cliente como autoridad.

La huella debe calcularse sobre la versión esperada de snapshot (no sobre timestamps CAS). Recomendación para implementación: instalar explícitamente `pgcrypto` en el esquema de extensiones elegido por el proyecto y usar SHA-256 sobre UTF-8 de la representación canónica JSONB. Confirmar el esquema real de la extensión en Supabase antes de fijar la llamada (por ejemplo `extensions.digest` solo si pgcrypto está realmente instalado ahí). La migración debe comprobar disponibilidad y fallar antes de crear RPC si no existe; no usar hash FNV ni hashes de 32 bits del cliente para idempotencia de seguridad.

La respuesta persistida:

```json
{
  "ok": true,
  "commit_id": "uuid",
  "account_epoch": 4,
  "ledger_version": 85,
  "snapshot_version": 12,
  "snapshot_updated_at": "2026-12-16T18:30:00Z",
  "inserted_batch_ids": ["uuid"],
  "replayed": false
}
```

El recibo guarda el resultado sin el campo variable `replayed`; en replay la RPC devuelve el mismo resultado con `replayed=true`. Los recibos normales se eliminan al reset del epoch y al borrar la cuenta. No aplicar TTL.

## 3. `aine_sync_reset`

### Firma propuesta

```sql
public.aine_sync_reset(
  p_reset_id uuid,
  p_expected_account_epoch bigint
) returns jsonb
```

El cliente crea y persiste `p_reset_id` antes de llamar. El reset debe ser idempotente aunque el servidor confirme y se pierda la respuesta.

Para eso, añadir `public.aine_sync_reset_receipts`, con PK `(user_id, reset_id)`, `from_epoch`, `to_epoch`, `ledger_version` (valor en el reset original), `reset_at`, FK a head ON DELETE CASCADE. **No borrar estos recibos en resets posteriores**; son pequeños y hacen posible reconocer un reintento muy retrasado. Guardar `ledger_version` permite reproducir la respuesta original aunque haya commits posteriores. Se borran solo al eliminar la cuenta Auth. No reutilizar un reset ID.

Transacción:
1. Validar sesión, reset ID y `p_expected_account_epoch` positivo.
2. Bloquear head `FOR UPDATE`.
3. Buscar reset receipt por usuario y reset ID. Si existe y su `from_epoch` coincide con `p_expected_account_epoch`, devolver el resultado original con `replayed=true`; no incrementar epoch otra vez. Si el ID ya se usó para otra transición de epoch, devolver `AINE_RESET_ID_REUSED` sin tocar el head: devolver el recibo viejo reportaría ok sin resetear el epoch actual. Esta comprobación precede al CAS para permitir reintentos tras una respuesta perdida.
4. Comparar `p_expected_account_epoch` con `head.account_epoch`; si difiere, devolver `AINE_EPOCH_CHANGED` sin borrar nada.
5. Capturar epoch anterior; comprobar que no está en Number.MAX_SAFE_INTEGER (9007199254740991), porque los contadores viajan como números JSON y el cliente JavaScript debe conservar precisión exacta.
6. Incrementar `account_epoch`.
7. Eliminar fila `aine_data`, batches y commit receipts del usuario; establecer `head.snapshot_exists = false`. Mantener head, ledger_version y snapshot_version monotónicos, y reset receipts históricos.
8. Insertar reset receipt con from/to epoch.
9. Devolver nuevo epoch.

Respuesta:

```json
{
  "ok": true,
  "reset_id": "uuid",
  "previous_account_epoch": 4,
  "account_epoch": 5,
  "ledger_version": 85,
  "replayed": false
}
```

Un reintento antiguo puede devolver epoch 5 aunque la cuenta ya haya pasado a epoch 6 por otro reset. Por eso el cliente, tras cualquier respuesta de reset, debe hacer una lectura nueva y no asumir que el epoch devuelto sigue siendo el actual. Los commits pendientes del epoch anterior nunca se reenvían automáticamente.

Si no hay head, devolver `AINE_SYNC_NOT_PROVISIONED`; no crear head durante reset. El proceso de provisioning debe haber preparado previamente todas las cuentas.

## 4. Aprovisionamiento y capacidad

Añadir RPC separada `aine_sync_capabilities()` que devuelve versión del protocolo y estado de provisioning para la cuenta, sin modificar datos:

```json
{
  "protocol": 1,
  "provisioned": true,
  "account_epoch": 1
}
```

El cliente puente puede consultar esta RPC antes de cambiar de protocolo, pero hasta la activación del corte seguirá usando el protocolo legacy. No hacer autodetección basada en errores de PATCH/404 como permiso para cambiar de ruta de escritura.

Provisioning de usuarios existentes: migración administrativa en lotes, creando head por cada `auth.users.id`, con `ON CONFLICT DO NOTHING`; no leer ni alterar `aine_data`. Antes de ejecutar, contar cuentas, validar FK y comprobar que el proceso es reanudable. Usuarios nuevos: trigger controlado en `auth.users` que cree head en el alta, o un flujo de alta que lo haga transaccionalmente. Elegir uno, no ambos. El trigger debe ser mínimo, idempotente y probado frente a rollback de signup.

## 5. Errores estables del protocolo

| Código | Significado | Acción cliente |
|---|---|---|
| `AINE_AUTH_REQUIRED` | Sin sesión válida | Volver a iniciar sesión |
| `AINE_SYNC_NOT_PROVISIONED` | Cuenta sin head | No escribir; informar y reparar provisioning |
| `AINE_EPOCH_CHANGED` | Reset ocurrió | Descartar lectura parcial; conservar copia y releer |
| `AINE_SNAPSHOT_CONFLICT` | Snapshot cambió desde la base | Descargar/mergear y pedir decisión si no es seguro |
| `AINE_COMMIT_ID_REUSED` | Commit ID con contenido diferente | Bloquear reintento; preservar petición local |
| `AINE_BATCH_ALREADY_COMMITTED` | Batch ID ya confirmado por otro commit del mismo epoch | No duplicar; rehacer la petición con IDs nuevos |
| `AINE_BATCH_ID_REUSED` | Batch ID con payload/epoch diferente | Error de integridad; preservar datos |
| `AINE_INVALID_COMMIT` | Identificadores o precondiciones de commit inválidos | No escribir; corregir cliente |
| `AINE_INVALID_RESET` | Reset ID inválido | No escribir; corregir cliente |
| `AINE_INVALID_SNAPSHOT` | Snapshot ausente o de tipo no admitido | Preservar datos locales y corregir serialización |
| `AINE_INVALID_BATCHES` | Lotes mal formados o IDs duplicados en la petición | Preservar datos locales y rehacer lotes |
| `AINE_SYNC_INVARIANT_BROKEN` | Head y fila snapshot no coinciden | Detener escritura y reparar sin borrar datos |
| `AINE_COUNTER_OVERFLOW` | Contador monotónico agotado | Detener escrituras y requerir migración explícita |
| `AINE_INVALID_CURSOR` | Cursor inválido | Reiniciar lectura completa |
| `AINE_PAYLOAD_TOO_LARGE` | Límite de lote/estado/commit superado | No dividir en servidor; cliente rehace lotes antes de persistir |
| `AINE_PROTOCOL_DISABLED` | RPC aún no activada | Mantener versión puente y no asumir fallo de datos |
| `AINE_RESET_ID_REUSED` | Reset ID reutilizado con otra operación (si se incluye huella) | Error de integridad |

Para reset, `p_expected_account_epoch` es parte de la identidad de la operación: un reset ID nombra una única transición de epoch. Reutilizarlo con otro epoch esperado es `AINE_RESET_ID_REUSED`, nunca un replay del recibo antiguo.

## 6. Condiciones antes de escribir SQL

1. Confirmar esquema real de pgcrypto en el proyecto Supabase.
2. Elegir trigger de provisioning vs RPC de signup; migración de cuentas existentes separada.
3. Confirmar máximo de lotes por commit y tamaño máximo total del request.
4. Implementar/validar en pruebas locales el cálculo de huella idéntico entre JSONB del servidor y contrato cliente; cliente nunca calcula la huella autoritativa.
5. Revisar política RLS y propietario efectivo de SECURITY DEFINER.
6. Probar READ COMMITTED con bloqueos `FOR SHARE`/`FOR UPDATE` en dos sesiones PostgreSQL reales.
7. Definir respuesta PostgREST exacta para errores de dominio y asegurar que el cliente los distingue sin mensajes ambiguos.

**Estado histórico de esta revisión:** el contrato descrito aquí se implementó después como fixtures SQL aislados en `tests/postgres/ledger-*.sql`. `sync.js` incorpora ahora un adaptador de bajo nivel con tests unitarios, sin activación en el flujo de sync. No se ha creado migración de producción ni se ha conectado o modificado Supabase.


## 7. Corrección normativa de concurrencia (2026-12-16)

La firma anterior basada en `p_expected_snapshot_exists` + `p_expected_updated_at` queda sustituida por `p_expected_snapshot_version bigint`. `updated_at` es solo metadato y no autoridad CAS. El head incluye `snapshot_version bigint NOT NULL DEFAULT 0 CHECK (snapshot_version BETWEEN 0 AND 9007199254740991)` y `snapshot_exists boolean NOT NULL DEFAULT false`. El contador aumenta una vez por commit confirmado y no se reinicia en reset; el booleano refleja la presencia actual de la fila `aine_data`. `ledger_version` solo cuenta batches. Aunque el almacenamiento SQL usa bigint, todos los contadores expuestos como números JSON (account_epoch, snapshot_version, ledger_version y seq) se limitan a 9007199254740991 para preservar precisión exacta en JavaScript. Véase `tombstone-ledger-concurrency-review.md`, que prevalece ante cualquier contradicción de versiones anteriores.
