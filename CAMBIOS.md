<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v216

## Auditoría externa v207 aplicada sobre v215: F2-F7 y M seguros

- Hecho F2: un reloj adelantado ya no gana para siempre al fusionar: en `mergeStates`, `updatedAt`, `at` de tombstones y marcas de ajustes a más de 24 h en el futuro (`MAX_FUTURE_SKEW_MS`) se tratan como «ahora», así una edición posterior real sí gana y un tombstone futuro no bloquea ediciones. Sin cambio de formato ni de cifras.
- Hecho F3: la exportación CSV neutraliza `= + @ -` iniciales en todas las columnas de texto (también `-<dígito>`, que Excel podía leer como fórmula); fecha e importes intactos (`-170,00` sigue numérico).
- Hecho F4: un CSV con comillas sin cerrar ya no se lee en silencio como un solo campo: `parseCsv` lanza «comillas sin cerrar cerca de la línea N».
- Hecho F5: el aviso de festivos de Ajustes usa la fecha local (`M.todayStr()`), no la UTC, que de madrugada daba el día anterior.
- Hecho F6: la vista previa del importador CSV recorta la nota antes de escaparla; ya no puede cortar una entidad HTML a mitad.
- Hecho F7: fuera la clave `screenshots` del manifiesto (Chrome ignora SVG y el conector de GitHub solo sube texto, un PNG no viaja en el push); los SVG quedan sin referenciar, borrarlos es R3 con OK de Adri.
- Hecho M1/M4/M5: aviso una sola vez en iPhone/iPad sin instalar para «Añadir a pantalla de inicio» y exportar copia (Safari puede borrar datos de sitios sin uso); `format-detection telephone=no`; riesgo de tokens en localStorage documentado en `SUPABASE.md`. F1 ya estaba hecho en v208 y M3 ya tenía el área táctil ampliada: ambos con guardia en el test.
- Hecho: test primero en rojo (`tests/v216.test.mjs`, 9 casos: 8 en rojo y F1 ya verde); expectativas de versión ajustadas a v216 explicándolo. v208 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc y E2E en el informe de entrega); falta el veredicto en el iPhone de Adri, incluida la checklist I de la auditoría. Nada declarado «verificado en iPhone». M2 (medir `save()`), M6 y R1/R2 quedan propuestos, sin hacer.
- No hecho: bloque P sin activar (C2/C3/C5 y resto, cada uno con OK explícito de Adri); ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v215

## Tarjeta Patrimonio total rediseñada, nativa iOS (Adri)

- Hecho: a petición de Adri («Rediseña la tarjeta de patrimonio total»), la tarjeta de Hoy pasa a lenguaje nativo iOS: cabecera como fila de Ajustes —icono € en cuadrado verde de sistema, «Patrimonio total» y chevron, tocable a las cuentas de Finanzas—, cifra protagonista y desglose por cuentas como lista agrupada con separadores finos (nombre, nota «fuera del margen»/«sin fijar» cuando toca e importe a la derecha), para ver de un vistazo cuánto hay y dónde. El desglose suma exactamente el total del modelo (`accountBalance` por cuenta) y no duplica acciones: ajustar cuentas sigue en Finanzas; «Cómo se calcula» queda como pie con separador y el aviso de margen cero/negativo se conserva. Sin barra de color bajo la cifra ni degradados; importes acotados por ancho de pantalla (vw) para el texto grande. Test primero en rojo (`tests/v215.test.mjs`, 4 casos); expectativas de versión de tests anteriores ajustadas a v215 explicándolo, sin borrar cobertura. v207 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura Hoy a 402px con raíz 23px en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v214

## Patrimonio total manda en Hoy; «Puedes gastar» solo en Finanzas (Adri)

- Hecho: corrección de v213 a petición literal de Adri («El banner de puedes gastar en inicio sustitúyelo por mi patrimonio total, para tener una vista clara de cuánto tengo, en la pestaña finanzas quita el banner de entre todas tus cuentas y sustitúyelo por el de puedes gastar de la pantalla de inicio»). En v213 el banner principal de Hoy seguía siendo «Puedes gastar» y Patrimonio quedaba debajo como tile ancho, duplicado con Finanzas. Ahora el banner principal de Hoy es Patrimonio total (misma cifra del modelo, tocable a las cuentas de Finanzas como el tile anterior), sin tile Saldo/Patrimonio duplicado debajo: quedan Cierre previsto y Próx. 7 días en dos columnas, también a 320. «Puedes gastar» no aparece en Hoy, ni en el estado sin saldo fijado ni con «Cómo se calcula» abierto (la cuenta excluida se nombra «fuera del margen» y el cálculo habla del margen y del cierre previsto). La línea €/día y el extra del horizonte se van con el banner; el aviso de margen cero/negativo se queda como alerta. En Finanzas, «Puedes gastar» sigue sustituyendo a «Entre todas tus cuentas» como en v213, con las filas de cuentas debajo y el ancla fin-cuentas intacta. Test primero en rojo (`tests/v214.test.mjs`, 4 casos: 3 en rojo y el de Finanzas ya verde); expectativas de fase2-v9, v10, v11-fase2, v11-fase4, E2E y versión ajustadas explicándolo, sin borrar cobertura. «Tu semana» abierta por defecto e iconos SF de la barra (trisquel intacto, sin nombres, 30px, barra subida) sin cambio. v206 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite 821/821, tsc 0 errores, E2E Chromium 52/52 y capturas Hoy/Finanzas a 402px con raíz 23px en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync/cifrado/almacenamiento sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v213

