<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v295

## Sonda coherente y prewarm que llega (captura Fluidez v294: Hoy 104 ms con componentes a cero)

Hecho:
- La captura no era una medida v294 interpretable: 104 ≠ 0 + 0.
  La clave de Fluidez no cambió entre versiones y las filas v293
  (sin dedo/handler) se pintaban en v294 con esos campos a cero.
  Sonda v2 con clave nueva: filas viejas descartadas, nunca ceros
  fabricados.
- Sonda fiable: un solo reloj (performance.now al ejecutar),
  marcas pointerdown → handler → DOM listo → paint (segundo rAF
  tras el DOM), origen, cache hit/miss, nodos, handler total y
  longtask si el navegador lo expone. Sin event.timeStamp ni
  timestamp de rAF, que puede ser anterior a un handler largo.
- Causa probable del 104/36 real de fondo: schedulePrewarm se
  reiniciaba con clearTimeout en cada render, así que navegando
  seguido el prewarm no llegaba; la firma de Hoy/Ajustes incluía
  el texto de sync (formateado en cada keyFor y cambiante sin
  tocar datos), invalidando la caché; la capa caliente era
  opacity 0 + contain strict, que Safari puede no rasterizar.
- Arreglo: prewarm sin reinicio (80 ms, slices 16 ms), firma sin
  texto de sync (se refresca al sacar la vista), capa caliente
  compositable con paint verificado a dos rAF, binds diferidos
  a idle tras la animación (antes a 380 ms, dentro del recorrido).
- Test en rojo primero (tests/v295.test.mjs, 3 casos); v287
  archivada (≤8 entradas).

Parcial:
- Veredicto en iPhone pendiente. Filas esperadas v295: origen,
  cache hit/miss, nodos y dedo→handler + handler→DOM +
  DOM→paint sumando el primer frame. Si Hoy sigue alto con
  cache hit, el resto está en DOM→paint; si es miss, en handler.

No hecho:
- Datos, formato, cifras, sync, Supabase/SQL, ledger,
  workflows y degradado superior sin tocar.

# Cambios · aine-v294

## Primer frame sin espera (captura Fluidez de Adri en v293: «Yo lo sigo notando todo con lag»)

Hecho:
- Lectura de su iPhone: durante la animación casi no hay frames
  graves (>34 ms: 0-1; peor 17-43 ms), el lag es el arranque:
  primer frame 30-48 ms en pestañas, Añadir y push Dinero.
- Causas: la sonda nacía en pointerup/click y esperaba al
  segundo rAF (sumaba un frame); el prewarm se cancelaba en
  cada pointerdown y tardaba 1,6 s en arrancar, así que en uso
  seguido la caché estaba vacía; las vistas precalentadas vivían
  desmontadas (layout/pintura al insertar); navegar capturaba
  tecleados y segmentados de la vista saliente; los binds se
  diferían al frame 2-3 compitiendo con el arranque; la barra
  medía geometría (layout forzado) en cada pointerdown; las
  hojas montaban binds pesados antes del primer frame.
- Arreglo: sonda desde pointerdown separando dedo→handler y
  handler→frame, primer rAF, >25 ms y Hz estimado; prewarm a
  350 ms, slices de 80 ms, sin cancelarse al tocar e incluye
  Avanzado; precalentadas montadas inertes fuera de pantalla;
  navegación sin captura saliente; binds tras la animación;
  geometría de barra cacheada; hojas animan y montan después;
  resaltado al tocar inmediato.
- Test en rojo primero (tests/v294.test.mjs, 4 casos). v286
  archivada (≤8 entradas).

Parcial:
- Veredicto en iPhone pendiente: debe bajar handler→frame y
  el primer frame total; si sigue, las filas nuevas de
  Fluidez dicen si manda dedo→handler o handler→frame.

No hecho:
- Datos, formato, cifras, sync, Supabase/SQL, ledger,
  workflows y degradado superior sin tocar.

# Cambios · aine-v293

## Fluidez arquitectónica: vistas retenidas/precalentadas y diagnóstico (Adri: «Las animaciones siguen sin ir fluidas»)

