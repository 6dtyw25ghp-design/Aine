# Fase E: preparación de integración ledger (sin activar)

Estado: observación conectada tras Fase C real (19/19 en Aine pruebas,
producción confirmada como el otro proyecto). `ledger-observe.js`
conecta rollout/store/observer/capabilities desde `sync-ui.js` en cada
sync, sin imponer la decisión ni escribir por ledger; `app.js`/
`view-ajustes.js` muestran el diagnóstico. Rollback: flag
`aine-ledger-observe-v1` = `off` desactiva la observación entera.
Gates de activación incompletos a propósito (cutover legacy y, por
cuenta real, backup verificable y rollback ensayado con snapshot
compatible): ninguna cuenta se observa escribible. El ciclo Auth/E2E
en UI y el backup/rollback de la interfaz ya tienen E2E de navegador
(frase errónea sigue bloqueada y no cuenta como desbloqueo, la
correcta desbloquea, logout conserva lo local; exportar copia,
importarla revirtiendo una mutación y restaurar la copia automática
previa), pero eso valida la interfaz, no el backup de una cuenta
concreta ni el rollback ledger: los gates siguen en `false`. Nada de esto autoriza migraciones, grants, merge ni
activación.

## Separación por cuenta

La unidad de rollout es `(projectRef, userId)`, nunca un flag global del
dispositivo. Sin configuración exacta para esa cuenta, el modo es
`legacy`. Una cuenta piloto no arrastra a otra cuenta ni a otro proyecto.
La sesión activa debe coincidir con la cuenta evaluada; si no, no se
escribe por ningún camino.

Fases permitidas:

1. `legacy`: único modo actual; escritura legacy.
2. `pilot`: una cuenta explícita, solo con todos los gates.
3. `ledger`: cuenta migrada; escritura solo por RPC ledger.
4. `rollback-hold`: escrituras remotas detenidas mientras se verifica
   recuperación; no es un alias de legacy.

No hay salto `legacy -> ledger`. Si una cuenta `pilot`/`ledger` pierde
un gate, queda bloqueada: **nunca** cae silenciosamente a escritura
legacy, porque podría omitir tombstones/batches ya publicados.

## Gates obligatorios

`evaluateLedgerRollout` exige todos a la vez:

- Supabase desechable validado con GoTrue/RLS reales (Fase C).
- Coordinador de reconciliación validado.
- Ciclo Auth/E2E validado en aislamiento y después en UI.
- Clientes legacy soportados actualizados o bloqueados (cutover).
- Backup verificable de la cuenta.
- Rollback ensayado con snapshot compatible.

Un gate ausente o no booleano cuenta como no cumplido. Sin sesión exacta
de esa cuenta ningún camino remoto escribe: `legacy` puede describir el
modo, pero `canWriteLegacy` es falso, y `pilot`/`ledger` quedan bloqueados.

## Persistencia por cuenta preparada

`ledger-rollout-store.js` guarda una clave por `(projectRef,userId)` con
registro v1, revisión CAS y checksum accidental. Las mutaciones exigen
`expectedRevision` y Web Lock por cuenta; sin lock no se muta. Registro
corrupto, versión desconocida, cuenta distinta, campos extra o storage
inaccesible bloquean y no se sobrescriben: nunca se interpretan como
`legacy`. No existe API de borrado, porque borrar una fase ledger
reactivaría legacy en silencio. La misma fase es idempotente y no
reescribe. Esto todavía no se conecta a UI ni observa cuentas reales. El
contador de pendientes que alimente esta decisión debe salir de
`ledger-queue.count()`: una fila propia corrupta o con estado desconocido
produce `AINE_QUEUE_CORRUPT`, nunca un cero que habilite legacy/rollback.

## Ciclo Auth/E2E preparado

El reducer aislado modela `signed-out`, `signing-in`, `signed-in`,
`refreshing` y `signing-out` con generación monotónica. Logout, expiración,
fallo de login/refresh o nuevo login invalidan completaciones tardías y
bloquean E2E. Solo `signed-in` con el mismo `userId` permite sincronizar.
`ledger-sync-observer.js` ya envuelve ese reducer con un flag apagado por
defecto: apagado no lee sesión ni configuración; encendido solo en tests
calcula la decisión con `enforced: false` y `action: observe-only`, sin
escribir en red, almacenamiento ni cola. Tokens de generación descartan
login/refresh/E2E tardíos y observaciones cuya cuenta cambió durante la
lectura. Configuración ilegible, estado E2E desconocido o contador de
pendientes inválido producen observación bloqueada, nunca `legacy`.

Los huecos auditados en el `sync-ui.js` actual ya tienen cierre preparado
en `ledger-auth-lifecycle.js`, todavía desconectado: token de generación
por hoja Auth (abrir otra invalida completaciones tardías), limpieza del
secreto E2E al cambiar de cuenta o adoptar recuperación, eventos de sesión
de otra pestaña que distinguen refresh de la misma cuenta de cambio de
identidad/logout/sesión ilegible, y fallo al borrar nube/cuenta que con
sesión viva pinta `locked`/`pending`/`error`, nunca `local`. La conexión
futura debe alimentar esos eventos desde `sync-ui.js`/`app.js`, ejecutar
la limpieza sobre la frase/sesión E2E reales, drenar o bloquear
operaciones de la cuenta anterior antes de cambiar de sesión y probar el
ciclo completo en Chromium/WebKit. Hasta entonces es preparación probada
en aislamiento, no comportamiento activado.

