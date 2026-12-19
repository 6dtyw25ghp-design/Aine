<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v196

## fase 4 auditoría v192: datos y robustez

- Hecho: 1) Cuota de localStorage: si el espejo no puede escribirse por cuota, `save()` sigue intentando IndexedDB y solo avisa («No se ha podido guardar») si fallan ambas vías; si IndexedDB aún no ha arrancado, el guardado queda pendiente y se resuelve al iniciar, y si IndexedDB está bloqueado por texto no válido no se sobrescribe nada y el llamante revierte. El espejo localStorage no se retira ni se pisa a medias. Test con cuota simulada (tests/v196.test.mjs). 2) Estado de UI agrupado en un solo objeto con `setUI()` (ui-state.js: pestaña, scrolls, meses, filtros, push/pop, subvista…) migrando los sitios principales de app.js, y restauración de foco/scroll/valores tecleados encapsulada en render-restore.js con tests de comportamiento; las vistas siguen pintando por innerHTML. 3) Lint esc(): todo texto de usuario/importado en el JS servido (ASSETS) solo entra en HTML vía `esc()`, con correcciones de salidas antes crudas (fechas, horas, tipos, periodos, etiquetas aria) y test con payload hostil en Hoy/Calendario/Finanzas/Ajustes; `textContent`/`setAttribute` revisados sin esc() (ya seguros). 4) Lote de tests de fuente convertido a comportamiento: v176 (Hoy pintado), v177 (theme-boot ejecutado), v178 (recuperación IndexedDB), v180/v195 «Ir a un mes» capturando la hoja, v181 dayCell, v182/v190 barra pintada, v183/v185-v189 estructura DOM + geometría real en el escenario E2E nuevo «geometría v180-v195» (barra WhatsApp, lente dentro al arrastrar, 320/raíz 23, horizontal, tema claro/oscuro), v191/v192 arrastre con DOM falso, v193 TAB_ORDER/pendingItems/septiembre pintado, v194 medidas en el E2E v194 ya existente y v195 iconos reales. Test primero en rojo (tests/v196.test.mjs, 14 casos); expectativas ajustadas explicándolo, sin borrar cobertura. Cifras y fórmulas intactas.
- Parcial: punto 2 sin migrar a ui-state el estado local de sync-ui, gestos, hojas, importación CSV, caché de vencidos de Hoy, preferencias y estado interno de app.js (seenTabs, recuperación, SW), ni la pastilla de segmentados a render-restore; punto 4 quedan tests [texto] en ui.test.mjs (48), ios-reference (9), fase4 (4) y archivos v74-v100/v168/v170 e invariantes (CSP, ASSETS, versión, código muerto, huérfanos no servidos design/navigation/overview/interactions/search/profile/demo fuera del lint esc), porque convertirlos enteros no cabe en una versión sin debilitar la suite. Verificación solo en Chromium (suite Node 710/710; tsc@5.9 solo los 3 errores preexistentes storage-adapter/theme-boot; E2E Chromium 50/50; capturas 320/375/390/430 claro/oscuro, subpantallas, hojas y zoom 200 % en aine-v196-capturas); WebKit de Playwright no arranca en este entorno por librerías del sistema y falta el veredicto en el iPhone de Adri.
- No hecho: resto de fases de la auditoría v192 (solo fase 4); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

# Cambios · aine-v195

## fase 3 auditoría v192: diseño y estructura

