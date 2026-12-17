# Diseño de supersesión durable de la cola ledger

Estado: implementación integrada en `ledger-queue.js`, incluidas cadenas de reemplazo e `inspect()` (Fase D); activación sigue bloqueada. La cola no se conecta a UI ni realiza peticiones de red.

## Problema confirmado

`ledger-queue.js` persiste cada operación como JSON inmutable y `acknowledge(id,userId)` debe marcar la fila como confirmada después de un recibo válido; la retención de auditoría impide eliminarla en esta fase. `ledger-queue-runner.js` procesa todas las operaciones devueltas por `list(userId)`. No existe una relación durable entre un commit original y su reemplazo.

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

## Implementación integrada

- `DB_VERSION` sube a 3; las filas legacy sin `state` se interpretan como `pending` sin reescribir el JSON.
- `enqueueReplacement` valida el nuevo commit y realiza la inserción del hijo y el cambio del padre en una transacción `readwrite`; rechaza cuenta/epoch incorrectos, reset, padre terminal o ya relacionado, ID reutilizado y cualquier batch ID ya utilizado por la cuenta, incluso en operaciones terminales retenidas. Si la transacción sí se confirmó pero se perdió la respuesta al cerrar/recargar, repetir exactamente el mismo par padre-hijo devuelve `replay: true` solo si el hijo persistido coincide byte por byte.
- `list` y `count` exponen solo `pending`; `acknowledge` conserva filas y marca `confirmed`, incluyendo padre e hijo en la misma transacción cuando hay supersesión. Repetir `acknowledge` sobre una fila ya confirmada devuelve éxito idempotente para no convertir recibos duplicados entre pestañas en falsos errores.
- Se añadieron pruebas E2E con IndexedDB real para migración v2, persistencia de estados y relación tras recarga real, replay de `enqueueReplacement` tras perder la respuesta, rechazo de segunda supersesión, competencia de dos adaptadores al sustituir y acknowledge concurrente desde dos adaptadores.
- El runner se prueba con registros terminales retenidos y dos drenados concurrentes que reciben el mismo recibo; solo una transición cambia de `pending` a `confirmed`.
- La versión de caché de la app sube a `aine-v131` porque `ledger-queue.js` forma parte de los assets offline.

## Orden pendiente

1. Cerrar la matriz E2E Chromium y WebKit, incluido el caso de competencia.
2. Ampliar pruebas de fallos inducidos en cada petición IndexedDB y recuperación tras reload en los estados intermedios. La recarga ya cubre la persistencia del estado final confirmado; faltan los cortes antes y después del commit de la transacción.
3. Revisar la semántica de confirmación concurrente del runner y sus recibos.
4. Solo entonces implementar el coordinador de replay/read/merge/rebase.

No conectar la cola a UI ni activar el ledger mientras siga abierto el riesgo de escrituras legacy directas en `aine_data`.


## Cadenas de reemplazo (Fase D)

Un rebase puede volver a recibir `AINE_SNAPSHOT_CONFLICT`. Por eso
`enqueueReplacement` admite sustituir un hijo `pending` que ya
reemplaza a otro, formando A→B→C: valida ascendencia completa sin
ciclos, misma cuenta/epoch, enlaces `supersededBy` coherentes y batch
IDs nunca reutilizados. `acknowledge` del descendiente final marca
toda la cadena `confirmed` en una sola transacción. `inspect(id,
userId)` expone estado y enlaces sin exponer filas de otra cuenta,
para que el coordinador recupere el descendiente vivo tras un cierre.

## Filas corruptas y recuperación

Toda fila de la cuenta se valida antes de listarla, contarla,
inspeccionarla, confirmarla o reutilizar su ID: cuerpo JSON y operación
válidos, metadatos coincidentes, estado conocido, enlaces posibles y sin
campos desconocidos. Una fila imposible produce `AINE_QUEUE_CORRUPT` y se
conserva intacta; nunca se omite como si no hubiera pendientes, porque eso
podría permitir un rollback o una escritura legacy sobre operaciones aún
no confirmadas. Las filas legacy v2 sin estado/enlaces siguen siendo
`pending`. Una fila corrupta de otra cuenta no se interpreta ni se expone
al consultar la cuenta activa.

