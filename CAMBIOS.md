<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v237

## Iconos de la barra fijos al seleccionar (Adri)

- Hecho: a petición de Adri («Que los iconos de la barra no cambien cuando estén seleccionados»), cada pestaña lleva un solo icono, siempre el mismo outline iOS (house, calendar, trisquel intacto, creditcard, slider.horizontal.3): fuera el crossfade outline→`.fill` (`.ico-stack`) y el cambio de grosor de trazo al activarse (1.7/1.4 → 1.8, igual que en reposo). La pestaña activa se marca solo con el indicador pastilla y el color, como pidió Adri; barra flotante Material, etiquetas, ripple, fondo opaco y muelle WAAPI intactos. Test primero en rojo (`tests/v237.test.mjs`, 2 casos); expectativas históricas v213/v232/v236 y de versión actualizadas explicándolo, sin borrar cobertura. v229 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (iconos iguales seleccionados o no, indicador y color marcando la activa, fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v236

## Barra flotante con iconos iOS, Material conservado (Adri)

- Hecho: a petición de Adri («Iconos de iOS en la barra y hazla flotante», justo después de la v235 Android), interpretación aplicada: se conserva Material —etiquetas visibles, indicador pastilla 64×32, ripple al tocar, colores tonales azules, fondo 100% opaco sin cristal y muelle WAAPI en el compositor con arrastre con el dedo— y solo cambian las dos cosas pedidas. La barra deja de ir a todo ancho pegada abajo y flota como cápsula separada de los bordes: 12px laterales (con safe-area), hueco inferior `max(12px, safe-area)`, 72px de alto, radio 36 y sombra; anclada por `100dvh` como siempre para que no se mueva entre pestañas.
- Hecho: iconos estilo iOS/SF Symbols con `.fill` en la activa (house, calendar, creditcard —nuevo, sustituye al bolsillo de Finanzas en la barra— y slider.horizontal.3), precargados outline/fill con crossfade como en v232; trisquel de Añadir intacto. Test primero en rojo (`tests/v236.test.mjs`, 2 casos); expectativas históricas de barra/versión actualizadas explicándolo, sin borrar cobertura. v228 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (flotante, iconos iOS, etiquetas enteras y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v235

## Barra inferior Material 3, como Android nativo (Adri)

- Hecho: a petición de Adri («¿Puedes hacer la barra inferior igual que android nativo?»), la barra pasa a Navigation Bar de Material 3: a todo ancho y pegada al borde inferior (no flotante), 80px + safe-area, fondo surface-container 100% opaco sin cristal en ningún estado, indicador pastilla 64×32 tras el icono activo, icono 24px, etiqueta visible de 12px bajo cada icono y ripple Material al tocar desde el punto de contacto. Sustituye a la cápsula flotante iOS (v231-v234), al «sin nombres» de v211 y al círculo de acento de Añadir de v218 (el trisquel va como icono, sin tocar; en Material la etiqueta es parte del componente). Colores tonales azules tipo Google en claro y oscuro.
- Hecho: el indicador sigue viajando con el muelle WAAPI en el compositor y con el dedo (fluidez y opacidad de v234 intactas, solo transform/opacity, interrumpible, clamp dentro); ya no crece como lente ni se apaga tras Añadir. Test primero en rojo (`tests/v235.test.mjs`, 2 casos); expectativas de versión actualizadas explicándolo, sin borrar cobertura. v227 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (aspecto Material, etiquetas enteras y fluidez del indicador). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v234

## Barra opaca sin cristal y muelle en compositor (Adri)

- Hecho: Adri probó v233 en su iPhone y la barra seguía transparentándose o sin ir fluida. Replanteo, no otro parche: fuera el cristal de la barra inferior —sin `backdrop-filter` en ningún estado y fondo sólido 100% opaco (oscuro y claro, reposo/arrastre/hoja/plegable el mismo material; cápsula también sólida)—, porque el intercambio reposo-con-blur/viaje-sin-blur de v232-v233 es lo que Safari enseñaba como transparencia. Se pierde el translúcido a propósito: manda que no se transparente.
- Hecho: el muelle de la cápsula deja el rAF en el hilo principal (competía con el render completo de la pestaña nueva y frenaba el primer tramo) y pasa a keyframes WAAPI muestreados de la misma física (`springFrames`, 120 Hz, clamp siempre, velocidad del dedo heredada, interrumpible desde el estado visual) que corren en el compositor; arranca antes del render de la vista y el re-render no lo reinicia. Sin transición de color en pestañas (pintura por frame); iconos siguen en opacity/transform. Test primero en rojo (`tests/v234.test.mjs`, 3 casos); expectativas v225/v232/v233/ui/ios-reference y de versión actualizadas explicándolo, sin borrar cobertura. v226 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (que ya no se transparente al cambiar de pestaña y que el viaje vaya fluido). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v233

## Barra opaca al cambiar de pestaña (Adri)

- Hecho: Adri mandó vídeo de la v232 («Cada vez que se cambia de pestaña se transparenta»): durante el viaje de la cápsula se leía el texto de detrás a través de la barra. Causa: en v232 el cristal (`backdrop-filter`) se apaga durante todo el movimiento para que Safari no lo repinte por frame, pero el fondo seguía translúcido (.78 en oscuro); sin blur, la transparencia se ve tal cual. Arreglo sin perder fluidez: el blur sigue apagado en movimiento, pero el fondo pasa a casi opaco (.97, mismo tono y brillo especular, oscuro y claro); en reposo la opacidad sube (.78→.90 oscuro, .66→.88 claro) para que al volver el blur al asentar no haya salto de material. La barra compacta, que pierde el blur con plegable/hoja (v225), recibe el mismo fondo casi opaco mientras tanto. Test primero en rojo (`tests/v233.test.mjs`, 3 casos); expectativas de versión ajustadas a v233 explicándolo, sin borrar cobertura. v225 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (que la barra ya no se transparente y siga fluida con su texto grande). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v232

## Barra fluida en Safari e iconos rediseñados (Adri)

- Hecho: Adri probó la v231 en su iPhone («sigue sin ir fluida») y pidió rediseñar los iconos de la barra con el trisquel intacto. Perfil de Safari de la v231 y arreglo sin simplificar la animación: el `backdrop-filter` volvía al soltar el dedo y Safari repintaba el cristal en cada frame del muelle (ahora la clase `moving` lo apaga durante todo el viaje, arrastre y asentamiento, y vuelve solo en reposo); `pointermove` leía `getBoundingClientRect`/`clientWidth` y reescribía clases/aria de las cinco pestañas en cada evento (ahora geometría cacheada medida una vez al agarrar, pintura una vez por frame con la última posición y `paintTabs` solo al cambiar de pestaña); al cruzar de pestaña se parseaba un SVG nuevo con `innerHTML` (ahora outline y fill van precargados apilados y el cambio es crossfade opacity/transform). Muelle, lente 1,07, clamp, háptica y funciones intactos.
- Hecho: iconos de barra rediseñados como set propio coherente (esquinas muy redondas, trazo uniforme, detalle distintivo: puerta en Hoy, puntos de día en Calendario, bolsillo con moneda en Finanzas, mandos en Ajustes con su fill nuevo); trisquel de Añadir sin tocar, 30px y sin nombres visibles como aprobó Adri. Test primero en rojo (`tests/v232.test.mjs`, 3 casos); expectativas históricas de iconos (ui/v213) y de versión ajustadas explicándolo, sin borrar cobertura. v224 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez de la barra e iconos nuevos con su texto grande). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v231

## Barra inferior rediseñada, animación incluida (Adri)

- Hecho: a petición de Adri («Rediseña por completo la barra inferior animación incluida»), la barra se rehace por dentro y por fuera conservando lo aprobado (5 pestañas sin nombres visibles, iconos 30px, activa en acento sobre cápsula clara en oscuro, Añadir círculo de acento 44px con trisquel blanco, barra subida +6px, arrastre manteniendo el dedo, re-tocar sube, aria/teclado). DOM persistente: antes se recreaba en cada render y el muelle nacía de cero; ahora la cápsula viaja con muelle físico interrumpible (rigidez/amortiguación tipo iOS) que hereda la velocidad del dedo al soltar y se puede agarrar a mitad sin salto. La lente al arrastrar crece solo con transform (scale en el mismo translate3d, contado en el clamp para no asomar por Hoy/Ajustes), sin tocar width/height/top por frame y sin backdrop-filter mientras el dedo mueve. Iconos con escala muelle al activarse, háptica al cruzar de pestaña arrastrando donde la plataforma la permite, cristal con borde especular en claro y oscuro, reduced-motion instantáneo. Test primero en rojo (`tests/v231.test.mjs`, 2 casos); expectativas de versión ajustadas a v231. v223 archivada (≤8 entradas).
- Hecho: libre previsto automático de v230 confirmado por Adri («automático bien»); sin cambios ahí.
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez y tacto de la barra con su texto grande). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v230

