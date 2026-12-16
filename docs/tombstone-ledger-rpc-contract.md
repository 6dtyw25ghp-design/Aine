> **Documento histórico — no normativo.** Este contrato contiene firmas y reglas de una iteración anterior (por ejemplo, CAS basado en timestamps/ledger_version y ausencia de recibos completos). No implementar SQL ni cliente a partir de este texto. La especificación vigente es, por este orden, `tombstone-ledger-concurrency-review.md`, `tombstone-ledger-rpc-signatures.md`, `tombstone-ledger-sql-schema-review.md` y `tombstone-ledger-implementation-decisions.md`. Se conserva el cuerpo para trazabilidad de decisiones; ante cualquier contradicción, prevalecen los documentos vigentes.

---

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


## Revisión de implementación: bloqueos que deben resolverse antes del SQL

La inspección del esquema y del cliente actuales añade estos requisitos obligatorios al contrato:

### Lectura coherente bajo READ COMMITTED

No asumir que una función PL/pgSQL obtiene automáticamente un único snapshot MVCC para todas sus consultas. PostgREST ejecuta la RPC dentro de una transacción, pero el aislamiento habitual es READ COMMITTED.

- Toda escritura nueva debe bloquear primero la fila de `aine_sync_heads` del usuario con `FOR UPDATE`, y mantener ese bloqueo hasta terminar la transacción que modifica `aine_data` y los lotes.
- `aine_sync_read` debe bloquear la misma fila con `FOR SHARE` antes de leer `aine_data` y los lotes. Mantiene el bloqueo hasta que termina la RPC. Así una escritura del protocolo nuevo no puede intercalarse entre la lectura del head y la de la instantánea.
- La migración debe crear/provisionar el head de cada cuenta antes de habilitar estas RPC. La ausencia de fila no puede dejar una lectura sin bloqueo ni permitir que dos primeras escrituras creen versiones iniciales distintas.
- Todos los caminos de escritura deben respetar ese orden de bloqueo. Esta garantía no cubre clientes antiguos que sigan escribiendo directamente en `aine_data`; véase el apartado de corte legacy.

La paginación conserva el `through_seq` de la primera página. Cada página posterior puede leer lotes añadidos después, pero solo devuelve secuencias dentro del intervalo fijado. El bloqueo compartido solo se mantiene durante cada llamada; la cota fija y la secuencia monotónica son las que permiten completar la lectura sin incluir escrituras posteriores.

### Idempotencia de la operación completa

Los `batch_id` estables resuelven duplicados de lotes, pero no identifican de forma inequívoca una operación completa que también actualiza `aine_data`. Un timeout puede ocurrir después del commit; repetir con la versión esperada antigua produciría un conflicto aunque la operación original sí se hubiera confirmado. Esto también afecta a escrituras sin lotes.

Por tanto, añadir un `p_commit_id uuid` estable por operación y un registro durable de recibos de commit, con clave única por usuario y commit ID. En la misma transacción que modifica head, lotes e instantánea se guarda el recibo y la respuesta confirmada. Al recibir un reintento:
1. Bloquear el head del usuario.
2. Buscar primero el recibo por `(user_id, commit_id)`.
3. Si existe y la huella de la petición coincide, devolver la respuesta ya confirmada sin volver a aplicar la escritura ni exigir las versiones esperadas antiguas.
4. Si existe pero la petición no coincide, rechazarlo como error de integridad.
5. Solo si no existe recibo, validar las versiones esperadas y ejecutar la operación nueva.

La huella debe calcularse o verificarse en servidor sobre los argumentos relevantes; no confiar en un hash declarado por el cliente. La inserción del recibo debe ser atómica con los cambios que confirma. Los recibos no pueden borrarse mientras aún pueda llegar un reintento válido. El cliente persiste el `commit_id` y la petición exacta hasta recibir confirmación.

### Corte de escrituras legacy

El esquema actual concede a `authenticated` SELECT, INSERT, UPDATE y DELETE directos sobre `aine_data`, protegidos por RLS. Un cliente antiguo puede seguir haciendo POST/PATCH/DELETE sin bloquear el head ni añadir lotes. Eso rompe cualquier garantía de consistencia del ledger.

No existe una convivencia segura si los clientes antiguos conservan escritura directa. Antes de activar el protocolo:
- desplegar y verificar un cliente compatible, con lectura y escritura exclusivamente por RPC;
- retirar los permisos directos de INSERT/UPDATE/DELETE de `authenticated` sobre `aine_data` (y eliminar o endurecer las políticas correspondientes);
- mantener lectura legacy solo si es necesaria para recuperación, nunca como fallback de escritura;
- ante RPC ausente, versión incompatible o error, fallar de forma cerrada: conservar datos y tombstones locales, mostrar el error y no hacer PATCH/POST directo;
- probar expresamente que una versión antigua no puede sobrescribir la instantánea. Su fallo de escritura es preferible a aceptar una escritura que pueda resucitar registros borrados.

La migración y el corte deben coordinarse con el despliegue. No habilitar el ledger en producción mientras existan clientes que dependan de escritura REST directa.

