<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v303

## Arranque al apoyar: pointerdown, keep-alive rasterizado y sonda schema 3

Hecho:
- Sonda v302 de Adri (hoy primer frame 173 ms, cache hit, dedo→handler
  122 ms, DOM→paint 43 ms; calendario 126/78/42; plegables dedo
  113-133 ms y primer frame 0; animación a 59 Hz): el lag era de
  arranque, no de animación. Lo seguro actúa en pointerdown:
  pestañas (tap cambia al apoyar; drag sigue cambiando o cancelando
  volviendo a la pestaña de partida; Añadir no abre menú hasta saber
  si es tap o pulsación larga, solo feedback), plegables (summary),
  push/pop/goto, buscar, segmentados, chips y navegación de
  mes/semana. Solo idempotente y no destructivo: nada de guardar,
  borrar, pagar ni switches (alternar no es idempotente), que siguen
  en click. Arrastrar fuera/scroll, pointercancel o pulsación larga
  revierte la acción; click sintético suprimido (sin doble ni
  ghost); teclado y VoiceOver intactos. Feedback visual inmediato
  (early-pressed, pastilla, chevron) y tick al tocar.
- Keep-alive rasterizado de verdad: fuera `visibility:hidden` (WebKit
  no rasterizaba y al mostrar pagaba DOM→paint 42 ms); capa visible
  con opacidad 0,01 bajo la página activa opaca, misma geometría,
  inert y aria-hidden, máx. 10 páginas retenidas y sin will-change
  por página. Render de navegación sin trabajo redundante en hit
  preparado (labels/aria/lazy/folds ya vigentes por firma y época),
  firma sin leer localStorage en el tap, strip de ids diferido al
  idle y take() en una pasada; accesibilidad sigue inmediata en miss.
- Sonda schema 3 (`aine-perf-log-v3`, filas viejas descartadas):
  separa dedo en pantalla (down→up) de dedo→handler, handler→DOM,
  DOM→paint y handler→paint. Segmento ausente = null y se pinta
  «—», nunca cero fabricado; el plegable marca handler y DOM al
  togglear, así su primer frame ya es real. Paint es el timestamp
  del primer frame que incluye el DOM (con el segundo rAF, DOM→paint
  medía 16-33 ms a 60 Hz por definición).