## Horario del previsto y libre previsto en el calendario (Adri)

- Hecho: a petición de Adri («En el calendario, los días de previsto pon el horario» y «día libre también previsto»), la celda del previsto (Mes y tira «Tu semana») enseña el horario compacto («9–17», «19–3») en vez de las horas («8 h»); con minutos o turno partido va en dos líneas enteras (inicio/fin o tramo/tramo), con la letra acotada por ancho de pantalla y celda más alta (68px Mes, 90px tira) para que a texto grande no se corte. El horario completo sigue en el aria y en la hoja del día; el trabajado sin bote sigue enseñando sus horas y con bote, el importe.
- Hecho: un día libre futuro es un «Libre previsto»: celda «Libre / prev.» con marcador discontinuo, leyenda «Libre prev.», vista Semana, hoja del día, buscador y chip del editor («Libre prev.» si la fecha es futura, también al cambiar la fecha en la hoja) lo nombran así. Sin tipo nuevo en los datos: sigue siendo «libre» y lo previsto se deriva de la fecha; al llegar el día pasa a libre a secas. Sync, formato y SCHEMA intactos. Test primero en rojo (`tests/v230.test.mjs`, 4 casos); expectativas v10/fase0/v219 y de versión ajustadas explicándolo, sin borrar cobertura. v222 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium con raíz 23px a 320/390/402/430 (sin recortes; capturas en el informe de entrega); falta el veredicto de Adri en su iPhone con su tamaño de texto. Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.