### Permisos de las RPC

El contrato anterior recomienda SECURITY INVOKER, pero también prohíbe escrituras directas de clientes sobre las tablas internas. Un invoker con rol `authenticated` no podrá escribir en esas tablas sin conceder precisamente los permisos que se quieren evitar.

Para las RPC que escriben, usar SECURITY DEFINER con `SET search_path = ''`, referencias totalmente cualificadas, validación explícita de `auth.uid()`, sin aceptar `user_id` del cliente, y revocar EXECUTE a PUBLIC/anon concediéndolo solo a `authenticated`. Las tablas internas mantienen RLS y no conceden permisos de escritura al cliente. Revisar también el propietario de las funciones y las políticas para evitar bypasses no intencionados. Una RPC de solo lectura puede ser SECURITY INVOKER si los SELECT y RLS están configurados para ello.

### Precondición de concurrencia de la instantánea

La comparación de `updated_at` debe distinguir explícitamente entre «no existía fila» y «existía fila». Mantener un indicador de existencia esperado junto con el timestamp nullable evita depender de una convención ambigua. El bloqueo del head serializa las escrituras nuevas, pero la RPC debe seguir comprobando esa precondición para detectar estados legacy o inconsistencias.

**Estado tras esta revisión:** el contrato previo no debe convertirse directamente en SQL. Estos requisitos de bloqueo, recibos idempotentes, permisos y corte legacy forman parte de la especificación y de las pruebas bloqueantes. No se ha modificado el esquema activo ni se ha conectado ninguna RPC.


## Migración de datos existentes y operaciones de cuenta

### No existe una migración SQL universal de tombstones

La fila legacy puede contener:
- estado JSON en claro, si E2E está desactivado;
- un sobre AES-GCM completo, si E2E está activado.

En el segundo caso PostgreSQL no puede leer ni extraer `tombstones`. La migración debe tener dos caminos:

**Estado legacy en claro**
- Una RPC de preparación puede validar y convertir tombstones a lotes, pero debe hacerlo dentro de una transacción y conservar la fila original hasta que la conversión esté confirmada.
- La extracción debe validar cada elemento (`c`, `id`, `at`), aplicar límites y deduplicar por colección e ID conservando la marca más reciente.
- La instantánea nueva sin tombstones solo se publica en la misma transacción en que se confirman todos los lotes y el recibo de migración.
- Si se exceden límites, no truncar ni dividir silenciosamente: dejar el estado legacy intacto y devolver un error recuperable.

**Estado legacy cifrado**
- El cliente debe descargar el sobre completo y desbloquearlo con la frase o el código de recuperación.
- Debe guardar una copia local recuperable antes de modificar nada.
- Debe separar tombstones, crear lotes acotados, cifrar cada lote en el dispositivo y persistir los lotes cifrados y sus IDs antes de llamar a la RPC.
- La RPC recibe la instantánea cifrada nueva sin tombstones y los lotes cifrados en la misma operación atómica. No debe existir un instante en el que el cliente considere migrado el estado si la RPC no devuelve recibo confirmado.
- El sobre de cada lote debe conservar los parámetros necesarios para descifrarlo (versión, sal, IV, iteraciones y metadatos de recuperación que correspondan). Nunca reutilizar IV con la misma clave.
- La API criptográfica actual usa AAD estática `aine-e2e-v1:<iter>`. Antes de producción, añadir AAD contextual autenticada para el propósito y el identificador de lote (y, si procede, el usuario), de forma versionada y compatible con sobres legacy. Así se impide intercambiar sobres entre lotes sin que el descifrado lo detecte. No cambiar el formato actual de forma incompatible.

La migración debe ser reanudable. El cliente conserva un ID de migración/commit estable y exactamente los mismos bytes de petición cifrada hasta recibir un recibo. Una frase incorrecta, ausencia de frase/código, fallo de cifrado, cuota local agotada o RPC no disponible deja intacta la copia local y el estado legacy de la nube.

### Modelo de datos y límites de la migración

El payload lógico de cada lote contiene únicamente una lista acotada de tombstones validados; no contiene filas vivas ni datos personales ajenos al borrado. Con E2E, todo ese payload se cifra antes de salir del dispositivo. El límite de 256 KiB se aplica al tamaño serializado real del sobre enviado, no solo al JSON en claro. Repartir los lotes antes de persistirlos; nunca cortar un sobre ya cifrado.

El cliente no debe borrar tombstones del estado local hasta recibir el recibo del commit que confirma tanto la instantánea como todos los lotes. La copia de seguridad previa conserva el formato original y los tombstones. La restauración debe volver a pasar por la lectura completa del ledger y la fusión normal; no se permite restaurar una copia antigua como reemplazo ciego de la nube.

### Operación «Borrar mis datos de la nube»

La implementación actual ejecuta `DELETE /rest/v1/aine_data` directamente. Con el ledger, ese endpoint ya no es suficiente: dejaría head, batches y recibos huérfanos, y podría crear estados parciales.

