# Contrato de payloads E2E para tombstone ledger

Estado: propuesta de diseño para revisión. **No es implementación ni autoriza activar el ledger o cambiar Supabase.** Complementa `tombstone-ledger-rpc-signatures.md`, `tombstone-ledger-implementation-decisions.md` y `tombstone-ledger-rollout-gates.md`.

## 1. Problema detectado

El cifrado actual de Áine usa AES-GCM y autentica el sobre del snapshot con AAD derivada de la versión del sobre y las iteraciones PBKDF2. `encryptWithSession()` y `decryptText()` usan actualmente el mismo contexto AAD de snapshot (`aine-e2e-v{version}:{iter}`).

No se debe reutilizar ese contexto sin cambios para lotes del ledger: el protocolo necesita separar criptográficamente el propósito del ciphertext y vincular cada lote a su cuenta, epoch e ID opaco. De lo contrario, el servidor conserva payloads cifrados pero el cliente no autentica a qué operación pertenecen.

## 2. Payload sin E2E

Cuando E2E está desactivado, cada payload será un array JSON de tombstones normalizados:

```json
[
  {"c":"movements","id":"opaque-row-id","at":1797500000000},
  {"c":"accounts","id":"another-id","at":1797500000100}
]
```

Reglas:
- Cada elemento contiene exactamente `c`, `id` y `at`.
- `c` debe pertenecer a las colecciones admitidas por `model.js`; no aceptar nombres arbitrarios.
- `id` es string no vacío y `at` es entero seguro positivo.
- No repetir la pareja `(c,id)` dentro del mismo lote; si llegan duplicados, reducirlos conservando el `at` mayor.
- Orden estable antes de serializar: `c`, después `id`, y finalmente `at`. El orden y el JSON exacto se conservan para reintentos.
- El servidor sigue tratando el payload como JSON opaco en cuanto a semántica de merge; validación profunda del formato se hace en cliente/tests y no se confía en ella para autorización.

Los límites de 256 KiB por lote, 100 lotes por commit y 2 MiB acumulados siguen siendo límites del contrato RPC vigente.

## 3. Payload con E2E

Cuando E2E está activo, el payload almacenado en `aine_tombstone_batches.payload` es un sobre cifrado completo. No se envían en claro colección, ID de fila ni marca temporal.

Propuesta de contexto AAD específico de lote:

```text
aine-e2e-ledger-batch-v1:<user_id>:<account_epoch>:<batch_id>:<iterations>
```

El helper criptográfico de lote debe:
1. Reutilizar la sesión E2E ya desbloqueada y su clave derivada; no volver a ejecutar PBKDF2 por cada lote.
2. Generar un IV AES-GCM aleatorio nuevo para cada payload.
3. Cifrar los bytes UTF-8 del JSON canónico del array de tombstones.
4. Autenticar el contexto AAD anterior, que vincula propósito, versión, cuenta, epoch, batch ID e iteraciones.
5. Devolver un sobre versionado que incluya los parámetros necesarios para descifrar (`v`, `salt`, `iv`, `ct`, `iter` y un identificador explícito de propósito/versión AAD). La forma final del sobre se fijará en tests antes de implementarlo.
6. Rechazar descifrado si el propósito, cuenta, epoch, batch ID o iteraciones no coinciden con el contexto esperado. No intentar después descifrar como snapshot ni como texto plano.

El snapshot mantiene su AAD y formato actuales para no romper instalaciones existentes. No cambiar el AAD del snapshot como parte de esta fase.

El ID del lote, la secuencia y el epoch siguen siendo metadatos visibles del protocolo. El ID debe ser aleatorio/opaco; no derivarlo de colección, fila o timestamp.

## 4. Persistencia e idempotencia: requisito crítico

Un batch ID identifica un payload inmutable. El cliente debe persistir localmente, antes de la primera petición:
- `batch_id`;
- payload exacto (incluido el sobre cifrado y su IV cuando E2E está activo);
- epoch al que pertenece;
- orden del lote dentro del commit.

También debe persistir la operación completa:
- `commit_id`;
- epoch y `snapshot_version` esperados;
- snapshot exacto enviado;
- lista ordenada exacta de `{batch_id,payload}`.

Un reintento tras timeout reutiliza exactamente el mismo `commit_id` y la misma petición. No volver a cifrar ni generar IDs. Esto es obligatorio porque:
- el servidor guarda un recibo de commit sobre la petición completa;
- un `batch_id` confirmado no se puede volver a insertar en un commit distinto;
- generar un nuevo IV o cambiar el JSON con el mismo ID produciría `AINE_COMMIT_ID_REUSED` o `AINE_BATCH_ID_REUSED`.