- Decisiones de Adri (2026-12-28): los 95 días libres van aparte de
  vacaciones (ya contaban así; ahora el texto de Calendario lo dice
  explícito, sin cambiar el conteo). El bote pendiente antiguo sigue
  visible en «Cerrar el día» aunque sea de otra fecha. Vibración al
  tocar: tick suave con ajuste «Vibración suave» siempre visible
  para apagarlo (en iPhone, tick del sistema vía switch iOS donde
  la plataforma lo permite; sin fingirlo donde no). Splash claro:
  manifest claro (#f2f2f7) según tema desde theme-boot y al cambiar
  tema, en build y ASSETS.
- Punto 8 (borrar scripts/capturas antiguos): fuera en local 56
  archivos — 39 `tests/e2e/capturas-vNNN.mjs` (v195-v302, sustituidos
  por capturas-version.mjs), 15 PNG de `capturas-auditoria/` (nunca
  estuvieron en el repo: binarios fuera del push de texto),
  `perfil-v293.mjs` y `snapshot-v197.mjs`. En remoto son 41
  borrados. Intactos runtime, tests vivos, workflows y ledger.

Parcial:
- Borrado remoto: 40 de 41 hechos (28 + 12, delete_file de uno en
  uno). Queda `tests/e2e/capturas-v278.mjs`: su tarjeta de aprobación
  caducó sin respuesta el 2026-12-28 y no se reintenta sin el sí de
  Adri. El test v303 tolera solo ese archivo hasta borrarlo, porque
  sin eso el build de Pages fallaba y v303 no se servía.
- Fluidez, tick y splash en iPhone: pendientes del veredicto de
  Adri con las filas «Fluidez» schema 3; Chromium/Node en verde no
  lo certifican. Objetivo DOM→paint <16 ms por verificar en su
  iPhone, no afirmado.

No hecho:
- Animaciones iOS, barra YouTube, degradado, datos, sync, SQL,
  ledger, workflows y cifras: sin tocar ni simplificar.

# Cambios · aine-v302

## Auditoría final de v301: datos, sync, accesibilidad y herramientas

Hecho:
- Marcas por campo completas y deterministas (backfill sin depender
  del orden de claves, también en mapas parciales heredados); en
  fusión, un mapa parcial ya no cae a `row.updatedAt`: la unidad que
  difiere sin marca propia es conflicto explícito. La poda por tope
  retira filas enteras, nunca campos sueltos.
- Bote: identidad y patas siguen al ganador del núcleo (no al de la
  nota); si las patas no suman el importe o el reparto, conflicto
  explícito y el importe no se revierte a la suma de patas. Mover un
  bote contra una edición en la fecha vieja con el mismo id es
  conflicto y no duplica importe ni estadísticas.
- Recovery: el hash se parsea antes de limpiarlo; `type=recovery`
  adopta la sesión y abre contraseña nueva, la confirmación de
  cuenta va aparte y en iframe no se procesa ninguno. En iframe
  tampoco hay sync, storage, persistencia ni service worker.
- Cifrado: activación interrumpida con verificador seguro de la
  frase pendiente (constante cifrada con la frase, sin guardarla) o
  recuperación de la frase con el código; nunca se reutiliza `rec`
  sin demostrar la frase, así una frase errónea o el código tecleado
  como frase ya no suben rompiendo la recuperación.
- Importación: copia canónica sin Efectivo o con cuentas huérfanas
  no inventa ni remapea en silencio (grave, no se aplica); la legacy
  repara pero lo reporta y se avisa antes de aplicar. `hasData`
  cuenta `freeDaysTarget` y todo setting no local. CSV de bote
  conserva cuenta, patas y reparto exactos al exportar/reimportar;
  `(-12,50)` y signos contradictorios ya no se aceptan. `maxStamp`
  considera todas las marcas.
- Interfaz/accesibilidad: swipe anterior con cierre accesible
  completo; labels/`aria-pressed`/foco y folds abiertos sin esperar
  al idle; firma keep-alive de Hoy/Ajustes con última exportación,
  recordatorio y elevación de cierre; toast de actualización repone
  «Deshacer», un solo live region e inert tras hoja modal salvo
  deshacer seguro; «Mi dinero» se anuncia una vez; fold cerrando
  inert; celdas con importe/minutos partidos en líneas a 12 px
  mínimo y altura que crece, sin cortar.
- Herramientas: E2E espera por condición con mensaje de lo
  observado; build con guarda contra destino destructivo; registro
  de caché doble siempre idéntico; `check-holidays` con fecha real
  y argumentos estrictos; grafo de imports recursivo con
  subcarpetas y test de módulos puros sin efectos; regresión del
  modelo a la semántica vigente e integrada en la suite.

Parcial:
- Scripts de capturas y screenshots antiguos siguen en el repo: no
  se borran sin decisión de Adri.
- CSS/vars sin uso literal son casi todo clases dinámicas
  (`mark-*`, `detent-*`, `seg-*`…) y tokens de tema: no se borra
  nada no verificado seguro. Exports del modelo sin importadores: 0.
- Fluidez, texto grande y VoiceOver en iPhone: pendientes del
  veredicto de Adri; Chromium/Node en verde no lo certifican.

No hecho:
- Ledger, SQL/producción Supabase y workflows: sin tocar, como
  estaba acordado. Barra inferior y degradado superior: intactos.

# Cambios · aine-v301

## Bordes de sincronización: campos, renombres, cuentas y onboarding

Hecho:
- Marcas opcionales por campo (`rowFieldUpdatedAt`) dentro de
  aine-data-v1/schema 2. Campos o unidades atómicas distintas de la
  misma fila editados en dos aparatos se unen; el dinero no se mezcla
  por mitades (importe/tipo/cuenta/fecha/enlace van juntos, igual que
  saldo de cuenta y núcleo de bote/turno/pago). La misma unidad
  cambiada en ambos manda la reciente y se cuenta en el aviso de
  edición coincidente; empate o falta de marca sigue conflicto.
- Renombres/borrados reasignados de categoría dejan mapa opcional
  (`categoryRenames`): un movimiento o pago creado en otro aparato con
  el nombre antiguo pasa al destino sin resucitar la categoría ni
  cambiar importe; cadena de renombres y recreación posterior se
  respetan. Presupuesto antiguo sigue al destino.
- Si la fusión deja cero cuentas, ninguna Efectivo/Banco o referencias a una cuenta borrada, ya no se inventa
  una cuenta sintética ni se remapean referencias huérfanas: queda
  conflicto de cuentas y problema grave, así que sync no lo aplica en
  silencio y la persona decide con copias previas.
- `onboarded` lleva marca opcional: volver a false puede propagarse y
  un true viejo no lo pisa; legado sin marca conserva el OR anterior.
- Copias/import/export y cifrado conservan la metadata porque viaja
  dentro del estado; validación, topes y oversized sin purga por edad.

Parcial:
- Aparato antiguo ignora la metadata nueva y al subir puede perderla;
  degrada al comportamiento v300, sin dañar datos. Garantía completa
  exige actualizar todos los aparatos.
- Sin base común, la misma unidad de dinero sigue mandando la edición
  reciente y contándose; no se inventa una base que no existe.
- Veredicto iPhone de fluidez sigue pendiente; sin cambios de interfaz.

No hecho:
- Ledger, SQL/producción, workflows y cifras: intactos.

# Cambios · aine-v300

## Enlaces y ancla: el dinero vivo no se poda

Hecho:
- Auditoría de la v299: si un aparato borraba un pago (o
  desapuntaba) y otro editaba después su movimiento, la
  poda de enlaces de la fusión borraba el movimiento
  entero y el dinero desaparecía. Ahora solo se poda el
  duplicado demostrado (mismo propietario/periodo o fecha
  de bote y mismo dinero que el referenciado) y la pata
  superada de un bote vivo; el movimiento vivo cuyo
  propietario/entrada se borró queda suelto sin enlace,
  como al borrar el pago en local.
- `anchorPeriod` entra como entrada con tombstone/marca:
  borrar el ancla ya no resucita desde el aparato viejo
  ni la recrea la normalización.

Parcial:
- Igual que v299: aparato viejo sin soporte puede perder
  la meta nueva al subir; garantía completa exige
  actualizar todos los aparatos. Veredicto iPhone de
  fluidez sigue pendiente; sin cambios de interfaz.

No hecho:
- Ledger, SQL/producción, workflows y cifras: intactos.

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