- Hecho: 1) Hoy: tiles con etiquetas en una línea («Próx. 7 días») e importes en la misma línea base (filas compartidas por subgrid); decisión documentada sin tocar el cálculo: «Próx. 7 días» suma solo gastos de hoy a +7 días, los vencidos no entran, y se rotula «sin vencidos». Menos aire inferior del hero, «Cerrar el día» sigue elevado justo bajo los tiles cuando toca cerrar (franja compacta) y «Venció hace 14 días» en una línea con ancho. Pista de presupuesto visible (--surface3, 8 px, relleno contra pista ≥3:1 en claro y oscuro). Fila de pago unificada en Hoy y Finanzas (icono de tono, texto, importe, «Apuntar», menú) y glifos «⋯»/«›» sustituidos por iconos del set (ellipsis/chevR, también en movimientos). 2) Calendario: una sola página (mes, leyenda, festivos y bolsa arriba) con la analítica (gráficos, año en cifras, listas) en pantalla push «Resumen del año» con fila de entrada, reutilizando push/pop y gesto de borde; «Ir a un mes» solo con selector de año (‹ 2026 ›) y rejilla de 12 meses, sin selector nativo de mes ni chips ±1. 3) Finanzas: gráfico de 6 meses con cuadrícula y valores, gastos con relleno sólido en punta (forma, no solo color), mes atípico con escala recortada, marca e importe real encima y nota; acciones Gasto/Ingreso/Transferencia arriba, tras la navegación de mes. 4) Ajustes: índice estilo iOS con subpantallas push Dinero, Turnos y bote (jornada, contrato, cambio de día, vacaciones y festivos —región, municipio y locales— en un solo sitio), Apariencia, Datos y copia, Cuenta y sincronización y Avanzado; a Avanzado (oculto por defecto) van Diagnóstico, Tombstones, Ledger, Registro de errores, Últimas acciones y Gestos avanzados, sin términos técnicos en la pantalla principal. Ayudas de una línea y el resto tras un icono ⓘ. Test primero en rojo (tests/v195.test.mjs, 9 casos); expectativas de fase2/v10/v11/v74/v88/v89/v94/v98/v180/v193/v194 e ios-reference ajustadas a la nueva estructura, sin borrar tests. Cifras y fórmulas intactas.
- Parcial: verificación solo en Chromium (suite Node 691/691; tsc solo los 3 errores preexistentes; E2E Chromium 49/49; capturas 320/375/390/430 claro/oscuro, subpantallas y zoom 200 % en aine-v195-capturas); WebKit de Playwright no arranca en este entorno por librerías del sistema y falta el veredicto en el iPhone de Adri (tiles con texto grande, push de Ajustes/Resumen y gesto de borde en Safari).
- No hecho: resto de fases de la auditoría v192 (solo fase 3); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

# Cambios · aine-v194

## fase 2 auditoría v192: accesibilidad

- Hecho: 1) Mínimo 12px en el contenido: celdas del calendario («Fes.»/«Lib.»/importe/horas con suelo `max(12px,min(.75rem,3.2vw))`, acotadas por ancho por arriba para que con texto grande no se corte el €), etiquetas del gráfico anual (suelo 12px; a 320 la tarjeta va a sangre y «Ene»…«Dic» caben enteras) y «media €/día» de Este mes (el `<small>` ya no hereda el 0,83em del navegador, 10,8px). Un solo dato por celda ya se cumplía (bote o horas o palabra; el resto va en el aria-label y la hoja de día) y queda fijado con test. 2) Objetivos ≥44: segmentados a 44px de alto (ios.css los bajaba a 32), barras del gráfico anual con zona táctil ampliada por pseudo-elemento (≥44px de ancho; como los pseudos se solapan sobre el centro de la vecina, el clic elige el mes por centro más cercano) y celdas de día/tira semanal ≥44px reales a 320 (44,3 y 44,0px medidos: a ≤380 el contenido cede aire lateral y a ≤340 las tarjetas de calendario y trabajo van a sangre). 3) Contraste: el azul de botón en oscuro pasa de #0a84ff a #0066d6 (blanco de 3,65 a 5,42:1) en «Cerrar el día», «Exportar», círculo de hoy y todo relleno `--ios-fill`; el medidor E2E ya no exime el blanco sobre azul y el escenario de contraste de las 4 pestañas (oscuro y claro) pasa sin exenciones. 4) Encabezados sin saltos: los H3 de Finanzas son H2 con el mismo aspecto y Ajustes tiene un único grupo «Dinero» (enlaces a Finanzas y ajustes de dinero fusionados en su sitio de siempre). 5) Segmentados de Ajustes y Finanzas con `aria-pressed` en el HTML de la vista y grupo con nombre en Finanzas (app.js ya lo sincronizaba al pintar). 6) Test E2E nuevo que falla si hay botón/enlace/campo visible sin nombre accesible en las 4 pestañas y la hoja Añadir. Test primero en rojo (tests/v194.test.mjs, 8 casos, 7 en rojo); expectativas de v87/v175/v180/v181/v187/v190/v193 ajustadas a lo corregido, sin borrar tests. Cifras y fórmulas intactas.
- Parcial: verificación solo en Chromium (suite Node 682/682; tsc solo los 3 errores preexistentes; E2E Chromium 49/49, con el rojo preexistente del barrido a 320 resuelto: «Fes.» ya mide 12px); WebKit de Playwright no arranca en este entorno por librerías del sistema y falta el veredicto en el iPhone de Adri. La etiqueta de la barra inferior a 320 sigue acotada por ancho (10,88px) para no elipsar «Calendario» —la barra no se toca salvo objetivo táctil, que cumple— y a ≥353px ya mide 12px.
- No hecho: resto de fases de la auditoría v192 (solo fase 2); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

