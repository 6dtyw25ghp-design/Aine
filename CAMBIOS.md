<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v210

## Fase 3 bloque C: C2/C3/C5 preparados sin activar

- Hecho: vigencia del bloque C revisada tras v208/v209 y preparación completada sin cambiar el comportamiento (solo sube la versión, como en v204). C1 sigue activado desde v205 y no se rehace; C4 sigue abierto por decisión de Adri. Diseño reescrito en `docs/bloque-c-diseno.md` con activación, verificación, rollback y recomendación en llano por punto: C3 primero (probado antes en Aine pruebas), C5 cuando Adri haga los pasos manuales en GitHub, C2 solo como guarda en `mergeStates` y sin prisa. Cada punto necesita su OK explícito aparte.
- Hecho C2: el informe de duplicados (`experimental/bloque-c-propuestas.js`) distingue copias que difieren de verdad (`distintos`, contando `updatedAt`) de idénticas, informa las filas sin clave que también colapsan en el `Map` de `mergeStates` (`sinClave`, antes se saltaban) y dice cuál sobreviviría hoy (`sobrevive`: la última del array, aunque su marca sea más vieja, verificado con reproducción). Documentado por qué el riesgo actual es bajo: `sync-ui.js` fusiona sobre `normalizeState(cloud.data)` y la normalización ya resuelve duplicados; activar revisando la nube en crudo no se recomienda sin un caso real. Expectativas de v204 ajustadas al informe enriquecido.
- Hecho C3: migración propuesta con preflight y verificación de solo lectura comentados y `lock_timeout` de 5 s, y rollback preparado en `docs/bloque-c-migracion-rollback.sql` (deshace force y CHECK sin re-conceder nada a `anon`/`public`). Nada ejecutado contra producción ni contra ningún proyecto.
- Hecho C5: cabecera de `docs/pages-workflow.yml` con los pasos manuales exactos y en orden seguro (crear el workflow, variable, Source, verificar; rollback a la rama `main`); `dist/` verificado limpio (48 archivos de runtime, sin tests/docs/experimental/`schema.sql`, misma URL y CSP estricta intacta).
- Hecho: guardas nuevas en `tests/v210.test.mjs` (6 casos, primero en rojo) que garantizan que C2/C3/C5 no están activados: ningún módulo de runtime importa la propuesta, `mergeStates` sigue colapsando sin conflicto (pin del comportamiento vigente), `schema.sql` sin el endurecimiento, sin `.github/workflows/pages.yml` y `dist/` sin el taller. `experimental/README.md` nombra ya `bloque-c-propuestas.js`.
- Parcial: verificación en Node/Chromium (suite, tsc y E2E en el informe de entrega); la migración C3 no se ha probado contra PostgreSQL en este entorno (sin Docker) y el workflow C5 no se ha corrido en Actions: ambas cosas forman parte de su activación con OK, primero en Aine pruebas. Falta el veredicto en el iPhone de Adri de v209 (texto grande), sin cambios de interfaz en v210.
- No hecho: activar C2, C3 o C5 (cada uno con su OK); ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; Pages sigue sirviendo la raíz de `main`. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v209

## Fase 2 interfaz: texto grande sin solapes ni títulos partidos

