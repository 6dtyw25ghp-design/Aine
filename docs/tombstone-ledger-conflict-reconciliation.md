# Protocolo de reconciliación de conflictos del tombstone ledger

Estado: coordinador implementado en aislamiento (`ledger-coordinator.js`, Fase D) con pruebas Node. **No conecta el ledger con sync-ui.js, no autoriza migraciones ni cambios en Supabase de producción y no activa el ledger.** La validación real en Supabase desechable (Fase C) sigue pendiente de un proyecto confirmado.

## 1. Objetivo y límites

Resolver un `AINE_SNAPSHOT_CONFLICT` sin perder ediciones locales, sin reutilizar IDs idempotentes con otro cuerpo y sin descartar operaciones pendientes. La reconciliación debe reutilizar `model.js::mergeStates()`, pero no puede asumir que su resultado provisional es publicable cuando devuelve conflictos.

Este protocolo no cubre automáticamente `AINE_EPOCH_CHANGED`, resets ni borrados. Esos casos son destructivos y requieren una decisión explícita de la persona.

## 2. Contrato de entrada

El coordinador recibe:
- `queue`: cola durable IndexedDB existente.
- `syncClient`: sesión activa y adaptador `ledger.read/commit`.
- `userId`: UUID de la sesión, comprobado antes y después de cada petición remota.
- `localState`: estado local normalizado capturado al comenzar la reconciliación.
- `pendingOperation`: commit original que falló por conflicto, conservado intacto en la cola.
- Funciones inyectadas de descifrado E2E y de generación UUID, para pruebas deterministas.

No debe leer ni modificar el estado global de la UI durante el trabajo remoto. Si el usuario edita mientras se reconcilia, el caller detecta el cambio de revisión local y vuelve a capturar el estado; nunca sustituye una edición más reciente por el resultado de una captura antigua.

## 3. Confirmar el resultado del commit anterior

Un conflicto de versión normalmente significa que el commit no se aplicó, pero el coordinador no debe inferir el estado de una petición previa cuyo resultado pudo perderse.

1. Mantener el commit original en IndexedDB.
2. Reenviar al servidor exactamente el mismo `commit_id` y cuerpo inmutable. La RPC `aine_sync_commit` busca el recibo por usuario/commit ID antes de comprobar epoch y versión CAS: si el commit original sí se aplicó, devuelve el recibo almacenado con `replayed=true`; si no se aplicó, vuelve a devolver `AINE_SNAPSHOT_CONFLICT` sin mutar datos.
3. Si devuelve recibo, validarlo y confirmar la operación original en la cola. No crear commit nuevo.
4. Si vuelve a devolver `AINE_SNAPSHOT_CONFLICT`, queda confirmado que ese ID no tiene recibo aplicado; continuar con la lectura remota. Si aparece `AINE_EPOCH_CHANGED`, detenerse y pedir decisión explícita.
5. Para timeout, error de red, autenticación, recibo inválido o fallo de IndexedDB, detenerse. No crear un segundo commit.
6. Nunca cambiar snapshot, batches, epoch ni IDs del commit original.

No hace falta una RPC de consulta independiente para este caso: el replay exacto es la consulta idempotente y segura. Esta garantía depende del orden transaccional de la RPC (recibo antes de CAS), que debe permanecer cubierto por los tests PostgreSQL.

## 4. Lectura remota coherente

Usar `aine_sync_read`:
- Primera página con `expectedAccountEpoch` nulo solo si se está iniciando una lectura nueva; capturar `account_epoch`, `snapshot_version`, `through_seq` y snapshot.
- Continuar con el epoch y `through_seq` fijados, avanzando `afterSeq` hasta `has_more=false`.
- Si aparece `AINE_EPOCH_CHANGED`, descartar íntegramente la lectura acumulada y detener la reconciliación. No reinterpretar un reset como conflicto de snapshot.
- Si falla una página, no usar una lectura parcial.
- Verificar que todas las páginas pertenecen al mismo epoch y cursor fijo.

La primera página contiene el snapshot actual y sus metadatos CAS. Los lotes son append-only. La implementación debe validar y descifrar cada lote con su contexto exacto (cuenta, epoch y batch ID). **No aplicar todavía los tombstones de los lotes al snapshot por segunda vez**: el snapshot actual ya es la materialización completa. Antes de programar esa ruta, fijar un test de consistencia entre los tombstones del snapshot y el historial de batches; el formato de batch no se debe inferir de los fixtures.

## 5. Fusión y resultado

