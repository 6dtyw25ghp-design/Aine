<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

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

# Cambios · aine-v259

## € entero en tiles de Finanzas y vacaciones naturales 49/49 (Adri)

- Hecho: en la captura de Adri en iPhone, los tiles Entra/Sale de Finanzas cortaban el € a la derecha con texto grande pese a las capturas Chromium de v258. Causa: el importe iba a 6,2vw (~25px a 402px) y «+2.046,35 €» no cabe en medio tile; overflow:hidden lo recortaba. Ahora el importe se acota por el ancho real del tile (container queries, cqw), sin overflow oculto: signo, decimales y € enteros en una línea a cualquier ancho y tamaño de texto. Barrido de la misma clase: tile ancho de bote, hero del mes, «Puedes gastar», filas de importes del resumen y «Puedes gastar» de Hoy acotados igual.
- Hecho: vacaciones 2027 salían 33/49 teniendo los 49 días marcados. Causa: el ajuste guardado contaba «laborables» y excluía fines de semana y festivos. La bolsa es de días naturales: cada fecha marcada vacaciones cuenta una vez, finde y festivos incluidos, en Finanzas, Calendario y el plan por rango; fuera el selector Laborables/Naturales de Ajustes (el campo se conserva en los datos por compatibilidad). Días libres X/95 ya contaban naturales y siguen igual.
- Hecho: tests primero en rojo (`tests/v259.test.mjs`, 5 casos: tiles de la captura, barrido, rangos exactos 2027 = 49/49, finde+festivo naturales, versión); expectativas históricas actualizadas explicándolo: versión, vacaciones siempre naturales (model) y fuera vac-mode de Ajustes (v11-fase5/v88), sin borrar cobertura. v251 archivada (≤8 entradas).
- Parcial: suite Node 1037/1037, tsc 5.9.3 limpio, build `dist/` aine-v259 (46 archivos), E2E Chromium 58/60 con los 2 rojos preexistentes v75; geometría Chromium con importes de la captura y ±12.345,67 € a 320/390/402/430, raíz 23 y 28px, claro y oscuro: scrollWidth≤clientWidth y € dentro del tile en todos; capturas Finanzas hero+resumen 320/390/430 claro/oscuro raíz 23px revisadas. Falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado, ledger, tombstones, scripts y workflows reales sin tocar; cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v258

## Finanzas rediseñada e «Ir a un mes» sin input nativo (Adri)

- Hecho: la hoja «Ir a un mes» de Finanzas deja el input nativo de mes de iOS (en la captura de Adri, con texto grande, el lado derecho quedaba vacío/recortado) y usa el patrón de Calendario: selector de año ‹ › y rejilla de 12 meses a ancho completo, mes actual marcado por forma+color+aria-pressed, sin chips ±1.
- Hecho: página Finanzas rehecha en orden iOS —hero del mes (balance grande, tiles Entra/Sale/Bote cobrado), acciones Gasto/Ingreso/Transferencia, Puedes gastar y cuentas solo en el mes actual, Resumen financiero del año en tiles (ingresos/gastos/neto/ahorrado) con detalle de ingresos, medias, detalle del mes y Mes a mes plegables, Trabajo y descanso con bolsa de días libres X/95 destacada y vacaciones aparte, Pagos, gráfico 6 meses, Por categoría con sobres y Movimientos con filtros—. Inventario anterior conservado sin duplicar; cifras y fórmulas intactas. Test primero en rojo (`tests/v258.test.mjs`, 7 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v250 archivada (≤8 entradas).
- Parcial: suite Node 1032/1032, tsc 5.9.3 limpio, build `dist/` aine-v258 (46 archivos) y 48 capturas de toda Finanzas por tramos + hoja «Ir a un mes» a 320/390/430 claro+oscuro raíz 23px sin desborde ni euros cortados. E2E Chromium 58/60: los 2 rojos preexistentes (v75 Finanzas filas accionables a 320 y v75 Hoy «Lo que viene» alto 112); WebKit no lanzado. Falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado, ledger, tombstones, scripts, workflows reales y barra inferior sin tocar; dinero en céntimos enteros.

# Cambios · aine-v257

## Finanzas: resumen financiero completo y bolsa de días libres (Adri)

- Hecho: «Ingresos en detalle» pasa a «Resumen financiero» en Finanzas, tras el resumen del mes. Mantiene nóminas/bote/otros y totales de mes y año, y añade gastos registrados y neto del mes y del año, media mensual con meses transcurridos (12 en año cerrado), porcentaje ahorrado registrado solo si hay ingresos y gastos apuntados, y «Mes a mes» con ingresos, gastos y neto. Transferencias fuera; Entra/Sale/Puedes gastar/saldos sin cambiar.
- Hecho: bloque «Trabajo y descanso» del año visto con días trabajados confirmados, días con bote, bolsa de días libres X/95 (disfrutados, previstos, quedan o exceso y barra accesible), vacaciones aparte con el cupo de Ajustes (no suman a los 95) y saldo actual de bolsa de horas. Solo cuentan días marcados, una vez por fecha; día con bote = trabajado. Tests primero en rojo (`tests/v257.test.mjs`, 8 casos); expectativas históricas de versión y nombre de tarjeta actualizadas explicándolo, sin borrar cobertura. v249 archivada (≤8 entradas).
- Parcial: suite Node 1025/1025, tsc 5.9.3 limpio, build `dist/` aine-v257 (46 archivos) y capturas Finanzas 320/390/430 claro+oscuro raíz 23px sin desborde. E2E Chromium 58/60: los 2 rojos preexistentes de v254/v255 (v75 Finanzas filas accionables a 320 y v75 Hoy «Lo que viene» alto 112); WebKit no lanzado. Falta el veredicto de Adri en su iPhone con texto grande y confirmar que los 95 son días «libre» sin contar vacaciones. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado, ledger, tombstones, scripts y workflows reales sin tocar; dinero en céntimos enteros.

# Cambios · aine-v256

## Finanzas: ingresos en detalle, mes y año (Adri)

- Hecho: nuevo apartado «Ingresos en detalle» en Finanzas, tras el resumen del mes: mes visto y año completo con desglose Nóminas / Bote cobrado / Otros ingresos y total, más «Mes a mes» plegable con el total de cada mes del año. El total es el mismo «Entra» de siempre (misma fórmula, solo se clasifica: nómina por categoría/nota, bote enlazado o histórico que ya sumaba, resto otros; transferencias fuera y bote pendiente aparte sin sumar). Test primero en rojo (`tests/v256.test.mjs`, 4 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v248 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado y barra inferior sin tocar; cifras y fórmulas existentes intactas; dinero en céntimos enteros.