# Cambios · aine-v193

## fase 1 auditoría v192: correcciones rápidas

- Hecho: 1) Plurales: «1 día natural/laborable» concuerda con el número (bolsa y confirmación de vacaciones por rango, helper `diasConModo` en util.js) y «1 apuntado / N apuntados» en Ajustes de bolsa. 2) Movimientos del bote sin repetir «Bote»: si título y categoría coinciden se omiten la categoría y el prefijo «Bote cobrado ·» (la fila queda «Bote / Efectivo»); en bote mixto la categoría tampoco se repite tras el prefijo. 3) Bolsa de horas sin «saldo a …» duplicado (queda una vez, en la línea de la jornada) y vacaciones del año mostrado, sin la heurística que saltaba al año siguiente: si solo hay vacaciones marcadas en el año siguiente, aviso explícito. 4) «Sep» en toda la app (Intl daba «sept»: normalizado en `fmtDate` y en las marcas directas de Calendario, Finanzas, Ajustes y sync) y «Transferencia» en toda la app en vez de «Mover» visible (acción rápida de Finanzas, hoja y segmentado de Nuevo gasto, design.js; el `data-kind="mover"` interno no cambia). 5) Fuera el ternario de ramas idénticas de festivosFold, el bloque `let main=''; {…}`, el parámetro muerto de `pendingItems` y la constante de pestañas repetida (una sola: `TAB_ORDER` en constants.js, usada por app.js y gestures.js). 6) Fuera «Bienvenido, Adri.» fijo (toast «Áine está lista.») y el onboarding termina con 0 días de vacaciones o el campo vacío (validado antes de tocar saldos). 7) Detalle de «Entra» y previsión de bote visibles como línea secundaria en Finanzas, ya no solo en `.visually-hidden`. Test primero en rojo (tests/v193.test.mjs, 9 casos); expectativas de v96 e ios-reference ajustadas a la nueva estructura/texto, sin borrar tests. Cifras y fórmulas intactas.
- Parcial: verificación solo en Chromium (suite Node 674/674; tsc solo los 3 errores preexistentes; E2E Chromium 46/47, con el mismo rojo preexistente de v192 en el barrido a 320 —«Fes.» a 10,24px por el acotado de v190—, ajeno a esta fase); WebKit de Playwright no arranca en este entorno por librerías del sistema y falta el veredicto en el iPhone de Adri.
- No hecho: resto de fases de la auditoría v192 (solo fase 1); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