1. Descifrar/normalizar el snapshot remoto con el mismo protocolo E2E de snapshot; un fallo de autenticación detiene el proceso.
2. Capturar y normalizar el estado local actual.
3. Ejecutar `mergeStates(local, remote)`.
4. Si `oversized.length > 0`, no fusionar automáticamente.
5. Si `conflicts.length > 0`, no publicar `merged.state`: esa salida conserva provisionalmente el lado local en filas conflictivas y no es una decisión final. Presentar los conflictos para decisión explícita, sin descartar ninguna copia.
6. Si no hay conflictos ni exceso de tamaño, validar que el estado fusionado no tiene problemas graves de normalización y que conserva la unión de tombstones.
7. Guardar copias automáticas de local y remoto antes de cualquier sustitución local.
8. Antes de encolar, volver a comprobar sesión, epoch, revisión local y versión remota de partida.

### Claves de fila

`mergeStates` usa `id` como clave salvo `shifts` y `bote`, que usan `date`. Los tombstones de estas dos colecciones también deben usar esa clave efectiva. Los tests del coordinador cubrirán explícitamente esta diferencia para impedir resurrecciones.

## 6. Crear el commit rebasado

Solo después de confirmar que el commit anterior no se aplicó y de obtener una fusión segura:
- Crear un `commit_id` nuevo.
- Crear `batch_id` nuevos para todos los lotes nuevos.
- Usar el `account_epoch` y `snapshot_version` de la primera página remota, no valores locales ni los de una página posterior.
- Construir un snapshot completo con tombstones preservados.
- Persistir la operación nueva en IndexedDB antes de cualquier petición de red.
- Mantener la operación original como registro de diagnóstico hasta que la nueva operación esté durable y su relación de reemplazo esté registrada. No puede borrarse silenciosamente ni reutilizarse su ID.
- Enviar el commit nuevo mediante el runner normal; solo acknowledge tras recibo válido.

La política de retención/estado terminal del commit original (archivado, superseded o eliminado después de éxito) requiere una ampliación explícita de la cola y pruebas de recuperación. No resolverlo borrando el registro antes de que el commit nuevo esté confirmado.

## 7. Epoch y reset: nunca auto-rebase

- `AINE_EPOCH_CHANGED` no es un conflicto ordinario: la cuenta ha cruzado una frontera de reset.
- No reintentar un commit viejo con el epoch nuevo.
- No ejecutar un reset pendiente sobre un epoch distinto del que se persistió.
- Mantener la operación pendiente y pedir a la persona que confirme si desea conservar el estado local, aceptar el borrado remoto o cancelar.
- La decisión debe generar una operación nueva con IDs nuevos cuando corresponda; nunca alterar la operación histórica.

## 8. Máquina de estados propuesta

| Estado | Condición | Acción |
|---|---|---|
| queued | Operación original durable | Intentar envío exacto |
| conflict | RPC confirma snapshot conflict | Conservar original y comenzar lectura |
| reading | Lectura paginada en curso | Acumular solo páginas del mismo epoch/cursor |
| merge-safe | Sin conflictos ni exceso | Preparar snapshot fusionado |
| needs-user-decision | Conflictos de fila/settings o exceso | No publicar; esperar decisión |
| epoch-changed | Epoch distinto/reset | Detener; decisión explícita |
| rebased-queued | Nuevo commit durable con IDs nuevos | Enviar por runner |
| completed | Recibo válido | Acknowledge según política de retención |
| blocked | Resultado remoto indeterminado o fallo local | Conservar todo; no generar nuevo commit |

## 9. Pruebas obligatorias antes de conectar la UI

### Fusión
- Ediciones independientes en colecciones distintas se unen.
- Cambios simultáneos de la misma fila con marcas distintas siguen la regla existente de `updatedAt`.
- Misma fila con marcas iguales o ausentes produce conflicto y nunca publica el resultado provisional.
- Ajustes con igual marca producen conflicto.
- Tombstone posterior gana a fila antigua.
- Edición posterior al tombstone resucita legítimamente la fila.
- Tombstone antiguo no resucita por una fila sin marca.
- Claves por fecha de `shifts` y `bote` coinciden con la normalización.
- Unión superior a 200.000 filas se bloquea.
- E2E: fallo de descifrado no provoca fallback a texto plano.

### Concurrencia y reintentos
- Commit aplicado con respuesta perdida: mismo ID/cuerpo recupera recibo; no se crea commit nuevo.
- Conflicto confirmado: nuevo commit usa IDs distintos y CAS remoto exacto.
- Cambio local durante lectura o fusión: se descarta la captura obsoleta.
- Cambio de epoch durante paginación: lectura completa descartada.
- Fallo de una página: no se fusiona parcial.
- Fallo IndexedDB antes de enviar: no hay petición remota.
- Fallo de red tras nuevo commit: el nuevo cuerpo exacto permanece en cola.
- Dos pestañas intentando rebasar: solo una puede confirmar CAS; la otra vuelve a leer.
- Reset pendiente nunca se auto-rebasa.

