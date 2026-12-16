# Contrato de sincronización atómica del registro de borrados

Estado: contrato técnico propuesto; todavía no es SQL ejecutable ni está instalado en Supabase.

Este contrato concreta el diseño de `tombstone-ledger-design.md`. No activar el protocolo hasta implementar y probar todas las operaciones como una unidad.

## Modelo propuesto

`aine_sync_heads`: una fila por usuario con `user_id`, `ledger_version bigint` y `updated_at`. La fila se bloquea con `SELECT ... FOR UPDATE` para serializar escrituras de una misma cuenta.

`aine_tombstone_batches`: tabla append-only con `user_id`, `batch_id uuid` opaco, `seq bigint` asignado por servidor y `payload jsonb`; PK `(user_id,batch_id)`, unique `(user_id,seq)`, CHECK de tamaño inicial 256 KiB. Un batch ID y su payload se persisten localmente antes del primer intento. Reintentos reutilizan exactamente ambos. No se actualizan ni borran lotes desde el cliente.

Con E2E, payload es el sobre cifrado por `encryptWithSession`; IDs de filas, colección y fechas de borrado no aparecen en claro. El ID de lote y secuencia son metadatos técnicos opacos.

## RPC de lectura: `aine_sync_read`

Entrada: `p_after_seq bigint default 0`, `p_through_seq bigint default null`, `p_page_size integer default 100`.

Primera página: validar `auth.uid()`; leer head y `aine_data` en el mismo snapshot; fijar `through_seq = head.ledger_version`; devolver estado, `updated_at`, `through_seq` y hasta 100 lotes ordenados con `seq <= through_seq`.

Páginas siguientes: el cliente reenvía el mismo `through_seq`; devolver solo `p_after_seq < seq <= through_seq`. No recalcular el límite entre páginas. Escrituras posteriores tendrán secuencia mayor y aparecerán en la lectura siguiente. Solo declarar lectura completa cuando la RPC confirme que no quedan lotes hasta ese límite. Errores nunca se interpretan como registro vacío.

## RPC de escritura: `aine_sync_commit`

Entrada:
- `p_expected_updated_at timestamptz` (nullable si no hay fila).
- `p_expected_ledger_version bigint`.
- `p_data jsonb` (estado principal sin tombstones externos).
- `p_batches jsonb` (array acotado de `{batch_id,payload}`).

En una sola transacción:
1. Validar sesión, estructura y límites en servidor.
2. Crear head si falta y bloquearlo `FOR UPDATE`.
3. Comparar ledger version; si difiere, abortar con conflicto recuperable.
4. Comprobar `aine_data`: insertar solo si expected timestamp es null y no existe; actualizar solo si coincide exactamente.
5. Insertar lotes por batch ID. Si ya existe el mismo ID con el mismo payload, tratarlo idempotentemente; si el payload difiere, abortar por integridad.
6. Asignar secuencias solo a lotes nuevos y avanzar versión en la cantidad insertada.
7. Actualizar `aine_data` y devolver updated_at, ledger_version y batch IDs confirmados.

Cualquier error revierte lotes, instantánea y versión juntos. No capturar errores para continuar parcialmente. Los lotes confirmados tras un timeout se reconocen al releer por batch ID; no se generan IDs nuevos para el mismo lote.

## Seguridad

Activar RLS en ambas tablas. SELECT solo para authenticated con `auth.uid() = user_id`. Sin INSERT/UPDATE/DELETE directos de clientes sobre batches/head; escrituras solo vía RPC. No aceptar user_id como argumento. Preferir SECURITY INVOKER. Si SECURITY DEFINER fuera imprescindible: `search_path = ''`, objetos cualificados, validar auth.uid() dentro, revocar EXECUTE a PUBLIC/anon y conceder solo a authenticated. Borrado de cuenta elimina head y lotes por cascada.

## Reglas del cliente

- Leer estado y todas las páginas hasta el through_seq fijado.
- Desbloquear E2E antes de descifrar; nunca degradar a claro.
- Reducir tombstones por (colección,id), conservando el timestamp mayor.
- Mantener lotes pendientes y batch IDs estables en almacenamiento local hasta confirmación.
- Guardar copia local recuperable antes de separar tombstones del estado principal.
- Enviar lotes y estado mediante una sola RPC con ambas versiones esperadas.
- En conflicto, releer, fusionar y reintentar un número limitado de veces; nunca PATCH directo como fallback.
- Si RPC/tabla no existe, mantener formato antiguo y no retirar tombstones locales; avisar de que falta actualizar esquema.
- No activar mientras clientes antiguos puedan sobrescribir la instantánea sin leer el ledger, salvo compatibilidad demostrada.

## Migración y compatibilidad

Copiar tombstones legacy a lotes idempotentes; solo después de confirmar todos los lotes puede guardarse una instantánea sin ellos. Repetir migración tras fallo debe ser seguro. Clientes nuevos combinan siempre tombstones legacy y ledger. Clientes antiguos no conocen ledger: probar explícitamente el caso de que vuelvan con datos antiguos y sobrescriban la fila. Mantener retención indefinida en la primera versión; compactar solo con protocolo de confirmación por dispositivo y bloqueo de dispositivos obsoletos. Exportar/restaurar debe reconstruir el estado con historial de borrados.

## Límites iniciales

Máximo 100 lotes por RPC, 256 KiB por lote, 2 MiB de lotes por RPC, 100 filas por página y 5 MiB en la fila principal. Validar límites en cliente y servidor. Medir RAM/latencia con ledger grande; paginar también la persistencia local antes de afirmar escalabilidad ilimitada.

## Pruebas que bloquean activación

1. Dos commits simultáneos con la misma versión: solo uno confirma; el otro reintenta tras releer.
2. Ediciones/borrados concurrentes no pierden el tombstone más reciente.
3. Fallo entre inserción de lotes y actualización de estado: rollback total.
4. Timeout tras commit y reintento con los mismos IDs: efecto único.
5. Mismo batch ID con payload distinto: error.
6. Paginación mientras entran escrituras: lectura termina exactamente en through_seq.
7. Cuenta A no lee ni escribe cuenta B, incluso manipulando RPC.
8. RLS/grants probados en Supabase aislado con dos cuentas.
9. E2E no revela IDs/fechas; frase errónea o sesión bloqueada no produce fallback claro.
10. Migración interrumpida/repetida, restauración y convivencia legacy probadas.
11. Límites validados por servidor y cliente.

## Despliegue

Contrato propuesto, no SQL ejecutable. No pedir ejecutar SQL ni tocar Supabase hasta tener SQL revisado, pruebas en instancia aislada y rollback. No desplegar ni publicar sin autorización explícita.