Hecho:
- Causa medida (Chromium, 402×874, raíz 23px, CPU ×6, datos
  realistas +900 movimientos): cada apertura reconstruía la
  página entera con innerHTML en el tap. Hoy→Calendario
  218 ms síncronos y 984 nodos; Calendario→Finanzas 311 ms y
  2.057 nodos (120 filas swipe ≈15 nodos cada una); Ajustes
  construía las seis subpantallas aunque solo se viera una;
  el título compacto escribía variables CSS por frame de
  scroll y un render de sync podía caer en mitad de la
  animación.
- Vistas retenidas y precalentadas en reposo (nav-cache.js):
  pestañas y subpantallas de Ajustes se preparan en idle, una
  por slice y solo sin interacción reciente; abrir intercambia
  el nodo ya pintado. Invalidación por época al guardar datos
  y por firma de UI por pestaña: nunca resucita cifras viejas.
- Ajustes construye solo la subpantalla visible; Finanzas abre
  con 30 filas (amplía de 60 en 60) y gráfico/categorías/
  resúmenes plegados se montan al abrir el plegable, igual que
  el Resumen del año de Calendario. Índice día→turno/bote una
  vez por pintado en vez de buscar por celda.
- Durante la animación: cero render de datos (sync diferido y
  coalescido sin perder el guardado durable), cero variables
  CSS por frame (título compacto con opacity/transform
  directos y dedupe), cristal de la barra apagado también al
  hacer scroll, blur del menú contextual apagado mientras la
  hoja se mueve y will-change solo durante el movimiento.
- Diagnóstico «Fluidez» en Ajustes → Avanzado → Diagnóstico:
  toque→primer frame, frames >16/>34 ms y peor frame por
  ruta técnica, solo en este aparato y sin datos personales.
- Medido después (mismo perfil): Calendario 396 nodos,
  Finanzas 758 nodos/49 KB de HTML (antes 2.057/126 KB),
  trabajo síncrono del tap reducido en todas las aperturas.
  Chromium con CPU ×6 no certifica el iPhone: queda el
  veredicto de Adri y, si sigue mal, la fila «Fluidez».
- app.js vuelve bajo su límite extrayendo nav-cache.js,
  chrome.js y el cableado del probe; test en rojo primero
  (`tests/v293.test.mjs`, 6 casos). v285 archivada (≤8).

Parcial:
- Veredicto en iPhone pendiente. El cristal de la barra sobre
  scroll y el degradado inferior aprobado siguen siendo el
  coste de composición restante; cambiarlos sería cambiar el
  aspecto que Adri fijó, no una optimización invisible.

No hecho:
- Datos, formato, cifras, sync, Supabase/SQL, ledger,
  workflows y degradado superior sin tocar.

# Cambios · aine-v292

## Abrir sin lag: nodo real en push/pop y hojas WAAPI (vídeo de Adri sobre v291: «se ve fatal», «la mayoría no son smooth», «cada vez que abro algo va como con lag»)

Hecho:
- Causa raíz del vacío negro y del lag al abrir: push/pop clonaba
  el DOM entero de la vista saliente en el tap (y otra vez para el
  gesto atrás); el clon nacía sin rasterizar en Safari y el primer
  frame enseñaba negro a la izquierda mientras la entrante ya
  corría. Ahora la saliente es el nodo real ya pintado, movido a
  la capa de navegación, y queda retenido para el gesto atrás.
- La animación de navegación arranca nada más existir la entrante,
  antes de atar gestos/plegables/grupos, que se difieren a tras el
  primer frame con guarda de generación.
- Hojas: entrada WAAPI lanzada al final del montaje (antes CSS
  animation desde el innerHTML: el reloj corría durante el montaje
  y el primer frame ya iba a mitad). Scrim igual. Cierre solo WAAPI.
- Muelle de la barra arranca antes del render de la pestaña nueva.
- Sin backdrop-filter de la barra mientras hay push/pop, hoja o
  plegable en movimiento (fondo opaco del mismo tono): Safari no
  repinta el cristal sobre contenido móvil en cada frame.
