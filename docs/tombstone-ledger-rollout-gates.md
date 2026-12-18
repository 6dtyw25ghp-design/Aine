# Tombstone ledger: gates de transición y activación

## Estado actual

- El esquema y las cuatro RPC (aine_sync_capabilities, aine_sync_read, aine_sync_commit, aine_sync_reset) están cubiertos por un harness PostgreSQL desechable.
- Las RPC de escritura y el trigger de aprovisionamiento que aparecen en tests/postgres/ son fixtures de prueba. **No son migraciones de producción ni están conectados a Supabase**.
- El harness incluye un smoke PostgREST local (`tests/postgres/postgrest-smoke.sh`) que verifica JWT, cambio de rol, `auth.uid()`, capabilities/read/commit por HTTP y denegación de acceso directo. No sustituye la validación del proyecto Supabase gestionado ni GoTrue.
- sync.js contiene un adaptador de bajo nivel para las cuatro RPC, cubierto por pruebas unitarias, pero el flujo de sincronización actual no lo invoca. La negociación está preparada y probada en aislamiento (`ledger-capabilities.js`), sin conectar: **no hay activación automática**.
- El cliente actual todavía puede leer y escribir directamente en public.aine_data mediante REST.
- Por tanto, el ledger **no está listo para activarse**. No se debe desplegar ni revocar permisos todavía.

## Invariante de compatibilidad

Un cliente antiguo que escribe directamente en aine_data no incrementa snapshot_version, no registra batches y no participa en el bloqueo del head. Un cliente nuevo que escriba mediante aine_sync_commit sí depende de esas garantías.

No es seguro permitir ambos caminos de escritura simultáneamente. Un trigger sobre aine_data no resuelve el problema: el orden de locks puede invertirse (el cliente antiguo bloquea primero la fila snapshot y después el head; la RPC bloquea primero el head y después la fila snapshot), creando riesgo de deadlock. Además, el servidor no puede extraer tombstones de un snapshot cifrado E2E.

**Gate obligatorio:** antes de habilitar commits del ledger, todas las escrituras de clientes soportados deben pasar por las RPC. Los clientes antiguos deben quedar bloqueados o actualizados; no debe existir fallback silencioso a escritura REST.

## Fases requeridas

### 1. Preparación de servidor, sin activar clientes

- Revisar el esquema real de Supabase, el propietario de funciones, auth.uid(), roles, RLS, grants y ubicación de pgcrypto.
- Preparar migración de tablas, índices, constraints, RPC y trigger de aprovisionamiento.
- El trigger de auth.users debe crear solo el head, ser idempotente y ejecutarse en la misma transacción del alta.
- Backfill de cuentas existentes: crear heads con epoch inicial y reflejar si existe fila en aine_data. No interpretar ni descifrar el JSONB desde SQL.
- Verificar que las RPC son las únicas vías de escritura una vez llegue el corte. No revocar grants durante esta fase.

### 2. Cliente compatible, todavía sin retirar el camino antiguo

- Conectar la negociación ya preparada (`ledger-capabilities.js`: protocolo exacto, provisioning y epoch como estados explícitos) solo tras cerrar los gates, sin autodetección por errores.
- Implementar lectura paginada con cursor fijo mediante aine_sync_read.
- Implementar commit idempotente mediante aine_sync_commit, usando IDs estables para commit y batches.
- Implementar reset idempotente mediante aine_sync_reset.
- En la migración inicial de una cuenta existente, el cliente debe leer y descifrar localmente el snapshot, extraer tombstones y confirmar snapshot+batches de forma atómica. La operación debe ser repetible tras cierre de pestaña o pérdida de respuesta.
- Hasta que termine el corte de clientes antiguos, el snapshot debe conservar la representación compatible que esos clientes necesitan. No eliminar tombstones del snapshot mientras un cliente antiguo pueda leerlo.
- No usar TTL ni purgar tombstones por antigüedad.

### 3. Barrera de versión y corte de escrituras

Antes de cambiar grants:

- Inventariar dispositivos, instalaciones PWA y versiones que siguen en uso.
- Confirmar que todas las instalaciones soportadas ejecutan el cliente compatible y que la actualización del service worker no deja pestañas antiguas escribiendo.
- Definir respuesta de UI para cliente obsoleto: bloquear sincronización remota y explicar que debe actualizar; nunca reintentar mediante REST antiguo.
- Confirmar telemetría/diagnóstico de versión y de uso de RPC sin incluir datos privados.
- Probar que una llamada REST directa de un usuario autenticado falla tras el corte y que las cuatro RPC siguen funcionando.
- Ejecutar backup verificable antes de cualquier cambio de grants.

Solo cuando todos los puntos estén verificados se puede revocar a authenticated los permisos directos de INSERT/UPDATE/DELETE (y los permisos de lectura que ya no sean necesarios) sobre las tablas del ledger y aine_data, manteniendo EXECUTE únicamente en las RPC autorizadas.

### 4. Activación y retirada de compatibilidad

- Habilitar ledger para una cuenta piloto con backup y monitorización.
- Verificar snapshot, batches, cursores, replay, reset, cuenta nueva, cuenta existente, E2E cifrado y reconexión tras pérdida de respuesta.
- Confirmar que ningún cliente soportado usa el endpoint REST directo.
- Solo entonces permitir que el snapshot deje de incluir tombstones ya representados en el ledger.
- Mantener contadores y epochs monotónicos; nunca reiniciar versiones ni borrar receipts históricos de reset.
- No introducir expiración automática de tombstones.

## Recuperación y rollback

No se deben restaurar grants antiguos de escritura como reacción automática a un fallo. Si el snapshot ya omite tombstones, un cliente antiguo no puede reconstruir el estado completo.

Procedimiento seguro:

1. Detener nuevas escrituras remotas y conservar backups.
2. Usar un cliente compatible para leer snapshot y todas las páginas del ledger.
3. Reconstruir localmente el estado completo, incluidos tombstones, y volver a materializar un snapshot compatible mediante la ruta controlada.
4. Verificar hashes/contadores y que el snapshot reconstruido puede ser leído por el cliente anterior.
5. Solo con esa verificación explícita decidir si se restaura temporalmente la escritura REST.

Si no se puede reconstruir y verificar el estado, mantener bloqueadas las escrituras antiguas y corregir hacia delante. No sacrificar datos para recuperar compatibilidad.

## Criterios de salida antes de tocar producción

- [ ] Migración revisada contra el esquema real de Supabase.
- [ ] Harness PostgreSQL y smoke PostgREST local verdes, incluidos dos procesos concurrentes.
- [ ] Cliente compatible con pruebas de RPC, replay, reset, paginación y cifrado E2E.
- [ ] Migración/backfill repetible y con backup.
- [ ] Todas las instalaciones antiguas actualizadas o bloqueadas.
- [ ] Escritura REST directa probada como denegada tras el corte.
- [ ] Plan de recuperación probado con snapshot y batches.
- [ ] Autorización explícita para aplicar migraciones/cambiar grants.

**Regla de seguridad:** hasta cumplir todos los gates y recibir autorización, no ejecutar SQL en Supabase, no cambiar grants reales y no desplegar.