Solo después de recibir confirmación nueva o replay del mismo recibo se puede retirar la operación pendiente del almacenamiento local. Ante conflicto de snapshot, se relee y fusiona; no se muta una operación persistida que ya se pudo haber confirmado. Primero se determina el resultado del commit anterior mediante su ID/recibo y después se crea una nueva operación con IDs nuevos si corresponde.

Si el almacenamiento local no puede guardar de forma durable la operación completa, no se envía al servidor. Se conserva el estado local y se informa del problema.

## 5. Reset y borrado de nube

El borrado de datos cloud migrado a `aine_sync_reset(reset_id)` debe persistir el `reset_id` antes de llamar a la RPC.

- Si hay timeout o pérdida de respuesta, mantener sesión y reintentar el mismo `reset_id`.
- No cerrar sesión ni limpiar metadatos locales hasta recibir confirmación del reset (incluido replay).
- Después de cualquier respuesta, hacer una lectura/capabilities nueva; una respuesta replay puede describir un epoch anterior a un reset posterior.
- No reutilizar un reset ID para otra acción.
- El borrado de cuenta sigue siendo un flujo separado por `aine_delete_account()` y cascadas Auth; no sustituirlo por reset.

Mientras el ledger no esté activado, `deleteCloud()` debe seguir usando el flujo legacy actual. No invocar `ledger.reset()` como fallback oportunista ni por mera detección de que la RPC existe.

## 6. Pruebas que deben preceder al código de integración

### Criptografía
1. Un batch E2E válido se descifra con la misma cuenta, epoch e ID.
2. Cambiar cualquiera de cuenta, epoch, batch ID, propósito o iteraciones hace fallar AES-GCM.
3. Un payload E2E no contiene en claro colección, ID ni timestamp.
4. Un sobre de snapshot no se acepta como batch ni viceversa.
5. Un batch no se descifra si la sesión está bloqueada o la frase es incorrecta; nunca hay fallback en claro.
6. El cifrado genera IV nuevo; el reintento reutiliza el sobre ya persistido, no genera otro.

### Persistencia e idempotencia
1. Recarga/cierre después de persistir y antes de enviar conserva exactamente la petición.
2. Timeout tras commit y antes de respuesta; replay del mismo `commit_id` devuelve el mismo recibo.
3. Timeout tras reset y antes de respuesta; replay del mismo `reset_id` no incrementa epoch otra vez.
4. La operación pendiente no se elimina antes de confirmar el recibo.
5. Un fallo de IndexedDB/localStorage impide enviar la operación.
6. Un conflicto crea una nueva operación solo después de reconciliar el recibo anterior y releer estado.

### Navegadores
Ejecutar los casos anteriores en Chromium y WebKit, incluyendo offline, reload, sesión E2E bloqueada y recuperación con código.

## 7. Decisiones aún abiertas

- Definir el sobre final y el identificador de propósito AAD sin alterar sobres snapshot existentes.
- Elegir el almacenamiento durable concreto de operaciones pendientes y sus límites/recuperación.
- Definir la reducción de tombstones y el tamaño de fragmentación para respetar los límites del RPC.
- Definir la reconciliación de recibos si se pierde o corrompe el almacenamiento local.
- Validar el contexto criptográfico y el almacenamiento en dispositivos reales antes de integrar la UI.

**Regla de activación:** no conectar `sync-ui.js` a ledger commit/reset hasta que este contrato tenga tests criptográficos y de persistencia, la migración real esté validada en Supabase aislado y se haya completado el corte coordinado de clientes legacy.

## 8. Primera implementación criptográfica (2026-12-17)

Se implementaron en `crypto.js` los helpers puros `normalizeLedgerTombstones()`, `encryptLedgerBatch()` y `decryptLedgerBatch()`.

- El helper exige un contexto con cuenta, epoch positivo seguro y UUID de lote.
- El ciphertext usa AES-GCM con AAD de dominio separado: `aine-e2e-ledger-batch-v1:<user_id>:<account_epoch>:<batch_id>:aine-ledger-batch-v1`.
- El sobre declara `purpose: "aine-ledger-batch-v1"` y `aad: 2`; no se confunde con el sobre snapshot (`aad: 1`).
- Se exige misma sal/iteraciones de la sesión E2E; no se vuelve a derivar PBKDF2 por lote.
- El normalizador valida exactamente `c,id,at`, reduce duplicados por colección+ID conservando la marca mayor y ordena de forma determinista.
- El descifrado no tiene fallback a snapshot ni a texto plano.
- Se añadieron cinco pruebas en `tests/crypto-ledger.test.mjs`, todas verdes en la suite Node de la ejecución actual.