- Hecho: con el texto grande de Adri (raíz 125 % en Chromium), «Venció hace 14 días» ya no se mete bajo el botón Apuntar en Hoy: el detalle vencido envuelve dentro de su columna (fuera el nowrap de v195) y el detalle de fila baja a 3,1vw acotado por ancho: a tamaño normal «Venció hace 14 días» y «En 9 días · Pendiente» quedan en una línea, con texto grande envuelven sin solapar. La cifra «Puedes gastar» sigue mandando, sin barrita azul y sin acciones duplicadas: el «+» sigue siendo el único alta.
- Hecho: etiqueta de tile «Cierre previsto» entera con texto grande (3,6vw → 3,35vw, acotada por ancho); cabecera «Lo que viene» y su resumen de vencidos en una línea acotados por vw, sin el margen que la partía.
- Hecho: título de mes «Diciembre de 2026» en una línea a 390 con texto grande y a 320 (font-size acotado por vw + nowrap); importes de celda del calendario sin cambio (v201: € entero acotado por ancho, completo en hoja del día y aria-label).
- Hecho: hoja de día con título corto entero entre Anterior y Siguiente («Martes, 1 dic», rejilla 1fr/auto/1fr, nowrap acotado por vw); la fecha completa queda en el aria-label de la hoja. Expectativa de auditoría ajustada explicándolo.
- Hecho: «Calendario» entero en la barra a 320 (etiqueta 3,4vw → 3,05vw solo ≤340px). Barra sin cambio de altura ni colores: misma en todas las pestañas incluida Ajustes (medida 64px en Chromium), gris WhatsApp rgba(42,42,44,.82), iconos/texto blancos, activo óvalo negro y lente Liquid Glass contenida (clampPillX v192). Test primero en rojo (`tests/v209.test.mjs`, 7 casos).
- Parcial: verificación en Chromium (390/320 y texto grande raíz 125 %); falta el veredicto en el iPhone de Adri. Con texto grande algunos detalles de fila envuelven en dos líneas dentro de su columna: sin cortarse ni solapar.
- No hecho: ledger sin activar; registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v208

## auditoría v206/v207: seq E2E, cuentas, importado y hojas

- Hecho: el seq E2E ya no se quema antes de subir: se sella en meta solo tras una subida confirmada, así una subida fallida no convierte la nube anterior en un falso «replay» (si la respuesta se pierde pero la subida llegó, el seq mayor de la nube se adopta al leerla). Test primero en rojo (`tests/v208.test.mjs`, 6 casos).
- Hecho: cambiar de cuenta en el mismo aparato limpia todo lo heredado de la anterior —frase, sesión y sobre E2E con su código de recuperación, bandera de cifrado, seq, oferta de cifrado pendiente y marca de importado— y el material E2E en memoria lleva dueño: nunca cifra lo de una cuenta con la frase de otra.
- Hecho: importar/restaurar una copia ya no la sella como edición nueva (guardado sin sello: las filas conservan sus marcas y no nacen tombstones contra lo actual) y queda marcada como pendiente de decisión: la siguiente sync pregunta qué copia manda, con copia previa de la sustituida, en vez de ganar a la nube o fusionarse en silencio. Deshacer la importación no quita la marca: preguntará una vez, por seguridad.
- Hecho: editar durante la copia automática previa de una descarga o de una fusión ya no se pisa: se redecide con la edición dentro. Editar con la hoja «¿Qué datos mandan?» abierta también re-pregunta en vez de aplicar la elección sobre datos cambiados.
- Hecho: las hojas de día y dinero ya no cierran como guardado cuando `save()` falla: el cierre va condicionado al resultado de `dispatch` (como ya hacía importar CSV) y la hoja sigue abierta con lo tecleado; el aviso de error y la restauración del estado ya existían.
- Parcial: verificación en Node/Chromium; falta veredicto iPhone de Adri. Los menús contextuales sin tecleado (desapuntar, omitir) siguen cerrando al tocar, pero sin toast de éxito y con el aviso de error si guardar falla. Quedan de la auditoría, con su OK/diseño aparte: C2/C3/C5 y restore de tecleados que pisa reseteos.
- No hecho: ledger sin activar; registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v207

## auditoría entera, segunda tanda segura