# Cambios · aine-v192

## la burbuja ya no se sale por Ajustes en Safari

- Hecho: vídeo de Adri en v191 —la burbuja seguía saliendo por Ajustes en su iPhone aunque en Chromium quedaba dentro—. La composición de la propiedad individual `translate` con `scale` no es fiable en Safari (la traslación puede salir multiplicada por la lente, como en v190) y `overflow-x:clip` tampoco garantiza el recorte allí. Ahora la lente crece por ancho/alto reales (ancho 1,24× en JS, alto 73pt en CSS) y se mueve con un único `transform:translate3d`, sin propiedades individuales que componer en otro orden; el centro sigue 1:1 con el dedo y el límite lateral cuenta el ancho real de la lente. Test primero en rojo; sonda del gesto completo en Chromium (402 raíz 20/23 y 320 raíz 23, arrastrar Hoy→Ajustes manteniendo y soltar): salida máxima −2px, siempre dentro, lente 87×73 a 402.
- Parcial: falta verificar en el iPhone de Adri; si aún se sale, puede ser que siga en v191 sin aceptar la actualización.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v191

## la burbuja de la barra ya no se sale por Ajustes

- Hecho: captura de Adri en v190 —al deslizar hasta Ajustes la burbuja se salía por la derecha—. Causa raíz medida en Chromium (402px, raíz 23): la cápsula se movía con `transform:translate3d(289px)` y la lente con la propiedad `scale:1,24`, y el navegador multiplica también la traslación por ese scale (289×1,24): asomaba 67px y viajaba por delante del dedo; el límite de v184 era correcto en papel pero no en pantalla. Ahora la cápsula se mueve con la propiedad individual `translate` (la traslación no se escala, lente centrada en su sitio), `currentTranslate` la lee para re-agarrar sin salto, el muelle anima `translate`, al asentarse en un extremo se limita mientras la lente se encoge y luego relaja a reposo exacto, y la barra recorta solo en X como garantía (la lente sigue sobresaliendo por arriba/abajo). Test primero en rojo; sonda del gesto completo (arrastre Hoy→Ajustes manteniendo, soltar, toques a ambos extremos) a 402 raíz 20/23 y 320 raíz 23: salida máxima −2px, siempre dentro.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v190

## texto grande: altos de línea restantes y «Calendario» entero a 320

- Hecho: sonda de superficies no cubiertas (844×390 raíz 23 oscuro y raíz 16 claro, 402/320 raíz 23 claro; 33 superficies: pestañas, Buscar, detalle de Hoy, Cerrar día, Añadir y sus seis hojas, mes/día/bolsa/vacaciones de Calendario, pago fijo/fecha exacta/cuenta/categoría/filtros/movimiento de Finanzas y Ajustes con Cuentas/Presupuestos/Categorías, Entrar, Crear cuenta e importar): sin salidas de pantalla ni desbordes. Quedaban los altos de línea fijos que v189 no tocó, recortando o pegando líneas a raíz 23: etiqueta de barra con `line-height:1` heredado (17,25px de fuente en línea de 17,25 en horizontal, descendentes de «Hoy»/«Ajustes» recortados por el `overflow:hidden`) pasa a 1.18; «Fes.»/«Lib.» del calendario a 17,25px en línea de 12px: palabra acotada por ancho `min(.75rem,3.2vw)` como el importe y línea `max(12px,1.15em)`; título/detalle de las filas de Hoy (21,6px en líneas de 20/18) y título de la hoja de día a `max(px,em)`, mismo valor a tamaño normal. A 320/raíz 23 «Calendario» se elipsaba (61px en columna de 56 a 12px): acotada a 3.4vw y cabe entera, también a 340. Test primero en rojo; sonda repetida sin recortes ni salidas y body exacto.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v189

## horizontal: hoja de día dentro de pantalla

