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
- Cada reset lleva `reset_id` estable, `p_expected_account_epoch` y recibo histórico que sobrevive a resets posteriores; el servidor comprueba el epoch esperado antes de borrar y rechaza operaciones antiguas con `AINE_EPOCH_CHANGED`. Primero consulta el recibo para que un reintento de un reset ya confirmado siga siendo idempotente. Conserva también el `ledger_version` exacto del reset original para reproducir la respuesta en reintentos tardíos.
- Todas las mutaciones bloquean primero el head con `FOR UPDATE`; lectura usa `FOR SHARE`.
- El reset conserva el head y ambos contadores; incrementa epoch, establece `snapshot_exists=false` y elimina snapshot, batches y recibos de commit del epoch anterior.
- No hay TTL de tombstones ni de recibos de reset.

## 5. Seguridad y corte legacy

- Las tablas internas no conceden acceso directo a `anon` ni `authenticated`.
- Las RPC derivan identidad de `auth.uid()`; nunca reciben `user_id`.
- `SECURITY DEFINER` con `search_path = ''`, objetos cualificados y propietario verificado; EXECUTE revocado a PUBLIC/anon y concedido solo a authenticated.
- El ledger no se activa mientras un cliente legacy pueda escribir directamente en `aine_data`. El corte de permisos es una fase coordinada posterior, después de desplegar cliente puente/nuevo y probar recuperación.
- Mantener el flujo activo de sincronización sin cambios de protocolo durante la fase de fixture SQL aislado: el adaptador de bajo nivel en `sync.js` puede evolucionar para reflejar y probar el contrato, pero no se conecta a `sync-ui.js` ni se despliega SQL en Supabase.

## 6. Secuencia de implementación y estado

1. **Completado en fixture:** tablas, índices, restricciones, RLS y privilegios en `tests/postgres/ledger-schema.sql`.
2. **Completado en harness:** aplicación desde base desechable, extensión pgcrypto en `extensions`, roles, aislamiento, cascadas y límites.
3. **Completado en fixture:** las cuatro RPC (capabilities, read, commit y reset), con pruebas de identidad, paginación, CAS, idempotencia, reset y rollback.
4. **Parcial:** `sync.js` tiene adaptador de bajo nivel para las cuatro RPC y tests unitarios de contrato/autenticación. El flujo de sincronización activo todavía no lo invoca.
5. **Parcial:** smoke local de PostgREST completado para JWT, role switching, `auth.uid()`, capabilities/read/commit por HTTP y denegación de acceso directo. Pendiente verificar propietario efectivo/roles de Supabase gestionado, GoTrue, extensiones y configuración real de RLS.
6. **Pendiente:** migración de producción, provisioning/backfill, actualización/bloqueo de clientes legacy y corte de escrituras REST. Requiere revisión y autorización explícita; no ejecutar durante esta fase.

## 8. Verificación adicional del backfill y del bloqueo legacy (2026-12-17)

Se añadieron dos pruebas aisladas al harness PostgreSQL:

- `tests/postgres/ledger-backfill-test.sql`: modela cuentas creadas antes del trigger de provisioning, corrige heads desactualizados mediante backfill, distingue cuentas con y sin snapshot, comprueba que el JSONB opaco existente no se transforma, verifica que las versiones empiezan en cero, comprueba provisioning de altas nuevas y valida rollback de una operación fallida.
- `tests/postgres/backfill-concurrency.sh`: usa sesiones PostgreSQL independientes. La sesión de backfill adquiere los bloqueos de tabla previstos; una escritura REST legacy concurrente queda esperando y solo continúa después del COMMIT del backfill. Se verifica el estado final de la fila y del head.

El segundo test no demuestra que la escritura legacy sea segura después del backfill: demuestra precisamente que una escritura que llegue durante la sección crítica espera a que termine el backfill. Una escritura legacy posterior al COMMIT sigue pudiendo modificar `aine_data` sin incrementar `snapshot_version`. Por ello, el gate de corte legacy sigue siendo obligatorio.

**CI verificada en el commit `7a33c1321ab1214ca4e72a5c65ff397ee6b2d6f0`:** las ejecuciones por push y pull request terminaron con los cuatro trabajos en verde: Node/TypeScript, PostgreSQL harness, Chromium y WebKit. Esto valida los fixtures locales y los contratos del cliente; no equivale a validar el proyecto Supabase gestionado.

## 7. Condiciones de salida antes de SQL de producción

- [x] Smoke PostgREST local: JWT, role switching, `auth.uid()`, RPC y denegación de acceso directo (fixture PostgreSQL).
- [ ] Confirmar el esquema real de pgcrypto en Supabase aislado.
- [ ] Verificar el propietario efectivo y RLS de SECURITY DEFINER en Supabase local.
- [ ] Probar trigger de signup y rollback.
- [ ] Probar backfill reanudable sin tocar `aine_data`.
- [ ] Medir límite HTTP real frente al contrato de 8 MiB.
- [ ] Resolver y probar el contrato exacto de error PostgREST.
- [ ] Completar pruebas de concurrencia, idempotencia, reset, aislamiento y rollback.
- [ ] Revisar compatibilidad de cifrado E2E y AAD contextual antes de mover tombstones.

**Estado actual (2026-12-17):** el harness PostgreSQL aplica y prueba el fixture de tablas/RLS/grants/límites/cascadas y las cuatro RPC de prueba (`capabilities`, `read`, `commit`, `reset`), incluidas identidad, aislamiento, paginación, CAS, recibos, reset, rollback y límites. También pasa un smoke PostgREST local de JWT, `auth.uid()`, role switching y RPC HTTP. Esto no reproduce GoTrue ni el propietario/roles gestionados de Supabase. `sync.js` incluye el adaptador de bajo nivel con tests unitarios, pero el flujo de sincronización activo no lo invoca. No existe migración de producción, no se ha modificado Supabase y `main` permanece intacta.


La transición y los gates para no mezclar escrituras REST antiguas con RPC del ledger quedan desarrollados en [tombstone-ledger-rollout-gates.md](tombstone-ledger-rollout-gates.md). No activar ni desplegar el ledger hasta cumplirlos y recibir autorización explícita.