- Hecho: `ui-state` rechaza tab inválida (null) y claves iniciales desconocidas; el vigilante de arranque solo cuenta como fallo de carga scripts y LINK de stylesheet/modulepreload (un icono caído ya no borra cachés); salto de mes con año <1000 bien formado y tipo de día desconocido con texto de reserva en vez de «undefined»; keypad sin keydown físico duplicado al enlazar dos veces. Test primero en rojo (`tests/v207.test.mjs`, 4 casos).
- Parcial: verificación en Node/Chromium; falta veredicto iPhone de Adri. Quedan hallazgos con su OK/diseño aparte listados en v206.
- No hecho: ledger sin activar; registro público abierto sin tocar; espejo intacto; producción Supabase sin tocar. Cifras intactas.

# Cambios · aine-v206

## auditoría entera: fallos seguros corregidos

- Hecho: auditoría completa por áreas (modelo/dinero, sync/cifrado/almacén, UI/gestos, hojas/CSV/CSS) sobre v205, con reproducciones. Corregidos con test primero en rojo (`tests/v206.test.mjs`, 14 casos): IndexedDB más nuevo que el espejo ya no se pisa al arrancar (marca más reciente; espejo corrupto con IndexedDB válido recupera; edición previa sobre espejo viejo no sobrescribe IndexedDB) y el espejo de estado de app.js se refresca tras recuperar; copias automáticas serializadas; listeners de borde duplicados que dejaban pestaña null (un solo listener, handler mutable) y clon push inerte sin ids; en marco ajeno no hay save/hash/sync/SW, solo el aviso; vigilante de arranque respeta load+6 s; cerrar día no trabajado con bote 0 no pisa vacaciones ni crea bote; resumen/sobre por categoría agrupa variantes de grafía; turno partido no eleva la franja en el descanso; `parseEUR`/CSV rechazan €/divisa y espacios en mitad del número y doble signo; CSV con tope de 128 columnas y misma columna no vale fecha+importe; diagnóstico redacta JSON/Bearer/JWT; `hasData` ve vacationDays 49, cuenta borrada/reordenada y categorías reordenadas; firma de vencidos incluye día/nombre/fecha; hoja «nube borrada» puede reabrir tras cerrarla; categoría se recorta antes de duplicados, renombrar a `__proto__` avisa y día de pago fijo estricto; `fmtDate` no corrige fechas imposibles.
- Parcial: verificación en Node/Chromium; WebKit no arranca aquí y falta el veredicto en el iPhone de Adri (barra en Ajustes, euros calendario, texto grande). Hallazgos que necesitan su OK o diseño aparte, sin aplicar: importar copia vieja sellada como nueva, ediciones durante copia previa de sync, contaminación E2E entre cuentas y código de recuperación heredado, seq E2E quemado antes de subir, restore de tecleados que pisa reseteos, hojas que cierran si guardar falla, y C2/C3/C5.
- No hecho: ledger sin activar (solo observación); registro público abierto por decisión de Adri, sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas salvo bugs demostrados; dinero en céntimos enteros.

# Cambios · aine-v205

## C1 activado: hasData ve ajustes y cuentas (H1)

- Hecho: con el OK de Adri («Activa C1»), `hasData` en `sync.js` suma la lógica preparada en v204: cuenta como «con datos» todo ajuste distinto del perfil de partida (`boteIncome:false`, `dayCutoffHour`, `weeklyContractMinutes`, `spendHorizon`, `nextPayDate`, `salaryCents:0`, `region`, `vibration`; tema excluido por local) y toda cuenta renombrada, de otro tipo, con `excludeFromSpendable` o con `openingDate`. En un aparato nuevo con solo ajustes, `decideSync` pregunta antes de bajar la nube en vez de pisar en silencio; el estado de partida sigue sin datos. Test primero en rojo (`tests/v205.test.mjs`, 5 casos); expectativas de v204/fase0/sync ajustadas explicándolo. Riesgo asumido: preguntar alguna vez de más. Rollback: revertir este cambio.
- Parcial: verificación en Node/Chromium (suite, tsc y E2E en el informe de entrega); WebKit no arranca aquí y falta el veredicto en el iPhone de Adri (checklist D).
- No hecho: C2, C3 y C5 sin activar (cada uno con su OK); C4 registro público abierto por decisión de Adri, sin tocar. Ledger sin activar (solo observación); espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v204