- Segmentado: la etiqueta ya no desborda sobre la opción vecina
  (ellipsis, como iOS). Fuera contain:paint de las capas nav.

Parcial:
- Veredicto en iPhone de Adri pendiente: Chromium no certifica la
  sensación en su aparato. No se afirma igual/smooth hasta que él
  lo pruebe.

No hecho:
- Datos, formato, sync, Supabase/SQL, ledger sin tocar.

# Cambios · aine-v291

## P0 de la auditoría de animaciones (atrás con scroll, borde obsoleto, hojas)

Hecho:
- Handler de gesto de borde limpio en cada render sin subvista:
  en la raíz ya no arrastra la página ni dispara un pop fantasma.
- Barra compacta en subpantalla de Ajustes con «‹ Ajustes» y el
  título de la subpantalla: atrás visible y tocable con scroll.
- Arrastre de hoja sin salto de enganche (se resta el slop) y
  decisión por proyección con velocidad, como iOS; velocidad
  hacia arriba cancela aunque se haya bajado mucho.
- Cambiar de día en la hoja desliza en su dirección (300 ms);
  encadenar hojas mantiene el scrim fijo, sin desvanecerse y
  volver. Toque en la zona de la barra de estado sube arriba.

Parcial:
- Veredicto en iPhone pendiente; pila de hojas con push interno
  y detents reales quedan anotados, no vendidos como iguales.

No hecho:
- Datos, formato, sync, Supabase/SQL, ledger sin tocar.

# Cambios · aine-v290

## Animaciones iguales a iOS nativo (Adri: «igual, no parecido»; sobre todo ir hacia atrás)

Hecho:
- Inventario completo revisado una a una: push/pop con botón y
  gesto de borde, cambio de pestaña y pastilla de la barra,
  pulsación larga, hojas abrir/cerrar/arrastrar y encadenadas,
  menús contextuales y confirmaciones, segmentados, plegables
  (Tu semana incluida), swipe de mes y de filas, toast y banner
  de actualización, título compacto, scroll-to-top, press
  states, interruptores, búsqueda, onboarding y sync.
- Atrás, causa del salto: el gesto movía la página sin vista
  anterior debajo y al soltar se borraba el transform y el pop
  nacía de cero. Ahora la vista anterior (foto del push) espera
  debajo con paralaje −30 % y velo del 25 % que se retira con el
  progreso, la actual sigue al dedo 1:1 con sombra de borde, se
  decide por proyección (posición + velocidad) y el pop continúa
  desde la posición y velocidad del dedo con duración de lo que
  queda (350 ms la transición completa, curva iOS). Cancelar
  devuelve ambas vistas a su sitio.
- Valores nativos en el resto: hoja modal 350 ms y cierre
  300 ms con la curva de navegación (antes 320/280 con ease-in),
  menú contextual 300/250 ms, arrastre de hoja que asienta según
  velocidad, segmentado e interruptor con muelle de 300 ms e
  interruptor con geometría UISwitch (51×31, pomo 27, recorrido
  20) y FLIP tras el render, plegables 250–380 ms, paging de mes por mitad o velocidad,
  pulsación larga 500 ms, toast 350/250 ms, búsqueda sin doble
  entrada, filas y botones que se resaltan/atenúan sin encogerse
  (iOS no escala filas), indicador de actividad en la píldora de
  sincronización y muelle de la pastilla con respuesta iOS.
- Test en rojo primero (tests/v290.test.mjs); tests que fijaban
  el mecanismo defectuoso actualizados sin borrar cobertura.

Parcial:
- Veredicto en su iPhone pendiente. Igual en parámetros y
  comportamiento; el límite físico de una PWA (sin el compositor
  ni los gestos del sistema de UIKit) puede hacer que la
  sensación no sea idéntica a una app nativa en su aparato.
- Flechas de mes/semana y colapso de fila al borrar siguen sin
  paginar/colapsar como el gesto; anotado, no vendido como igual.

No hecho:
- Datos, formato, sync, Supabase/SQL producción, cifrado,
  ledger y tombstones sin tocar.

