# Decisiones de implementación del tombstone ledger

Estado: decisiones de diseño cerradas para preparar la primera migración de pruebas. **No es una migración SQL y no autoriza cambios en Supabase.**

Este documento resuelve las decisiones abiertas que se repiten en las revisiones anteriores. Prevalecen las firmas y reglas de concurrencia de `tombstone-ledger-concurrency-review.md` y `tombstone-ledger-rpc-signatures.md`.

## 1. Huella idempotente: SHA-256 en servidor con pgcrypto

**Decisión:** `request_fingerprint bytea` de 32 bytes, calculada en PostgreSQL con SHA-256 sobre la representación canónica JSONB de la petición completa.

- No almacenar el JSONB completo de cada petición en el recibo: duplicaría snapshots y lotes potencialmente grandes durante toda la vida del epoch.
- No aceptar hashes enviados por el cliente como autoridad.
- La representación incluye versión de contrato, epoch esperado, snapshot_version esperado, snapshot y lotes completos (IDs y payloads, en orden estable).
- La huella se calcula después de validar la estructura y antes de mutar datos; el recibo y la mutación se confirman en la misma transacción.
- Instalar `pgcrypto` explícitamente en el esquema de extensiones elegido. La migración debe comprobar que `digest(bytea, 'sha256')` está disponible en ese esquema y abortar sin crear objetos parciales si no lo está. No asumir el nombre del esquema de la extensión.
- En Supabase, el esquema y la versión real de la extensión deben verificarse en el proyecto aislado antes de redactar la migración de producción. La prueba local solo verifica el SQL contra PostgreSQL 16, no la configuración remota.

**Motivo:** huella compacta, comparación exacta de la operación completa y resistencia a colisiones adecuada para identificar reintentos. MD5, FNV y hashes de 32 bits quedan descartados.

## 2. Provisioning: backfill administrativo + trigger mínimo para altas nuevas

**Decisión:**
1. Cuentas existentes: backfill administrativo por lotes, reanudable, desde `auth.users`; `ON CONFLICT DO NOTHING`; no leer ni modificar `aine_data`.
2. Cuentas nuevas: trigger mínimo sobre `auth.users` que inserta el head inicial dentro de la misma transacción de alta.
3. No crear una RPC de provisioning invocable por clientes ni crear heads como efecto lateral de read/commit/reset.

El trigger solo crea el head con contadores iniciales y epoch 1. No copia estado, no ejecuta RPC, no modifica `aine_data` y no depende de claims JWT. Debe ser idempotente y probarse con rollback de signup. La función tendrá propietario controlado, `search_path = ''`, referencias cualificadas y permisos mínimos.

El backfill debe registrar avance fuera de la transacción por lotes y poder repetirse sin alterar heads ya creados. Antes de ejecutarlo se comparan recuentos de Auth y heads, se comprueba la FK y se valida una muestra; no se ejecuta en producción como parte de esta fase.

## 3. Límites de commit y lectura

Se fijan límites iniciales coherentes con el contrato anterior y con el límite actual de snapshot:

| Recurso | Límite |
|---|---:|
| Snapshot JSONB | 5 MiB serializados |
| Un batch | 256 KiB serializados |
| Batches por commit | 100 |
| Payload total de batches por commit | 2 MiB |
| Petición completa commit (snapshot + batches + estructura) | 8 MiB UTF-8 |
| Batches por página de lectura | 200 |

El servidor mide bytes UTF-8 de la representación serializada que recibe, no caracteres ni longitud de texto. También aplica límites físicos defensivos en columnas. Los límites deben validarse antes de insertar cualquier batch o modificar snapshot. Superarlos produce `AINE_PAYLOAD_TOO_LARGE` y rollback completo.

La cifra de 8 MiB es un límite contractual de aplicación, no una afirmación sobre el máximo HTTP/PostgREST del proyecto. Antes de producción hay que comprobar que el gateway admite esa petición; si no, se reduce el límite de aplicación sin dividir una operación ya persistida ni permitir commits parciales.

## 4. Contrato vigente de concurrencia

