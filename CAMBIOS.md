<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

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

# Cambios · aine-v255

## Hoy «Puedes gastar» destacada y Semana ordenada (Adri)

- Hecho: (1) en Hoy, «Puedes gastar» se destaca de un vistazo dentro de «Mi dinero» —fondo suave (verde, o rojo si va en negativo), aire y cifra mayor acotada por ancho de pantalla— sin quitar el total ni el desglose por cuentas y con la misma cifra del forecast; (2) en Semana la etiqueta «Vencido» va debajo del texto del día, así el detalle usa todo el ancho en vez de compartir fila con la pastilla; (3) «Copiar esta semana a la siguiente» pasa al final de la lista, tras la tarjeta de la semana, con su aire de 12px encima; (4) en «Turno o día» el campo Fin (21:00 en su captura) ya no sale con el borde derecho cuadrado: fecha/hora nativas sin apariencia de Safari y radio de 14px como Inicio. Test primero en rojo (`tests/v255.test.mjs`, 6 casos, en rojo antes de cada cambio); expectativas históricas actualizadas explicándolo: versión/caché en 46 archivos y el aire de «Copiar semana» en v254 (antes debajo, ahora encima al ir al final), sin borrar cobertura. v247 archivada (≤8 entradas).
- Hecho (paso manual preparado): `docs/ci-workflow.yml` y `docs/pages-workflow.yml` revisados y al día —fuera un fragmento duplicado y corrupto que había quedado en el de Pages, guardia de suite subida a ≥1013 en ambos, tsc 5.9.3— y el `deploy` preparado sigue dependiendo de `build` y del job `e2e`: sin E2E en verde no se despliega. Copiarlos a `.github/workflows/` sigue siendo paso manual de Adri (403 a la integración); guía paso a paso en la entrega.
- Parcial: suite Node 1013/1013, tsc 5.9.3 limpio, build `dist/` aine-v255 y capturas Hoy/Semana/Turno 320/390/430 claro+oscuro raíz 23px sin desborde. E2E Chromium 58/60: los 2 rojos (v75 Finanzas filas accionables a 320 y v75 Hoy «Lo que viene» alto 112) ya salen igual en v254 hoy, comprobado corriendo esos 2 escenarios sobre el zip v254; no son de este cambio. WebKit no se pudo lanzar en este entorno (no instalado). Falta el veredicto de Adri en su iPhone con su texto grande de estos 4 puntos. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado y barra inferior sin tocar; C2 sin activar; ledger, tombstones y scripts como están. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v254

## iPhone texto grande: fecha/hora, Semana, Movimientos y separadores (Adri)

- Hecho: Adri, tras probar en iPhone: (1) campos de fecha y hora nativos acotados dentro de la hoja (ancho completo, sin ancho intrínseco de Safari y letra acotada por pantalla), para que no se salgan en Bote ni en «Cerrar el día» (ni en Turno); (2) en Semana, «Toca para marcar el día» solo en días sin marcar —un día marcado sin detalle ya no lo enseña— y título/detalle en bloque; (3) en Movimientos el nombre usa todo el ancho de la fila (rejilla: nombre arriba a todo ancho, detalle e importe debajo); (4) separadores más visibles en oscuro y claro, 12px de aire bajo «Copiar esta semana a la siguiente» y borde de Buscar dentro del campo (sombra interior), sin cortarse contra la hoja. Test primero en rojo (`tests/v254.test.mjs`, 5 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v246 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande de estos 4 puntos. Nada declarado «verificado en iPhone».
- No hecho: C2 sin activar; ledger, tombstones, workflows y scripts como están por decisión de Adri; registro público abierto; espejo localStorage intacto; SCHEMA/formato, SQL y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v253

## C5 activado: Pages despliega solo dist/ (Adri)

- Hecho: Adri completó el 2026-12-23, guiado paso a paso, los pasos manuales que faltaban de C5: creó la variable `AINE_PAGES_ACTIONS=true` en GitHub y cambió Settings → Pages → Source a «GitHub Actions». Desde este push, el workflow Pages corre los tests, construye `dist/` y despliega solo eso en la URL de siempre; `tests/`, `docs/` y `experimental/` dejan de servirse en la web (404, lo buscado). En la misma sentada dejó Supabase Authentication → URL Configuration correcto: la Site URL ya era `https://6dtyw25ghp-design.github.io/Aine/` y añadió la misma URL a Redirect URLs, así que el enlace de confirmación de correo ya no cae en 404 (el correo viejo seguirá dando 404; hay que reenviar la confirmación).
- Hecho: documentación al estado real (README, `docs/pages-workflow.yml`, `docs/bloque-c-diseno.md`, `SUPABASE.md`, comentario de `scripts/build.mjs`): C5 activado, rollback intacto (Source otra vez a la rama `main` raíz y borrar la variable). Test primero en rojo (`tests/v253.test.mjs`, 4 casos); expectativas históricas de C5 en curso (v204/v205/v210/v226/v227) y de versión actualizadas explicándolo, sin borrar cobertura. v245 archivada (≤8 entradas).
- Parcial: el workflow real sigue siendo el anterior (build + deploy, sin job e2e ni tsc 5.9.3): copiar los cuerpos preparados de `docs/ci-workflow.yml` y `docs/pages-workflow.yml` a `.github/workflows/` sigue siendo paso manual de Adri cuando quiera (403 a la integración). Falta su veredicto en iPhone de v252/v253 (saldo sin futuros, «Programado», barra fluida y sincronizar ahora tras C3/C5). Nada declarado «verificado en iPhone».
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar (solo su configuración de URL, hecha por Adri). Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v252

## Punto 2 auditoría externa: futuros como Programado (decisión de Adri)

- Hecho (P0-2): Adri decidió «Futuros no cuentan hoy, como Programado». El saldo de cada cuenta, el total y el disponible son los de la fecha efectiva de hoy: un movimiento con fecha futura no cuenta hasta que llega su fecha y se enseña como «Programado» en Finanzas (fila y cuenta), Hoy (desglose), búsqueda y hoja de saldo. Un ingreso futuro ya no sube hoy el saldo ni «Puedes gastar».
- Hecho: un gasto programado dentro del horizonte sí resta en «Puedes gastar», aunque aún no baje el saldo de hoy. Apuntar por adelantado un pago fijo lo pasa de pendiente a programado y resta una sola vez, sin inflar la cifra ni descontarlo dos veces. Una transferencia interna futura no castiga; el neto programado del mes entra en el cierre previsto y un CSV con filas futuras tampoco mueve el saldo de hoy al importar.
- Hecho: tests primero en rojo (`tests/v252.test.mjs`, 6 casos). Expectativas históricas actualizadas explicándolo: saldo a fecha explícita en el total de años de datos (model) y en el scheduled del 31 (v248), y de versión, sin borrar cobertura. v244 archivada (≤8 entradas).
- Parcial: verificación suite Node 998/998 (0 fail/cancelled/skipped), tsc 5.9.3 limpio, E2E Chromium 60/60, build `dist/` aine-v252 y capturas 320/390/430 oscuro+claro raíz 23px (24, sin desborde); falta el veredicto de Adri en su iPhone con su texto grande (saldo de hoy sin futuros, «Programado» visible y «Puedes gastar» restando el gasto del horizonte). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar; barra YouTube sin nombres, iconos iOS fijos, burbuja centrada y trisquel intactos. Dinero en céntimos enteros.