- Hecho: sonda nueva a 844×390 (raíz 16 y 23) y claro 402/320 raíz 23 en pestañas, hoja de día, Añadir y Nuevo gasto. En horizontal la hoja de día salía por arriba (top −30, asa fuera de pantalla) porque su `min-height:420px` supera los 390px de alto: ahora `min(420px,100dvh−12px)`, queda a top 12 con el asa visible y el contenido con scroll. Los altos de línea fijos en px (título 41, importe de Hoy 50, importe de hoja 64, Bienvenida 38) recortaban con texto grande —importe de Hoy a 63px en línea de 50px a raíz 23 en horizontal—: pasan a `max(px,em)`, mismo valor a tamaño normal y crecen con Dynamic Type. Test primero en rojo; sonda repetida sin salidas ni recortes nuevos (solo paneles del carrusel fuera de pantalla).
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v188

## 320px con texto grande: hoja de día y resumen sin desbordes

- Hecho: sonda a 402/320px con raíz 20/23px en hoja de día, Añadir turno (seguido y partido), resumen de Calendario, Finanzas completa y Ajustes>Cuentas/Presupuestos/Categorías; a 402 todo limpio (barra y gráfico ya en v187). A 320/raíz 23: título de la hoja de día letra a letra entre Anterior/Siguiente (botones y título acotados a ≤360px), «Vacaciones por rango» fuera de pantalla con body a 344px (la fila de botones ahora envuelve), botón de búsqueda de Calendario fuera (título acotado `min(2.125rem,11vw)`), importe semanal del gráfico recortado (acotado por ancho), etiqueta de barra elipsada a 16,5px (acotada a 12px exactos a 320) y tabla `visually-hidden` de Finanzas ensanchando el body otra vez (`white-space:normal`, sigue legible para lector de pantalla). Test primero en rojo; sonda repetida sin desbordes ni recortes y body exacto en todas las superficies.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v187

## texto grande: barra y gráfico sin solapar

- Hecho: sonda 320px/raíz 20px y 402px/raíz 23px en pestañas, hojas y subvistas. A 320 con texto grande «Calendario» y «Añadir» se solapaban en la barra inferior (el clamp de la etiqueta tenía mínimo en rem, que crece con Dynamic Type, y el span llevaba overflow:visible): etiqueta a min(.75rem,3.4vw) con elipsis de seguridad, sin cambio a 390-402px. «Mar»/«May»/«Ago»/«Nov» se cortaban en el gráfico anual (.625rem en columna de ~20px): min(.625rem,2.8vw). Test primero en rojo; sonda repetida sin recortes (solo paneles del carrusel fuera de pantalla).
- Parcial: a 320px con texto grande «Calendario»/«Finanzas» se elipsan en la barra en vez de solaparse; falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v186

## texto grande: título de hoja sin elipsis

- Hecho: sonda a 402px con raíz 23px en hojas Añadir: «Nuevo gasto» y «Nuevo ingreso» salían «Nuevo …» entre Cancelar y Guardar (nowrap + ellipsis en `.sheet-nav h2`). El título ahora envuelve con `overflow-wrap:anywhere` y la rejilla de la cabecera acota la columna central (`minmax(0,1fr)`), sin tocar cifras. Test primero en rojo.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v185

## texto grande: «Este mes» y tabla oculta

- Hecho: sonda a 402px con raíz 20/23px en pestañas y hojas Añadir/Gasto. A 23px el importe de Ingresos de «Este mes» («+1.508,60 €») se cortaba: rem + nowrap en columna estrecha; ahora acotado por ancho `min(1rem,4vw)`, como los tiles de v183. La tabla `visually-hidden` de Finanzas ignoraba `width:1px` y ensanchaba el body a 482px; contenida con `table-layout:fixed;max-width:1px` (sigue legible para lector de pantalla). Test primero en rojo; sonda repetida sin desbordes y body a 402px en las cuatro pestañas.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.
