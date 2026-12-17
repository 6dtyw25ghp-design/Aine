# Diseño de supersesión durable de la cola ledger

Estado: especificación previa a implementación. No modifica la cola, no borra operaciones y no activa reconciliación.

## Problema confirmado

`ledger-queue.js` persiste cada operación como JSON inmutable y `acknowledge(id,userId)` elimina la fila después de un recibo válido. `ledger-queue-runner.js` procesa todas las operaciones devueltas por `list(userId)`. No existe una relación durable entre un commit original y su reemplazo.

No es seguro resolverlo con dos llamadas independientes a `enqueue()` y `acknowledge()`: un cierre entre ellas puede dejar dos commits activos; invertir el orden puede perder el único commit durable.

## Modelo de almacenamiento propuesto

Subir el esquema IndexedDB de forma compatible, manteniendo el JSON original inmutable. Añadir metadatos de almacenamiento fuera de `json`:

- `state`: `pending`, `superseded` o `confirmed`.
- `supersedesId`: ID de la operación anterior, nullable.
- `supersededBy`: ID de la operación nueva, nullable.
- `confirmedAt`: marca local opcional de confirmación.

Las filas creadas por versiones anteriores, sin `state`, se interpretan como `pending`. La migración no reescribe cuerpos, IDs, epochs ni payloads.

## Operaciones atómicas requeridas

### enqueueReplacement(newOperation, oldId)

Una única transacción IndexedDB `readwrite` debe:

1. Validar íntegramente el nuevo commit con las mismas reglas que `enqueue()`.
2. Leer el commit anterior por `oldId`.
3. Exigir que exista, pertenezca al mismo `userId`, sea `commit`, siga en estado `pending` y tenga el mismo `accountEpoch`.
4. Exigir un ID nuevo y que no exista previamente.
5. Insertar el nuevo commit como `pending`, con `supersedesId=oldId`.
6. Marcar el anterior como `superseded`, con `supersededBy=newOperation.id`.
7. Confirmar ambas escrituras juntas; ante cualquier error, abortar ambas.

La operación anterior no se elimina ni se modifica su JSON. Una segunda supersesión de una operación que ya reemplaza a otra debe rechazarse inicialmente; las cadenas de reemplazos requieren un diseño adicional y pruebas propias.

### list(userId)

Devuelve solo filas `pending`, ordenadas por `createdAt` e ID. Nunca debe devolver un padre en estado `superseded` para envío. Las filas legacy sin estado siguen siendo pendientes.

### acknowledge(id,userId)

Para una operación normal, mantiene la semántica actual o la adapta de forma compatible.

Para una operación con `supersedesId`, una transacción única debe:

1. Leer la nueva operación y comprobar identidad/estado.
2. Leer el padre.
3. Verificar `parent.supersededBy === child.id`, misma cuenta y mismo epoch.
4. Marcar la nueva como `confirmed`.
5. Marcar el padre como `confirmed` terminal (o `superseded-confirmed`, si se usa un estado separado).
6. No borrar ninguna de las dos filas en esta fase.

La confirmación del servidor nunca debe inferirse del mero hecho de que el hijo exista en IndexedDB. Solo un recibo validado por `ledger-queue-runner.js` puede llegar a este método.

## Política de retención

La primera implementación debe conservar las filas terminales. No introducir GC ni borrado automático en el mismo cambio. La limpieza futura debe ser una operación separada, con edad mínima, exportación/diagnóstico y pruebas de que no elimina ninguna fila pendiente o con relación incompleta.

## Recuperación ante cierres

| Punto de interrupción | Estado durable esperado | Recuperación |
|---|---|---|
| Antes de iniciar la transacción | Solo padre pending | Reintentar reconciliación |
| Durante enqueueReplacement | Rollback completo | Solo padre pending |
| Después de commit IndexedDB, antes del envío | Padre superseded + hijo pending | Runner envía solo hijo |
| Timeout después de que servidor aplique hijo | Padre superseded + hijo pending | Runner reenvía mismo ID/cuerpo y recibe replay |
| Recibo inválido | Padre superseded + hijo pending | Bloquear; no confirmar ninguno |
| Sesión cambia durante petición | Padre superseded + hijo pending | Bloquear y mantener ambos |
| Recibo válido, antes de transacción acknowledge | Padre superseded + hijo pending | Replay idempotente y nuevo acknowledge |
| Durante acknowledge | Rollback completo o ambas filas terminales | Nunca un padre eliminado con hijo no confirmado |
| Después de acknowledge | Padre e hijo terminales | No se reenvían; retención conserva auditoría |

## Invariantes de seguridad

- El cuerpo JSON de cualquier operación es inmutable.
- Los IDs de commit y batch nunca se reutilizan.
- Padre e hijo pertenecen al mismo usuario y epoch.
- Un padre superseded no vuelve a enviarse.
- Un hijo no se envía hasta que la relación padre-hijo esté confirmada durablemente.
- Un fallo de red, sesión, recibo o IndexedDB no elimina filas.
- No se permite superseder resets.
- No se permite auto-rebase entre epochs.
- La cola no decide conflictos de filas: solo conserva y entrega operaciones.
- El runner sigue siendo el único componente que valida recibos remotos.

## Pruebas obligatorias

1. Migración desde DB_VERSION anterior con filas legacy.
2. enqueueReplacement crea la relación y conserva el JSON original byte por byte.
3. Rechaza padre inexistente, otra cuenta, otro epoch, reset, padre ya superseded y UUID reutilizado.
4. Inyección de error tras cada escritura: transacción completa abortada.
5. list omite padre superseded y devuelve hijo pending.
6. acknowledge de hijo marca ambos terminales en una transacción.
7. Recibo inválido, timeout y cambio de sesión conservan padre e hijo.
8. Dos pestañas intentan superseder el mismo padre: solo una transacción gana.
9. Reload tras cada punto de interrupción de la tabla de recuperación.
10. Runner no envía padre e hijo ni procesa filas terminales.
11. Chromium y WebKit, incluyendo cierre de pestaña y transacciones IDB abortadas.

## Orden de implementación

1. Añadir pruebas de almacenamiento real IndexedDB y harness de fallos.
2. Implementar migración de esquema y estados de almacenamiento.
3. Implementar `enqueueReplacement` atómico.
4. Adaptar `list`, `count`, `get` y `acknowledge` preservando compatibilidad.
5. Adaptar runner para procesar solo pending y rechazar relaciones corruptas.
6. Ejecutar Node, Chromium, WebKit y PostgreSQL.
7. Solo después implementar el coordinador de replay/read/merge/rebase.

No se debe implementar el coordinador antes de cerrar los pasos 1–6.
