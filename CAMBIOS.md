<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v299

## Lo borrado no resucita al sincronizar (Adri: «Arregla que lo borrado no resucite al sincronizar»)

Hecho:
- Tombstones por entrada (`entryTombstones`) + marca por
  entrada (`entryUpdatedAt`), campos opcionales separados
  de `tombstones` dentro de aine-data-v1/schema 2: una
  Áine antigua no los lee como dato dañado ni bloquea el
  guardado, y no se toca SQL, producción, workflows ni
  ledger (sigue en observación, sin activar).
- Cubren presupuestos, categorías (renombrar borra nombre
  y sobre antiguos), festivos locales, meses omitidos,
  meses apuntados y pago programado apuntado; cuentas,
  movimientos, bote, turnos, recurrentes, programados y
  bolsa ya tenían tombstone de fila, y los ajustes
  escalares borrados se propagan por su marca de clave.
- Al guardar, el diff sella solo la entrada creada/editada
  y crea tombstone al borrarla. Legado sin marca se
  rellena con la marca antigua de su clave/fila, nunca con
  «ahora». Al fusionar, el borrado gana a la copia vieja y
  a ediciones de otra entrada; recrear/editar esa misma
  entrada después, o deshacer el borrado, gana al
  tombstone. Importar una copia antigua no la marca como
  editada ahora, así que no gana a un borrado posterior.
- Copias/import/export/cifrado E2E conservan los campos
  (viajan dentro del estado); validación con informe de
  descartes, topes duros (20.000 tombstones de entrada,
  50.000 marcas) y sin purga por antigüedad: purgar por
  edad reabriría la resurrección en un aparato que vuelve
  tarde. Si una fusión supera el tope, sync la marca
  oversized y no la aplica en silencio.

Parcial:
- Aparato viejo sin soporte (v298 o anterior): ignora los
  campos nuevos al reconstruir y, si sube, la nube los
  pierde; una entrada borrada en el nuevo puede reaparecer
  hasta que un aparato nuevo vuelva a fusionar con su
  tombstone y lo reaplique. No borra datos ni bloquea,
  pero la garantía completa exige actualizar todos los
  aparatos. Restaurar explícitamente una copia antigua
  («este aparato») también puede traer de vuelta lo
  borrado después de esa copia: es la elección de
  restaurar, con copia previa de lo sustituido.
- Veredicto iPhone de fluidez/animaciones v298 sigue
  pendiente de Adri; esta versión no toca interfaz.

No hecho:
- Ledger, SQL/producción y workflows: sin tocar, como
  estaba decidido. Cifras y reglas financieras: intactas.

# Cambios · aine-v298

## Vuelta a animaciones iOS + pulido de código + auditoría general (Adri: «Vuelve a las animaciones de iOS», «Déjalas perfectas», «Y pule el código», «Y busca fallos en general», «Deja la app perfecta»)

Hecho:
- Movimiento iOS nativo, fuera Pixel/Material: curva UIKit
  cubic-bezier(0.32,0.72,0,1) en tokens CSS/JS; push/pop
  350 ms, entrante desde el ancho entero, saliente a −30 %,
  velo 25 % y sombra de borde, sin escala/radio/opacidad de
  página. Gesto atrás 1:1 con el dedo, continuación y
  cancelación desde la posición visual, decisión por
  proyección. Pestañas con cambio inmediato iOS (sin
  fade-through ni escala) y muelle de la barra YouTube
  intacto. Hojas iOS: normal 350 ms, cierre 300, contexto
  300/250 con escala .95, encadenada 300 con fundido,
  arrastre/detents/proyección conservados; container
  transform y ripple eliminados, highlight iOS. Segmentado
  y switch 250 ms en los tres sitios; plegables sin
  shared-axis (clip+fundido+FLIP, 250–350 ms); swipes con
  topes iOS; toast 300/250 sin escala; press sin encoger
  (opacidad/fondo); título compacto, búsqueda, onboarding
  y sync revisados con valores iOS. Arquitectura fluida
  v296/v297 conservada (keep-alive, FLIP, intent-prefetch).
