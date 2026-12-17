# Protocolo de compatibilidad legacy v2: serialización por cuenta antes de tocar aine_data

Estado: diseño para falsación en el harness PostgreSQL. No es una migración ni autoriza cambios en Supabase.

Este documento refina y sustituye como candidato principal el trigger de compatibilidad descrito en `ledger-legacy-write-compatibility-design.md`. El primer diseño detectó un deadlock posible: la escritura REST toma primero el lock de fila de `aine_data` y luego el trigger necesita el head, mientras que el RPC toma el head y después la fila de `aine_data`.

## Hipótesis v2

Introducir un lock transaccional por cuenta que ambas rutas adquieran **antes de cualquier lock de fila**:

- Las escrituras REST legacy lo adquieren desde un trigger `BEFORE STATEMENT` sobre `aine_data`. El trigger se ejecuta antes de que PostgreSQL procese y bloquee las filas afectadas.
- Todas las RPC mutadoras del ledger (`commit`, `reset` y cualquier futura operación que toque snapshot/head) adquieren exactamente el mismo lock como primera operación de sincronización, antes de `SELECT ... FOR UPDATE` sobre `aine_sync_heads`.
- Una vez adquirido, se conserva hasta el final de la transacción mediante un advisory transaction lock.

La clave se deriva de `auth.uid()` mediante una función hash estable y un namespace constante. Una colisión de hash solo serializaría dos cuentas no relacionadas; no debe permitir acceso cruzado porque la identidad y los filtros SQL siguen usando `auth.uid()`. Debe documentarse y probarse el tratamiento de llamadas sin identidad.

## Orden global de locks

Para toda escritura de una cuenta:

1. advisory transaction lock de esa cuenta;
2. fila de `aine_sync_heads` (si existe);
3. fila(s) de `aine_data`;
4. filas de batches/receipts que correspondan.

La ruta legacy adquiere el paso 1 en BEFORE STATEMENT; PostgreSQL obtiene después sus locks de tabla/fila; el trigger AFTER ROW actualiza el head en el paso 2. La ruta ledger adquiere el paso 1, bloquea head y después modifica `aine_data`. Como ambas rutas se excluyen mutuamente en el paso 1, no pueden formar el ciclo head↔aine_data. Cualquier nueva RPC o trigger debe respetar el orden.

Las lecturas no adquieren el advisory lock: la RPC de lectura conserva su `FOR SHARE` del head y obtiene el snapshot dentro de la misma sentencia/transacción. Deben probarse lecturas que se solapan con escrituras y paginación con cursor fijo.

## Trigger legacy y versión del snapshot

El trigger AFTER ROW de `aine_data` actualiza el head de la cuenta afectada en la misma transacción:

- INSERT/UPDATE: `snapshot_exists = true`.
- DELETE: `snapshot_exists = false`.
- Cada mutación efectiva incrementa `snapshot_version` exactamente una vez.
- Ausencia de head, overflow o error al actualizarlo aborta la mutación completa (fail closed).
- El trigger no debe permitir que el usuario autenticado modifique el head directamente.

Para no incrementar dos veces cuando el ledger escribe `aine_data`, hay dos variantes que deben compararse en el harness:

A. El trigger siempre incrementa `snapshot_version`; el RPC ledger deja de incrementarlo manualmente y calcula el resultado como versión previa + 1. Para reset, el DELETE dispara el incremento y el RPC solo actualiza epoch/ledger counters sin volver a tocar snapshot_version.

B. Una marca de operación interna, imposible de establecer por PostgREST desde el rol authenticated, permite al trigger distinguir la mutación del ledger; el RPC incrementa el head explícitamente. Esta variante solo se acepta si el test HTTP demuestra que el cliente no puede falsificar la marca. Preferir A por tener menos superficie de seguridad.

El trigger de timestamp existente debe seguir fijando `updated_at` en la fila legacy. Las escrituras REST continúan usando PATCH condicionado al valor exacto leído. Una escritura que compite con otra escritura legacy conserva la protección actual; una escritura que compite con el ledger queda serializada por el advisory lock y, tras esperar, el filtro `updated_at` se evalúa contra la fila ya confirmada por el ledger.

