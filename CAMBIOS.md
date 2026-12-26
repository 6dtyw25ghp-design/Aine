<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v268

## Correcciones del E2E de la tanda (Adri)

- Hecho: el E2E completo destapó tres cosas y se corrigen por la causa: el detalle futuro de «Lo que viene» ya no repite «· Pendiente» (envuelve sin recortarse y la fila sigue compacta), la tira de Tu semana recupera celdas de al menos 44px a 320px y los locators E2E del índice de Ajustes distinguen la fila de estado tocable de la del índice. Test primero en rojo (`tests/v268.test.mjs`, 3 casos). v260 archivada (≤8 entradas).
- Parcial: E2E en repetición tras esta corrección; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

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