## «Tu semana» abierta, iconos SF Symbols y banners (Adri)

- Hecho: a petición de Adri («En la pestaña de hoy, que por defecto tu semana esté siempre fija» / «abierta por defecto»), el desplegable «Tu semana» de Hoy nace abierto. La preferencia antigua `weekOpen:false` era el defecto viejo guardado sin elegir y se ignora, así que también se abre en aparatos que ya la tenían guardada; si Adri lo cierra desde v213 queda cerrado (`weekClosed`, pref local de este aparato, nunca dato ni sync). Test primero en rojo (`tests/v213.test.mjs`, 3 casos); expectativa de `modules.test` ajustada explicándolo. v205 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Hecho: a petición de Adri, los iconos de la barra son los SF Symbols de iOS —house, calendar (sin puntos), creditcard y slider.horizontal.3 (tres mandos)— con su variante .fill en la pestaña activa como la tab bar nativa; el trisquel de Añadir intacto, sin nombres visibles e iconos a 30px (v211) y barra subida (v212) sin cambio. Expectativas de versión de tests anteriores ajustadas a v213 explicándolo.
- Hecho: banner «Patrimonio total» en Hoy (sustituye al tile «Saldo total», misma cifra del modelo, sin duplicar) y banner «Puedes gastar» en Finanzas en lugar de «Entre todas tus cuentas» (importe y €/día del forecast vigente; las filas de cuentas quedan debajo para ajustarlas y el ancla fin-cuentas se conserva). Cifras y fórmulas intactas.
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v212

## barra inferior un poquito más arriba (Adri)

- Hecho: a petición de Adri («Sube la barra inferior un poquito»), el hueco bajo la barra crece 6px en todas las pestañas, incluida Ajustes: de `max(12px, safe-area-13px)` a `max(18px, safe-area-7px)`, en el anclaje 100dvh de v200 y en su respaldo con `bottom`. Altura (64px), iconos de 30px sin nombres (v211), colores WhatsApp, óvalo negro y lente contenida intactos. Test primero en rojo (`tests/v212.test.mjs`, 3 casos); expectativas de v200 (hueco) y de versión ajustadas explicándolo, sin borrar cobertura. v204 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y geometría en el informe de entrega); falta el veredicto en el iPhone de Adri de si ese poquito es el que quería. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v211

## barra inferior sin nombres e iconos más grandes (Adri)

- Hecho: a petición de Adri («Quita el nombre de los iconos de la barra inferior y haz los iconos más grandes»), la barra ya no pinta Hoy/Calendario/Añadir/Finanzas/Ajustes bajo los iconos y estos suben de 25 a 30px (trisquel de Añadir incluido, mismo trazo), centrados en la misma barra de 64px: ni la altura ni la posición cambian en ninguna pestaña, incluida Ajustes, y el óvalo negro, los colores WhatsApp y la lente sin salirse quedan intactos.
- Hecho accesibilidad: el nombre de cada pestaña se conserva como nombre accesible (`aria-label`, con `aria-current` en la activa y `aria-haspopup` en Añadir), así VoiceOver sigue anunciando Hoy/Calendario/Añadir/Finanzas/Ajustes; el icono va `aria-hidden`. Objetivo táctil intacto: 56px de alto por pestaña (≥44). Fuera las reglas CSS de etiqueta (`span:last-child`), que sin nombre caerían sobre el icono. Test primero en rojo (`tests/v211.test.mjs`, 3 casos); expectativas de v75/v89/v96/v182/v190/v209, auditoría, referencia iOS y E2E ajustadas explicándolo (etiqueta visible → nombre accesible, icono 25→30px), sin borrar cobertura. v203 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura en el informe de entrega); falta el veredicto en el iPhone de Adri: iconos a 30px sin nombres con su texto grande y lente al deslizar hasta Ajustes. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar. Cifras y fórmulas intactas; dinero en céntimos enteros.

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