# Cambios · aine-v289

## Título ligado al scroll, sin hueco ni recorte (Adri: degradado arreglado, «se ve mal la animación»)

Hecho:
- Causa, del vídeo de Adri (Finanzas y Hoy, scroll arriba/abajo):
  la compacta entraba con umbral binario a 72px y transición
  temporal de 250ms desacoplada del dedo. Al bajar, el título
  grande ya se había ido y la compacta aún bajaba (fotogramas
  sin título); al volver, la compacta tardaba en salir y tapaba/
  recortaba el título grande. Al cambiar de pestaña con scroll
  pasaba igual sobre el título nuevo.
- Arreglo por causa, sin quitar el efecto: fundido secuencial
  ligado a la posición de scroll, como iOS. El título grande se
  apaga entre 12 y 48px y el compacto entra entre 36 y 72px
  (compactTitleProgress en render-restore.js, smoothstep);
  nunca conviven plenos y volver arriba deshace el fundido al
  ritmo del dedo, sin cola temporal. Variables --compact-p/
  --large-p en los propios elementos, no en :root.
- Sincronía en el mismo frame al repintar/cambiar de pestaña
  (syncCompact en renderInner tras fijar el scroll); compacta
  inerte hasta estar plena; movimiento reducido: cambio seco.
- Banda #top-edge y compacta del color literal de la página de
  v288 intactas: a fundido completo la barra es sólida, sin
  blur ni degradado nuevos.
- Test en rojo primero (tests/v289.test.mjs, 5 casos).

Parcial:
- Veredicto en su iPhone pendiente: publicada para que pruebe
  scroll en Finanzas y Hoy y cambio de pestaña con scroll. Los
  fotogramas del vídeo se reprodujeron en local; Chromium no
  certifica la sensación en su iPhone.

No hecho:
- Datos, formato, sync, Supabase/SQL producción, cifrado,
  ledger y tombstones sin tocar.

# Cambios · aine-v288

## Banda superior sin gate frágil y diagnóstico del borde (Adri: reinstaló el icono y el degradado sigue)

Hecho:
- La banda #top-edge se pinta siempre, también en Safari, sobre
  el padding vacío (contenido a safe+22): ya no depende de la
  marca html[data-standalone=1] puesta una vez en theme-boot
  dentro de un try/catch sin fallback, que sin marca la dejaba
  a alto 0 y WebKit pintaba su blur de borde. Alto
  max(safe-area-inset-top,18px), fondo literal opaco por tema
  (#000 oscuro, #f2f2f7 claro, no var(--bg)), pointer-events
  auto, opacity 1, visibility visible, transform none, z 47
  bajo la compacta y las hojas.
- Barra compacta al scroll del color literal de la página por
  tema, sin backdrop, sombra ni degradado (antes rgb(28,28,30),
  distinto de --bg #000); hairline y animación intactas, oculta
  en reposo.
- Re-marca standalone en app.js (applyTheme, cada render)
  además de theme-boot.
- Diagnóstico en Ajustes → Avanzado → Diagnóstico, fila «Borde
  superior»: versión, data-standalone, navigator.standalone,
  display-mode standalone, safe-area-inset-top medido con
  sonda env(), meta status-bar-style, rect y fondo computado
  de #top-edge, elementFromPoint en el centro a 4px e
  innerHeight. Sin datos personales.
- Test en rojo primero (tests/v288.test.mjs, 5 casos);
  adaptados v285/v287/v233/v94 a la banda sin gate y a la
  compacta literal.

Parcial:
- Veredicto en su iPhone (iOS 27.2.1) pendiente: solo tiene
  que actualizar a v288, sin reinstalar el icono otra vez. Si
  el degradado sigue, la fila «Borde superior» dice qué detecta
  la app en su aparato; el siguiente paso sería actualizar iOS
  (27.3 reduce el blur pronunciado, sin garantía de cero).

No hecho:
- Datos, formato, sync, Supabase/SQL producción, cifrado,
  ledger y tombstones sin tocar.