### Integración
- Chromium y WebKit, online/offline, reload y E2E bloqueado/desbloqueado.
- Ninguna prueba de integración debe usar Supabase de producción.
- No conectar la UI hasta cerrar el contrato de consulta/confirmación de recibos y de retención de operaciones superseded.

## 10. Bloqueos actuales

1. La cola actual solo admite `commit` y `reset`; no modela relaciones de supersesión ni archivo de operaciones reemplazadas.
2. `ledger-batches.js` ya calcula el delta, fragmenta y cifra lotes inmutables; `ledger-commit.js` ya prepara y persiste un commit completo antes de cualquier envío. Falta cerrar la política de retención/relación entre commit original y rebase.
3. El snapshot remoto debe descifrarse y validarse antes de fusionar; todavía no existe un coordinador paginado que orqueste replay exacto, lectura coherente, merge y nuevo CAS.
4. La UI legacy no constituye un coordinador ledger y sigue escribiendo en `aine_data`.
5. El ledger no está desplegado en Supabase y los fixtures PostgreSQL no prueban el backend gestionado.

**Conclusión:** el coordinador no debe implementarse como un simple `catch(AINE_SYNC_CONFLICT) { mergeStates(); commit(); }`. Primero hay que cerrar los bloqueos 1–3 y probarlos en aislamiento. Hasta entonces, el comportamiento seguro es detener la cola, conservar la operación y solicitar resolución explícita cuando corresponda.


## 10. Gate de integración con sync-ui (revisión 2026-12-17)

La revisión de `sync-ui.js` confirma que la ruta activa sigue siendo legacy:
- `runSync()` lee y escribe `aine_data` mediante `fetchCloud()/pushCloud()`.
- El desbloqueo E2E vive en memoria (`e2eSession`, `e2ePassphrase`) y se invalida con `bumpSyncGeneration()`.
- Los flujos de cierre de sesión, borrado de nube y borrado de cuenta llaman directamente a los métodos legacy.
- No hay todavía un ciclo de vida ledger ligado al evento Auth ni una barrera de arranque/desbloqueo para drenar la outbox.

Por tanto, el helper `enqueueLedgerCommit()` se mantiene aislado y no se invoca desde `applyUpload()`. Antes de integrar:
1. Separar explícitamente el modo ledger del legacy; nunca ejecutar ambos escritores para una misma cuenta.
2. Draining solo tras Auth válido, capabilities compatibles y sesión E2E desbloqueada.
3. Revalidar `syncGeneration` y `session.user.id` antes de cada envío y después de cada respuesta; el runner ya vuelve a comprobar identidad, pero el coordinador UI debe impedir arrancarlo desde una generación obsoleta.
4. Mantener la outbox al cerrar sesión; no enviarla bajo otra cuenta. Definir explícitamente qué ocurre al borrar una cuenta y con operaciones pendientes de esa cuenta antes de limpiar datos locales.
5. Tratar `AINE_SNAPSHOT_CONFLICT` como entrada al reconciliador, no como error reintentable en bucle. Reset/epoch conflict requieren resolución explícita.
6. Activación por cuenta solo después de migración/backfill verificados en Supabase de pruebas y de una estrategia de compatibilidad que evite escrituras legacy concurrentes.

No se ha cambiado `sync-ui.js`, el flujo de borrado, Auth ni el modo de sincronización activo.


## 11. Pruebas añadidas a la base de reconciliación

`tests/ledger-conflict-merge.test.mjs` fija cuatro invariantes de `mergeStates()` antes de implementar el coordinador:
- misma fila editada con igual `updatedAt`: conflicto explícito que conserva ambas versiones en el resultado de diagnóstico;
- cambios independientes: se unen sin conflicto;
- tombstone posterior a la fila remota: impide resucitarla;
- edición con marca posterior al tombstone: permite resurrección explícita y conserva el tombstone histórico.

Estas pruebas validan el comportamiento del modelo, no una resolución automática. El coordinador deberá detener la publicación cuando `conflicts` no esté vacío y nunca usar el lado provisional como decisión.


## 12. Lector coherente aislado

