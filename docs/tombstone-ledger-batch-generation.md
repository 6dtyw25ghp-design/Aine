# Construcción incremental de batches desde tombstones

Estado: contrato de implementación propuesto para revisión. No conecta la UI ni autoriza despliegue SQL/Supabase.

## 1. Fuente de verdad

El snapshot completo sigue siendo la fuente de verdad del estado actual, incluida su lista `tombstones`. Los batches son un registro append-only de tombstones nuevos o cuyo timestamp haya avanzado desde el snapshot remoto de partida; **no se vuelven a aplicar al snapshot al leerlo**, porque eso duplicaría una materialización que ya está incorporada en el propio snapshot.

Esta decisión evita depender de un cursor local por dispositivo, que podría perderse al reinstalar, restaurar una copia o cambiar de dispositivo.

## 2. Cálculo del delta

Después de leer y descifrar correctamente el snapshot remoto fijado por `snapshot_version` y `account_epoch`, y después de fusionarlo sin conflictos:

1. Normalizar los tombstones del snapshot remoto y del estado fusionado con la misma validación estricta de `crypto.js::normalizeLedgerTombstones()`.
2. Indexar por clave compuesta `(c,id)`.
3. Para cada clave presente en el estado fusionado, emitir un tombstone solo si no existe en el remoto o si `at` es mayor que el remoto.
4. Si el remoto tiene `at` mayor o igual, no emitirlo.
5. Ordenar por `c,id,at` y fragmentar determinísticamente para respetar 256 KiB por payload, 100 batches y 2 MiB acumulados.
6. Si no hay delta de tombstones, enviar `batches: []`. Si tampoco cambió el snapshot, no crear commit vacío.

Los tombstones no se eliminan del snapshot local tras confirmarse. Se conservan para que futuras fusiones y restauraciones mantengan la protección frente a resurrecciones.

## 3. Concurrencia entre dispositivos

- Dos dispositivos que generen el mismo tombstone desde la misma versión remota pueden competir con el mismo CAS.
- Solo uno puede confirmar. El otro recibe `AINE_SNAPSHOT_CONFLICT`, reenvía el commit exacto para resolver posible respuesta perdida y, si el servidor confirma conflicto no aplicado, relee.
- En la nueva lectura el tombstone confirmado ya aparece en el snapshot remoto. El delta recalculado queda vacío para esa clave, por lo que no se duplica el evento.
- Si el segundo dispositivo aporta un `at` mayor, el delta contiene la actualización más reciente.
- Nunca combinar batches preparados contra un snapshot remoto con otro epoch o snapshot_version.

## 4. Inmutabilidad y persistencia

- Crear UUID nuevo por batch y persistir el commit completo (snapshot, batches cifrados o claros, IDs y CAS) en IndexedDB antes de llamar a la RPC.
- Cualquier retry del mismo commit reenvía exactamente esos bytes/valores y los mismos IDs.
- Tras conflicto confirmado, el rebase crea commit y batch IDs nuevos. El commit anterior no se modifica.
- El delta se calcula de nuevo contra el nuevo snapshot remoto; no se reutilizan batches viejos como si fueran nuevos.
- Si IndexedDB falla, no se envía la operación.
- Si E2E está activo, cifrar cada fragmento con `encryptLedgerBatch(session, fragment, {userId, accountEpoch, batchId})`; si está bloqueado, detenerse sin fallback a claro.

## 5. Fragmentación determinista

El fragmentador debe medir bytes UTF-8 del JSON canónico, no caracteres. Añade tombstones ordenados al fragmento actual hasta que el siguiente elemento excedería 256 KiB; entonces cierra el fragmento y continúa. Rechaza un elemento individual que exceda el límite. Después comprueba límites de 100 fragmentos, 2 MiB agregados y 8 MiB de operación completa.

El mismo delta y algoritmo produce los mismos fragmentos en orden, pero los UUID solo se generan una vez al preparar la operación. El cuerpo resultante se persiste y no se vuelve a fragmentar durante retries.

## 6. Validaciones y casos límite

