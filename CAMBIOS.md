<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v267

## Pasada de sistema de diseño (Adri)

- Hecho: «Añade esa pasada de diseño». Tokens compartidos de tarjeta/radio/margen en todas las páginas y hojas, cifras tabulares en importes con decimales un pelo menores solo en la cifra héroe de Hoy (mismo valor mostrado y accesible, € entero), color con significado fijo (verde entra, rojo suave sale/vencido, azul acción/hoy), iconos en contorno con el mismo trazo en tarjetas y hojas, micro-respuesta al tocar tarjetas tocables respetando movimiento reducido y barras de gráfico redondeadas con el mismo trazo. Paleta, trisquel y barra YouTube intactos. Test primero en rojo (`tests/v267.test.mjs`, 4 casos). v259 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/tsc/build/E2E/capturas comparativas de la tanda; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras y fórmulas, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v266

## Modo claro completo y accesibilidad (Adri)

- Hecho: «Rediseña y arregla todo», punto 5. Foco visible con el azul de acción en claro y oscuro, cabeceras de plegables con objetivo de al menos 44px, tiles y sugerencias con fondo propio en modo claro y movimiento reducido respetado; nombres accesibles, aria-pressed en segmentados y estado de plegables nativo conservados. Test primero en rojo (`tests/v266.test.mjs`, 3 casos). v258 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas claro/oscuro de esta tanda; VoiceOver real solo se confirma en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v265

## Estados vacíos y búsqueda cuidados (Adri)

- Hecho: «Rediseña y arregla todo», punto 4. Búsqueda sin resultados con sugerencias tocables (Bote, Vacaciones, Días libres) además del consejo de importe/categoría/fecha; Hoy dice «Este mes aún está en blanco» cuando no hay nada apuntado, sin botones que dupliquen el +; vacíos de Finanzas, Calendario y Ajustes con el mismo lenguaje visual centrado. Test primero en rojo (`tests/v265.test.mjs`, 4 casos). v257 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas de esta tanda; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v264

## Hojas de apuntar con lenguaje común (Adri)

- Hecho: «Rediseña y arregla todo», punto 3. Todas las hojas (gasto, ingreso, transferencia, bote, turno, cerrar día, ajuste de bolsa y hoja de día) comparten radio, aire y filas de al menos 52px; fecha y hora con caja acotada que no desborda con texto grande; el botón de guardar de cada hoja queda pegado abajo y visible sin duplicarse, y el arrastre para cerrar sigue fluido sin romper el scroll interno. Test primero en rojo (`tests/v264.test.mjs`, 3 casos). v256 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas de esta tanda; falta el veredicto de Adri en su iPhone con teclado y texto grande. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v263

## Ajustes: índice iOS agrupado y estado tocable (Adri)

- Hecho: «Rediseña y arregla todo», punto 2. Índice de Ajustes en tres grupos claros —Cuenta (cuenta/sync y datos/copia), Tu dinero y tu trabajo (dinero y turnos/bote/jornada) y La app (apariencia y avanzado sin jerga)— con la tarjeta de estado sync/copia arriba y sus dos filas tocables hacia Cuenta y Datos, y la versión al pie. Mismas subpáginas push, todo ajuste accesible sin duplicar y barra inferior sin tapar el final. Test primero en rojo (`tests/v263.test.mjs`, 3 casos). v255 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas de esta tanda; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v262

## Los 2 E2E v75 en rojo, arreglados por la causa (Adri)

- Hecho: «Rediseña y arregla todo», punto 1. Finanzas filas accionables a 320: el escenario dependía de la fecha —el coche del día 5 creado hace 20 días no siempre está vencido— y a veces solo había una fila accionable; ahora siembra su segundo vencido y sigue exigiendo ≥2 filas alineadas sin recorte. Hoy «Lo que viene» alto 112: fila compacta con menos aire vertical y detalle en una línea, manteniendo «Apuntar» con objetivo ≥44 y la jerarquía título/detalle. Test primero en rojo (`tests/v262.test.mjs`, 3 casos); expectativas de versión actualizadas. v254 archivada (≤8 entradas).
- Parcial: pendiente de cerrar E2E de esta tanda encadenada; falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar. Con E2E en verde, la copia manual de workflows sigue siendo de Adri.

# Cambios · aine-v261

## Hoy y Añadir rediseñados; Finanzas sin duplicado (Adri)