Se ha añadido `ledger-read.js` (`readLedgerConsistent()`) como capa de lectura, sin conexión con UI ni con el runner. Hace la primera lectura con snapshot y fija `account_epoch` + `through_seq`; después pagina usando esos valores exactos. Rechaza:
- cambio de epoch o cursor entre páginas;
- cambio de cuenta durante una petición;
- páginas sin avance, secuencias no crecientes o IDs duplicados;
- snapshot/versión/cursor con forma inválida;
- fallo de red o límites de páginas/lotes.

Solo devuelve el snapshot y la lista completa cuando todas las páginas terminan. Si falla una página, rechaza la promesa y no entrega una lectura parcial. El helper no descifra ni aplica batches al snapshot; esa responsabilidad permanece en el coordinador superior.

Las pruebas de modelo y lectura están en `tests/ledger-conflict-merge.test.mjs` y `tests/ledger-read.test.mjs`. Ambas capas permanecen fuera del grafo de arranque y del service worker mientras no se active ledger.


## 13. Implementación Fase D (aislada)

`reconcileLedgerCommit()` ejecuta una pasada idempotente:

1. Inspecciona la operación durable (`queue.inspect()`). Si ya está
   `confirmed`, termina; si está `superseded`, sigue la cadena hasta el
   descendiente vivo y lo drena. Esto recupera cierres de pestaña tras
   persistir el reemplazo y antes de enviarlo.
2. Si está `pending`, reenvía el cuerpo exacto. Recibo válido →
   `acknowledge`. `AINE_EPOCH_CHANGED` → `needs-decision`.
   `AINE_SNAPSHOT_CONFLICT` confirma que no hubo recibo aplicado y
   abre lectura. Tokens RPC permanentes (`AINE_COMMIT_ID_REUSED`,
   `AINE_BATCH_ID_REUSED`, `AINE_BATCH_ALREADY_COMMITTED`,
   `AINE_PAYLOAD_TOO_LARGE`, `AINE_INVALID_*`,
   `AINE_SYNC_NOT_PROVISIONED`, `AINE_COUNTER_OVERFLOW`,
   `AINE_SYNC_INVARIANT_BROKEN`) → `needs-decision` con el token y la
   operación conservada `pending`, también al drenar un reemplazo:
   reenviar el mismo cuerpo daría siempre el mismo rechazo y lanzar
   en cada pasada no deja salida. Red, sesión y demás errores se
   propagan como reintentables conservando la cola. Un recibo solo
   confirma si `inserted_batch_ids` coincide exactamente, en orden y
   sin distinguir capitalización UUID, con los batches enviados:
   confirmar sin esa prueba podría dar por publicados tombstones que
   la RPC no insertó. Tampoco confirma si `ledger_version` es menor
   que los batches insertados (tras insertar es anterior+insertados)
   o si falta un `snapshot_updated_at` válido, la marca CAS legacy
   del snapshot publicado. Válido exige componentes reales:
   `Date.parse` normaliza el 30 de febrero o las 24:00 a otro día,
   y esa marca imposible no es la que devolvió PostgreSQL; tampoco
   un desplazamiento más allá de ±15:59, que PostgreSQL rechaza, ni
   una fracción de más de 6 dígitos: `timestamptz` tiene precisión
   de microsegundos y nunca la emite. Tampoco un desplazamiento con
   minutos >59 (`+01:99`) ni el año `0000`, que PostgreSQL no tiene:
   ninguna de esas marcas la devolvió la RPC, en recibo ni en lectura.