- Mismo `(c,id)), mismo `at`: no genera delta.
- Mismo `(c,id)`, remoto más reciente: no genera delta.
- Mismo `(c,id)`, local fusionado más reciente: genera solo el timestamp más reciente.
- Claves distintas: genera ambos tombstones.
- `shifts` y `bote`: `id` del tombstone es la fecha, coincidiendo con `mergeStates` que usa `date` como identidad de fila.
- Lista vacía: cero batches.
- Payload exacto de 256 KiB: permitido; uno que lo exceda: se fragmenta o se rechaza si un único elemento no cabe.
- 100 batches y 2 MiB exactos: permitido según el límite vigente; exceder cualquiera: bloquear antes de persistir/enviar.
- Cambio de epoch, lectura parcial, snapshot no descifrable o conflicto de fila: no producir delta ni commit.

## 7. Pruebas necesarias

Implementar un módulo puro de delta/fragmentación y probar:
1. Delta vacío para tombstones ya presentes.
2. Delta de tombstone nuevo.
3. Timestamp más reciente reemplaza al anterior por clave.
4. Timestamp remoto más reciente gana.
5. Identidad de fecha para `shifts` y `bote`.
6. Orden estable independiente del orden de entrada.
7. Límites exactos y exceso de bytes/cantidad.
8. Idempotencia de cálculo tras relectura de snapshot actualizado.
9. Dos dispositivos con tombstone idéntico: segundo rebase no crea batch.
10. Dos dispositivos con tombstone de timestamp distinto: el segundo publica solo la actualización mayor.
11. E2E correcto y rechazo de sesión bloqueada/contexto incorrecto.
12. Fallo IndexedDB impide cualquier llamada remota.

## 8. Condiciones antes de implementarlo

- Confirmar que el ledger pretende conservar batches como historial de tombstones y que el snapshot seguirá conteniendo la lista completa.
- Fijar si los batches son auditoría redundante o si habrá consumidores futuros; no proyectar su aplicación sobre el snapshot.
- Definir política de retención/crecimiento del historial: no purgar tombstones del snapshot sin un protocolo de compactación y watermark global seguro.
- Implementar delta y fragmentador como funciones puras con tests antes de coordinador, runner/UI o migración gestionada.


## 9. Implementación inicial aislada (2026-12-17)

Se añadió `ledger-batches.js`, sin importarlo desde la UI ni desde el runner:

- `diffLedgerTombstones(remote, merged)` devuelve únicamente tombstones ausentes o con timestamp estrictamente mayor en el estado fusionado.
- `fragmentLedgerTombstones()` normaliza, ordena y fragmenta de forma determinista; mide bytes UTF-8 usando la representación textual de JSONB con separadores, alineada con `octet_length(payload::text)` de la RPC.
- `assertLedgerBatchPayload()` y `validateLedgerBatchPayloads()` validan el tamaño real de payloads ya preparados/cifrados, límites por batch, total y cantidad.
- Se añadieron pruebas unitarias para deltas repetidos, timestamp más nuevo, claves por fecha de `shifts/bote`, orden, límites exactos, UTF-8, payload excesivo y lista vacía.

La primera ejecución CI detectó que el inventario de módulos de preload de la aplicación considera todos los archivos raíz. Como este helper aún no se importa desde la aplicación, se ha excluido explícitamente del inventario de preloads (igual que el runner aislado); no se ha añadido al service worker ni se ha conectado al flujo de usuario. La ejecución CI del commit que contiene esa corrección sigue en curso.


### Preparación del payload cifrado

La implementación aislada también incorpora `prepareLedgerBatches()`. Recibe un generador de UUID y una función de cifrado inyectados para no asumir cómo se obtiene o conserva la sesión E2E.

El algoritmo:
1. Normaliza y fragmenta tombstones en grupos deterministas.
2. Cifra cada grupo con su `batch_id` definitivo.
3. Mide el JSONB textual UTF-8 del sobre opaco, equivalente al límite `octet_length(payload::text)` de la RPC.
4. Si el sobre supera 256 KiB, subdivide el grupo y cifra de nuevo cada subgrupo con IDs nuevos.
5. Comprueba el total de payloads cifrados (2 MiB) y el número de lotes (100) antes de devolver `{batch_id,payload}`.

Los sobres rechazados por tamaño no se persisten ni se envían. Una vez que el llamante persiste el resultado, los reintentos deben reutilizar exactamente esos IDs y payloads; nunca volver a llamar al preparador para reconstruir una operación pendiente. Los errores de tamaño, IDs duplicados o UUID inválidos son fail-closed.

Pruebas adicionales cubren subdivisión tras cifrado, tombstone individual demasiado grande e IDs repetidos.


## 10. Construcción y persistencia de un commit

Se ha añadido `ledger-commit.js` con `enqueueLedgerCommit()` como coordinador puro de preparación:

- Recibe el snapshot ya cifrado, la versión remota, epoch, identidad autenticada y sesión E2E desbloqueada.
- Comprueba que `activeUserId` coincide con `userId`; la sesión criptográfica no se confunde con la sesión Auth.
- Calcula el delta de tombstones frente al snapshot remoto.
- Cifra cada batch con AAD ligada a usuario, epoch y `batch_id`.
- Crea un `commit_id` y persiste la operación completa mediante `queue.enqueue()`.
- No realiza ninguna petición de red. La persistencia en IndexedDB es la barrera obligatoria anterior al envío.

El llamante debe proporcionar un generador UUID criptográficamente seguro y la identidad de la sesión Auth comprobada en el momento de preparar la operación. El helper no se conecta aún a la UI ni al runner; tampoco re-cifra una operación ya encolada. Las pruebas cubren delta incremental, descifrado E2E, batches vacíos, identidad de cuenta y UUID inválido.


### E2E con IndexedDB real del navegador

Se amplió el escenario Playwright de la cola para ejecutar `enqueueLedgerCommit()` con la implementación IndexedDB real del navegador, `createE2ESession()` y `encryptWithSession()`. El escenario comprueba el snapshot cifrado, el delta incremental, el descifrado del batch con el AAD correcto y que el commit completo (IDs y sobres opacos) permanece idéntico tras recargar la página. Este test no hace llamadas a Supabase ni transmite datos.


### Correcciones encontradas al validar CI

La ejecución de pruebas de la primera integración señaló dos expectativas incorrectas en tests, no errores del cifrado ni del almacenamiento:
- El descifrado devuelve tombstones en el orden canónico de `normalizeLedgerTombstones` (colección/ID), no en el orden original de entrada.
- La cola serializa y reconstruye el snapshot desde JSON; por tanto, la prueba compara el sobre por estructura y no por identidad de referencia.

Ambas pruebas se han corregido. La nueva ejecución del commit actual está pendiente; no se considera validada hasta que Node/TypeScript, PostgreSQL, Chromium y WebKit finalicen correctamente.

### Modo sin E2E en commit/coordinador (2026-12-17)

`enqueueLedgerCommit()` y `reconcileLedgerCommit()` aceptan
`e2eMode: 'off'` solo de forma explícita y sin sesión cifrada. En ese
modo los batches se persisten y leen como arrays normalizados en claro,
según el contrato de payload. El modo por defecto sigue siendo `'on'`:
una sesión ausente nunca se interpreta como desactivación, una sesión
presente con `'off'` es contradictoria y un batch remoto del otro
formato bloquea la reconciliación sin fallback ni degradación.
