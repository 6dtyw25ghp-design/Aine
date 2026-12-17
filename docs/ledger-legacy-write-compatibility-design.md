# Diseño de compatibilidad: escrituras REST legacy durante el rollout del ledger

Estado: propuesta técnica para el harness. No es una migración y no autoriza cambios en Supabase.

## Problema que debe cerrarse

Los clientes publicados escriben directamente en `public.aine_data` mediante PostgREST. El ledger compara `aine_sync_heads.snapshot_version`, pero hoy una escritura REST antigua solo activa `aine_data_touch_updated_at`: cambia el snapshot sin avanzar la versión del head. Un commit ledger que haya leído la versión anterior puede aceptar un snapshot calculado sobre datos obsoletos y sobrescribir la escritura legacy.

No basta con documentar que los clientes antiguos deben actualizarse: los clientes instalados pueden permanecer activos durante semanas o meses.

## Estrategia candidata: trigger de compatibilidad en la tabla legacy

Mantener `aine_data` como frontera REST durante la transición e instalar un trigger adicional que convierta toda mutación directa legacy en un cambio de versión del head.

Invariantes:

1. Cada cuenta que pueda tener fila legacy debe tener un `aine_sync_heads` antes de abrir la puerta de escritura.
2. Una escritura REST legacy de INSERT, UPDATE o DELETE debe bloquear el head de esa cuenta y avanzar `snapshot_version` en la misma transacción que cambia `aine_data`.
3. Un commit/reset del ledger ya bloquea el head primero. Antes de mutar `aine_data`, debe marcar la transacción como escritura interna del ledger para que el trigger no incremente dos veces la versión.
4. Si el trigger no encuentra head, no puede validar la versión o no puede actualizarla, la mutación legacy debe fallar completa. Nunca permitir que el cambio de `aine_data` se confirme sin invalidar la versión.
5. El trigger mantiene el comportamiento de `updated_at`; no debe sustituir ni debilitar el control de concurrencia REST existente.

### Orden de bloqueos

- Legacy REST: el UPDATE/DELETE de `aine_data` adquiere su lock de fila y el trigger bloquea el head; actualiza `snapshot_version = snapshot_version + 1` y refleja `snapshot_exists`.
- Ledger: RPC bloquea primero el head (`FOR UPDATE`), valida epoch/version y, si todo coincide, marca la transacción como escritura interna y modifica `aine_data`. El trigger reconoce esa marca y no vuelve a avanzar el head. La RPC incrementa el head una sola vez al final.
- Si legacy gana el lock del head primero, el ledger espera y luego observa snapshot_version distinto: conflicto CAS.
- Si ledger gana primero, legacy espera; después aplica su PATCH únicamente si su filtro `updated_at` sigue coincidiendo. Los clientes existentes ya usan PATCH condicional, por lo que un cliente que leyó antes del commit no puede sobrescribirlo silenciosamente.
- **Riesgo de deadlock:** el UPDATE/DELETE legacy puede adquirir primero el lock de la fila `aine_data` y después pedir el head desde el trigger, mientras el ledger adquiere el head y después pide la fila `aine_data`. PostgreSQL detectará el ciclo y abortará una de las transacciones; al ser atómicas, no habrá escritura parcial, pero sí un error transitorio visible. El harness debe reproducir ambos órdenes y verificar qué lado aborta. Antes del rollout hay que definir reintento acotado para errores `40P01`/conflictos de serialización; si el cliente legacy no puede recuperarse de forma segura, esta estrategia no es aceptable tal cual.

La combinación de trigger + PATCH condicional es esencial. El trigger por sí solo no evita que un cliente antiguo que haga escrituras incondicionales reemplace un snapshot nuevo.

## Marca de escritura interna

La implementación candidata usa una marca de configuración local a la transacción, establecida solo dentro de las RPC SECURITY DEFINER del ledger antes de escribir en `aine_data`. El trigger la consulta para distinguir la mutación interna y evitar doble incremento.