## Negociación de capacidades preparada

`ledger-capabilities.js` envuelve `aine_sync_capabilities()` sin
conectarla a UI: `ready` exige protocolo 1 exacto, provisioning y epoch
coherente (y el esperado cuando se pide). Protocolo distinto, cuenta sin
provisioning y epoch cambiado son estados explícitos que bloquean;
respuesta incoherente o cambio de sesión durante la llamada lanzan.
Nunca se autodetecta compatibilidad desde errores de PATCH/404 ni se
interpreta «sin provisioning» como permiso para seguir en legacy una vez
la cuenta esté en `pilot`/`ledger`. El observador compone ambas piezas:
solo consulta capabilities cuando la decisión de rollout sería
pilot/ledger escribible, y cualquier ausencia, error, respuesta no
`ready` o cambio de sesión durante la consulta bloquea o descarta la
observación; en `legacy` no se hace la llamada. Como la consulta es
asíncrona, al volver se revalidan config, gates, estado E2E y contador de
pendientes: si algo cambió (p. ej. otra pestaña pasa a `rollback-hold` o
bloquea E2E), la observación se descarta como obsoleta y hay que observar
de nuevo, nunca se devuelve la decisión escribible anterior. Una config
ajena a la cuenta o malformada devuelta por el adaptador también bloquea
con `invalid-config`; solo la ausencia explícita (`null`) significa legacy.

## Integración gradual futura

1. ~~Cerrar Fase C real y registrar evidencia en el PR.~~ Hecho.
2. ~~Conectar lectura de configuración por cuenta en modo observación:
   calcular decisión, mostrar diagnóstico, seguir escribiendo legacy.~~
   Hecho (`ledger-observe.js`, flag de rollback).
3. Piloto con una cuenta desechable y backup; verificar replay,
   conflicto, reset, E2E, offline y cierre de pestaña. Parcial: replay,
   conflicto y reset ya probados en Supabase real (Fase C 19/19); la
   observación en UI tiene E2E de navegador (diagnóstico legacy sin RPC
   ledger, rollback por flag y cierre/reapertura de pestaña, con el
   diagnóstico repintado al terminar la observación). El piloto
   autenticado completo ya tiene harness ejecutable
   (`tests/supabase-disposable/pilot.mjs`, con tests contra servidor
   falso: backup con hash verificado antes del reset, ventana offline
   con el commit en cola pendiente, reconexión, replay, conflicto
   legacy con rebase y copia de conflicto verificada, descifrado de
   batches, aislamiento entre usuarios y fence de epoch). Ejecutado
   contra Aine pruebas el 2026-12-18: preflight READY tras desactivar
   Adri temporalmente Confirm email solo en Aine pruebas, piloto con
   `AINE_PILOT_CREATE_USERS=1` (contraseñas generadas solo en el
   proceso) y **19/19 checks en verde**: usuarios autoconfirmados,
   backup verificado antes del reset, snapshot legacy E2E, commit
   encolado, ventana offline pendiente, reconexión, replay del
   coordinador y de la RPC, conflicto legacy con rebase y copia
   verificada, estado fusionado, descifrado de snapshot y batches,
   aislamiento entre usuarios, segundo reset, fence de epoch y
   snapshot vacío post-reset. Adri reactivó Confirm email en Aine
   pruebas y el preflight de solo lectura volvió a `NOT READY`
   (`mailer_autoconfirm=false`), ventana cerrada. Los gates de
   activación siguen incompletos (cutover legacy y backup/rollback
   por cuenta real sin validar para activación); sin UI escribible,
   sin merge y sin tocar producción.
4. Piloto con una cuenta real solo tras autorización explícita separada.
5. Ampliar por cuentas, nunca por porcentaje anónimo de dispositivos:
   cada cuenta cambia de fase de forma durable y auditable.
6. Retirar compatibilidad solo tras cutover completo.

## Cutover legacy

Antes de revocar escritura directa legacy hay que inventariar clientes,
confirmar actualización/bloqueo de pestañas antiguas, probar denegación
REST directa y funcionamiento RPC, y guardar backup. El epoch no frena a
un cliente legacy con permiso directo: la fence completa es retirar ese
permiso en el momento del cutover autorizado. Hasta entonces, coexistencia
es un riesgo caracterizado, no una garantía de no resurrección.

## Rollback

Ante fallo en `pilot`/`ledger`: pasar a `rollback-hold`, detener nuevas
escrituras remotas y conservar cola/backups. Volver a `legacy` exige cero
operaciones ledger pendientes y snapshot compatible reconstruido y
verificado localmente (incluidos tombstones). Restaurar grants legacy es
una operación externa posterior y separada; el código de rollout no la
infiere ni la ejecuta. Si no se puede verificar el snapshot, se corrige
hacia delante con escrituras bloqueadas antes que sacrificar datos.