- CAS de snapshot exclusivamente con `snapshot_version bigint`; `snapshot_exists` refleja la presencia actual de la fila y se valida contra `aine_data`; `updated_at` es metadato.
- `ledger_version` cuenta secuencias de batches y no sustituye a snapshot_version. Todos los contadores expuestos como números JSON se limitan a Number.MAX_SAFE_INTEGER para que el cliente JavaScript no pierda precisión.
- `account_epoch` cerca operaciones antiguas después de reset.
- Cada commit lleva `commit_id` estable y recibo de resultado; un replay idéntico devuelve el resultado original.
- Cada reset lleva `reset_id` estable y recibo histórico que sobrevive a resets posteriores; conserva también el `ledger_version` exacto del reset original para reproducir la respuesta en reintentos tardíos.
- Todas las mutaciones bloquean primero el head con `FOR UPDATE`; lectura usa `FOR SHARE`.
- El reset conserva el head y ambos contadores; incrementa epoch, establece `snapshot_exists=false` y elimina snapshot, batches y recibos de commit del epoch anterior.
- No hay TTL de tombstones ni de recibos de reset.

## 5. Seguridad y corte legacy

- Las tablas internas no conceden acceso directo a `anon` ni `authenticated`.
- Las RPC derivan identidad de `auth.uid()`; nunca reciben `user_id`.
- `SECURITY DEFINER` con `search_path = ''`, objetos cualificados y propietario verificado; EXECUTE revocado a PUBLIC/anon y concedido solo a authenticated.
- El ledger no se activa mientras un cliente legacy pueda escribir directamente en `aine_data`. El corte de permisos es una fase coordinada posterior, después de desplegar cliente puente/nuevo y probar recuperación.
- No cambiar `schema.sql`, `sync.js`, `crypto.js` ni el proyecto Supabase durante la fase de fixture SQL aislado.

## 6. Secuencia de implementación acordada

1. Crear fixture SQL de tablas/índices/restricciones/RLS/grants en `tests/postgres/`; no producción.
2. Ampliar el harness para aplicar el fixture desde una base limpia y comprobar extensión, roles, RLS, aislamiento entre usuarios, cascadas y límites.
3. Implementar RPC una por una contra el contrato y pruebas con dos sesiones independientes: read, commit, reset, capabilities.
4. Probar PostgREST/Supabase local real para SECURITY DEFINER, auth.uid(), grants, esquema de extensiones y formato HTTP.
5. Solo tras revisión independiente, preparar migración de producción y plan de provisioning/backfill/rollback.
6. Cambios del cliente y corte legacy en commits separados. Sin despliegue ni ejecución en Supabase sin autorización expresa.

## 7. Condiciones de salida antes de SQL de producción

- [ ] Confirmar el esquema real de pgcrypto en Supabase aislado.
- [ ] Verificar el propietario efectivo y RLS de SECURITY DEFINER en Supabase local.
- [ ] Probar trigger de signup y rollback.
- [ ] Probar backfill reanudable sin tocar `aine_data`.
- [ ] Medir límite HTTP real frente al contrato de 8 MiB.
- [ ] Resolver y probar el contrato exacto de error PostgREST.
- [ ] Completar pruebas de concurrencia, idempotencia, reset, aislamiento y rollback.
- [ ] Revisar compatibilidad de cifrado E2E y AAD contextual antes de mover tombstones.

**Estado actual:** el harness PostgreSQL aplica y prueba el fixture de tablas/RLS/grants/límites/cascadas y una implementación de prueba de `aine_sync_read` con identidad, aislamiento, paginación y reset fence. Esa función existe solo en el harness; no es una RPC de producción ni está conectada al cliente. Commit, reset y capabilities siguen pendientes. No existe migración de producción, no se ha modificado Supabase y `main` permanece intacta.


La transición y los gates para no mezclar escrituras REST antiguas con RPC del ledger quedan desarrollados en [tombstone-ledger-rollout-gates.md](tombstone-ledger-rollout-gates.md). No activar ni desplegar el ledger hasta cumplirlos y recibir autorización explícita.