Esto requiere una prueba específica de frontera PostgREST: el rol `authenticated` no debe poder activar esa marca mediante una petición HTTP ordinaria ni invocar una vía SQL arbitraria. Si no se puede demostrar, no se debe usar esta marca; habrá que separar las mutaciones internas en una función/tabla de staging o rediseñar el ownership de la escritura.

La función del trigger debe ser pequeña, con `search_path` fijo y nombres de objetos cualificados. Debe fallar de forma cerrada ante overflow de `snapshot_version` o ausencia de head.

## Backfill y despliegue gradual

1. Crear las tablas/RPC del ledger y el trigger de compatibilidad en el harness, sin activar el ledger en clientes.
2. En una transacción de migración, bloquear `aine_data` y `auth.users` con un modo que impida escrituras/inserciones concurrentes durante el backfill.
3. Crear heads para todas las cuentas existentes, preservando el JSONB legacy como snapshot opaco: `snapshot_exists = true`, versión inicial documentada y epoch inicial.
4. Instalar el trigger de provisioning para nuevas cuentas y el trigger de compatibilidad en `aine_data` antes de liberar los locks.
5. Mantener el cliente legacy como escritor autorizado. Su PATCH debe seguir usando `updated_at` exacto y el trigger debe invalidar el CAS del ledger.
6. Solo después de validar el comportamiento en el proyecto Supabase real, desplegar cliente con ledger en modo sombra (lecturas/comparaciones sin escritura).
7. Activar commits ledger de forma gradual con telemetría y rollback definido. No revocar permisos REST hasta demostrar que no quedan clientes legacy.
8. En la fase final, retirar la escritura REST directa solo después de una política de versión mínima/actualización obligatoria y de verificar sesiones/dispositivos activos.

El backfill no debe reescribir ni normalizar `data`: puede contener snapshots cifrados o formatos antiguos que deben permanecer opacos.

## Pruebas obligatorias antes de implementar

- UPDATE legacy concurrente con commit ledger, en ambos órdenes de adquisición del head.
- DELETE legacy concurrente con commit y con reset.
- INSERT legacy para una cuenta sin fila, incluyendo colisión con creación de snapshot ledger.
- Cliente legacy que lee antes del commit y hace PATCH con `updated_at` antiguo: debe afectar cero filas.
- Cliente legacy que lee después del commit: debe poder actualizar y avanzar exactamente una versión.
- El trigger debe actualizar `snapshot_exists` correctamente en INSERT/UPDATE/DELETE.
- Una cuenta sin head debe fallar cerrada; no debe quedar una fila modificada.
- Overflow de versión, errores del trigger y rollback: ni snapshot ni head deben quedar parcialmente actualizados.
- Dos commits ledger y una escritura legacy simultáneos: serialización sin doble incremento ni pérdida.
- Probar que el usuario `authenticated` no puede suprimir el trigger ni activar la marca interna por PostgREST.
- Repetir pruebas con JWT realista y PostgREST local; después validar roles, propietarios, extensiones y RLS en un proyecto Supabase desechable gestionado.

## Alternativas y límites

- **Revocar INSERT/UPDATE/DELETE REST ahora:** no compatible con instalaciones antiguas; causaría fallos de sync.
- **Esperar a que todos actualicen:** no demostrable con los clientes instalados y no evita clientes desconectados.
- **Solo añadir snapshot_version a aine_data:** una columna que el cliente antiguo no incrementa no aporta protección.
- **Trigger que incrementa head sin controlar la escritura interna:** el commit ledger podría incrementar dos veces y devolver una versión distinta a la esperada.
- **Cambiar solo updated_at:** protege el PATCH legacy condicional, pero no invalida el CAS del ledger y no cubre todas las rutas de mutación.

## Gate

No implementar en producción, no aplicar SQL en el proyecto real y no conectar el ledger a la UI hasta que los casos anteriores pasen en el harness y se valide la seguridad de la marca interna. Este documento solo fija la hipótesis a falsar y el plan de pruebas.