- Hecho: Hoy en el orden fijo de Adri —Mi dinero → franja del día → Este mes → Tu semana → Lo que viene— con cabecera mínima y píldora de sync discreta solo si hay algo que decir (sincronizando/pendiente/sin conexión/error). «Puedes gastar» es la cifra héroe de Mi dinero (misma cifra forecast, horizonte +7 días intacto), Banco/Efectivo en tiles con importe por ancho real del tile (cqw), total en línea secundaria y píldora de vencidos dentro si los hay. Este mes en tiles Entra/Sale/Bote/Media por día trabajado + barra fina del mes transcurrido, sobres conservados debajo. Tu semana sección propia abierta por defecto (preferencia local si se cierra), forma+color, hoy destacado, finde igual. Fuera el enlace «Horas y vacaciones»: las bolsas viven en Calendario. «Cerrar el día» solo elevado cuando toca, regla 3:00 intacta; vencidos nunca bajo la franja elevada.
- Hecho: Añadir con héroe según el momento («Cerrar el día» si toca cerrar, si no «Bote de hoy», misma elevación que Hoy), rejilla de 2 columnas Gasto/Ingreso/Transferencia/Turno con iconos iOS y filas pequeñas para la otra acción y Ajuste de bolsa; ninguna acción desaparece. Pulsación larga (480 ms) en el botón central abre directamente «Bote de hoy» sin hoja ni drag ni ghost click, con encogido al tocar y nombre accesible que lo anuncia; toque normal abre la hoja. Botón central, trisquel y cápsula YouTube intactos.
- Hecho: Finanzas sin duplicado —fuera «Trabajo y descanso» (bolsa X/95, vacaciones, trabajados/bote, bolsa de horas), que ya vive en Calendario con las tres bolsas desde v260; la bolsa X/95 no se pierde—. Gráfico de 6 meses y Por categoría plegados por defecto; la ruta a categorías abre su plegable. Test primero en rojo (`tests/v261.test.mjs`, 10 casos); expectativas históricas actualizadas explicándolo, sin borrar cobertura. v253 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/tsc/build/E2E/capturas de esta tanda encadenada; falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: cifras y fórmulas intactas en todas las páginas; Supabase, SQL, formato, sync, cifrado, ledger, tombstones, scripts, workflows reales, barra YouTube y trisquel sin tocar; dinero en céntimos enteros.

# Cambios · aine-v260

## Calendario rediseñado: mes protagonista, tres bolsas y resumen plegable (Adri)

- Hecho: Adri pidió rediseñar Calendario con el diseño propuesto y aprobado («Rediseña Calendario así»). Cabecera limpia con «Calendario» grande, botón Hoy y buscador; debajo el mes en grande con flechas y toque para saltar (año + rejilla de 12 meses, sin input nativo) y el selector Mes|Semana pegado a la navegación. En Semana, Hoy vuelve a la semana actual desde la misma cabecera.
- Hecho: el mes manda —celdas más altas con aire, número grande y un solo dato por celda: trabajado = bote en verde entero, turno previsto = horario compacto «9–17» (minutos o partido en dos líneas como antes), libre/vacaciones/festivo/baja/libre previsto = fondo suave y marca pequeña por forma además de color, sin etiquetas repetidas en cada celda—. Leyenda una vez bajo el calendario solo con lo presente ese mes, con la misma forma+color. Hoy con círculo azul relleno, finde igual que el resto, swipe de mes siguiendo el dedo intacto y hoja de día con Anterior/Siguiente igual; la tira de Hoy conserva sus etiquetas cortas.
- Hecho: bajo el calendario, tarjeta de tres bolsas del año visto —días libres X/95, vacaciones X/49 naturales con el cupo de Ajustes y bolsa de horas con signo— con barras accesibles y disfrutados/previstos/quedan (o exceso); botones de ajuste de horas y plan de vacaciones conservados. Debajo, «El mes en cifras» en tiles: días trabajados, libres, bote del mes y media por día trabajado, con importes acotados por el ancho real del tile (cqw, lección v259) para que el € vaya entero con texto grande.
- Hecho: Semana como lista de filas anchas con fecha, turno/libre, bote y horas, «Vencido» donde aplica y «Copiar esta semana a la siguiente» al final, sin swipe horizontal. «Resumen del año» deja de ser pantalla push y es plegable al final de la misma página (bote del año, días, media, mejor día, gráfico por meses y semana, año en cifras, turnos, bote del mes y ajustes de bolsa); la ruta vieja abre la página con el plegable abierto. Inventario conservado sin duplicar: Mes/Semana, leyenda, bolsas, festivos, copiar semana, ir a mes, hoy, búsqueda y hoja de día. Test primero en rojo (`tests/v260.test.mjs`, 8 casos); expectativas históricas actualizadas explicándolo (versión, orden, plegable en vez de push, Hoy en cabecera, texto de vacaciones), sin borrar cobertura. v252 archivada (≤8 entradas).
- Parcial: suite Node 1045/1045, tsc 5.9.3 limpio, build `dist/` aine-v260 (46 archivos), hash de caché ae23201d301787a6 y 60 capturas de Calendario Mes/Semana por tramos + hoja de día a 320/390/402/430, claro y oscuro, raíz 23 y 28px, con bote largo (12.345,67 €) y turno partido con minutos: sin desborde horizontal, € entero en celdas y tiles, cabecera y hoy sin cortes y barra sin tapar el final. E2E Chromium 58/60 con los 2 rojos preexistentes v75; WebKit no lanzado. Falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado, ledger, tombstones, scripts, workflows reales, barra YouTube y trisquel sin tocar; cifras y fórmulas intactas (bote, bolsas 95/49 naturales, horas); dinero en céntimos enteros.