## bloque C preparado, sin activar nada

- Hecho: diseño y tests de C1–C5 en `docs/bloque-c-diseno.md`, con pasos de activación y rollback por punto. C1 (`hasData` ampliado, H1) y C2 (informe de duplicados de `mergeStates`, H11) implementados como funciones puras en `experimental/bloque-c-propuestas.js` con tests en `tests/v204.test.mjs`: cada caso de H1 pasa de no verse a verse en la propuesta y el estado de partida sigue sin datos. C3: migración SQL idempotente en `docs/bloque-c-migracion.sql`, no ejecutada. C4: registro público abierto por decisión de Adri, sin tocar; opciones de endurecimiento en el panel anotadas. C5: pipeline de `dist/` sigue en `docs/pages-workflow.yml`, con el paso manual exacto.
- Hecho: test que garantiza que nada del bloque C está activado: el runtime no importa la propuesta, `schema.sql` no lleva el endurecimiento y el workflow de Pages no está en `.github/workflows/`. Sin cambio de comportamiento ni de aspecto; solo sube la versión.
- Parcial: verificación en Node/Chromium (suite en el informe de entrega); WebKit no arranca aquí y falta el veredicto en el iPhone de Adri (checklist D).
- No hecho: activar C1–C5, cada uno con su OK explícito (recomendación: C1 primero). Ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v203

## auditoría B: tsc limpio, arranque paciente e higiene

- Hecho B1: `storage-adapter.js` tipa `tail` como `Promise<unknown>`; con A1, `tsc --checkJs` queda a cero errores. README fija `typescript@5.9.3`; el CI actualizado con la misma versión y paso explícito de `check-cache-version` (que ya cubría la suite, v12-fase1) queda en `docs/ci-workflow.yml`: escribir en `.github/workflows/` devolvió 403 al publicar, con el paso manual exacto en su cabecera.
- Hecho B2: vigilante de arranque paciente: suelo de 12 s y espera a `load` + 6 s de margen; las cachés `aine-*` solo se borran (y se recarga una vez) con señal real de fallo de carga de script/módulo y con conexión; sin esa señal, pantalla de rescate sin tocar cachés. El rescate exporta lo más reciente entre localStorage e IndexedDB (`aine-backups`: principal y copias automáticas), no solo el espejo. Test con DOM falso.
- Hecho B3: `scripts/build.mjs --help` enseña el uso y un argumento desconocido sale con código 2 sin construir; `.gitignore` gana `dist/`; `scripts/package-audit.mjs` genera el zip de auditoría sin dependencias excluyendo `node_modules`, `dist/`, capturas y PNG que no sean iconos (mencionado en README).
- Hecho B4: `scripts/check-holidays.mjs` testeable en Node (desde octubre, código 3 y título/cuerpo de issue si falta la tabla oficial del año siguiente; heurística «estimado» intacta) y workflow mensual que abre el issue sin duplicarlo, en `docs/holidays-workflow.yml` por el mismo 403, con el paso manual exacto en su cabecera.
- Hecho B5: clickjacking: dentro de un marco ajeno (`window.top !== window.self`) `boot.js` muestra un aviso en lugar de la app y `app.js` no pinta; en ventana normal y en E2E no cambia nada.
- Parcial: verificación en Chromium/Node (suite, tsc y E2E en el informe de entrega); WebKit de Playwright no arranca en este entorno y falta el veredicto en el iPhone de Adri. Escribir en `.github/workflows/` devolvió 403 «Resource not accessible by integration» (reintentado una vez): B1/B4 quedan Parcial hasta que Adri pegue los dos workflows desde `docs/` (paso exacto en cada cabecera).
- No hecho: bloque C sin OK de Adri (ni preparado en rama); bloque D, checklist en su iPhone. Ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.
