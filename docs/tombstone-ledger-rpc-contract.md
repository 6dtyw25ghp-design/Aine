# Contrato de sincronización atómica del registro de borrados

Estado: contrato técnico propuesto; todavía no es SQL ejecutable ni está instalado en Supabase.

Este contrato concreta el diseño de `tombstone-ledger-design.md`. No activar el protocolo hasta implementar y probar todas las operaciones como una unidad.

## Modelo de datos propuesto

### `aine_sync_heads`

Una fila por usuario:
- `user_id uuid primary key references auth.users(id) on delete cascade`
- `ledger_version bigint not null default 0`
- `updated_at timestamptz not null default now()`

La fila funciona como mutex transaccional por usuario. Toda escritura nueva bloquea esta fila con `SELECT ... FOR UPDATE`. La versión solo avanza dentro de la misma transacción que inserta lotes.

### `aine_tombstone_batches`

Registro append-only:
- `user_id uuid not null references auth.users(id) on delete cascade`
- `batch_id uuid not null` — UUID opaco generado y persistido por el cliente antes del primer intento.
- `seq bigint not null` — secuencia asignada por servidor bajo el bloqueo de la fila head.
- `payload jsonb not null` — lote plano o sobre E2E; nunca modificar una fila ya insertada.
- PK `(user_id,batch_id)`; unique `(user_id,seq)`.
- CHECK de tamaño del payload, inicialmente 256 KiB (ajustar con mediciones y margen de expansión JSONB).

En modo E2E, `payload` contiene el sobre producido por `encryptWithSession`; ni IDs de filas, ni colección, ni timestamp de borrado aparecen fuera del ciphertext. El UUID del lote y la secuencia son metadatos técnicos aleatorios/monótonos, no identificadores del registro borrado.

No se permite UPDATE ni DELETE directo a clientes. La eliminación de la cuenta borra en cascada sus lotes y head.

## RPC 1: `aine_sync_read`

Objetivo: obtener una instantánea coherente y fijar un límite superior para paginar el registro.

Entrada:
- `p_after_seq bigint default 0`
- `p_through_seq bigint default null`
- `p_page_size integer default 100`

Primera página (`p_through_seq IS NULL`):
1. Verificar `auth.uid()`.
2. Leer el head y la fila `aine_data` dentro de la misma transacción/snapshot.
3. Fijar `through_seq = head.ledger_version`.
4. Devolver `data`, `updated_at`, `through_seq` y los lotes con `seq <= through_seq`, ordenados ascendentemente, hasta `p_page_size`.

Páginas siguientes:
- El cliente reenvía exactamente el `through_seq` recibido en la primera página.
- Devolver solo `p_after_seq < seq <= through_seq`, orden ascendente y límite acotado.
- No recalcular `through_seq` entre páginas. Las escrituras posteriores tienen secuencia superior y pertenecen a la siguiente lectura.
- El cliente solo declara completa la lectura cuando la RPC indica que no quedan filas hasta `through_seq`.

La respuesta no puede interpretar una página vacía por error, permiso o timeout como un registro vacío completo. Los errores se devuelven como error RPC.

## RPC 2: `aine_sync_commit`

Objetivo: añadir lotes y actualizar la instantánea principal en una transacción indivisible.

Entrada:
- `p_expected_updated_at timestamptz` (nullable si la fila principal no existía).
- `p_expected_ledger_version bigint`.
- `p_data jsonb` (estado principal, sin el registro externo de borrados en el formato nuevo).
- `p_batches jsonb` (array acotado de objetos `{batch_id,payload}`).

Secuencia obligatoria dentro de una única transacción:
1. Rechazar si `auth.uid()` es null.
2. Validar estructura, número de lotes, tamaño de cada payload y tamaño total de `p_data`; no confiar en límites solo del cliente.
3. Crear el head si falta y bloquearlo con `FOR UPDATE`.
4. Comparar `ledger_version` con `p_expected_ledger_version`. Si difiere, abortar con código de conflicto recuperable.
5. Comprobar la fila `aine_data`: si el expected timestamp es null, solo se permite insertar si no existe; si no es null, solo actualizar si coincide exactamente. Si no coincide, abortar.
6. Insertar cada lote por `(user_id,batch_id)`. Los UUID de lote se generan y persisten localmente antes de enviar; un reintento conserva el mismo UUID y payload. Si el mismo UUID ya existe con otro payload, abortar como error de integridad; no sobrescribirlo.
7. Asignar secuencias consecutivas a los lotes realmente nuevos y avanzar `ledger_version` en la cantidad insertada. Reintentar un lote ya insertado no duplica el efecto ni incrementa la versión.
8. Insertar/actualizar `aine_data` con la instantánea principal y actualizar el head.
9. Devolver `updated_at`, `ledger_version` y los `batch_id` confirmados.

Cualquier error revierte lotes, instantánea y versión juntos. La función no debe capturar una excepción de integridad para continuar parcialmente.

## Seguridad de funciones y tablas