La identidad de un `batch_id` UUID es insensible a la capitalización,
igual que en PostgreSQL: preparación, validación durable y control de
reutilización al sustituir comparan el UUID normalizado. Cambiar solo
mayúsculas/minúsculas no crea un lote nuevo ni permite reciclar uno ya
persistido.

El control de reutilización no es solo del reemplazo: el `enqueue`
plano también rechaza un commit cuyo `batch_id` ya usa otra operación
de la cuenta, pending o confirmada, porque la PK
`(user_id, batch_id)` y la RPC lo rechazarían siempre y la operación
imposible bloquearía el drenado tras ella. Reencolar la misma
operación sigue siendo replay idempotente, y otra cuenta sí puede
usar el mismo `batch_id`.

La misma regla aplica a IDs de operación, `userId`, enlaces de
supersesión y recibos: se canonicalizan a minúsculas antes de persistir,
buscar, confirmar o comparar con la sesión. Una fila legacy persistida
en mayúsculas sigue siendo la misma operación; reencolarla en minúsculas
es replay idempotente, no una segunda fila pending.

La canonicalización alcanza también al contexto E2E del batch
(`userId`/`batchId` en el AAD), a la preparación antes de cifrar y a
lectura/capabilities: la misma cuenta UUID con distinta capitalización
no es un cambio de sesión, y los `batch_id` leídos se devuelven en
minúsculas para descifrar con el mismo contexto con el que se cifraron.

Los límites de snapshot, batch, total de batches y petición completa se
miden en la cola como `octet_length(jsonb::text)` de PostgreSQL, con los
espacios que añade `jsonb::text`, no como JSON compacto. Así ninguna
operación se persiste si la RPC la rechazaría siempre por tamaño.

La medición `jsonb::text` expande la notación exponencial como el
`numeric` de PostgreSQL (`1e+21` son 22 dígitos), y la cola rechaza
antes de persistir texto que jsonb no acepta (`\u0000` y surrogados
sueltos, en valores y claves): ninguna operación durable debe ser
imposible de enviar.

La cola y el contador `jsonb::text` rechazan anidamiento superior a
100 niveles antes de persistir o medir: el estado real anida unos
pocos, y miles de niveles agotan la pila al validar, medir o
serializar según el aparato y pueden ser rechazados siempre por
jsonb. Una fila legacy ya persistida más profunda se trata como
corrupta cerrada y se conserva, nunca como ausencia de pendientes.

El orden de drenado es el de encolado, no `createdAt` ni el ID:
`createdAt` tiene resolución de milisegundo y el UUID es aleatorio,
así que dos commits encolados en el mismo milisegundo podían enviarse
en orden inverso al causal; el segundo conflictuaría por CAS en cada
reintento y el drenado quedaría bloqueado para siempre. Cada fila
nueva lleva `seq`, secuencia por cuenta asignada dentro de la misma
transacción IndexedDB que la inserta (las transacciones `readwrite`
sobre el store se serializan entre pestañas). Las filas legacy sin
`seq` son anteriores a cualquiera nueva y ordenan primero; un `seq`
inválido o duplicado es corrupción cerrada, nunca un empate resuelto
por ID.

El coordinador drena solo su descendiente/reemplazo
(`onlyOperationId` en el runner): comprueba que no hay sufijo en
cola antes de rebasar, pero otra pestaña puede encolar entre la
comprobación y el drenado, y ese sufijo nació con CAS/snapshot
anteriores al merge. Enviarlo junto al reemplazo podría
sobrescribir con estado viejo; queda `pending` para su propia
pasada de reconciliación.

Los contadores que la RPC incrementa tampoco pueden nacer en su
máximo: un commit con `expectedSnapshotVersion = MAX_SAFE_INTEGER` o
un reset con `accountEpoch = MAX_SAFE_INTEGER` se rechaza antes de
persistir, porque el head limita ambos a ese valor y el incremento
siempre violaría el CHECK.