Sustituirlo por una RPC dedicada, por ejemplo `aine_sync_reset`, que:
- valide `auth.uid()` y no acepte un usuario objetivo;
- bloquee el head del usuario;
- elimine de forma transaccional la instantánea, batches, recibos y metadatos de dispositivo;
- devuelva una confirmación inequívoca;
- no borre la cuenta Auth ni los datos locales del dispositivo;
- fuerce al cliente a cerrar/invalidar su base de sync y no resubir automáticamente el estado anterior.

La eliminación de la cuenta Auth debe seguir siendo una acción separada. Las FK `ON DELETE CASCADE` deben incluir todas las tablas nuevas, para que `aine_delete_account()` no deje datos residuales.

### Protocolo de despliegue y corte

No se puede hacer un despliegue seguro en un único paso que cambie servidor y cliente sin ventana de compatibilidad. Orden requerido:

1. Publicar una versión de cliente puente que pueda reconocer la capacidad del servidor, pero que siga usando el protocolo legacy hasta que la migración esté disponible. La versión puente debe ser capaz de actualizarse antes del corte.
2. Instalar el esquema y las RPC sin retirar todavía los permisos legacy. En esta fase las RPC permanecen desactivadas para clientes de producción.
3. Preparar/provisionar heads para las cuentas existentes y comprobar que la migración no modifica filas legacy.
4. Publicar el cliente nuevo con lectura, migración, escritura, reset y borrado de cuenta por RPC; no debe contener fallback de escritura REST.
5. Confirmar que los clientes activos han actualizado y definir una ventana explícita para el corte. Los clientes antiguos que vuelvan después del corte no podrán sincronizar ni sobrescribir datos; deberán actualizar antes de continuar.
6. Retirar INSERT/UPDATE/DELETE directos de `authenticated` sobre `aine_data` y retirar las políticas correspondientes. Mantener SELECT directo solo durante la ventana de recuperación si se necesita; después, valorar retirarlo también.
7. Activar el protocolo, migrar cuentas de forma gradual y observar errores de migración, tamaño y conflicto. No eliminar datos legacy hasta tener recibos de migración verificables.
8. Mantener un procedimiento de rollback que desactive el cliente nuevo sin reabrir escrituras legacy capaces de sobrescribir datos. Si ya hay lotes confirmados, el rollback debe reconstruir una instantánea legacy completa desde el cliente desbloqueado; no basta con reactivar permisos.

El corte implica que una versión antigua no podrá seguir sincronizando. Esto es deliberado: permitirle escribir es incompatible con la garantía de no resucitar registros borrados. La interfaz debe explicar que hace falta actualizar, conservar los datos locales y no descartar cambios.

### Nuevas pruebas bloqueantes

12. Migración de una fila legacy en claro: lote e instantánea cambian atómicamente.
13. Migración E2E: el servidor solo recibe sobres cifrados y el cliente recupera exactamente los tombstones.
14. Frase/código incorrecto o cifrado fallido: ni la fila legacy ni los datos locales cambian.
15. Timeout en migración: reintento con el mismo commit ID devuelve el recibo original.
16. Lote sobre límite por tamaño cifrado: no se publica ninguna parte de la migración.
17. Intercambiar dos sobres entre IDs de lote: falla autenticación AAD.
18. Reset de nube elimina snapshot, ledger, head y recibos en una transacción, pero no la cuenta ni los datos locales.
19. Borrado de cuenta elimina todas las tablas nuevas por cascada.
20. Cliente antiguo tras el corte no puede insertar, actualizar ni borrar `aine_data`; el cliente nuevo conserva y muestra sus datos locales.
21. Rollback con ledger ya poblado reconstruye el estado legacy sin perder tombstones ni aceptar escrituras concurrentes.


### Aclaración de reset: conservar el head y cercar operaciones antiguas

La RPC de reset **no debe borrar la fila de `aine_sync_heads`**. El head es el punto de serialización; eliminarlo permite carreras de creación y puede dejar una petición antigua sin una versión contra la que compararse.

Añadir al head un `account_epoch bigint` monotónico. Cada commit incluye `p_expected_account_epoch`; cada recibo queda asociado a ese epoch. El reset, bajo `FOR UPDATE` sobre el head:
1. incrementa `account_epoch`;
2. elimina la instantánea, batches y recibos del epoch anterior;
3. conserva el head y el contador de secuencia monotónico;
4. devuelve el nuevo epoch y la confirmación del reset.

Cualquier petición en vuelo o reintento de un epoch anterior se rechaza aunque conserve un commit ID válido. El cliente invalida sus IDs/recibos pendientes del epoch anterior, conserva copia local y no resube automáticamente. La nueva sincronización empieza con el epoch devuelto. Las lecturas incluyen el epoch para que el cliente detecte un reset ocurrido entre páginas y descarte la lectura incompleta.

El borrado de cuenta Auth sí elimina el head y todo lo demás por cascada, porque la identidad deja de existir. El reset de datos y el borrado de cuenta son operaciones distintas.
