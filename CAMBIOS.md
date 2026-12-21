<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v220

## Hoy: Mi dinero, Este mes y Tu semana debajo (Adri)

- Hecho: a petición de Adri («Cambio el nombre de la tarjeta mi patrimonio por Mi dinero, la tarjeta de debajo quítala, este mes y tu semana ponlos debajo de mi dinero» y «quita Cómo se calcula, debajo Banco cuánto puedo gastar»), la tarjeta principal de Hoy se llama «Mi dinero» (también en su nombre accesible), desaparece la tarjeta de debajo (Cierre previsto / Próx. 7 días) y el orden de Hoy queda Mi dinero → Este mes → Tu semana → Lo que viene. Fuera el desplegable «Cómo se calcula» y su cableado muerto (`hero-detail`/`calc-details`). Un turno que termina de madrugada (19:00–03:00) sigue siendo el día de ayer pasada la medianoche y «Cerrar el día» se eleva al terminar, a las 3:00. Bajo Banco, en el desglose, va «Puedo gastar» con la misma cifra del forecast (`puedesGastar`), sin fórmula nueva; el banner de Finanzas no se toca. Test primero en rojo (`tests/v220.test.mjs`, 3 casos); expectativas anteriores ajustadas explicándolo, sin borrar cobertura. v212 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura Hoy con texto grande en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync, cifrado y formato de datos sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v219

## Auditoría v218: correcciones, tipografía, pantallas, rendimiento e higiene

- Hecho A: hoja Gasto/Ingreso/Transferencia con teclado completo sin scroll a 375×667 (también raíz 23) y separación ≥8px; «Transferencia» en una línea de 320 a 430; leyenda 4+3 sin huérfano; reloj/desempate determinista (+12/+23/+24/+36h) que cierra el intermitente v12; geometría E2E para afirmaciones visuales. Corrección honesta: v217 V2/V4 y «Transferencia envuelve» no se cumplían en las capturas v218 a 375×667/390/leyenda; v219 lo corrige sin reescribir el histórico.
- Hecho B/C: suelo tipográfico 12px con clamp, sin encoger bajo el suelo al estrechar/zoom; Hoy con franja compacta de una acción y Patrimonio compacto; Finanzas con «Puedes gastar» arriba, título «Pagos» y alineación; Calendario con cabecera baja; Ajustes con cabecera compacta y subtítulo en Avanzado; títulos de hoja centrados. Barra V3/S1, Patrimonio en Hoy, «Puedes gastar» en Finanzas, semana abierta, Entra/Sale, marcadores y Semana intactos; sin subnavegación.
- Hecho D: sellado por filas tocadas con fallback a diff completo y equivalencia por propiedad (1 edición entre 20.000: 2 rowContent, ~41ms frente a ~465ms); debounce IndexedDB 275ms con espejo síncrono y flush; merge/normalize optimizados sin cambiar resultados (~806→~571ms y ~391→~198–249ms a 20k); aviso si el espejo localStorage no cabe, con boot/export desde IndexedDB verificados.
- Hecho E: muertos seguros borrados (test_ui.py, capturas_regresion.py, requirements.txt, fixture-v3.json raíz, alex.webp, aine.svg); CI alineado a TypeScript 5.9.3 con check-cache-version y build; ASSETS medidos (46 entradas; cifra final en RESULTADOS.md). Screenshots SVG y CAMBIOS/CHANGELOG-archive no se borran/mueven: propuesta en docs/v219-propuestas.md.
- Parcial: WebKit E2E no ejecutado por dependencias del sistema ausentes; editar movimiento existente con Borrar no garantizado sin scroll a 375×667; importe de celda de 3 cifras a 12px puede asomar a 320. Verificación Node/Chromium y capturas; falta veredicto de Adri en iPhone. Nada declarado «verificado en iPhone».
- No hecho F: ledger, registro público y archivado por años solo redactados en docs/v219-propuestas.md, sin ejecutar. Ledger en observación, registro abierto, producción Supabase/SQL/RLS/grants, sync, cifrado, formato y SCHEMA sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros. v211 archivada (≤8 entradas).

# Cambios · aine-v218

## V3+S1: pestaña activa visible y botón central Añadir (Adri)