## Ensayo por cuenta preparado (en seco)

`ledger-rehearsal.js` evalúa, sin conectar a UI/sync y sin escribir
nada, la evidencia de una cuenta concreta antes de pedir autorización:
backup de esa cuenta con SHA-256 y verificación por relectura, snapshot
compatible reconstruido con tombstones cuyo recuento cuadra con los
batches y cuyo hash coincide con el del backup, cero operaciones
ledger pendientes (contador ilegible = no ensayado), rollback con
`rollback-hold`, escrituras paradas y restauración desde backup —más
la simulación pilot -> rollback-hold -> legacy sobre una copia de
configuración, donde el hold bloquea ambos caminos— y checklist de
cutover (clientes inventariados, pestañas viejas actualizadas o
bloqueadas, cliente obsoleto que bloquea sin fallback REST, denegación
REST directa y camino RPC probados en desechable). Sin `dryRun: true`
se niega. Un ensayo completo devuelve
`ready-for-authorization-request`: no abre ningún gate
(`backupVerified`/`rollbackVerified`/`legacyClientsCutOver` siguen en
`false` en observación) y no acepta autorizaciones por flags; piloto,
migración y grants siguen necesitando autorización explícita separada.

El piloto desechable ya emite esa evidencia derivada, no flags a mano:
tras el conflicto/rebase escribe un backup final verificado por
relectura, lo descifra de vuelta (restauración), reconstruye el
snapshot con tombstones cuadrados contra los batches descodificados,
cuenta cero pendientes, simula `rollback-hold` parando ambos caminos,
comprueba que un cliente obsoleto en `pilot` sin gates queda bloqueado
sin fallback legacy y que el REST directo (heads autenticado y
`aine_data` anónimo) está denegado; con eso evalúa
`evaluateAccountRehearsal` y guarda `*.evidence.json` junto al backup
(sin contraseñas). Probado contra servidor falso con forma Supabase
(ensayo `ready-for-authorization-request`, gates en `false`).
Además, `pilot.mjs --cutover-probe` es una sonda de solo lectura
(REST directo anónimo y RPC de capabilities denegados, sin escribir ni
crear usuarios): ejecutada contra Aine pruebas el 2026-12-18 en verde,
con el preflight en `NOT READY` (Confirm email reactivado, ventana
cerrada). La pasada de evidencia real completa se ejecutó después,
también el 2026-12-18: Adri reabrió temporalmente la ventana en
Aine pruebas, el preflight imprimió `READY` y el piloto con
`AINE_PILOT_CREATE_USERS=1` pasó 20/20, incluida la evidencia por
cuenta `ready-for-authorization-request` con `missing: []`, cero
pendientes y gates en `false`. Adri debe reactivar **Confirm
email** en Aine pruebas enseguida y el preflight debe volver a
`NOT READY`. Ningún gate se abre con esto.

## Inventario legacy y petición de autorización preparados

`ledger-legacy-inventory.js` clasifica, puro y aislado, el inventario
declarado de clientes de una cuenta: exige declaración de completitud
con fuente, IDs únicos de esa cuenta, constancia reciente (≤30 días)
de clientes actualizados/bloqueados, y que todo cliente actualizado
observe el ledger y bloquee sin fallback REST; un cliente
`active-legacy` o desconocido bloquea. No abre
`legacyClientsCutOver`. Con ensayo e inventario completos de la misma
cuenta, `buildAuthorizationRequest` prepara la petición exacta
(scopes `pilot`/`migration`/`grants`, proyecto destino exacto,
caducidad ≤7 días y texto de confirmación explícita), pero devuelve
siempre `authorizationGranted: false` y `executionAllowed: false`:
preparar no es autorizar, y nada se ejecuta desde ahí. La evidencia
caduca: el backup del ensayo debe tener ≤7 días (sin `now` válido no
cuenta), ensayo e inventario llevan `evaluatedAt` y la petición los
exige frescos (≤7 días, sin faltas ni bloqueos arrastrados aunque el
`status` diga listo), y la caducidad pedida no puede sobrevivir a la
evidencia más antigua. Y sin al menos un cliente actualizado no hay
piloto que autorizar: un inventario solo de bloqueados/retirados es
incompleto, y la petición tampoco acepta un inventario presentado
como listo con cero actualizados. Tampoco acepta evidencia forjada que
ya diga haber impuesto/escrito, traiga algún gate abierto, declare que
ya no falta autorización o presente recuentos de inventario imposibles
(total distinto de actualizados + bloqueados + retirados): la única
evidencia válida es la del ensayo/inventario en seco, con gates en
`false`.

## Bloqueos restantes

- Para una cuenta real, su inventario de clientes y evidencia
  propios (declarados con la forma anterior).
- Cutover de clientes legacy y autorización explícita de
  piloto/migración/grants.