La aplicación todavía no genera, persiste ni envía estos lotes. La cola durable, el contrato de reintentos, la validación de nombres de colección contra `MERGE_COLLECTIONS` y la integración UI siguen pendientes. El sobre devuelto debe persistirse sin mutaciones y reutilizarse exactamente en cualquier retry.

## 9. Primera cola durable local (2026-12-17)

Se añadió `ledger-queue.js`, aislado de red y sin conexión a la UI:

- Base IndexedDB propia `aine-ledger-queue-v1`, object store `operations` con clave primaria de ID.
- Tipos de operación `commit` y `reset`; valida UUID, epoch, fecha, estructura mínima del commit y un máximo local de 8 MiB en total, con límites independientes alineados con RPC: 5 MiB para snapshot, 256 KiB por batch y 2 MiB para el total de batches.
- `enqueue()` persiste la operación JSON completa y solo resuelve tras completar la transacción. Si el mismo ID y contenido ya existen devuelve replay; si el ID contiene otro contenido rechaza con `AINE_QUEUE_ID_REUSED`.
- `list()` devuelve operaciones en orden estable; `get()` permite recuperar el cuerpo exacto; `acknowledge()` elimina solo la operación identificada y debe llamarse únicamente tras confirmar el recibo remoto.
- No existe fallback a localStorage ni a memoria: si IndexedDB no está disponible, falla en cerrado y no se debe enviar la petición.
- La operación guarda snapshot, lotes y sobres tal cual; no cifra, modifica ni regenera IDs.
- Se incluyó el módulo en los assets del service worker para que esté disponible offline.
- Se añadió escenario E2E de persistencia tras reload, replay idempotente, colisión de ID, acknowledge y reset.

La cola no se ha conectado al cliente de sincronización. Aún falta validar el escenario E2E en Chromium/WebKit, resolver coordinación entre pestañas y especificar la recuperación ante almacenamiento borrado/corrupto. El caller deberá persistir primero, enviar después y hacer acknowledge solo tras un recibo confirmado.


### Endurecimiento de la cola (2026-12-17)

- Cada operación queda ligada al `userId` UUID de la cuenta que la creó. El índice IndexedDB `by-user` permite recuperar solo las operaciones de la sesión activa; `get`, `list`, `count` y `acknowledge` exigen ese usuario. Una sesión distinta no puede leer ni confirmar la operación de otra cuenta.
- La versión de la base local subió a 2 para añadir el índice por usuario.
- Antes de persistir se rechazan valores que no sean JSON estricto (NaN/Infinity, ciclos, getters/setters, tipos de objeto no planos, propiedades simbólicas/no enumerables) y se exige snapshot objeto y payload de lote objeto/array.
- La suite E2E cubre reintentos concurrentes desde dos instancias, colisión de ID con cuerpos distintos, aislamiento entre cuentas y fallo cerrado si IndexedDB no existe.
- En Safari/WebKit, las operaciones get→add y get→delete se encadenan desde callbacks IndexedDB, evitando depender de que una transacción permanezca activa tras un `await` entre peticiones.

Estos cambios siguen siendo infraestructura local sin red: todavía no hay un despachador que llame al RPC ni integración con `sync-ui.js`.


### Reproductor de cola con recibo verificado (2026-12-17)

Se añadió `ledger-queue-runner.js`, todavía sin conexión al flujo de sincronización:

- Recupera solo operaciones del `userId` activo y vuelve a comprobar la identidad de sesión antes y después de cada llamada remota.
- Ejecuta commits y resets en orden estable, sin regenerar IDs, modificar sobres ni transformar snapshot/batches.
- Solo confirma/elimina una operación tras validar `ok`, ID de recibo y epoch esperado. Para reset valida también el epoch anterior y el nuevo.
- Si hay timeout, respuesta inválida, cambio de cuenta o fallo al confirmar en IndexedDB, se detiene y conserva la operación. El reintento envía el mismo cuerpo; el recibo durable del servidor permite resolver el caso de respuesta perdida.
- Si otra pestaña ya confirmó la misma operación, un acknowledge ausente solo se considera correcto cuando la operación ya no existe para esa cuenta.
- Tests unitarios cubren commit/reset, timeout, reintento exacto con `replayed=true`, recibo incorrecto, cambio de cuenta y fallo de almacenamiento.

La integración real exige todavía desplegar y validar las RPC ledger en Supabase de pruebas, definir el puente con el estado local y el contrato de conflictos. El reproductor no se invoca desde `sync-ui.js`.

- Un conflicto de epoch/versión se propaga sin borrar ni saltar la operación pendiente. El drenado se detiene en ese punto; la resolución (releer, fusionar y crear un commit nuevo con IDs nuevos, conservando el antiguo para diagnóstico/idempotencia) pertenece al coordinador de sincronización, aún no implementado.