- Hecho V3: a petición expresa de Adri («Quiero V3 y S1 aunque cambien mi barra actual»), en oscuro la pestaña activa va en azul de acento sobre cápsula clara (rgba(255,255,255,.16), contraste acento/cápsula ≈4,2:1 y acento/barra ≈6,9:1) y las inactivas quedan atenuadas al 62 %; se retira el óvalo negro con icono blanco de v182, que apenas se distinguía. En claro se mantiene el criterio que ya había (acento sobre cápsula gris). Animación de cápsula/lente y gestos sin cambio.
- Hecho S1: «Añadir» se lee como acción: círculo relleno de 44px en color de acento (--ios-fill, el relleno con blanco ≥4,5:1) con el trisquel blanco de 26px dentro, en claro y oscuro. Sigue abriendo la hoja sin cambiar de página, con aria-haspopup="dialog" y nombre accesible «Añadir»; al arrastrar la lente sobre él se agranda como antes. Sin nombres visibles, iconos a 30px, barra de 64px subida (v211/v212) y trisquel intacto como motivo.
- Hecho: test primero en rojo (tests/v218.test.mjs, 4 casos: 3 en rojo); expectativas de versión de tests anteriores ajustadas a v218 explicándolo. v210 archivada en CHANGELOG-archive.md (≤8 entradas).
- Parcial: verificación en Node/Chromium con captura de la barra en claro y oscuro; falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync, cifrado y formato de datos sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v217

## Prompt visual sobre v216: zoom, hojas, calendario Semana y estructura

- Hecho V1: a ≤260px (zoom 200%) las filas de pago pasan a dos líneas sin partir títulos letra a letra ni solapar importe/Apuntar/···, los tiles de Hoy envuelven etiquetas sin «…» y cabeceras/filas de las pestañas y hojas envuelven; la barra ya iba sin nombres por decisión de Adri, así que no hay etiqueta que truncar.
- Hecho V2: hoja Nuevo gasto/ingreso compacta (filas y teclas a 44px, importe y pie con menos aire) para que la fila de la coma entre completa sobre «Guardar» a 390×844 y 375×667 sin scroll; Guardar de arriba y de abajo siguen haciendo exactamente lo mismo. Sin tocar keypad.js ni el parseo.
- Hecho V4: leyenda del calendario en rejilla de 3 sin huérfanos, marcadores con forma además de color (círculo, anillo, cuadrado, triángulo, rombo y discontinuo), fin de semana con numeral atenuado y «Libre»/«Fest.» en la celda; paleta pastel, modo puntos/relleno e importes de celda intactos.
- Hecho V5/V6/V7: Entra en verde y Sale en rojo suave, ambos con signo, en Finanzas y listas; importe de la previsión de bote en negrita sin cambiar texto ni fórmula; separador de tiles a hairline, «···» a pleno contraste, «Transferencia» envuelve sin apretarse, «Apuntar» sobre fondo sólido ≥4,5:1 y bolt solo para «Cerrar el día» (paleta para Apariencia, vibración y alerta con icono propio).
- Hecho S2/S3/S5: hoja Añadir agrupada en Dinero/Trabajo con los mismos data-menu; «Cerrar el día» elevado como tarjeta destacada con «Tu turno acabó a las HH:MM» y resumen «Día cerrado ✓» sin cambiar cuándo se eleva; vencidos de Finanzas plegables con contador y total; tarjeta de estado en Ajustes (sincronización real y última copia, aviso con el umbral vigente de 30 días) con Cuenta y Datos justo debajo.
- Hecho S4: vista Semana en Calendario (selector Mes|Semana, nace en Mes en instalaciones existentes y se recuerda como pref local), una fila por día con tipo/festivo, horario y partido, horas, bote y pagos que vencen o vencidos, pie con horas frente a contrato y total de bote, navegación anterior/siguiente/Hoy y la misma hoja del día que Mes. Agrupación pura `calendarWeek` en el modelo con test; sin campos nuevos en el estado sincronizado.
- Hecho: test primero en rojo (`tests/v217.test.mjs`, 12 casos, 12 en rojo); expectativas de versión ajustadas a v217 explicándolo. v209 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: V3 (pestaña activa en oscuro) y S1 (botón central diferenciado) no se aplican: Adri pidió la barra igual a su captura de WhatsApp, sin nombres, iconos SF a 30px y trisquel central sin fondo, y eso manda sobre el prompt. El swipe horizontal en Semana no se añade (botones anterior/siguiente/Hoy) para no chocar con el deslizar entre pestañas. Verificación en Node/Chromium con capturas antes/después a 195/260/320/375/390/430 en claro y oscuro (es-ES, Europe/Madrid); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync, cifrado y formato de datos sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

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