- Pulido de código: motion.js de 95 a 16 líneas (tokens iOS
  únicos); lectura de layout en cada pointerdown eliminada
  (resto del container transform); 7 keyframes muertos,
  CSS muerto (.balance-row, .overdue-label, .tab-btn/.tab-ico),
  variables sin uso y PASSPHRASE_BITS fuera; 5 exports
  internos de model.js des-exportados (unused-exports: 0).
- Fallos generales corregidos con test rojo: importar una
  fila «Bote» en gasto ya no entra como ingreso ni pisa en
  silencio un bote existente con otro importe (avisa y no
  entra nada); parsers rechazan doble divisa («€12€») y
  signo contradictorio («+12-»); recurringStatus fuera de
  vigencia (antes del ancla / tras el fin) ya no dice
  «vencido».

Parcial:
- Veredicto iPhone pendiente: fluidez e igualdad con iOS
  solo las confirma Adri en su aparato. Merge por entrada
  sin tombstones (borrar presupuesto/categoría puede
  resucitar desde otro aparato) sigue parcial conocido:
  requiere diseño, no parche. Semántica de futuro dentro
  del mes en resúmenes y bote pendiente antiguo en el
  cierre: decisión de Adri, sin tocar cifras.

No hecho:
- Datos, formato, cifras, sync, SQL/RLS, ledger, workflows
  y degradado sin tocar. No se declara la app perfecta
  absoluta sin el veredicto en iPhone.

# Cambios · aine-v297

## Correcciones de auditoría v296: cierre sin salto y keep-alive en su caja

Hecho:
- Plegables: altura final fijada una vez al empezar (cerrar ya
  no salta al quitar open), FLIP de hermanos de ancestros
  hasta la raíz de scroll e interrupción desde el clip visual.
- Keep-alive dentro de la caja de #app (absolute, mismo
  padding), no fixed a viewport; época validada por página al
  usarla sin reconstruir todo en idle.
- Push/pop: la página saliente vuelve a keep-alive al acabar
  la transición. Fade-through secuencial (salida 90 ms +
  entrada 210 ms con delay). Predictive back con traslación
  Pixel (ancho/20−8). Ripple cancelable al arrastrar/scroll.

Parcial:
- Veredicto iPhone pendiente; límites PWA de v296 intactos.

No hecho:
- Datos, formato, cifras, sync, SQL, ledger y workflows.

# Cambios · aine-v296

## Keep-alive + movimiento Pixel/Material 3 (Adri: «cuando despliegas algo va a tirones»; «animaciones de android puro, como si fuera un pixel»)

Hecho:
- Causa de tirones al desplegar: plegables animaban height/layout
  por frame, cuerpos pesados se montaban al abrir, la barra
  repintaba backdrop-filter y binds/render competían con la
  animación.
- Keep-alive en DOM ligero dentro de #app (sin shadow DOM):
  visibility:hidden + inert + aria-hidden, misma caja, LRU 10,
  época por página/stale sin vaciado total, scheduler idle con
  deadline, intent-prefetch en pointerdown y sync refrescado
  sin rebuild. Queries de render acotadas a página activa.
- Plegables compositables: clip-path + transform + opacity,
  FLIP de hermanos, interrumpibles, contenido lazy pre-montado
  en idle; cero height/layout por frame (también viewport de
  Calendario). content-visibility bajo pliegue/listas.
- dispatch persist:false sin snapshot JSON entero; Añadir usa
  workElevation puro sin homeModel; guardar no repinta antes
  de cerrar hoja; encadenadas sin espera muerta de 255 ms.
- Pixel/Material 3: emphasized cubic-bezier(0.2,0,0,1) y
  variantes, duraciones Material, fade-through 300 ms en
  pestañas, shared-axis X 30 px push/pop, predictive back con
  escala 1→0.90/traslación/radio, container transform de hojas
  desde origen, ripple delegado fuera de barra YouTube.
  Blur de barra apagado en todo movimiento/despliegue.

Parcial:
- Veredicto iPhone pendiente; Chromium no certifica Safari.
  Hojas reutilizan shell por apertura (contenido se reemplaza)
  y container transform aproxima Material en PWA: sin
  predictive-back del sistema ni ripple nativo Android.

No hecho:
- Datos, formato, cifras, sync, Supabase/SQL, ledger,
  workflows y degradado superior sin tocar.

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