- Activar RLS en ambas tablas.
- SELECT solo para `authenticated` y `auth.uid() = user_id`.
- No conceder INSERT/UPDATE/DELETE directos sobre lotes ni head a `anon` o `authenticated`; las escrituras pasan por la RPC.
- Las RPC deben validar `auth.uid()` y no aceptar un `user_id` suministrado por el cliente.
- Preferir `SECURITY INVOKER` con permisos mínimos. Si una operación requiere `SECURITY DEFINER`, fijar `search_path = ''`, cualificar todos los objetos, validar `auth.uid()` dentro de la función y revocar EXECUTE a `PUBLIC` y `anon`.
- Conceder EXECUTE solo a `authenticated`.
- Evitar que PostgREST exponga una ruta alternativa de escritura que eluda el control de versión.
- El borrado de cuenta debe eliminar en cascada head y lotes.

## Reglas del cliente

1. Descargar estado y lotes completos hasta el `through_seq` fijado.
2. Si E2E está activado, desbloquear antes de descifrar cualquier lote; jamás degradar a texto claro.
3. Reducir lotes y tombstones antiguos por `(c,id)`, reteniendo el `at` más alto.
4. Mantener los tombstones locales pendientes y sus `batch_id` estables en almacenamiento local hasta confirmación.
5. Construir el estado fusionado y separar los tombstones del estado principal solo después de guardar una copia local recuperable.
6. Enviar lotes y estado mediante una sola RPC con ambas versiones esperadas.
7. Ante conflicto de versión, releer todo, fusionar de nuevo y reintentar un número limitado de veces; nunca hacer PATCH directo como fallback.
8. Ante timeout ambiguo, releer el ledger y comprobar los `batch_id`; no generar nuevos IDs para el mismo lote.
9. Si la RPC o la tabla no existen, mantener el protocolo antiguo sin modificar el estado local ni retirar tombstones de la fila principal. Mostrar que hace falta actualizar el esquema; no degradar silenciosamente.
10. No activar el protocolo nuevo mientras haya clientes antiguos capaces de sobrescribir la fila principal sin leer el ledger, salvo que el mecanismo de compatibilidad haya sido validado en pruebas de integración.

## Migración y compatibilidad

- La migración inicial lee los tombstones legacy y los copia en lotes idempotentes. Primero confirma todos los lotes en servidor; después puede guardar una instantánea principal sin tombstones.
- Si se corta después de insertar lotes pero antes de actualizar la instantánea, repetir la migración usa los mismos batch IDs y no duplica el resultado.
- Un cliente nuevo siempre combina tombstones legacy de `aine_data.data` con los del ledger.
- Los clientes antiguos no conocen el ledger. Antes de permitir que coexistan con clientes nuevos, probar el caso en que el antiguo vuelve con una fila borrada y sobrescribe `aine_data`. El ledger debe seguir suprimiendo la fila al volver a entrar el cliente nuevo.
- No eliminar los tombstones legacy ni activar escritura nueva hasta que exista una estrategia de versión mínima/actualización forzada o compatibilidad demostrada.
- Exportar/restaurar debe reconstituir el formato de estado esperado por la aplicación, incluyendo el historial de borrados necesario.

## Límites iniciales y protección contra abuso

- Máximo 100 lotes por RPC.
- Máximo 256 KiB por lote y máximo 2 MiB de payload de lotes por RPC.
- Máximo de 100 filas por página.
- Rechazar secuencias negativas, tamaños excesivos, UUID inválidos, payloads no objeto y lotes duplicados con contenido distinto.
- Medir memoria y latencia en móviles con un ledger grande; añadir paginación incremental local antes de pretender que el ledger sea ilimitado en RAM.

## Pruebas que bloquean la activación

- Dos commits simultáneos para el mismo usuario con expected version igual: solo uno confirma; el otro recibe conflicto y puede releer/reintentar.
- Un commit concurrente nunca se pierde ni sobrescribe un tombstone más reciente.
- Fallo forzado tras insertar lotes y antes de actualizar `aine_data`: rollback total.
- Timeout después de commit y reintento con los mismos batch IDs: efecto único.
- Reutilización de batch ID con payload distinto: error de integridad.
- Paginación mientras entran escrituras: la lectura fijada termina exactamente en `through_seq`; lo posterior aparece en la siguiente lectura.
- Usuario A no puede leer ni escribir datos de B, ni siquiera llamando directamente a las RPC con parámetros manipulados.
- RLS y grants comprobados en Supabase real con dos cuentas de prueba.
- E2E: REST/RPC no revela IDs ni fechas dentro del payload; clave incorrecta y sesión bloqueada no causan fallback en claro.
- Migración interrumpida/repetida, restauración de copia y coexistencia controlada con cliente legacy.
- Límites de 5 MiB en `aine_data`, 256 KiB por lote y topes de lote/página validados tanto en cliente como servidor.

## Condición de despliegue

El contrato requiere cambios coordinados en `schema.sql`, cliente, pruebas y documentación. No se debe pedir al usuario ejecutar SQL ni modificar el proyecto Supabase hasta que el SQL esté completo, revisado, probado en una instancia aislada y exista un plan de vuelta atrás. No desplegar ni publicar sin autorización explícita.
