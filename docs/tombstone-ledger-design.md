# Diseño: registro de borrados escalable

Estado: diseño previo a implementación. No modifica el esquema activo ni los datos de Supabase.

## Problema confirmado

El estado completo se guarda en `public.aine_data.data` como una única fila JSONB. El estado incluye `tombstones` (`{c,id,at}`) y el cliente mide el JSON completo antes de subirlo. La fila tiene un CHECK de 5 MiB y el normalizador limita cada colección a 200.000 elementos.

Los tombstones no se purgan por antigüedad para evitar que un dispositivo que lleva tiempo desconectado vuelva a introducir filas borradas. Esa decisión es correcta para la integridad, pero hace que el historial de borrados crezca dentro de la fila principal hasta bloquear una sincronización legítima.

## Invariantes obligatorias

1. Un borrado confirmado nunca puede perderse silenciosamente.
2. Una edición antigua no puede resucitar una fila cuyo borrado sea conocido por la nube.
3. Los tombstones se fusionan por identidad `(colección,id)`; prevalece la marca de borrado más reciente.
4. Si el cifrado E2E está activo, ni el contenido ni los identificadores de los borrados se guardan en claro en la nueva estructura.
5. Una escritura parcial, un timeout o un conflicto concurrente no pueden hacer que el cliente crea que el registro de borrados se ha sincronizado.
6. Los datos locales y la copia previa se conservan ante cualquier error o migración incompleta.

## Por qué no se debe aplicar un TTL

No hay un registro de dispositivos sincronizados ni una confirmación de que todos hayan recibido los borrados. Por tanto, borrar tombstones por edad (por ejemplo, 90 días) no es seguro: un dispositivo desconectado más tiempo podría regresar con una copia que contiene los registros eliminados.

La compactación solo será segura cuando exista un protocolo de dispositivos con confirmaciones de versión. Todo dispositivo que supere la ventana de retención deberá quedar marcado como obsoleto y no podrá fusionar su estado antiguo automáticamente: tendrá que descargar la copia vigente o pasar por una recuperación explícita.

## Arquitectura objetivo

### 1. Registro independiente y fragmentado

Separar los tombstones de `aine_data.data` en un registro por usuario dividido en fragmentos pequeños e inmutables. Cada fragmento contiene una porción acotada del registro de borrados. Los fragmentos se deduplican al leer y fusionar; la repetición de un fragmento por reintentos es inocua.

No usar una única fila JSONB ilimitada para el registro: volvería a crear el mismo límite de tamaño.

### 2. Privacidad y cifrado

- Sin E2E: el nuevo registro puede usar el mismo nivel de protección que el estado actual en la nube (TLS, autenticación y RLS).
- Con E2E: cada fragmento debe cifrarse en el cliente con la sesión E2E existente. No basta con ocultar el contenido en una tabla distinta.
- Los identificadores de fragmento deben ser opacos y no revelar colección, ID de fila ni fecha de borrado.

### 3. Consistencia transaccional

No implementar una secuencia ingenua de varias llamadas REST (`subir tombstones` y después `subir estado`) sin coordinación: un fallo entre ambas puede dejar una instantánea incoherente.

La operación de escritura debe ejecutarse en una transacción de servidor (RPC) que:
- compruebe la identidad autenticada;
- inserte de forma idempotente los fragmentos;
- aplique la escritura condicional de la instantánea principal;
- devuelva una versión/confirmación inequívoca.

La lectura debe devolver una instantánea coherente: estado principal y todos los fragmentos hasta la versión declarada. Si no puede garantizarse esa coherencia, se reintenta; nunca se interpreta una lectura parcial como ausencia de borrados.

### 4. Seguridad Supabase

La migración SQL deberá ser idempotente. RLS debe limitar SELECT e INSERT al propietario (`auth.uid() = user_id`). No conceder acceso anónimo ni permitir que un cliente enumere fragmentos de otra cuenta. Las funciones RPC, si se usan, deben validar `auth.uid()`, fijar un `search_path` seguro y conceder EXECUTE solo a `authenticated`.

### 5. Compatibilidad y migración

- Lectura dual temporal: reconocer el formato antiguo (tombstones dentro de `data`) y el nuevo registro fragmentado.
- Migrar primero copiando y verificando los tombstones existentes; nunca borrarlos de la fila antigua antes de confirmar la nueva copia.
- Si la migración se interrumpe, repetirla debe ser seguro.
- Mantener compatibilidad con dispositivos que todavía usan el formato antiguo; no activar el nuevo formato hasta que el despliegue y la migración estén coordinados.
- Conservar el formato antiguo en exportaciones y copias de seguridad para que una restauración no pierda semántica.

## Compactación: segunda etapa, no requisito de la primera

La primera versión del registro fragmentado no purga borrados. La compactación requiere:
- identidad estable por dispositivo;
- versión monotónica del registro de borrados;
- confirmación de cada dispositivo activo;
- revocación explícita o caducidad controlada de dispositivos inactivos;
- bloqueo de fusiones de dispositivos obsoletos y recuperación desde la nube.

Sin esos mecanismos, la retención indefinida es la única política segura frente a dispositivos desconectados durante un tiempo arbitrario.

## Pruebas de aceptación obligatorias

1. Dispositivo A borra una fila; B permanece desconectado y vuelve mucho después: la fila no reaparece.
2. Dos dispositivos borran/editan la misma fila concurrentemente: el borrado prevalece según la marca y la fusión es determinista.
3. Reintento del mismo fragmento: no duplica el efecto.
4. Fallo entre fragmentos y actualización del estado principal: la transacción revierte todo.
5. Lectura concurrente con escritura: nunca devuelve una instantánea que omita borrados ya incluidos en su versión.
6. Cuenta A no puede leer, insertar ni modificar fragmentos de cuenta B.
7. E2E activado: inspeccionar respuestas REST y confirmar que IDs y marcas de borrado no aparecen en claro.
8. E2E bloqueado o frase incorrecta: no se sube ni descarga en claro.
9. Migración antigua interrumpida y repetida: no pierde ni duplica semánticamente borrados.
10. Límite de tamaño: una colección de borrados grande deja de bloquear la fila principal, sin eliminar historial.
11. Copias de seguridad/exportación/restauración conservan los tombstones.
12. WebKit y Chromium prueban los flujos de migración, conflicto y recuperación.

## Criterio para empezar a implementar

No empezar hasta definir el contrato RPC y la versión de protocolo, porque el cliente actual sincroniza una sola fila mediante PATCH condicional y no tiene identidad ni confirmaciones por dispositivo. La migración requiere actualizar el SQL de Supabase del proyecto y desplegar clientes compatibles de forma coordinada.

## Alcance de este cambio

Este documento es solo una especificación. No cambia `main`, el esquema remoto, las cuentas ni los datos existentes. La implementación requerirá commits separados para SQL/RPC, cliente, migración, E2E y documentación.