3. Captura local con revisión, lee con `readLedgerConsistent()` fijando
   epoch, descifra snapshot y batches con contexto exacto y une los
   tombstones de batches a los del snapshot antes de `mergeStates()`.
   Lectura estructuralmente incoherente (`remote-read-invalid`) o
   sobre el límite de lotes/páginas (`remote-read-limit`) →
   `needs-decision` con copia local persistida y sin captura remota
   parcial: reintentar con las mismas opciones lanzaría lo mismo
   siempre y fusionar una lectura incompleta perdería tombstones.
   La lectura también exige la marca CAS legacy coherente con la
   existencia del snapshot (`updated_at` válido si existe, `null`
   si no): sin esa marca la captura no describe lo leído.
   Cursor cambiado, sesión y red se propagan como reintentables.
   Snapshot borrado tras una versión publicada → `needs-decision`
   (`snapshot-deleted`), nunca resurrección automática del local.
   Estado local de un schema más nuevo que el soportado →
   `needs-decision` (`local-schema-newer`), y estado local que no
   normaliza sin descartar filas (o que no es un objeto) →
   `needs-decision` (`local-state-invalid`) con el informe de
   descartes: en ambos casos copias exactas de local y remoto antes
   de pedir decisión, sin publicar un merge degradado/vacío ni lanzar
   el mismo error en cada pasada. Snapshot remoto de un schema más
   nuevo que el soportado →
   `needs-decision` (`remote-schema-newer`) con copias del remoto
   exacto: `normalizeState` lo devuelve tal cual y fusionarlo
   publicaría la degradación perdiendo colecciones nuevas. Snapshot
   remoto que no normaliza sin descartar filas (o que no es un objeto)
   → `needs-decision` (`remote-state-invalid`) con el informe de
   descartes, en vez de lanzar el mismo error en cada pasada.
   Snapshot remoto indescifrable (sobre corrupto u otra frase) →
   `needs-decision` (`remote-snapshot-undecodable`) con copias del
   sobre exacto y del local capturado; batch remoto indescifrable → `needs-decision` (`remote-batch-undecodable`)
   con el `batchId`, porque sin sus tombstones fusionar resucitaría
   filas. Batch cifrado con E2E desactivado (cambio de modo en otro
   aparato) → `needs-decision` (`remote-batch-mode-mismatch`) con el
   `batchId` y copias persistidas, sin reinterpretarlo ni degradar el
   formato. En todos estos casos el padre queda `pending`, sin reemplazo.
   Snapshot remoto en `MAX_SAFE_INTEGER` → `needs-decision`
   (`snapshot-version-overflow`) con copias persistidas: la RPC no
   puede incrementar esa versión y no se encola un rebase imposible.
   Si el merge aporta tombstones nuevos y `ledger_version` remoto no
   tiene seq suficiente para sus batches, `needs-decision`
   (`ledger-version-overflow`) con copias persistidas y el padre
   `pending`: tampoco se persiste un reemplazo que la RPC rechazaría
   por overflow en cada reintento. Sin batches nuevos no hace falta
   avanzar `ledger_version`. Un snapshot fusionado >5 MiB
   (`snapshot-too-large`) o batches que no caben en los límites RPC
   (`batch-too-large`) también piden decisión con copias persistidas,
   sin encolar un reemplazo imposible ni lanzar el mismo error en
   cada pasada. Igual un snapshot codificado que jsonb rechazaría
   siempre (`snapshot-invalid`: no-objeto, `\u0000` o surrogados
   sueltos, anidamiento >100 o valores no JSON planos).
   Tombstones que el modelo conserva pero el contrato ledger rechaza
   (p. ej. id >512 o con `\u0000`/surrogados sueltos, que jsonb
   rechaza en claro y TextEncoder alteraría al cifrar), en local o
   en el snapshot remoto, piden decisión
   (`local-tombstones-invalid` / `remote-tombstones-invalid`) con
   copias persistidas: descartarlos resucitaría filas y lanzarlos
   en cada pasada no dejaría salida.
4. Conflictos de merge u oversized → `needs-decision` con copias
   persistidas vía `persistBackups()`; el provisional no se publica.
   Revisión local cambiada durante lectura/merge/cifrado o durante
   la preparación asíncrona del enqueue (IDs/cifrado de batches) →
   `stale-local`, sin encolar y sin devolver una decisión apoyada en
   la captura obsoleta (conflictos, snapshot borrado y overflows
   revalidan la revisión antes de persistir copias y pedir decisión): `enqueueLedgerCommit` evalúa la guarda
   `assertStillValid` justo antes de la frontera durable, y un cambio
   de sesión en esa ventana tampoco persiste el reemplazo.
5. Merge seguro → copias durables, snapshot cifrado por el caller,
   commit nuevo con IDs nuevos y CAS remoto exacto persistido como
   reemplazo atómico (`enqueueReplacement`) antes de cualquier envío.
   Si el hijo vuelve a conflictuar, `rebased-conflict` y la siguiente
   pasada lo rebasea en cadena A→B→C; confirmar el descendiente final
   confirma todos los ancestros en una transacción.

Pruebas: `tests/ledger-coordinator.test.mjs` (recibo desconocido,
conflicto, fila en conflicto, epoch, snapshot borrado, tombstones de
batches, revisión obsoleta, red tras reemplazo, cadena, cambio de
sesión, backup fallido) y escenario E2E de cadena con IndexedDB real
en `tests/e2e/ledger-queue.e2e.mjs`.

Sigue bloqueando la activación: Fase C real en Supabase desechable,
separación ledger/legacy por cuenta, ciclo de vida Auth/E2E en
sync-ui y cutover de clientes legacy. El coordinador no se importa
desde la UI ni entra en ASSETS/modulepreload.