## Riesgos y límites

- El lock por cuenta serializa las mutaciones de esa cuenta, que ya se serializan en el head. No debe bloquear cuentas distintas salvo una colisión hash extremadamente improbable.
- Un trigger BEFORE STATEMENT puede ejecutarse aunque la sentencia no afecte filas; esto solo añade una sección crítica breve.
- El trigger depende de que PostgREST exponga `auth.uid()` durante BEFORE STATEMENT. Hay que demostrarlo con JWT en PostgREST local y luego en un proyecto Supabase desechable.
- El trigger también debe manejar correctamente INSERT, UPDATE, DELETE y sentencias que afecten cero filas. Las operaciones administrativas sin JWT no deben convertirse accidentalmente en escrituras de usuario.
- Advisory locks son cooperativos: cualquier RPC mutadora nueva que no los tome rompería la garantía. Debe haber una prueba de contrato y una revisión de todas las funciones SECURITY DEFINER.
- No se puede asumir que un trigger BEFORE STATEMENT protege una ruta que deshabilite triggers, use replicación o privilegios de propietario. Esas rutas quedan fuera del rol de cliente y deben restringirse operacionalmente.
- Los deadlocks ajenos al protocolo y fallos transitorios siguen requiriendo manejo/reintento acotado en clientes. No se debe presentar la exclusión mutua como sustituto de control de errores.

## Pruebas obligatorias

1. Legacy UPDATE empieza primero y pausa después del BEFORE STATEMENT lock; commit ledger concurrente debe esperar y luego recibir conflicto CAS si partía de versión vieja.
2. Commit ledger empieza primero y pausa tras adquirir advisory lock; legacy UPDATE debe esperar antes de bloquear la fila y después completar con la nueva marca `updated_at`.
3. Repetir ambos órdenes para DELETE y para INSERT cuando no existe snapshot.
4. Dos cuentas diferentes mutan simultáneamente y no se bloquean entre sí.
5. Dos sentencias legacy concurrentes de la misma cuenta se serializan.
6. El trigger incrementa snapshot_version una vez por cada mutación efectiva, también para escrituras directas por PostgREST.
7. Commit y reset ledger no duplican el incremento; probar existencia y ausencia de snapshot.
8. Una cuenta sin head, overflow, error de trigger o rollback deja snapshot y head sin cambios parciales.
9. Verificar que auth.uid() en el trigger es el usuario del JWT y que un usuario no puede bloquear/modificar la cuenta ajena.
10. Una petición PostgREST sin JWT no puede falsificar identidad ni acceder a la ruta de escritura.
11. Repetir los tests con el mismo aislamiento/transacciones que usa el harness y revisar `pg_locks` para demostrar el orden.
12. Añadir un test de contrato que falle si una RPC mutadora no adquiere el lock de cuenta antes de bloquear el head.

## Secuencia de despliegue (no ejecutar aún)

1. Implementar trigger y lock solo en fixtures desechables.
2. Modificar fixtures de commit/reset para tomar el advisory lock como primera operación y usar variante A del contador.
3. Completar la matriz de concurrencia y PostgREST; no aceptar errores intermitentes sin clasificar.
4. Ejecutar el backfill con locks de tabla y crear heads para cuentas existentes sin modificar el JSONB legacy.
5. Validar en un proyecto Supabase desechable la propiedad de funciones, permisos, RLS, identidad y trigger.
6. Desplegar compatibilidad sin activar ledger; observar métricas de conflictos y bloqueos.
7. Solo después desplegar el cliente ledger en modo sombra y posteriormente activar gradualmente.
8. No revocar escritura REST hasta retirar de forma verificable los clientes antiguos.

## Gate

No aplicar SQL en producción, no activar el ledger y no conectar la UI hasta que la hipótesis v2 pase todos los tests anteriores. Si el BEFORE STATEMENT trigger no adquiere el lock antes de los locks de fila en el entorno real, descartar este diseño y no improvisar un fallback en producción.
