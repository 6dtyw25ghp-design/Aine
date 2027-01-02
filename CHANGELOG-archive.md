## aine-v321 · Riesgos 1 y 4: transferencia atómica y sync sin atasco

Hecho:
- Una transferencia se fusiona como unidad atómica: borrar la pareja
  en un aparato y editar la nota de una pata en otro, o tocar el
  importe de una sola pata contra la nota de la otra, ya no deja una
  pata suelta que cree o destruya dinero. Es conflicto explícito y el
  provisional conserva la pareja válida o su ausencia.
- Hash distinto con base común y sin dirty ya no queda atascado en
  «sin resolver»: se fusiona por registro y, si hay conflicto real,
  decide la persona.
- Copia importada pendiente con la nube vacía hace la primera subida
  y consume la marca, en vez de redecidir cada 300 ms sin subir.
- Sin cambio de formato de datos, cifrado, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.

## aine-v328 · Ghost click al navegar y push/pop sin saltos

Hecho:
- La navegación actúa en pointerdown y el click sintético al soltar
  caía sobre la fila que la pantalla nueva dejaba bajo el dedo
  («Datos y copia» pulsaba solo «CSV bote»). Escudo compartido que
  consume ese click caiga donde caiga cerca del dedo; un toque
  nuevo lo desarma y teclado/VoiceOver no se toca.
- Mismo escudo en el resto de actores en pointerdown/gesto:
  plegables, swipe de fila (el click podía caer en Borrar/Editar
  revelado), swipe de calendario, gesto de borde y pulsación larga.
  Barra y hojas ya tenían el suyo.
- Push/pop sin saltos: el scroll anterior ya no se restaura un
  frame en la pantalla entrante, una animación superada por otra
  navegación ya no pisa la viva y el reloj de push/pop y hojas
  arranca en el primer frame pintado, no durante el render.
- Hoy usa la fecha efectiva inyectada en el modelo (los tests de
  media de bote caducaban al cambiar de mes).
- Sin cambio de datos, sync, cifrado, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.
- Despliegue Pages relanzado: el primer run no sirvió v328.

## aine-v327 · Auditoría: zoom Safari y contraste

Hecho:
- Controles de hoja (fecha/hora/categoría/cuenta/nota) ya no bajan
  de 16 px en pantallas estrechas: sin zoom de Safari al tocarlos.
- Botón «Hoy» de Calendario y filas presionadas cumplen contraste
  AA en claro y oscuro.
- Fuzz de fusión concurrente y contraste en reposo sin defectos.
- Sin cambio de datos, sync, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.

## aine-v326 · Auditoría: fusión atómica, E2E, turnos, copias y UI

Hecho:
- Bote y pago apuntado fusionan como unidades atómicas: borrar o
  desapuntar contra editar ya no crea ni destruye dinero; conflicto
  explícito con provisional íntegro.
- Intención E2E vieja contra nube movida abre hoja de decisión en
  vez de aplicarse en silencio.
- Turno movido de fecha contra edición en la fecha vieja ya no
  duplica el día.
- Rotación de copias automáticas entre pestañas en una transacción
  IndexedDB; no borra la copia previa de otra pestaña.
- Tanda UI: cabecera keepalive, menú contextual desplazable, foco
  Buscar/categoría y toast, aviso de actualización sin tirar lo
  tecleado, selects CSV sin zoom, validación accesible, rescate,
  animación de hojas, descanso de turno y Calendario futuro.
- Sin cambio de formato de datos, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.

## aine-v325 · Auditoría: importación, rec en meta, meta entre pestañas y bote

Hecho:
- Importar/restaurar marca la decisión pendiente antes de sustituir
  el estado: un sync en la ventana del guardado durable ya no sube
  la copia vieja sin hoja de decisión.
- `rec` que solo vive en meta se reengancha a la sesión demostrada
  y se resube; meta solo se limpia si el sobre subido lleva `rec`.
- Logout en otra pestaña + login en esta conserva la intención E2E
  pendiente (sin falso «dejó de estar cifrada» ni desactivación
  revertida).
- Diff de meta no persistido por cuota ya no pisa claves nuevas de
  otra pestaña: sellos/limpiezas rancios se descartan si storage
  cambió fuera; marcas de seguridad se conservan.
- Previsión de bote suma el cobrado futuro conocido; vista Semana
  corta el bote a hoy; Informes no muestra días junto a 0 € si el
  bote no suma en Entra; borrar bote no borra horario manual ni
  bolsa; desglose «Puedes gastar» en modo cobro etiqueta el
  horizonte real (antes del cobro).
- Sin cambio de formato de datos, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.

## aine-v324 · Riesgo 5: `rec` retirado ya se detecta

Hecho:
- Cada subida cifrada lleva dentro del cifrado la marca `e2eRec`
  (1 si el sobre debe llevar código de recuperación, 0 si no),
  como ya viajaba `syncSeq`. Retirar `rec` del sobre ya no pasa en
  silencio: la siguiente sync abre «Falta tu código de
  recuperación» antes de subir o bajar nada.
- Con copia local de `rec` (sesión/sobre/pendiente) se ofrece
  restaurarlo tal cual y resubir; sin copia, seguir sin código
  queda registrado para ese sobre exacto y la próxima subida marca
  `e2eRec:0`, sin resucitar un código dado por perdido.
- Sobre viejo sin marca: compatible. Con `rec`, la próxima subida
  adopta la marca; sin `rec`, aviso suave una vez por sobre (no se
  puede distinguir de una retirada anterior a v324) sin bloquear.
- Sin cambio de formato de datos locales, SQL ni barra; la marca
  viaja solo dentro del sobre cifrado.

Parcial:
- Sustituir `rec` por otro válido no se detecta con la marca
  booleana; haría falta su huella dentro del cifrado.
- Veredicto iPhone de Adri pendiente.

## aine-v323 · Riesgo 3: sesión y meta entre pestañas

Hecho:
- `setMeta` fusiona sobre lo guardado ahora conservando el diff
  local no persistido: dos pestañas ya no se pisan claves ajenas ni
  resucitan/borran la intención E2E, el sello de sync o el dueño.
- Antes de operar, la sesión guardada manda: logout o cambio de
  cuenta en otra pestaña cancela la operación nacida bajo la cuenta
  anterior (nunca subir datos de B a la nube de A); el token rotado
  de la misma cuenta se adopta en silencio.
- `signOut` de una pestaña vieja ya no borra la sesión nueva de
  otra cuenta.
- Evento `storage` de sesión/meta: la pestaña adopta lo guardado,
  cancela lo en vuelo si cambió el usuario y actualiza estado; un
  evento solo de meta no programa sync (sin ping-pong).
- Sin cambio de formato de datos, SQL ni barra.

Parcial:
- La misma clave de meta escrita a la vez en dos pestañas sigue
  siendo «último escritor gana» (sin lock no hay más); las claves
  ajenas ya sobreviven.
- Veredicto iPhone de Adri pendiente.

## aine-v322 · Riesgo 2: el logout no borra la intención E2E

Hecho:
- Cerrar sesión ya solo limpia la memoria (frase, sesión E2E y sobre
  en memoria): la intención pendiente de activar/desactivar el
  cifrado, el sobre de recuperación y el verificador persisten en
  metadatos locales con su dueño sellado.
- Volver a entrar tras activar ya no muestra el falso «tu nube ha
  dejado de estar cifrada» ni deja el código guardado sin efecto;
  tras desactivar, la desactivación ya no se revierte sola.
- Borrar la nube o la cuenta con éxito sí retira la intención; si el
  borrado falla, se conserva. Cambiar de cuenta sigue limpiándola.
- Sin cambio de formato de datos, SQL ni barra. El material que
  persiste es el mismo cifrado que ya persistía al recargar.

Parcial:
- Veredicto iPhone de Adri pendiente.

## aine-v320 · Auditoría UI: texto grande

Hecho:
- Fuera de Safari, la fuente grande del navegador ya escala la app
  (`font-size:100%`); en iPhone manda Dynamic Type como antes.
- Tokens de nota/fila/importe de lista escalan con texto grande con
  tope, en vez de quedarse en px fijos.
- Título de la hoja de día sin elipsis a texto grande: su regla gana
  la cascada y los botones Anterior/Siguiente se acotan por ancho.
- Sin cambio de datos, sincronización, cifrado, SQL ni barra.

Parcial:
- `aria-current` durante el arrastre de la barra queda para OK de
  Adri por tocar la barra, aunque no cambie nada visible.
- Veredicto iPhone pendiente.

## aine-v319 · Auditoría: IndexedDB, espejo y rescate

Hecho:
- IndexedDB divergente del espejo con marcas iguales o viejas ya no
  se sobrescribe al arrancar: ambos se conservan y se avisa.
- Editar mientras IndexedDB se recupera ya no pierde la edición ni
  pisa lo recuperado; la sincronización espera a esa recuperación
  antes de subir o sellar.
- El rescate de arranque valora las copias automáticas por la
  recencia de su contenido (desenvuelto), no por cuándo se guardaron:
  una copia descartada ya no se exporta como la reciente.
- Sin cambio de formato de datos, cifrado, SQL ni barra. Fase 5
  captcha no activada ni implementada.

Parcial:
- Si IndexedDB y espejo divergen sin marcas que decidan, quedan
  ambos conservados y hace falta decisión/manual para elegir.
- Veredicto iPhone de Adri pendiente.

## aine-v318 · Auditoría nocturna: defectos reales corregidos

Hecho:
- CSV de bote: un pendiente ya no degrada un cobrado mixto del
  mismo total; pendiente a 0 entra sin bloquear el archivo; la
  vista previa no suma pendiente/histórico como ingreso ni saldo;
  cuentas con «;»/«=» conservan su pata ida y vuelta; cuenta no
  resuelta o ambigua bloquea en vez de caer a la elegida; bote
  histórico/sin patas se exporta como «Histórico» y reimporta sin
  crear patas ni saldo. Cabecera «Cargo/Abono» en una columna se
  adivina como importe con signo.
- Calendario: «Bote del mes», media y barras semanales cortan a
  hoy (futuros no cuentan, como Finanzas/Hoy). Editar un turno a
  mano limpia la marca automática: borrar el bote ya no borra el
  horario manual ni su bolsa. Descanso mayor que el turno se
  rechaza al guardar. «€/día hasta…» etiqueta el horizonte real.
- Accesibilidad: toast de error/«Deshacer» nunca inert tras una
  hoja (se anuncia y se puede tocar); el foco al volver de una
  subpantalla ignora gemelos en keep-alive inert.
- Datos: el rescate de arranque crea el almacén `auto` y la DB
  sube a versión 2, reparando perfiles con DB vacía sin almacén.
  Código de recuperación acepta minúsculas. Errores permanentes
  de nube (dañada/versión más nueva) ya no se reintentan en bucle.
- Sin cambio de formato de datos, sincronización, cifrado, SQL ni
  barra. Fase 5 captcha no activada ni implementada.

Parcial:
- Quedan defectos de auditoría más profundos por tandas
  siguientes (sync entre pestañas, marcas IDB/espejo, fusión de
  transferencia a medias) y el veredicto iPhone de Adri.

## aine-v317 · Fase 4d: CSS unido por secciones

Hecho:
- Con OK de Adri, `styles.css` e `ios.css` se unen en una sola
  hoja por secciones y sin reordenar la cascada: base en
  `@layer aine`, plegables sin capa y capa iOS sin `@layer` al
  final, el orden exacto en que cargaban las dos hojas. No se
  entrelazan ni deduplican reglas entre secciones: en los
  selectores repetidos cambiaría qué declaración gana.
- `index.html` enlaza solo `styles.css`; `ios.css` queda como
  stub vacío fuera de ASSETS y `dist/`, pendiente de borrado
  remoto. Reachability lo fija en NO_RUNTIME. Barra intacta:
  mismas reglas, mismo cristal, mismo orden.
- Capturas antes/después a 390 px, raíz 23 px (texto grande),
  claro y oscuro, 4 pestañas: idénticas píxel a píxel en
  Chromium. Sin cambio visual pretendido; cifras, formato,
  sincronización, cifrado y SQL intactos.
- Fase 5 no empezada: espera OK de Adri para la propuesta.

Parcial:
- Veredicto iPhone pendiente; Actions/Pages se verifican tras
  publicar. El borrado remoto del stub `ios.css` queda para
  una tanda de borrados con su tarjeta.

## aine-v316 · Fase 4c: model.js dividido con fachada

Hecho:
- Con OK de Adri (los 172 archivos vacíos de 4b se quedan), model.js
  (3392 líneas) se divide en model-dinero.js (núcleo, cuentas, bote,
  resúmenes, copia y fusión), model-turnos.js (turnos, bolsa,
  vacaciones) y model-pagos.js (fijos, fecha exacta, filtros).
  model.js queda como fachada de 40 líneas con lista explícita: los
  mismos 135 exports de v315 y ningún consumidor cambia su import.
- Los mutadores atómicos se envuelven en la fachada; las
  implementaciones viven en cada submódulo. migrations.js importa de
  los submódulos, no de la fachada, para que cargar cualquier módulo
  primero no ejecute la fachada antes que dinero. Ciclos
  dinero↔pagos y dinero↔migrations solo con llamadas en runtime;
  el test de reachability importa pagos antes que la fachada y fija
  135 exports sin filtrar internos.
- Manifiesto de casos idéntico: 1380, mismos nombres salvo la
  versión; las aserciones de texto que leían model.js apuntan ahora
  al submódulo dueño. Sin cambios visibles: cifras, formato,
  sincronización, cifrado, SQL y barra intactos.
- Fases 4d y 5 no empezadas: esperan OK de Adri.

Parcial:
- Veredicto iPhone pendiente; Actions/Pages se verifican tras
  publicar.

## aine-v315 · Fase 4b: tests por función

Hecho:
- Con OK de Adri, los 172 archivos de test por versión se agrupan
  por función en 11 archivos (dinero-modelo, finanzas-informes,
  hoy-calendario-turnos, pagos-prevision, sync-datos,
  importacion-copia, interfaz-ios, gestos-animaciones,
  ajustes-accesibilidad, build-publicacion, ledger-experimental):
  de 204 a 43 archivos en tests/*.test.mjs. Cada bloque conserva
  ámbito e imports; temporizadores mock por suite con before/after.
- Manifiesto antes/después idéntico en v314: 1380 casos, mismos
  nombres; fijado en tests/test-manifest.json (los nombres con la
  versión se actualizan al subirla). Sin borrar cobertura.
- Runtime visible intacto: sin cambios de app salvo versión/caché;
  cifras, formato, sincronización, cifrado, SQL y barra intactos.
- Los 172 archivos antiguos quedan vacíos (solo comentario)
  pendientes de borrado remoto: la integración borra de uno en
  uno con tarjeta, 172 tarjetas no se lanzan sin OK expreso.
- Fases 4c, 4d y 5 no empezadas: esperan OK de Adri.

Parcial:
- Veredicto iPhone pendiente; Actions/Pages se verifican tras
  publicar.

## aine-v314 · Fase 4a: ledger fuera del runtime

Hecho:
- Con OK de Adri, los seis módulos de observación del ledger
  (capabilities, observe, queue, rollout, rollout-store,
  sync-observer) se mueven a `experimental/`: fuera de imports,
  ASSETS, modulepreload y `dist/`; fila «Sincronización ledger»
  de Diagnóstico eliminada. Reachability fija que ningún
  `ledger-*` vuelve al bundle sin decisión expresa.
- Sin cambios visibles salvo esa fila; cifras, formato,
  sincronización, cifrado, SQL y barra intactos. Datos locales
  huérfanos no se borran; adaptador RPC y cifrado de lotes
  intactos; piloto/migración/grants sin activar.
- Fases 4b–4d y 5 no empezadas: esperan OK de Adri.

Parcial:
- Veredicto iPhone pendiente; Actions/Pages se verifican tras
  publicar.

## aine-v313 · Fase 3: Finanzas operativa e Informes

Hecho:
- Finanzas en el orden aprobado por Adri: balance del mes
  compacto, Puedes gastar y saldos compactos tocables,
  movimientos, pagos, categorías e Informes al final.
- Nueva subpantalla Informes con push/atrás iOS: resumen
  anual, gráfico de 6 meses, ingresos por tipo/desglose y
  categorías del año. Cifras y cálculos intactos.
- Sin tocar formato, sincronización, cifrado, SQL ni barra.
  Fases 4–5 no empezadas: esperan OK de Adri.

Parcial:
- Veredicto iPhone pendiente; Actions/Pages se verifican tras
  publicar.

## aine-v312 · Fase 2: cifras y textos

Hecho:
- Media mensual desde el primer mes del año con datos; los
  intermedios vacíos cuentan y sin datos no hay media inventada.
- Pago fijo con vencimiento anterior al alta: «Anterior al alta,
  no cuenta», sin cambiar el cálculo ni la previsión.
- Total bajo Pagos corregido: suma todos los pagos con fecha
  exacta sin apuntar, incluidos vencidos y futuros.
- Tocar «Puedes gastar» en Hoy o Finanzas abre su desglose con
  datos de forecast(): saldo que cuenta menos cada pago reservado
  con fecha, igual al resultado. Hoy conserva acceso Mi dinero.
- Sin tocar formato, sincronización, cifrado, SQL ni barra.
  Fases 3–5 no empezadas: esperan OK de Adri.

Parcial:
- Veredicto iPhone pendiente; Actions/Pages se verifican tras
  publicar.

## aine-v311 · Fase 1: gráfico con mes y corte separados

Hecho:
- El gráfico de Finanzas ya no usa el día 15 del mes mostrado
  como fecha de corte: `monthlyTotals` recibe por separado el mes
  final y la fecha efectiva de hoy. Lo posterior al 15 cuenta si ya
  ocurrió; lo futuro sigue sin contar.
- Caso de prueba con semilla a 2026-12-28: diciembre da ingresos
  150860 céntimos y gastos 7230 céntimos (antes 0 y 0 por el corte
  al 15). También probado un mes pasado como mes final.
- Sin tocar formato de datos, sincronización, cifrado, SQL ni la
  barra de pestañas. Fases 2–5 no empezadas: esperan OK de Adri.

Parcial:
- Veredicto iPhone pendiente; Actions/Pages se verifican tras
  publicar.

## aine-v309 · Calendario siempre con relleno

## aine-v310 · CAS rollout: localStorage obsoleto en WebKit

Hecho:
- Causa del único rojo CI en v309 (E2E WebKit, «solo una pestaña
  gana la transición CAS», 2≠1): el Web Lock serializa las
  pestañas, pero en WebKit la escritura localStorage de la
  ganadora puede tardar unos ms en verse en la otra pestaña
  (procesos distintos, sin orden entre relevo del lock y
  propagación del storage); la perdedora leía la revisión
  obsoleta y ambas ganaban.
- `transition` ahora espera una ventana de asentamiento de
  300 ms ya con el lock tomado antes de leer la revisión.
  Test unitario nuevo reproduce el 2≠1 con storage obsoleto
  simulado y pasa con la espera. Ledger sigue inactivo; sin
  tocar datos, cifras, sincronización ni cifrado.

Parcial:
- Veredicto iPhone pendiente; CI/Pages se verifican tras
  publicar.


Hecho:
- Decisión de Adri: el calendario se ve con relleno por defecto y
  la opción «Puntos» desaparece de Ajustes → Apariencia.
- Una preferencia local guardada en «puntos» se migra a «relleno»
  al arrancar y al guardar preferencias; sin tocar datos, cifras,
  sincronización ni cifrado. Finde marcado sin atenuar y formas de
  leyenda se conservan.

Parcial:
- Veredicto iPhone pendiente; Actions/Pages se verifican tras
  publicar.

## aine-v308 · Aviso de copia estrecho sin desborde

Hecho:
- Al hacer visible el aviso de copia en WebKit salió su
  desborde real a 195 px: «Exportar» y «En 7 días» no
  cabían junto al texto. La fila ahora envuelve y el texto
  conserva ancho legible, sin recortar ni enmascarar.
- Escenario E2E de fuente ancha cubre Hoy, Finanzas y
  Ajustes a raíz 16 y 19.

Parcial:
- Veredicto iPhone pendiente; Actions/Pages se verifican
  tras publicar.

## aine-v307 · WebKit: contenido bajo el pliegue visible

Hecho:
- Fuera `content-visibility:auto` de Tu semana, Lo que viene,
  aviso de copia y Resumen del año: WebKit saltaba ese
  contenido, «Exportar» quedaba sin nombre accesible y el
  alto reservado falseaba el real. Solo se salta el panel
  lateral duplicado del calendario.
- Test v306 guarda que no vuelva a contenido principal.

Parcial:
- Veredicto iPhone pendiente; CI WebKit se verifica tras
  publicar.

## aine-v306 · Estrecho 195 con fuentes anchas: Finanzas y Ajustes

Hecho:
- Causa del único rojo E2E Chromium en Actions: a 195 px con
  DejaVu Sans (sans-serif de CI Linux), el summary de «Vencidos»
  en Finanzas empujaba su chevron 8 px fuera del body. Los
  plegables ahora envuelven título/recuento/chevron cuando no
  caben, sin enmascarar con overflow y sin cambiar el ancho
  normal; las líneas de totales envuelven igual.
- Ajustes a 195 px y raíz 19 desbordaba 17 px por el chevron
  de «Última copia exportada»: su texto ahora puede encoger
  como en el resto de filas, sin mover nada a ancho normal.
- Escenario E2E nuevo con fuente ancha a raíz 16 y 19 que
  exige Finanzas y Ajustes sin desborde y chevrones dentro.

Parcial:
- Veredicto iPhone de Adri pendiente; verde de Actions y
  Pages sirviendo v306 se verifican tras publicar.

## aine-v305 · Márgenes CI con fuentes anchas

Hecho:
- Rejilla de acciones rápidas con columna ancha para
  «Transferencia» y guarda anti-desborde horizontal en estrecho,
  tras los rojos E2E de GitHub Actions con fuentes Linux.

Parcial:
- Veredicto iPhone y verde completo de Actions pendientes.

## aine-v304 · Resúmenes solo con lo ocurrido y workflows copiados

Hecho:
- Decisión de Adri (2026-12-28): los resúmenes del mes y del año
  cuentan solo lo ocurrido hasta la fecha efectiva. Un movimiento o
  bote futuro del mismo mes/año es «Programado» y ya no entra en
  Este mes, hero y detalle de Entra de Finanzas, desglose de
  ingresos, resumen financiero anual y mes a mes, categorías ni
  sobres; al llegar su fecha entra sin tocar el dato. Saldos y
  «Puedes gastar» no cambian (ya eran a fecha efectiva).
- Workflows copiados por Adri el 2026-12-28: pages.yml (cf8b04a,
  idéntico al cuerpo preparado; deploy exige build + e2e en verde)
  y ci.yml (bf18e26, idéntico salvo comentarios; tsc 5.9.3, guardia
  de suite y jobs tests/postgres-harness/e2e).

Parcial:
- Veredicto de fluidez en el iPhone de Adri sigue pendiente.

## aine-v303 · Arranque al apoyar: pointerdown, keep-alive rasterizado y sonda schema 3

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
- Borrado remoto completado tras el sí de Adri («Archivo viejo»,
  2026-12-28): 41 de 41, incluido `tests/e2e/capturas-v278.mjs`,
  y retirada la excepción temporal del test v303. Sin cambio de
  runtime ni de versión: Pages sigue sirviendo aine-v303.
- Fluidez, tick y splash en iPhone: pendientes del veredicto de
  Adri con las filas «Fluidez» schema 3; Chromium/Node en verde no
  lo certifican. Objetivo DOM→paint <16 ms por verificar en su
  iPhone, no afirmado.

No hecho:
- Animaciones iOS, barra YouTube, degradado, datos, sync, SQL,
  ledger, workflows y cifras: sin tocar ni simplificar.

## aine-v302 · Auditoría final de v301: datos, sync, accesibilidad y herramientas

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

## aine-v301 · Bordes de sincronización: campos, renombres, cuentas y onboarding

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

## aine-v300 · Enlaces y ancla: el dinero vivo no se poda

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

## aine-v299 · Lo borrado no resucita al sincronizar (Adri: «Arregla que lo borrado no resucite al sincronizar»)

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

## aine-v298 · Vuelta a animaciones iOS + pulido de código + auditoría general (Adri: «Vuelve a las animaciones de iOS», «Déjalas perfectas», «Y pule el código», «Y busca fallos en general», «Deja la app perfecta»)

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

## aine-v297 · Correcciones de auditoría v296: cierre sin salto y keep-alive en su caja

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

## aine-v296 · Keep-alive + movimiento Pixel/Material 3 (Adri: «cuando despliegas algo va a tirones»; «animaciones de android puro, como si fuera un pixel»)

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

## aine-v295 · Sonda coherente y prewarm que llega (captura Fluidez v294: Hoy 104 ms con componentes a cero)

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

## aine-v294 · Primer frame sin espera (captura Fluidez de Adri en v293: «Yo lo sigo notando todo con lag»)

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

## aine-v293 · Fluidez arquitectónica: vistas retenidas/precalentadas y diagnóstico (Adri: «Las animaciones siguen sin ir fluidas»)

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

## aine-v292 · Abrir sin lag: nodo real en push/pop y hojas WAAPI (vídeo de Adri sobre v291: «se ve fatal», «la mayoría no son smooth», «cada vez que abro algo va como con lag»)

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

## aine-v291 · P0 de la auditoría de animaciones (atrás con scroll, borde obsoleto, hojas)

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

## aine-v290 · Animaciones iguales a iOS nativo (Adri: «igual, no parecido»; sobre todo ir hacia atrás)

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


## aine-v289 · Título ligado al scroll, sin hueco ni recorte (Adri: degradado arreglado, «se ve mal la animación»)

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

## aine-v288 · Banda superior sin gate frágil y diagnóstico del borde (Adri: reinstaló el icono y el degradado sigue)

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

## aine-v287 · Banda superior siempre opaca (Adri: degradado en v286)

Hecho:
- Revisión completa de la receta iOS: meta «default» en index,
  theme-boot y app.js sin black-translucent en runtime; banda
  #top-edge fija, ancho completo, max(safe-area,12px), --bg
  opaco, primer elemento del body y compacta opaca al scroll.
- Desviaciones corregidas: la banda ya no baja a opacity .76
  durante push/pop y declara pointer-events/visibility/opacity/
  transform para hit-testear siempre; html comparte el fondo
  opaco de body en claro y oscuro.
- Test en rojo primero (tests/v287.test.mjs, 3 casos).

Parcial:
- Si el icono se añadió con black-translucent, iOS conserva ese
  estilo hasta borrarlo y volver a añadirlo; ningún cambio web
  lo sustituye en la instalación existente. Veredicto en iPhone
  pendiente tras reinstalar con copia/sync al día.

No hecho:
- Cifras, formato, Supabase/SQL producción, cifrado, ledger y
  tombstones sin tocar.

## aine-v286 · Revisión finita tras v285: degradado completo y año nuevo

Hecho:
- Barra de estado «default» también en app.js: en oscuro el
  render deshacía el arreglo de v285 y volvía a black-translucent.
  Costura de la banda atenuada durante push/pop y primera fila
  del resumen mensual sin línea muerta.
- Madrugada de Año Nuevo: Añadir, pulsación larga y hash abren
  Cerrar/Bote en el día del turno nocturno; Lo que viene no lo
  duplica; bolsa de horas y contrato usan fecha efectiva.
- Resumen anual/mensual y tile Trabajados ya no cuentan bote ni
  turnos futuros como pasados; pago heredado sin ancla no pierde
  vencidos al cambiar de mes/año; aviso de festivos según región.
- Único Banco no se puede borrar; turno con bote no cambia de
  tipo en silencio; pago fijo con último pago anterior al primer
  mes se rechaza; búsqueda por importe con signo; ajustes sin
  recorte silencioso; texto de gestos exacto.
- Cuenta/sync: acciones async cierran solo su hoja, estado E2E
  pendiente honesto sin re-activar sobre subida pendiente,
  anti-doble-toque al activar cifrado y sync manual siempre
  responde, también encolado.
- Test en rojo primero (tests/v286.test.mjs, 11 casos).

Parcial:
- Veredicto en iPhone pendiente, incluido si el degradado ya no
  se ve con v286. Splash en claro sigue negro.

No hecho:
- Vibración/notificaciones, 95 con/sin vacaciones y workflows:
  decisiones de Adri. Cifras, formato, Supabase/SQL producción,
  ledger y tombstones sin tocar.

## aine-v285 · Degradado superior fuera (Adri: «Se sigue viendo degradado»)

Hecho:
- Causa exacta: no era una capa de la app (fondo uniforme, sin
  degradado superior en el CSS; en su captura el fondo es #000
  puro y «Hoy» sale nítido a 255/255). Es el «scroll edge
  effect» de iOS 26/27 en la PWA instalada: blur/degradado
  sobre la franja alta —la fecha salía difuminada a ~154/255—
  con la barra de estado en black-translucent y sin elemento
  fijo opaco que califique en el borde (la compacta oculta no
  califica). Banda fija opaca #top-edge del color exacto de la
  página sobre el área segura, solo en standalone: WebKit
  sustituye el blur por color plano y el fondo queda uniforme
  en reposo en las cuatro pestañas. Al hacer scroll manda la
  barra compacta (z 48 > 47), material y animación intactos.
- Barra de estado «default» en claro y oscuro (index y
  theme-boot); fecha de cabecera con contraste pleno
  (--contrast-dim) en vez del gris atenuado.
- Test en rojo primero (`tests/v285.test.mjs`, 3 casos) y
  capturas Hoy antes/después 320/402, raíz 23/28, claro/oscuro
  con muestreo de píxeles de la franja superior. v277 archivada
  (≤8 entradas).

Parcial:
- Veredicto en iPhone pendiente: el efecto es del sistema y
  solo se ve en su iPhone. Si la instalación conserva el estilo
  de barra de estado de cuando se añadió a inicio, puede hacer
  falta quitarla y volver a añadirla (con copia/sync al día)
  para que «default» entre; la banda actúa sin reinstalar.

No hecho:
- Cifras, fórmulas, formato, Supabase/SQL producción, cifrado,
  ledger, tombstones, scripts y workflows reales sin tocar.
  Sin vibración ni notificaciones (decisión de Adri pendiente).

## aine-v284 · Fecha de Hoy sin sombra encima + resumen mensual (Adri)

Hecho:
- Hoy: la fecha ya no nace pegada a la sombra del borde superior
  (cabecera 22px bajo el área segura en todas las pestañas); la
  barra compacta oculta sale entera y sin sombra, y al volver
  arriba se retira a 24px en vez de aguantar tapando fecha y
  título hasta 72px. Al bajar aparece tras el título (72px).
- Calendario → Resumen del año: «Resumen mensual» entre la
  gráfica de meses y «El año en cifras», los 12 meses del año
  visto con bote cobrado, días con bote, trabajados, media por
  día con bote y mejor día. Mes en curso parcial nombrado,
  meses sin datos y futuros honestos; sin nóminas ni pendiente,
  como el resto del resumen del año.
- Test en rojo primero (`tests/v284.test.mjs`, 4 casos) y
  capturas Hoy antes/después + resumen mensual 320/402,
  raíz 23/28, claro/oscuro. v276 archivada (≤8 entradas).

Parcial:
- Veredicto en iPhone pendiente: la sombra del borde solo se ve
  en su iPhone; en Chromium la fecha nace a 22px y la compacta
  oculta queda fuera de pantalla.

No hecho:
- Cifras, fórmulas, formato, Supabase/SQL producción, cifrado,
  ledger, tombstones, scripts y workflows reales sin tocar.
  Sin vibración ni notificaciones (decisión de Adri pendiente).


## aine-v281 · Guardado durable de sync (2026-12-26)


## aine-v283 · Revisión finita tras v282 (Adri: «Más cosas a mejorar?»)

Hecho:
- Datos: saveDurable ya no reutiliza un intento viejo si hubo otro
  distinto en medio (X→Y→X con cuota sellaba sin guardar); apuntar
  bote cambiando la fecha a un día con bote ya no lo sobrescribe;
  el gasto precargado de Cerrar el día no viaja a otra fecha sin
  tocarlo; el único Banco no se convierte a Otra (el bote por
  tarjeta caía en otra cuenta); reimportar el CSV propio
  reconstruye el bote con sus patas y marca de trabajado.
- Sync/hojas: la fusión cierra la hoja que editaba el estado
  anterior; una acción async (importar, elecciones sync) ya no
  cierra la hoja siguiente; error al importar CSV se anuncia y el
  botón revive; cifrar de nuevo y entrar sin doble envío; cerrar
  sesión en todos solo se anuncia si el servidor confirma.
- Gestos: hoja que sale por flick no es tocable; re-agarrarla en
  su vuelta no salta; pulsación larga + deslizar no repinta otra
  pestaña; deslizar la barra en vertical cancela; pointercancel
  en el borde no hace pop; Deshacer sin doble toque.
- Interfaz: ayuda ⓘ de Ajustes dentro de pantalla; fecha de la
  hoja de día sin solapar Anterior/Siguiente; Hoy día cerrado y
  héroe de Finanzas sin repetir bote (y sin «aparte de tu nómina»
  sin nómina); total del año una vez menos en Calendario; aviso
  de instalar no se quema en segundo plano; doble anuncio de
  exportar/importar fuera.
- Test en rojo primero (`tests/v283.test.mjs`, 19 casos). v275
  archivada (≤8 entradas).

Parcial:
- Texto grande extremo 320/r28: palabras sin partir y etiquetas
  de semanas acotadas; veredicto en iPhone pendiente, como
  v261–v282. Splash en claro sigue negro (decisión de Adri).

No hecho:
- Cifras, fórmulas, formato, Supabase/SQL producción, cifrado,
  ledger, tombstones, scripts y workflows reales sin tocar. Sin
  vibración ni notificaciones (decisión de Adri pendiente).



## aine-v282 · Duplicados anotados fuera (Adri: «Quita los duplicados anotados»)

Hecho:
- Hoy: vencidos una sola vez como resumen (píldora accionable en Mi
  dinero); la cabecera de «Lo que viene» ya no repite recuento/total.
  Las filas accionables se quedan.
- Finanzas: «Con fecha fija» pasa a «Otros pagos fijos» solo con los
  no representados este mes; cuotas con alcance dicho («incl.
  vencidas y este mes»). Resumen sin totales repetidos (fuera «Total
  ingresos», gastos/neto del detalle mensual y neto repetido en Mes a
  mes) y «% neto registrado» con su fórmula, no «ahorrado».
- Categorías: barra con escala etiquetada (% del gasto/ingreso del
  mes y leyenda; con sobre, contra su techo) y decorativa para lector.
- Movimientos: vacío correcto por filtro (solo pendientes, filtros,
  Todo, mes pasado) con acción de salida.
- Ajustes: campo Municipio fuera (no hacía nada visible; el dato
  guardado se conserva). Hoja de cuenta con un solo «Guardar cuenta»
  (saldo vacío = no ajustar). Cambiar Gasto/Ingreso/Transferencia
  conserva importe/fecha/cuenta/nota/categoría tecleados. Búsqueda:
  el mismo bote sale una vez. Toast de instalar como info, no check
  de guardado, y el aviso no se quema sin verse.
- Test en rojo primero (`tests/v282.test.mjs`, 10 casos). v274
  archivada (≤8 entradas).

Parcial:
- Splash en tema claro: el manifest lleva un solo color y el splash
  es previo a cualquier JS; se deja negro, coherente con el tema por
  defecto oscuro. Veredicto en iPhone pendiente.

No hecho:
- Cifras, fórmulas, formato, sync, Supabase/SQL, cifrado, ledger,
  tombstones, scripts y workflows reales sin tocar. Sin vibración ni
  notificaciones (decisión de Adri pendiente).

Hecho:
- Cada guardado tiene confirmación durable local (`saveDurable` /
  `awaitDurableState`): espejo localStorage síncrono o IndexedDB con
  transacción completa y relectura. Con el espejo lleno por cuota ya
  no se sella «Sincronizado» mientras IndexedDB decide o tras fallar.
- Subida con foto inmutable: el sello ok espera nube + durable local +
  hash; si lo local falla queda dirty/pendiente con reintento y la
  nube como respaldo, sin duplicar. Descarga y fusión esperan durable
  antes de aplicarse/sellarse (descarga revierte si no queda guardada);
  mismo hash sin durable no sella; edición durante la subida queda
  dirty. La marca ok solo cuenta si la meta de sync persistió.
- Doble toque: importar/restaurar, CSV y elecciones de sync con
  guarda de acción en curso; importar solo se da por hecho tras
  durable y revierte si no.
- Test en rojo primero (`tests/v281.test.mjs`, 9 casos: IndexedDB
  diferido, cuota, fallo y reintento, antes de init, snapshot
  cubierto por edición posterior, subida/descarga/mismo-hash sin
  durable, edición en vuelo, meta sin persistir, doble toque).
  v273 archivada (≤8 entradas).

Parcial:
- Veredicto en iPhone pendiente; nada declarado «verificado en iPhone».

No hecho:
- Cifras, formato, Supabase/SQL producción, cifrado, ledger,
  tombstones, scripts y workflows reales sin tocar. Sin vibración ni
  notificaciones (decisión de Adri pendiente).

## aine-v280 · Tanda finita de auditoría fresca: datos, gestos e interfaz (2026-12-26)

Hecho:
- Datos: «Cerrar el día» ya no cobra en silencio un bote pendiente
  conocido (sigue pendiente, sin patas ni saldo; cobrarlo exige el
  «Ya cobrado» de Bote y la hoja lo avisa). CSV: previsión de saldo
  por cuenta afectada y `applyImport` valida cuenta/fecha/tipo/
  importe antes de mutar, sin huérfanos; duplicado aparecido tras la
  revisión no entra dos veces (marcar a mano un dup/near sigue siendo
  decisión de la persona). Sync: estado pending dice decisión/cambios
  pendientes, nunca «Sincronizado», y la rama none con hash local
  distinto del de la nube no marca ok. Acción por id obsoleto avisa
  «Eso ya no está» sin abrir hoja «nuevo». Ajuste de bolsa futuro no
  suma hoy y el resumen semanal no cuenta trabajado futuro.
- Gestos: borde de volver con `touch-action:pan-y`, un solo puntero y
  click fantasma suprimido; render sin push limpia el clon `.push-out`
  y `nav-animating`; re-agarrar calendario/filas pinta la posición
  visual antes de quitar la transición; la barra ignora el pointerup
  ajeno sin pintar y el segundo dedo; `fold-animating` ya no queda
  atascada al interrumpir un plegable.
- Interfaz/textos: Hoy muestra «hasta el X» discreto junto a «Puedes
  gastar»; «Media por día con bote» donde divide por días con bote;
  enlaces de Ajustes (Cuentas/Presupuestos/Categorías) aterrizan en el
  mes en curso con el plegable abierto; Turno sale del grupo Dinero a
  Trabajo en Añadir; mensajes de categoría vacía, copiar semana vacía
  y vacaciones ya marcadas dicen el motivo real; hoja de conflicto de
  sync con su título como etiqueta (no «Menú»); README con la ruta real
  de capturas y los ítems v278 de PRUEBAS-MANUALES en su sección.
- Test en rojo primero por grupo (`tests/v280.test.mjs`, 18 casos).
  v272 archivada (≤8 entradas).

Parcial:
- Verificación en el iPhone de Adri: pendiente de su veredicto.
  Nada declarado «verificado en iPhone».

No hecho:
- Guardado durable de sync (hallazgo mayor A1): no reescrito; solo se
  deja de marcar ok cuando el hash no casa.
- Semántica de la copia exportada: sin decidir ni cambiar.
- Decisiones de Adri pendientes (p. ej. si los 95 días libres incluyen
  las vacaciones): sin tocar; tampoco el scroll por pestaña.
- Cifras/formato, sync Supabase/SQL, ledger, tombstones y scripts
  intactos. Sin vibración ni notificaciones nuevas.

## aine-v279 · Etiqueta «Día X de Y» en Este mes (2026-12-26)

Hecho:
- Hoy → Este mes: la barra azul del mes transcurrido lleva etiqueta
  visible y dinámica «Día X de Y» (26 de 31 hoy; febrero 28/29 y
  meses de 30 incluidos), discreta sobre la barra. La lectura
  accesible sigue solo en el progressbar, sin duplicar.
- Test en rojo primero (`tests/v279.test.mjs`).

Parcial:
- Verificación en el iPhone de Adri: pendiente de su veredicto.

No hecho:
- Cifras, sync, Supabase/SQL, formato y ledger intactos.

## aine-v278 · Llave suelta en Datos y CSV bancario por concepto (2026-12-26)

Hecho:
- Ajustes → Datos y copia: quitada una llave `}` suelta de la plantilla
  que se pintaba en blanco bajo la fila «CSV bote» y estiraba la tarjeta.
- Importar CSV del banco: la deduplicación mira el concepto (y las
  referencias largas). Mismo importe y fecha o fecha cercana con otro
  concepto ya no se marca «ya lo tienes»/«parecido»: entra como nuevo.
  Reimportar el mismo extracto sigue sin duplicar nada.
- Si ningún movimiento viene marcado, el resumen lo explica y dice que
  se pueden marcar a mano los nuevos de verdad.

Parcial:
- Sin concepto en el movimiento apuntado o en la fila, se conserva el
  criterio anterior (mismo importe/fecha = parecido) para no duplicar
  dinero en silencio; la fila queda visible para marcarla.

No hecho:
- Verificación en el iPhone de Adri: pendiente de su veredicto.

## aine-v277 · Segmentado Apariencia sin partir (cierre animaciones)

- **Hecho:** la regla v276 apuntaba a `.seg` y el segmentado real es
  `.segmented`, así que «Oscuro/Sistema» aún se partía a texto grande
  en la captura a mitad de push. Ahora nowrap en `.segmented`, ancho
  `min(248px,68vw)` en filas de Ajustes y fuente acotada por ancho.
  Test en rojo primero (`tests/v277.test.mjs`).
- **Parcial:** veredicto en iPhone pendiente. Nada «verificado en iPhone».
- **No hecho:** cifras, sync, Supabase/SQL, formato, ledger,
  tombstones, scripts, workflows reales, barra YouTube/trisquel.

## aine-v276 · Ghosting push/pop (vídeo iPhone) + Mi dinero tocable (Adri)

- **Hecho:** causa del vídeo —opacity .6 de página entera, entrante sin
  fondo/alto completo y clon sin el padding de #app (desplazado 16px,
  sin scroll)—. Ahora push/pop con vistas opacas a pantalla completa y
  misma geometría, dim negro separado, sombra de borde, gesto de borde
  opaco; hojas entran desde abajo del todo (320ms), opacas al arrastrar
  y al cerrar, encadenadas tras el cierre real; contexto/press sin
  opacity, plegable sin rise renaciente, toast un solo sistema, filas
  sin overshoot, segmentado sin partir «Oscuro/Sistema». Test en rojo
  primero (`tests/v276.test.mjs`, 8 casos). v268 archivada (≤8).
- **Hecho:** Hoy → Mi dinero: tiles Banco/Efectivo tocables que abren
  la hoja existente de ajustar al saldo real de esa cuenta (mismo
  mecanismo, céntimos, deshacer y sync) y Total destacado con cifras
  tabulares.
- **Parcial:** veredicto en iPhone pendiente; Chromium CPU 4× con
  capturas a mitad de push/pop (entrante opacidad 1, fondo sólido).
  Nada «verificado en iPhone».
- **No hecho:** cifras/fórmulas, sync, Supabase/SQL, formato, ledger,
  tombstones, scripts, workflows reales, barra YouTube/trisquel.

## aine-v275 · Animaciones revisadas todas (Adri: «van un poco mal»)

- **Hecho:** hojas —sin opacidad en la entrada, scrim más oscuro sin
  atenuar toda la app, cristal de la barra siempre el mismo (sin pop
  al abrir hoja/plegable), cierre que ya no se reinicia con su propio
  popstate, posición visual capturada antes de `.closing`, scrim que
  sigue al dedo, arrastre pintado por frame—; barra —muelle tras el
  render (primer frame visible), punto de suelta exacto, pulsación
  larga de Añadir con escala real, will-change solo arrastrando—;
  gestos —filas, swipe de mes y borde izquierdo por frame con
  cancelación, mes con ancho cacheado y contención—; plegables sin
  doble animación ni opacidad, con guarda de interrupción; segmentados,
  interruptor y swipe sin overshoot al encajar y thumb en un frame;
  press de teclado/botones/filas/día que por fin anima (cascada CSS);
  toast con posición fija al crear y salida desde lo visual; push/pop
  tras todo el render; cabecera compacta por frame con histéresis;
  búsqueda y resize coalescidos; latido de importe sin montar/repetir;
  menú contextual con menos blur; entradas sin capas retenidas.
  Test primero en rojo (`tests/v275.test.mjs`, 15 casos).
- **Parcial:** veredicto en iPhone pendiente con checklist; medición
  Chromium 4× antes: pestañas a Calendario/Finanzas 50–117 ms y commit
  de swipe 50–67 ms por el repintado completo (no representativo del
  cristal en Safari). Nada «verificado en iPhone».
- **No hecho:** cifras, sync, Supabase/SQL, formato, ledger,
  tombstones, scripts, workflows reales, forma YouTube/trisquel/
  iconos y paleta sin tocar. Sin simplificar ni quitar efectos.

## aine-v274 · Revisión exhaustiva: UI, accesibilidad y código (Adri)

- **Hecho:** setup —«Atrás» oculto ya no reserva fila en el paso 1, el
  cambio de paso se anuncia (aria-live) y el foco va al título del paso—;
  bienvenida compacta a texto grande para que «Fijar mi dinero» se vea
  sin scroll a 320; chips «Repetir esta semana» de al menos 44px;
  título de la barra compacta 44×44; meses del gráfico de Finanzas con
  zona ampliada y selección por centro más cercano.
- **Hecho:** `package.json` raíz honesto (ya no duplica el del E2E);
  SUPABASE.md alineado con el registro público abierto; workflows
  preparados con suelo de tests (1121) y tsc 5.9.3 al día, sin tocar
  los reales; E2E puede servir `dist/` con `AINE_E2E_ROOT=dist`.
  Test primero en rojo (`tests/v274.test.mjs`, 11 casos). v266 archivada (≤8 entradas).
- **Parcial:** veredicto en iPhone y WebKit pendientes; nada declarado
  «verificado en iPhone».
- **No hecho:** cifras, formato, Supabase/SQL y su configuración,
  cifrado, ledger, tombstones, scripts viejos, workflows reales,
  registro público, barra YouTube/trisquel y paleta sin tocar.

## aine-v273 · Revisión exhaustiva: datos (Adri)

- **Hecho:** borrar un pago suelta el enlace de los movimientos que
  quedan (ya no cambia «Puedes gastar» al recargar); la bolsa de horas
  no suma turnos «trabajado» futuros y un día futuro nace «previsto»
  también al repetir la semana; la media anual divide lo transcurrido
  hasta hoy sin tocar totales; «Lo que viene» muestra el gasto
  programado que ya resta de «Puedes gastar», en orden de fecha;
  `freeDaysTarget` sobrevive a importar/normalizar (defecto 95 intacto).
- **Hecho:** CSV — «1,234»/«0,005» se rechazan como decimal es-ES (el
  punto de miles sigue válido) y el reimport del CSV propio conserva
  cuenta y categoría y reconstruye la transferencia sin inflar
  Entra/Sale; nómina se clasifica por palabra, no por subcadena.
  Test primero en rojo (`tests/v273.test.mjs`, 9 casos). v265 archivada (≤8 entradas).
- **Parcial:** veredicto en iPhone y WebKit pendientes; nada declarado
  «verificado en iPhone».
- **No hecho:** cifras/fórmulas correctas, formato (salvo conservar
  `freeDaysTarget`), Supabase/SQL, cifrado, ledger, tombstones, scripts
  viejos, workflows reales y registro público sin tocar.

## aine-v272 · 2026-12-26

- **Hecho:** documentación honesta y al día tras la revisión exhaustiva: PRUEBAS-MANUALES ya describe Hoy con «Puedes gastar» héroe, día con bote pendiente como trabajado, bolsas 95/49 naturales, Resumen del año, índice de Ajustes, modo claro y pulsación larga del «+»; README dice que Pages sirve solo dist/, que el build calcula su propio grafo, que sin cuenta los datos viven en IndexedDB con espejo y que el aviso de copia antigua no salta con sesión de sincronización; fuera el comentario caducado del workflow CI preparado y RESULTADOS marcado como histórico de v237.
- **Hecho:** los tres E2E que la v270 dejó en rojo, corregidos por
  causa: importe de la hoja protagonista a 390 sin dejar de acotar por
  ancho, fuera el relleno fantasma de 84px que empujaba el teclado a
  375×667 (Fecha/Nota visibles y teclado entero sin scroll) y el E2E
  de animaciones espera el cristal apagado durante el plegable.
- **Parcial:** veredicto en iPhone y WebKit siguen pendientes; nada declarado «verificado en iPhone».
- **No hecho:** sin tocar cifras, formato, sync, Supabase/SQL, cifrado, ledger, tombstones, scripts viejos ni workflows reales (la copia manual de los preparados sigue siendo de Adri).

## aine-v271 · 2026-12-26

- **Hecho:** el bote pendiente de hoy ya no se cuenta dos veces en el
  cierre previsto ni en la previsión de bote de Finanzas: un turno
  previsto con bote apuntado no suma la media encima de su importe real.
- **Hecho:** IndexedDB reconoce un cambio solo de ajustes más nuevo que
  el espejo local (las marcas por clave no se leían) y ya no lo pisa al
  arrancar.
- **Hecho:** el estado de sincronización ya no promete «se reintentará
  solo» en errores permanentes (permiso, cuenta, tamaño).
- **Hecho:** fuera texto y acciones muertas (modo de vacaciones que ya
  no existe, dos exportaciones sin uso) y el contador
  de vacaciones usadas coincide con la bolsa si un día tiene bote.
- **Parcial:** verificado con tests de comportamiento y suite; el
  veredicto en iPhone sigue pendiente.
- **No hecho:** sin tocar formato de datos, Supabase/SQL, cifrado,
  ledger, tombstones, scripts viejos ni workflows reales.

## aine-v270 · Revisión exhaustiva: hoja de dinero, búsqueda, Añadir y gestos de barra (Adri)

- Hecho: auditoría completa (448 estados Chromium) destapó que en gasto/ingreso/transferencia la segunda fila de campos (Fecha/Nota) quedaba recortada e inalcanzable a texto grande y que el importe se cortaba con cinco cifras (clamp en rem que nunca acotaba por ancho); hijos de la hoja sin encoger e importe acotado por vw, € entero. Búsqueda con título y detalle en bloque (antes «Nóminajue, 17 dic»), tiles de Añadir visibles en oscuro y «Transferencia» entera a 320, objetivos ≥44 (cabecera Mi dinero, importes rápidos, campos, meses del gráfico), mes del gráfico con activo visual y aria-controls en filtros, nombre de cuenta sin truncar.
- Hecho: gestos —mover el dedo tras la pulsación larga ya no arrastra ni corrompe la barra, la larga se cancela también en vertical, feedback de presión con el selector real, sin proyección por velocidad al soltar (manda la posición del dedo, como YouTube; era la causa del E2E intermitente), thumb de segmentados centrado y cristal de la barra apagado con hoja abierta o plegable en movimiento. Test primero en rojo (tests/v270.test.mjs, 7 casos). v262 archivada (≤8 entradas).
- Parcial: falta el veredicto de Adri en su iPhone con texto grande; WebKit no arranca en esta VM (faltan librerías del sistema). Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

## aine-v269 · Despliegue Pages: suben los módulos que faltaban en main (Adri)

- Hecho: Pages servía aine-v260 con main en aine-v268. Causa: los pushes v262–v268 no incluyeron `gestures.js`, `home-model.js`, `sheets-misc.js`, `view-ajustes.js` ni `view-finanzas.js`; en main los tests v261/v263 esperaban ese código, el paso de tests del job `build` de Pages fallaba (runs 38–44) y `deploy` se omitía. Esta versión sube esos cinco módulos tal cual están en local y el resto del árbol de texto completo para que no vuelva a faltar ninguno. Rojo reproducido con los archivos remotos de v268 (10/13 en v261+v263) y test nuevo `tests/v269.test.mjs` (3 casos). v261 archivada (≤8 entradas).
- Parcial: falta confirmar el run de Pages en verde y qué versión sirve tras el despliegue; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar; la variable AINE_PAGES_ACTIONS y el Source no se tocaron (el run de v260 desplegó con ellos).

## aine-v266 · Modo claro completo y accesibilidad (Adri)

- Hecho: «Rediseña y arregla todo», punto 5. Foco visible con el azul de acción en claro y oscuro, cabeceras de plegables con objetivo de al menos 44px, tiles y sugerencias con fondo propio en modo claro y movimiento reducido respetado; nombres accesibles, aria-pressed en segmentados y estado de plegables nativo conservados. Test primero en rojo (`tests/v266.test.mjs`, 3 casos). v258 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas claro/oscuro de esta tanda; VoiceOver real solo se confirma en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

## aine-v265 · Estados vacíos y búsqueda cuidados (Adri)

- Hecho: «Rediseña y arregla todo», punto 4. Búsqueda sin resultados con sugerencias tocables (Bote, Vacaciones, Días libres) además del consejo de importe/categoría/fecha; Hoy dice «Este mes aún está en blanco» cuando no hay nada apuntado, sin botones que dupliquen el +; vacíos de Finanzas, Calendario y Ajustes con el mismo lenguaje visual centrado. Test primero en rojo (`tests/v265.test.mjs`, 4 casos). v257 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas de esta tanda; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

## aine-v264 · Hojas de apuntar con lenguaje común (Adri)

- Hecho: «Rediseña y arregla todo», punto 3. Todas las hojas (gasto, ingreso, transferencia, bote, turno, cerrar día, ajuste de bolsa y hoja de día) comparten radio, aire y filas de al menos 52px; fecha y hora con caja acotada que no desborda con texto grande; el botón de guardar de cada hoja queda pegado abajo y visible sin duplicarse, y el arrastre para cerrar sigue fluido sin romper el scroll interno. Test primero en rojo (`tests/v264.test.mjs`, 3 casos). v256 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas de esta tanda; falta el veredicto de Adri en su iPhone con teclado y texto grande. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

## aine-v263 · Ajustes: índice iOS agrupado y estado tocable (Adri)

- Hecho: «Rediseña y arregla todo», punto 2. Índice de Ajustes en tres grupos claros —Cuenta (cuenta/sync y datos/copia), Tu dinero y tu trabajo (dinero y turnos/bote/jornada) y La app (apariencia y avanzado sin jerga)— con la tarjeta de estado sync/copia arriba y sus dos filas tocables hacia Cuenta y Datos, y la versión al pie. Mismas subpáginas push, todo ajuste accesible sin duplicar y barra inferior sin tapar el final. Test primero en rojo (`tests/v263.test.mjs`, 3 casos). v255 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas de esta tanda; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

## aine-v262 · Los 2 E2E v75 en rojo, arreglados por la causa (Adri)

- Hecho: «Rediseña y arregla todo», punto 1. Finanzas filas accionables a 320: el escenario dependía de la fecha —el coche del día 5 creado hace 20 días no siempre está vencido— y a veces solo había una fila accionable; ahora siembra su segundo vencido y sigue exigiendo ≥2 filas alineadas sin recorte. Hoy «Lo que viene» alto 112: fila compacta con menos aire vertical y detalle en una línea, manteniendo «Apuntar» con objetivo ≥44 y la jerarquía título/detalle. Test primero en rojo (`tests/v262.test.mjs`, 3 casos); expectativas de versión actualizadas. v254 archivada (≤8 entradas).
- Parcial: pendiente de cerrar E2E de esta tanda encadenada; falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar. Con E2E en verde, la copia manual de workflows sigue siendo de Adri.

## aine-v261 · Hoy y Añadir rediseñados; Finanzas sin duplicado (Adri)

- Hecho: Hoy en el orden fijo de Adri —Mi dinero → franja del día → Este mes → Tu semana → Lo que viene— con cabecera mínima y píldora de sync discreta solo si hay algo que decir (sincronizando/pendiente/sin conexión/error). «Puedes gastar» es la cifra héroe de Mi dinero (misma cifra forecast, horizonte +7 días intacto), Banco/Efectivo en tiles con importe por ancho real del tile (cqw), total en línea secundaria y píldora de vencidos dentro si los hay. Este mes en tiles Entra/Sale/Bote/Media por día trabajado + barra fina del mes transcurrido, sobres conservados debajo. Tu semana sección propia abierta por defecto (preferencia local si se cierra), forma+color, hoy destacado, finde igual. Fuera el enlace «Horas y vacaciones»: las bolsas viven en Calendario. «Cerrar el día» solo elevado cuando toca, regla 3:00 intacta; vencidos nunca bajo la franja elevada.
- Hecho: Añadir con héroe según el momento («Cerrar el día» si toca cerrar, si no «Bote de hoy», misma elevación que Hoy), rejilla de 2 columnas Gasto/Ingreso/Transferencia/Turno con iconos iOS y filas pequeñas para la otra acción y Ajuste de bolsa; ninguna acción desaparece. Pulsación larga (480 ms) en el botón central abre directamente «Bote de hoy» sin hoja ni drag ni ghost click, con encogido al tocar y nombre accesible que lo anuncia; toque normal abre la hoja. Botón central, trisquel y cápsula YouTube intactos.
- Hecho: Finanzas sin duplicado —fuera «Trabajo y descanso» (bolsa X/95, vacaciones, trabajados/bote, bolsa de horas), que ya vive en Calendario con las tres bolsas desde v260; la bolsa X/95 no se pierde—. Gráfico de 6 meses y Por categoría plegados por defecto; la ruta a categorías abre su plegable. Test primero en rojo (`tests/v261.test.mjs`, 10 casos); expectativas históricas actualizadas explicándolo, sin borrar cobertura. v253 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/tsc/build/E2E/capturas de esta tanda encadenada; falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: cifras y fórmulas intactas en todas las páginas; Supabase, SQL, formato, sync, cifrado, ledger, tombstones, scripts, workflows reales, barra YouTube y trisquel sin tocar; dinero en céntimos enteros.

## aine-v260 · Calendario rediseñado: mes protagonista, tres bolsas y resumen plegable (Adri)

- Hecho: Adri pidió rediseñar Calendario con el diseño propuesto y aprobado («Rediseña Calendario así»). Cabecera limpia con «Calendario» grande, botón Hoy y buscador; debajo el mes en grande con flechas y toque para saltar (año + rejilla de 12 meses, sin input nativo) y el selector Mes|Semana pegado a la navegación. En Semana, Hoy vuelve a la semana actual desde la misma cabecera.
- Hecho: el mes manda —celdas más altas con aire, número grande y un solo dato por celda: trabajado = bote en verde entero, turno previsto = horario compacto «9–17» (minutos o partido en dos líneas como antes), libre/vacaciones/festivo/baja/libre previsto = fondo suave y marca pequeña por forma además de color, sin etiquetas repetidas en cada celda—. Leyenda una vez bajo el calendario solo con lo presente ese mes, con la misma forma+color. Hoy con círculo azul relleno, finde igual que el resto, swipe de mes siguiendo el dedo intacto y hoja de día con Anterior/Siguiente igual; la tira de Hoy conserva sus etiquetas cortas.
- Hecho: bajo el calendario, tarjeta de tres bolsas del año visto —días libres X/95, vacaciones X/49 naturales con el cupo de Ajustes y bolsa de horas con signo— con barras accesibles y disfrutados/previstos/quedan (o exceso); botones de ajuste de horas y plan de vacaciones conservados. Debajo, «El mes en cifras» en tiles: días trabajados, libres, bote del mes y media por día trabajado, con importes acotados por el ancho real del tile (cqw, lección v259) para que el € vaya entero con texto grande.
- Hecho: Semana como lista de filas anchas con fecha, turno/libre, bote y horas, «Vencido» donde aplica y «Copiar esta semana a la siguiente» al final, sin swipe horizontal. «Resumen del año» deja de ser pantalla push y es plegable al final de la misma página (bote del año, días, media, mejor día, gráfico por meses y semana, año en cifras, turnos, bote del mes y ajustes de bolsa); la ruta vieja abre la página con el plegable abierto. Inventario conservado sin duplicar: Mes/Semana, leyenda, bolsas, festivos, copiar semana, ir a mes, hoy, búsqueda y hoja de día. Test primero en rojo (`tests/v260.test.mjs`, 8 casos); expectativas históricas actualizadas explicándolo (versión, orden, plegable en vez de push, Hoy en cabecera, texto de vacaciones), sin borrar cobertura. v252 archivada (≤8 entradas).
- Parcial: suite Node 1045/1045, tsc 5.9.3 limpio, build `dist/` aine-v260 (46 archivos), hash de caché ae23201d301787a6 y 60 capturas de Calendario Mes/Semana por tramos + hoja de día a 320/390/402/430, claro y oscuro, raíz 23 y 28px, con bote largo (12.345,67 €) y turno partido con minutos: sin desborde horizontal, € entero en celdas y tiles, cabecera y hoy sin cortes y barra sin tapar el final. E2E Chromium 58/60 con los 2 rojos preexistentes v75; WebKit no lanzado. Falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado, ledger, tombstones, scripts, workflows reales, barra YouTube y trisquel sin tocar; cifras y fórmulas intactas (bote, bolsas 95/49 naturales, horas); dinero en céntimos enteros.

## aine-v259 · € entero en tiles de Finanzas y vacaciones naturales 49/49 (Adri)

- Hecho: en la captura de Adri en iPhone, los tiles Entra/Sale de Finanzas cortaban el € a la derecha con texto grande pese a las capturas Chromium de v258. Causa: el importe iba a 6,2vw (~25px a 402px) y «+2.046,35 €» no cabe en medio tile; overflow:hidden lo recortaba. Ahora el importe se acota por el ancho real del tile (container queries, cqw), sin overflow oculto: signo, decimales y € enteros en una línea a cualquier ancho y tamaño de texto. Barrido de la misma clase: tile ancho de bote, hero del mes, «Puedes gastar», filas de importes del resumen y «Puedes gastar» de Hoy acotados igual.
- Hecho: vacaciones 2027 salían 33/49 teniendo los 49 días marcados. Causa: el ajuste guardado contaba «laborables» y excluía fines de semana y festivos. La bolsa es de días naturales: cada fecha marcada vacaciones cuenta una vez, finde y festivos incluidos, en Finanzas, Calendario y el plan por rango; fuera el selector Laborables/Naturales de Ajustes (el campo se conserva en los datos por compatibilidad). Días libres X/95 ya contaban naturales y siguen igual.
- Hecho: tests primero en rojo (`tests/v259.test.mjs`, 5 casos: tiles de la captura, barrido, rangos exactos 2027 = 49/49, finde+festivo naturales, versión); expectativas históricas actualizadas explicándolo: versión, vacaciones siempre naturales (model) y fuera vac-mode de Ajustes (v11-fase5/v88), sin borrar cobertura. v251 archivada (≤8 entradas).
- Parcial: suite Node 1037/1037, tsc 5.9.3 limpio, build `dist/` aine-v259 (46 archivos), E2E Chromium 58/60 con los 2 rojos preexistentes v75; geometría Chromium con importes de la captura y ±12.345,67 € a 320/390/402/430, raíz 23 y 28px, claro y oscuro: scrollWidth≤clientWidth y € dentro del tile en todos; capturas Finanzas hero+resumen 320/390/430 claro/oscuro raíz 23px revisadas. Falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado, ledger, tombstones, scripts y workflows reales sin tocar; cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v258 · Finanzas rediseñada e «Ir a un mes» sin input nativo (Adri)

- Hecho: la hoja «Ir a un mes» de Finanzas deja el input nativo de mes de iOS (en la captura de Adri, con texto grande, el lado derecho quedaba vacío/recortado) y usa el patrón de Calendario: selector de año ‹ › y rejilla de 12 meses a ancho completo, mes actual marcado por forma+color+aria-pressed, sin chips ±1.
- Hecho: página Finanzas rehecha en orden iOS —hero del mes (balance grande, tiles Entra/Sale/Bote cobrado), acciones Gasto/Ingreso/Transferencia, Puedes gastar y cuentas solo en el mes actual, Resumen financiero del año en tiles (ingresos/gastos/neto/ahorrado) con detalle de ingresos, medias, detalle del mes y Mes a mes plegables, Trabajo y descanso con bolsa de días libres X/95 destacada y vacaciones aparte, Pagos, gráfico 6 meses, Por categoría con sobres y Movimientos con filtros—. Inventario anterior conservado sin duplicar; cifras y fórmulas intactas. Test primero en rojo (`tests/v258.test.mjs`, 7 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v250 archivada (≤8 entradas).
- Parcial: suite Node 1032/1032, tsc 5.9.3 limpio, build `dist/` aine-v258 (46 archivos) y 48 capturas de toda Finanzas por tramos + hoja «Ir a un mes» a 320/390/430 claro+oscuro raíz 23px sin desborde ni euros cortados. E2E Chromium 58/60: los 2 rojos preexistentes (v75 Finanzas filas accionables a 320 y v75 Hoy «Lo que viene» alto 112); WebKit no lanzado. Falta el veredicto de Adri en su iPhone con texto grande. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado, ledger, tombstones, scripts, workflows reales y barra inferior sin tocar; dinero en céntimos enteros.

## aine-v257 · Finanzas: resumen financiero completo y bolsa de días libres (Adri)

- Hecho: «Ingresos en detalle» pasa a «Resumen financiero» en Finanzas, tras el resumen del mes. Mantiene nóminas/bote/otros y totales de mes y año, y añade gastos registrados y neto del mes y del año, media mensual con meses transcurridos (12 en año cerrado), porcentaje ahorrado registrado solo si hay ingresos y gastos apuntados, y «Mes a mes» con ingresos, gastos y neto. Transferencias fuera; Entra/Sale/Puedes gastar/saldos sin cambiar.
- Hecho: bloque «Trabajo y descanso» del año visto con días trabajados confirmados, días con bote, bolsa de días libres X/95 (disfrutados, previstos, quedan o exceso y barra accesible), vacaciones aparte con el cupo de Ajustes (no suman a los 95) y saldo actual de bolsa de horas. Solo cuentan días marcados, una vez por fecha; día con bote = trabajado. Tests primero en rojo (`tests/v257.test.mjs`, 8 casos); expectativas históricas de versión y nombre de tarjeta actualizadas explicándolo, sin borrar cobertura. v249 archivada (≤8 entradas).
- Parcial: suite Node 1025/1025, tsc 5.9.3 limpio, build `dist/` aine-v257 (46 archivos) y capturas Finanzas 320/390/430 claro+oscuro raíz 23px sin desborde. E2E Chromium 58/60: los 2 rojos preexistentes de v254/v255 (v75 Finanzas filas accionables a 320 y v75 Hoy «Lo que viene» alto 112); WebKit no lanzado. Falta el veredicto de Adri en su iPhone con texto grande y confirmar que los 95 son días «libre» sin contar vacaciones. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado, ledger, tombstones, scripts y workflows reales sin tocar; dinero en céntimos enteros.

## aine-v256 · Finanzas: ingresos en detalle, mes y año (Adri)

- Hecho: nuevo apartado «Ingresos en detalle» en Finanzas, tras el resumen del mes: mes visto y año completo con desglose Nóminas / Bote cobrado / Otros ingresos y total, más «Mes a mes» plegable con el total de cada mes del año. El total es el mismo «Entra» de siempre (misma fórmula, solo se clasifica: nómina por categoría/nota, bote enlazado o histórico que ya sumaba, resto otros; transferencias fuera y bote pendiente aparte sin sumar). Test primero en rojo (`tests/v256.test.mjs`, 4 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v248 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado y barra inferior sin tocar; cifras y fórmulas existentes intactas; dinero en céntimos enteros.

## aine-v255 · Hoy «Puedes gastar» destacada y Semana ordenada (Adri)

- Hecho: (1) en Hoy, «Puedes gastar» se destaca de un vistazo dentro de «Mi dinero» —fondo suave (verde, o rojo si va en negativo), aire y cifra mayor acotada por ancho de pantalla— sin quitar el total ni el desglose por cuentas y con la misma cifra del forecast; (2) en Semana la etiqueta «Vencido» va debajo del texto del día, así el detalle usa todo el ancho en vez de compartir fila con la pastilla; (3) «Copiar esta semana a la siguiente» pasa al final de la lista, tras la tarjeta de la semana, con su aire de 12px encima; (4) en «Turno o día» el campo Fin (21:00 en su captura) ya no sale con el borde derecho cuadrado: fecha/hora nativas sin apariencia de Safari y radio de 14px como Inicio. Test primero en rojo (`tests/v255.test.mjs`, 6 casos, en rojo antes de cada cambio); expectativas históricas actualizadas explicándolo: versión/caché en 46 archivos y el aire de «Copiar semana» en v254 (antes debajo, ahora encima al ir al final), sin borrar cobertura. v247 archivada (≤8 entradas).
- Hecho (paso manual preparado): `docs/ci-workflow.yml` y `docs/pages-workflow.yml` revisados y al día —fuera un fragmento duplicado y corrupto que había quedado en el de Pages, guardia de suite subida a ≥1013 en ambos, tsc 5.9.3— y el `deploy` preparado sigue dependiendo de `build` y del job `e2e`: sin E2E en verde no se despliega. Copiarlos a `.github/workflows/` sigue siendo paso manual de Adri (403 a la integración); guía paso a paso en la entrega.
- Parcial: suite Node 1013/1013, tsc 5.9.3 limpio, build `dist/` aine-v255 y capturas Hoy/Semana/Turno 320/390/430 claro+oscuro raíz 23px sin desborde. E2E Chromium 58/60: los 2 rojos (v75 Finanzas filas accionables a 320 y v75 Hoy «Lo que viene» alto 112) ya salen igual en v254 hoy, comprobado corriendo esos 2 escenarios sobre el zip v254; no son de este cambio. WebKit no se pudo lanzar en este entorno (no instalado). Falta el veredicto de Adri en su iPhone con su texto grande de estos 4 puntos. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado y barra inferior sin tocar; C2 sin activar; ledger, tombstones y scripts como están. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v254 · iPhone texto grande: fecha/hora, Semana, Movimientos y separadores (Adri)

- Hecho: Adri, tras probar en iPhone: (1) campos de fecha y hora nativos acotados dentro de la hoja (ancho completo, sin ancho intrínseco de Safari y letra acotada por pantalla), para que no se salgan en Bote ni en «Cerrar el día» (ni en Turno); (2) en Semana, «Toca para marcar el día» solo en días sin marcar —un día marcado sin detalle ya no lo enseña— y título/detalle en bloque; (3) en Movimientos el nombre usa todo el ancho de la fila (rejilla: nombre arriba a todo ancho, detalle e importe debajo); (4) separadores más visibles en oscuro y claro, 12px de aire bajo «Copiar esta semana a la siguiente» y borde de Buscar dentro del campo (sombra interior), sin cortarse contra la hoja. Test primero en rojo (`tests/v254.test.mjs`, 5 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v246 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande de estos 4 puntos. Nada declarado «verificado en iPhone».
- No hecho: C2 sin activar; ledger, tombstones, workflows y scripts como están por decisión de Adri; registro público abierto; espejo localStorage intacto; SCHEMA/formato, SQL y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v253 · C5 activado: Pages despliega solo dist/ (Adri)

- Hecho: Adri completó el 2026-12-23, guiado paso a paso, los pasos manuales que faltaban de C5: creó la variable `AINE_PAGES_ACTIONS=true` en GitHub y cambió Settings → Pages → Source a «GitHub Actions». Desde este push, el workflow Pages corre los tests, construye `dist/` y despliega solo eso en la URL de siempre; `tests/`, `docs/` y `experimental/` dejan de servirse en la web (404, lo buscado). En la misma sentada dejó Supabase Authentication → URL Configuration correcto: la Site URL ya era `https://6dtyw25ghp-design.github.io/Aine/` y añadió la misma URL a Redirect URLs, así que el enlace de confirmación de correo ya no cae en 404 (el correo viejo seguirá dando 404; hay que reenviar la confirmación).
- Hecho: documentación al estado real (README, `docs/pages-workflow.yml`, `docs/bloque-c-diseno.md`, `SUPABASE.md`, comentario de `scripts/build.mjs`): C5 activado, rollback intacto (Source otra vez a la rama `main` raíz y borrar la variable). Test primero en rojo (`tests/v253.test.mjs`, 4 casos); expectativas históricas de C5 en curso (v204/v205/v210/v226/v227) y de versión actualizadas explicándolo, sin borrar cobertura. v245 archivada (≤8 entradas).
- Parcial: el workflow real sigue siendo el anterior (build + deploy, sin job e2e ni tsc 5.9.3): copiar los cuerpos preparados de `docs/ci-workflow.yml` y `docs/pages-workflow.yml` a `.github/workflows/` sigue siendo paso manual de Adri cuando quiera (403 a la integración). Falta su veredicto en iPhone de v252/v253 (saldo sin futuros, «Programado», barra fluida y sincronizar ahora tras C3/C5). Nada declarado «verificado en iPhone».
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar (solo su configuración de URL, hecha por Adri). Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v252 · Punto 2 auditoría externa: futuros como Programado (decisión de Adri)

- Hecho (P0-2): Adri decidió «Futuros no cuentan hoy, como Programado». El saldo de cada cuenta, el total y el disponible son los de la fecha efectiva de hoy: un movimiento con fecha futura no cuenta hasta que llega su fecha y se enseña como «Programado» en Finanzas (fila y cuenta), Hoy (desglose), búsqueda y hoja de saldo. Un ingreso futuro ya no sube hoy el saldo ni «Puedes gastar».
- Hecho: un gasto programado dentro del horizonte sí resta en «Puedes gastar», aunque aún no baje el saldo de hoy. Apuntar por adelantado un pago fijo lo pasa de pendiente a programado y resta una sola vez, sin inflar la cifra ni descontarlo dos veces. Una transferencia interna futura no castiga; el neto programado del mes entra en el cierre previsto y un CSV con filas futuras tampoco mueve el saldo de hoy al importar.
- Hecho: tests primero en rojo (`tests/v252.test.mjs`, 6 casos). Expectativas históricas actualizadas explicándolo: saldo a fecha explícita en el total de años de datos (model) y en el scheduled del 31 (v248), y de versión, sin borrar cobertura. v244 archivada (≤8 entradas).
- Parcial: verificación suite Node 998/998 (0 fail/cancelled/skipped), tsc 5.9.3 limpio, E2E Chromium 60/60, build `dist/` aine-v252 y capturas 320/390/430 oscuro+claro raíz 23px (24, sin desborde); falta el veredicto de Adri en su iPhone con su texto grande (saldo de hoy sin futuros, «Programado» visible y «Puedes gastar» restando el gasto del horizonte). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar; barra YouTube sin nombres, iconos iOS fijos, burbuja centrada y trisquel intactos. Dinero en céntimos enteros.

## aine-v251 · Tanda P3 auditoría externa: derivaciones, estimación, docs y capturas

- Hecho (P3-25): con cifrado, cada sync ya no deriva la clave PBKDF2 600k dos veces. `unlockState` deriva una vez y la clave que descifra es la de la sesión; con sesión viva de la misma sal, iteraciones y frase (y mismo dueño) descifra con ella: 0 derivaciones. Medido contando `deriveKey` en test: desbloqueo con frase 2→1, syncs siguientes 2→0, código de recuperación 4→3. La sesión se invalida al teclear frase/código nuevo, al activar cifrado, al cambiar de cuenta y al cerrar sesión; si la sal cambia no se reutiliza. Misma sal y frase de sesión, sin debilitar seguridad.
- Hecho (P3-26): fuera la sonda que llenaba `localStorage` con varios MB en búsqueda binaria. El límite práctico se estima sin escribir: `min(5M caracteres, quota/2)` con `navigator.storage.estimate()` si está, 5M de fallback seguro, heurística documentada en `store.js`; las claves de la sonda antigua se limpian.
- Hecho (P3-27): borrado el `autoAt` muerto de Ajustes (`Number()` sobre fecha ISO, siempre 0). La tarjeta dice «Última copia exportada» y solo cuenta exportaciones: la copia automática, que vive en el mismo aparato, no cuenta como exportada.
- Hecho (P3-28): `PRUEBAS-MANUALES.md` reescrito fiel a v251: sin datos de ejemplo en la bienvenida, aviso de que la app publicada apunta a Supabase producción, dos pestañas adoptan la última guardada (sin hoja de elegir versión) y pendientes reales de iPhone/VoiceOver/WebKit sin declarar hechos.
- Hecho (P3-29, en `docs/`): TypeScript unificado a 5.9.3 en README, `docs/ci-workflow.yml` y `docs/pages-workflow.yml`; el `deploy` preparado depende de `build` y de un job `e2e` nuevo. Paso manual exacto de Adri en README y en la cabecera de `docs/pages-workflow.yml` para copiar ambos a `.github/workflows/` (403 a la integración).
- Hecho (P3-31, parcial): `tests/e2e/capturas-version.mjs` parametrizado (`--version/--out/--widths/--themes/--tabs/--font`, parseo y plan probados sin navegador) y documentado en README como sustituto de los `capturas-vNNN.mjs`. Lote de tests [texto] convertido a comportamiento: 9 casos nuevos en `tests/v251.test.mjs` (onboarding, nombre, cero sin signo, Hoy, teclado aria-live, iconos, cuenta/borrado, media de bote, Calendario) y 7 [texto] retirados de `ui`/`fase4` por estar sustituidos: [texto] 100→93 sin borrar cobertura real.
- Hecho: tests primero en rojo (`tests/v251.test.mjs`, 17 casos, 8 en rojo antes y 9 convertidos que ya pasaban). Expectativas históricas actualizadas explicándolo: versión, descifrado con sesión (v12), límite estimado (v172), docs de Pages divergentes a propósito (v227) y README ≤150 líneas, sin borrar cobertura. v243 archivada (≤8 entradas).
- Parcial (P3-29): el CI y el despliegue reales no han cambiado: `.github/workflows/ci.yml` sigue con tsc 5.6.3 y `pages.yml` sin job E2E hasta que Adri copie los cuerpos de `docs/` (paso manual exacto en README). C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- Parcial (P3-31): los 29 `capturas-vNNN.mjs` (97.841 bytes) y los 93 [texto] restantes quedan: el snapshot no borra archivos remotos. Borrar los 29 scripts serían 29 borrados (una tarjeta por archivo si se hace por la herramienta de borrado; o un commit manual de Adri en GitHub) y exige su OK; convertir los 93 [texto] restantes va por tandas. Verificación: suite Node 992/992 (899 comportamiento + 93 [texto]), tsc 5.9.3 limpio, build `dist/` aine-v251, E2E Chromium 60/60 y capturas parametrizadas 320/390/430 oscuro+claro raíz 23px (24, sin desborde); falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho (P3-30, propuesta): retirar los módulos `ledger-*` del runtime queda como propuesta en `docs/ledger-runtime-propuesta.md` (67.231 bytes medidos, ≈16.717 gzip; qué sale, cómo volver y qué observación/diagnóstico se pierde), pendiente del OK de Adri. Ledger sigue en observación, sin activar; C2 sin activar; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato, SQL y producción Supabase sin tocar; barra YouTube, iconos iOS, burbuja centrada y trisquel intactos. Dinero en céntimos enteros.

## aine-v250 · Tanda P2 auditoría externa: hojas, teclado, leyendas y confirmaciones

- Hecho (P2-13): Gasto/Ingreso/Transferencia con un solo guardar, el de abajo en el pie; arriba solo Cancelar. El teclado se pega al pie, sin hueco vacío debajo.
- Hecho (P2-14): teclado propio también en pago fijo, fecha exacta, apuntar pago y sobre mensual.
- Hecho (P2-15, propuesta): recuerda última categoría y cuenta por tipo en pref local del aparato (sin tocar formato sincronizado) e importes rápidos visibles en Gasto/Ingreso.
- Hecho (P2-17): Finanzas ya no repite el mes en cabecera y selector.
- Hecho (P2-18): leyenda del calendario solo con lo presente en el mes, en rejilla alineada.
- Hecho (P2-19): «Este mes» enseña la media del bote desde 2 días, no con uno.
- Hecho (P2-20): Tombstones, Sincronización ledger y copia antigua de Argent tras «Modo diagnóstico» en Avanzado; «Gestos avanzados» pasa a Apariencia. Ledger sigue en observación, sin activar.
- Hecho (P2-21, propuesta): «¿Qué datos mandan?» enseña en cada lado fecha, nº de movimientos y saldo, con lo ya descargado; sync y producción sin tocar.
- Hecho (P2-22): «Cerrar sesión en todos los aparatos» pide confirmación antes.
- Hecho (P2-23): «Copiar esta semana a la siguiente» vive en la vista Semana y copia la semana visible; fuera de la bolsa de horas.
- Hecho (P2-24): leyenda del gráfico «Ingresos / Gastos» (antes «Gastos (punta)»).
- Hecho: tests primero en rojo (`tests/v250.test.mjs`, 12 casos, 12 en rojo antes). Expectativas históricas actualizadas explicándolo: versión, un solo guardar (v217/v219), cabecera de Finanzas (ios-reference), Gestos en Apariencia (v195) y pref local `lastMovement` (modules), sin borrar cobertura. v242 archivada (≤8 entradas).
- Parcial (P2-16): degradado inferior tras la barra para que el texto de detrás no compita, sin cambiar su forma ni opacarla: Adri pidió translúcida exactamente como YouTube (v244-245), así que la cápsula sigue igual y solo se vela el fondo bajo ella; su veredicto en iPhone manda. Parcial (P2-14): saldo de cuenta (con signo), saldo inicial de cuenta nueva, efectivo del bote mixto y gasto del día siguen con teclado del sistema: son importes secundarios o con signo y el teclado propio no encaja sin romper esas hojas.
- Parcial: verificación suite Node 982/982, tsc 5.9.3 limpio, E2E Chromium 60/60, build dist/ aine-v250 y capturas 320/390/430 raíz 23px; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar; barra YouTube sin nombres, iconos iOS fijos, burbuja centrada y trisquel intactos. Dinero en céntimos enteros.

## aine-v249 · Tanda P1 auditoría externa: búsqueda, nombres, mes visto, vencidos, CSV y fecha efectiva

- Hecho (P1-6): buscar una categoría lleva a Finanzas → «Por categoría» (`#fin-categorias`) con su tipo (gasto/ingreso), no a Ajustes raíz.
- Hecho (P1-7): privacidad ya no dice pedir al administrador que borre la cuenta; dice que está «Borrar mi cuenta» en «Cuenta y sincronización».
- Hecho (P1-8): un solo nombre, «Puedes gastar», también bajo Banco en Hoy (antes «Puedo gastar»); visible y aria unificados.
- Hecho (P1-9): Finanzas fuera del mes en curso oculta lo de hoy (banner «Puedes gastar», cuentas, vencidos de cualquier mes, cuotas y «Con fecha fija»); quedan resumen, pagos, categorías, gráfico y movimientos del mes visto.
- Hecho (P1-10): vencidos, el recuento cuenta lo mismo que la suma (gastos) en Hoy y Finanzas; un ingreso vencido sigue listado sin inflar el número.
- Hecho (P1-11): CSV del banco casa con pagos pendientes (importe exacto en céntimos, misma cuenta/tipo, vencimiento a ≤10 días, concepto parecido ordena). En revisión se sugiere «Este es tu pago X»: marcado solo si es único y claro; ambiguo, elige la persona o no enlaza. Al importar, el movimiento enlaza y el periodo queda apuntado sin duplicar ni descontar otra vez en la previsión.
- Hecho (P1-12): fecha efectiva también en la comparación mismo tramo (Calendario) y al fijar saldo de cuenta (Hoy y hoja de cuenta); los valores por defecto del modelo usan la hora de cambio de día.
- Hecho: tests primero en rojo (`tests/v249.test.mjs`, 11 casos, 10 en rojo antes; el guard «sin casar» ya pasaba). Expectativas históricas actualizadas explicándolo: nombre «Puedes gastar» (v10/v176/v183/v214/v215/v220/fase4/ui), privacidad (fase1), banner solo en mes en curso (v11-fase2) y de versión, sin borrar cobertura. v241 archivada (≤8 entradas).
- Parcial: verificación suite Node 970/970, tsc 5.9.3 limpio, E2E Chromium 60/60, build dist/ aine-v249 y capturas 320/390/430 raíz 23px; falta el veredicto de Adri en su iPhone (buscar categoría, Finanzas en mes pasado, revisión CSV con enlace). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar (el enlace CSV usa el `link` de siempre); barra YouTube sin nombres y trisquel intactos. Dinero en céntimos enteros.

## aine-v248 · Tanda P0 auditoría externa: fusión sin borrar pagos, código E2E y mensaje honesto

- Hecho (P0-1): la fusión entre aparatos ya no borra pagos. `paidPeriods`/`skippedPeriods` se fusionan periodo a periodo, `paidMovementId` de scheduled como entrada única y las patas de bote como conjunto de la fila ganadora; una entrada solo desaparece si su movimiento tiene tombstone (desapuntado de verdad). Meses distintos en cada aparato se unen (saldo −400 € en el caso reproducido, antes −200 €), mismo mes en ambos deja un solo movimiento (importes distintos = conflicto), apuntar manda sobre omitir y pagar en un aparato sobrevive a editar el nombre en el otro.
- Hecho (P0-3): el código de recuperación E2E ya no se puede perder por cerrar la hoja. Nada se activa hasta confirmar que se ha guardado tecleando el primer grupo del código; cerrar (X/gesto) o «Cancelar la activación» cancela sin tocar la nube. «Exportar el código» usa el mismo camino que las copias (`shareOrDownload`, `navigator.share` con archivo en iPhone). El sobre de recuperación persiste en metadatos locales hasta la primera subida cifrada: recargar antes de subir ya no lo pierde ni sale «Tu nube ha dejado de estar cifrada».
- Hecho (P0-4): desactivar el cifrado ya no se revierte solo. La intención (`pendingEncryptUpload`) persiste en los metadatos locales de sync hasta confirmar la subida en el nuevo formato; ver la nube aún cifrada no reactiva `e2e:true` y la intención no se limpia antes de que la subida confirme.
- Hecho (P0-5): `localHolidays`, `budgets` y `categories` se fusionan por entrada (añadir en cada aparato une ambos; misma entrada con valores distintos manda la marca y se cuenta). La fusión cuenta ediciones coincidentes (`discarded`, ambas marcas tras la última sync común) y el aviso ya no dice «sin perder nada» cuando mandó la edición más reciente. Tests primero en rojo (`tests/v248.test.mjs`, 11 casos, 10 en rojo antes; desapuntar con tombstone ya pasaba); expectativas históricas actualizadas explicándolo: v168 (desapuntar sin tombstone ya no borra la entrada ajena), v172 (categorías por entrada), presupuesto de líneas de model.js (2200 → 2500: la fusión por entrada vive junto a mergeStates) y de versión, sin borrar cobertura. v240 archivada (≤8 entradas).
- Parcial: quitar una omisión, borrar/renombrar un festivo, presupuesto o categoría no deja rastro en el formato actual, así que ese borrado puede resucitar desde el otro aparato; arreglarlo exige tombstones por entrada (campo nuevo en datos): propuesta para Adri, no activada. P0-2 (movimientos futuros cuentan hoy) sin tocar: pendiente de la decisión de Adri. Verificación: suite Node 959/959 (0 fail/cancelled/skipped), tsc 5.9.3 limpio, E2E Chromium 60/60 y build dist/ aine-v248; falta el veredicto de Adri en su iPhone (activar/desactivar cifrado con el código y aviso de fusión). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar (la intención E2E vive en metadatos locales, no en el formato sincronizado); barra y trisquel intactos. Dinero en céntimos enteros.

## aine-v247 · Confirmación de correo sin 404 (Adri)

- Hecho: Adri («Cuando voy a confirmar el correo la página da error 404»). Causa: el alta no pasaba `redirect_to` (la recuperación sí), así que el enlace de confirmación caía en la Site URL del panel de Supabase; si esa no es la URL pública de Áine, 404. Ahora `signUp` pide volver a la página actual (`location.origin + location.pathname`), igual que `recoverPassword`, y `SUPABASE.md` deja la configuración exacta del panel (Site URL y Redirect URLs = `https://6dtyw25ghp-design.github.io/Aine/`), el síntoma y la cura, incluido que el enlace ya enviado seguirá dando 404 y hay que reenviar la confirmación. Test primero en rojo (`tests/v247.test.mjs`, 2 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v239 archivada (≤8 entradas).
- Parcial: falta que Adri compruebe en el panel de Supabase (Authentication → URL Configuration) que Site URL y Redirect URLs son exactamente la URL de Áine, y que un alta nueva confirme sin 404; el código no puede cambiar la configuración del panel. C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v246 · Iconos de la barra como iOS (Adri)

- Hecho: Adri («Mismo iconos que iOS»): la cápsula YouTube de v245 se queda, pero los glifos pasan a los de iOS en contorno SF —house, calendar, creditcard y slider.horizontal.3— con trazo 1.8 a 26px, fijos al seleccionarse (v237: solo cambian pastilla y color). Fuera la casa maciza de YouTube de v243 y los puntos de día del calendario; trisquel intacto en su círculo. Test primero en rojo (`tests/v246.test.mjs`, 2 casos); expectativas históricas de icono/trazo/versión actualizadas explicándolo, sin borrar cobertura. v238 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (iconos como iOS en la barra YouTube y fluidez al cambiar de pestaña). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v245 · Barra YouTube: pastilla ancha y cristal ligero (Adri)

- Hecho: Adri probó la v244 y la barra seguía sin estar como la de YouTube o no iba fluida. Medida fina de su captura (515×1120, escalada a 402pt): cápsula inset ~21, alto ~51 y pastilla ancha (~80×39, casi todo el segmento); la nuestra era inset 16, alto 56 y pastilla estrecha de 64×48, y ahí estaba la diferencia. Ahora inset 20, alto 52, radio 26, pastilla de segmento+4 × 40 centrada en el icono (v240) y cristal más translúcido y ligero: `rgba(15,15,15,.48)` con blur 18px/saturate 160% en oscuro y `.55` en claro, un solo material en reposo, arrastre y asentamiento. Fluidez: el blur de 28px obligaba a Safari a repintar el cristal cada frame; baja a 18px, la pastilla ya no transiciona opacidad y el muelle pasa de k=340 a k=520 (asentamiento corto, sin flotar), todo en transform/WAAPI como siempre. Test primero en rojo (`tests/v245.test.mjs`, 2 casos); expectativas históricas de barra/versión actualizadas explicándolo, sin borrar cobertura. v237 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (barra como YouTube: cápsula baja, pastilla ancha, translucidez y fluidez al cambiar de pestaña). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v244 · Barra YouTube más arriba y translúcida (Adri)

- Hecho: Adri comparó la v243 con su captura de YouTube («parece estar situada un poco más para arriba» y «un poco translúcida; déjala exactamente igual»). Medida sobre la captura (515×1120): el borde inferior de la cápsula queda a ~42px del borde, ~32px escalado a 390–402pt, así que el hueco inferior pasa a `max(32px, safe-area - 2px)` en la regla base y en el ancla `100dvh` (misma posición en toda pestaña). El cristal baja de `rgba(18,18,18,.78)` a `rgba(15,15,15,.55)` con blur 28px/saturate 180% en oscuro y a `.62` en claro, un solo material en reposo, arrastre y asentamiento; `prefers-reduced-transparency` sigue opaco. Test primero en rojo (`tests/v244.test.mjs`, 2 casos); expectativas históricas de barra/versión actualizadas explicándolo, sin borrar cobertura. v236 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (altura y translucidez como YouTube, burbuja centrada y fluidez del cristal). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v243 · Barra exactamente YouTube (Adri)

- Hecho: Adri («¿Puedes hacerla exactamente igual?»): medidas y colores tomados de su captura de YouTube escalada a 390pt —cápsula inset 16, 56px de alto, radio 28, cristal negro translúcido `rgba(18,18,18,.78)` con blur 24px/saturate 160% y borde claro, pastilla gris `rgba(255,255,255,.18)` de 48px a 4px del borde, iconos blancos de 26px (casa maciza siempre, resto trazo, sin cambiar al seleccionar) y Añadir como círculo de trazo de 28px con el trisquel blanco dentro, como el «+» de YouTube; sin nombres visibles, muelle WAAPI y arrastre intactos, un solo material de cristal en todo estado. En claro, cristal blanco con iconos negros. Sustituye el silver de v239 y la cápsula opaca de 64px de v242. Test primero en rojo (`tests/v243.test.mjs`, 2 casos); expectativas históricas de barra y de versión actualizadas explicándolo, sin borrar cobertura. v235 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (barra idéntica a YouTube, burbuja centrada y fluidez del cristal). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v242 · Barra flotante tipo YouTube sin nombres (Adri)

- Hecho: a petición de Adri (barra YouTube flotante sin nombres, como su captura), interpretación aplicada: cápsula flotante opaca de 64px con solo iconos iOS fijos de 28px centrados, indicador pastilla 64×44 tras el activo viajando con el muelle WAAPI y el arrastre de siempre, sin etiquetas visibles (los nombres quedan en `aria-label`) y sin ripple Material. Añadir conserva el círculo silver de 40px con el trisquel oscuro intacto. Sustituye las etiquetas de v235 y su acotado de v241. Test primero en rojo (`tests/v242.test.mjs`, 2 casos); expectativas históricas de etiquetas/altura/ripple y de versión actualizadas explicándolo, sin borrar cobertura. v234 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (barra tipo YouTube sin nombres, burbuja centrada y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v241 · Etiqueta «Calendario» entera en la barra (Adri)

- Hecho: Adri mandó captura («Calendario se corta cuando está seleccionado»): la etiqueta activa va en semibold y «Calendario» a 12px con letter-spacing superaba el ancho de su pestaña (~74px a 402) en Safari, y el `overflow:hidden` de la pestaña la recortaba por ambos lados. La etiqueta pasa a `clamp(8.5px,2.65vw,11px)` sin letter-spacing, acotada por ancho de pantalla con margen en 320–430px; el resto de la barra (flotante Material, silver, burbuja centrada v240, iconos fijos, fondo opaco, muelle WAAPI) intacto. Test primero en rojo (`tests/v241.test.mjs`, 2 casos); expectativas de versión actualizadas explicándolo, sin borrar cobertura. v233 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (etiqueta «Calendario» entera seleccionada y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v240 · Burbuja de la barra centrada en cada icono (Adri)

- Hecho: Adri («Las burbujas cuando estás en un icono no terminan de estar centradas, revísalas»). Causa: `.tabs` lleva padding lateral (4px; 2px en estrecho) y el reposo de la burbuja repartía el ancho total de la barra entre 5 ignorándolo, así que quedaba 3,2px corrida a la izquierda en Hoy y 3,2px a la derecha en Ajustes, centrada solo en Añadir. Ahora la geometría mide el centro real de cada botón (`centers`, una vez por agarre/repintado/redimensión, nunca por `pointermove`: fluidez v232 intacta), el reposo es centro menos medio indicador y el dedo cambia de pestaña en el punto medio entre centros reales. Test primero en rojo (`tests/v240.test.mjs`, 3 casos); expectativas de versión actualizadas explicándolo, sin borrar cobertura. v232 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (burbuja centrada en cada icono, etiquetas enteras y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v239 · Barra silver y círculo silver al trisquel (Adri)

- Hecho: a petición de Adri («Ponle un color silver»), el rojo de v238 pasa a silver en toda la barra: círculo del trisquel en degradado silver (`rgb(241,243,244)` → `rgb(192,192,192)` → `rgb(218,220,224)`) con el trisquel oscuro `rgb(32,33,36)` dentro —blanco sobre silver no se leería; contraste 8,85:1 sobre el tono medio—, indicador pastilla `rgb(95,99,104)` en oscuro con icono activo blanco (6,05:1) y `rgb(218,220,224)` en claro con icono oscuro (11,73:1), ripple en el mismo par silver. Sin rastro del rojo anterior en la barra; iconos fijos de v237, etiquetas, fondo opaco sin cristal y muelle WAAPI intactos. Test primero en rojo (`tests/v239.test.mjs`, 2 casos); expectativas históricas de color y de versión actualizadas explicándolo, sin borrar cobertura. v231 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (barra silver, círculo silver, etiquetas enteras y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v237 · Iconos de la barra fijos al seleccionar (Adri)

## aine-v238 · Círculo rojo al trisquel y barra en rojo (Adri)

- Hecho: a petición de Adri («Vuelve a ponerle el círculo al trisquel y cambia el azul por el rojo»), Añadir recupera el círculo de acento con el trisquel blanco dentro —ahora rojo sólido `rgb(179,38,30)`, 40px con márgenes de -4px para que la etiqueta siga alineada con el resto en la barra con nombres— y los tonos azules de la barra pasan a rojo en oscuro y claro: indicador pastilla `rgb(147,0,10)`/`rgb(255,218,214)`, icono activo y ripple en el mismo par tonal, etiqueta enfocada en claro `rgb(65,0,2)`. Sin rastro del azul anterior en la barra; iconos fijos de v237, etiquetas, fondo opaco sin cristal y muelle WAAPI intactos. Test primero en rojo (`tests/v238.test.mjs`, 2 casos); expectativas históricas de color y de versión actualizadas explicándolo, sin borrar cobertura. v230 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (círculo rojo del trisquel, barra en rojo, etiquetas enteras y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

- Hecho: a petición de Adri («Que los iconos de la barra no cambien cuando estén seleccionados»), cada pestaña lleva un solo icono, siempre el mismo outline iOS (house, calendar, trisquel intacto, creditcard, slider.horizontal.3): fuera el crossfade outline→`.fill` (`.ico-stack`) y el cambio de grosor de trazo al activarse (1.7/1.4 → 1.8, igual que en reposo). La pestaña activa se marca solo con el indicador pastilla y el color, como pidió Adri; barra flotante Material, etiquetas, ripple, fondo opaco y muelle WAAPI intactos. Test primero en rojo (`tests/v237.test.mjs`, 2 casos); expectativas históricas v213/v232/v236 y de versión actualizadas explicándolo, sin borrar cobertura. v229 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (iconos iguales seleccionados o no, indicador y color marcando la activa, fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v236 · Barra flotante con iconos iOS, Material conservado (Adri)

- Hecho: a petición de Adri («Iconos de iOS en la barra y hazla flotante», justo después de la v235 Android), interpretación aplicada: se conserva Material —etiquetas visibles, indicador pastilla 64×32, ripple al tocar, colores tonales azules, fondo 100% opaco sin cristal y muelle WAAPI en el compositor con arrastre con el dedo— y solo cambian las dos cosas pedidas. La barra deja de ir a todo ancho pegada abajo y flota como cápsula separada de los bordes: 12px laterales (con safe-area), hueco inferior `max(12px, safe-area)`, 72px de alto, radio 36 y sombra; anclada por `100dvh` como siempre para que no se mueva entre pestañas.
- Hecho: iconos estilo iOS/SF Symbols con `.fill` en la activa (house, calendar, creditcard —nuevo, sustituye al bolsillo de Finanzas en la barra— y slider.horizontal.3), precargados outline/fill con crossfade como en v232; trisquel de Añadir intacto. Test primero en rojo (`tests/v236.test.mjs`, 2 casos); expectativas históricas de barra/versión actualizadas explicándolo, sin borrar cobertura. v228 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (flotante, iconos iOS, etiquetas enteras y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v235 · Barra inferior Material 3, como Android nativo (Adri)

- Hecho: a petición de Adri («¿Puedes hacer la barra inferior igual que android nativo?»), la barra pasa a Navigation Bar de Material 3: a todo ancho y pegada al borde inferior (no flotante), 80px + safe-area, fondo surface-container 100% opaco sin cristal en ningún estado, indicador pastilla 64×32 tras el icono activo, icono 24px, etiqueta visible de 12px bajo cada icono y ripple Material al tocar desde el punto de contacto. Sustituye a la cápsula flotante iOS (v231-v234), al «sin nombres» de v211 y al círculo de acento de Añadir de v218 (el trisquel va como icono, sin tocar; en Material la etiqueta es parte del componente). Colores tonales azules tipo Google en claro y oscuro.
- Hecho: el indicador sigue viajando con el muelle WAAPI en el compositor y con el dedo (fluidez y opacidad de v234 intactas, solo transform/opacity, interrumpible, clamp dentro); ya no crece como lente ni se apaga tras Añadir. Test primero en rojo (`tests/v235.test.mjs`, 2 casos); expectativas de versión actualizadas explicándolo, sin borrar cobertura. v227 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (aspecto Material, etiquetas enteras y fluidez del indicador). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v234 · Barra opaca sin cristal y muelle en compositor (Adri)

- Hecho: Adri probó v233 en su iPhone y la barra seguía transparentándose o sin ir fluida. Replanteo, no otro parche: fuera el cristal de la barra inferior —sin `backdrop-filter` en ningún estado y fondo sólido 100% opaco (oscuro y claro, reposo/arrastre/hoja/plegable el mismo material; cápsula también sólida)—, porque el intercambio reposo-con-blur/viaje-sin-blur de v232-v233 es lo que Safari enseñaba como transparencia. Se pierde el translúcido a propósito: manda que no se transparente.
- Hecho: el muelle de la cápsula deja el rAF en el hilo principal (competía con el render completo de la pestaña nueva y frenaba el primer tramo) y pasa a keyframes WAAPI muestreados de la misma física (`springFrames`, 120 Hz, clamp siempre, velocidad del dedo heredada, interrumpible desde el estado visual) que corren en el compositor; arranca antes del render de la vista y el re-render no lo reinicia. Sin transición de color en pestañas (pintura por frame); iconos siguen en opacity/transform. Test primero en rojo (`tests/v234.test.mjs`, 3 casos); expectativas v225/v232/v233/ui/ios-reference y de versión actualizadas explicándolo, sin borrar cobertura. v226 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (que ya no se transparente al cambiar de pestaña y que el viaje vaya fluido). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v233 · Barra opaca al cambiar de pestaña (Adri)

- Hecho: Adri mandó vídeo de la v232 («Cada vez que se cambia de pestaña se transparenta»): durante el viaje de la cápsula se leía el texto de detrás a través de la barra. Causa: en v232 el cristal (`backdrop-filter`) se apaga durante todo el movimiento para que Safari no lo repinte por frame, pero el fondo seguía translúcido (.78 en oscuro); sin blur, la transparencia se ve tal cual. Arreglo sin perder fluidez: el blur sigue apagado en movimiento, pero el fondo pasa a casi opaco (.97, mismo tono y brillo especular, oscuro y claro); en reposo la opacidad sube (.78→.90 oscuro, .66→.88 claro) para que al volver el blur al asentar no haya salto de material. La barra compacta, que pierde el blur con plegable/hoja (v225), recibe el mismo fondo casi opaco mientras tanto. Test primero en rojo (`tests/v233.test.mjs`, 3 casos); expectativas de versión ajustadas a v233 explicándolo, sin borrar cobertura. v225 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (que la barra ya no se transparente y siga fluida con su texto grande). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v232 · Barra fluida en Safari e iconos rediseñados (Adri)

- Hecho: Adri probó la v231 en su iPhone («sigue sin ir fluida») y pidió rediseñar los iconos de la barra con el trisquel intacto. Perfil de Safari de la v231 y arreglo sin simplificar la animación: el `backdrop-filter` volvía al soltar el dedo y Safari repintaba el cristal en cada frame del muelle (ahora la clase `moving` lo apaga durante todo el viaje, arrastre y asentamiento, y vuelve solo en reposo); `pointermove` leía `getBoundingClientRect`/`clientWidth` y reescribía clases/aria de las cinco pestañas en cada evento (ahora geometría cacheada medida una vez al agarrar, pintura una vez por frame con la última posición y `paintTabs` solo al cambiar de pestaña); al cruzar de pestaña se parseaba un SVG nuevo con `innerHTML` (ahora outline y fill van precargados apilados y el cambio es crossfade opacity/transform). Muelle, lente 1,07, clamp, háptica y funciones intactos.
- Hecho: iconos de barra rediseñados como set propio coherente (esquinas muy redondas, trazo uniforme, detalle distintivo: puerta en Hoy, puntos de día en Calendario, bolsillo con moneda en Finanzas, mandos en Ajustes con su fill nuevo); trisquel de Añadir sin tocar, 30px y sin nombres visibles como aprobó Adri. Test primero en rojo (`tests/v232.test.mjs`, 3 casos); expectativas históricas de iconos (ui/v213) y de versión ajustadas explicándolo, sin borrar cobertura. v224 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez de la barra e iconos nuevos con su texto grande). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v231 · Barra inferior rediseñada, animación incluida (Adri)

- Hecho: a petición de Adri («Rediseña por completo la barra inferior animación incluida»), la barra se rehace por dentro y por fuera conservando lo aprobado (5 pestañas sin nombres visibles, iconos 30px, activa en acento sobre cápsula clara en oscuro, Añadir círculo de acento 44px con trisquel blanco, barra subida +6px, arrastre manteniendo el dedo, re-tocar sube, aria/teclado). DOM persistente: antes se recreaba en cada render y el muelle nacía de cero; ahora la cápsula viaja con muelle físico interrumpible (rigidez/amortiguación tipo iOS) que hereda la velocidad del dedo al soltar y se puede agarrar a mitad sin salto. La lente al arrastrar crece solo con transform (scale en el mismo translate3d, contado en el clamp para no asomar por Hoy/Ajustes), sin tocar width/height/top por frame y sin backdrop-filter mientras el dedo mueve. Iconos con escala muelle al activarse, háptica al cruzar de pestaña arrastrando donde la plataforma la permite, cristal con borde especular en claro y oscuro, reduced-motion instantáneo. Test primero en rojo (`tests/v231.test.mjs`, 2 casos); expectativas de versión ajustadas a v231. v223 archivada (≤8 entradas).
- Hecho: libre previsto automático de v230 confirmado por Adri («automático bien»); sin cambios ahí.
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez y tacto de la barra con su texto grande). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v230 · Horario del previsto y libre previsto en el calendario (Adri)

- Hecho: a petición de Adri («En el calendario, los días de previsto pon el horario» y «día libre también previsto»), la celda del previsto (Mes y tira «Tu semana») enseña el horario compacto («9–17», «19–3») en vez de las horas («8 h»); con minutos o turno partido va en dos líneas enteras (inicio/fin o tramo/tramo), con la letra acotada por ancho de pantalla y celda más alta (68px Mes, 90px tira) para que a texto grande no se corte. El horario completo sigue en el aria y en la hoja del día; el trabajado sin bote sigue enseñando sus horas y con bote, el importe.
- Hecho: un día libre futuro es un «Libre previsto»: celda «Libre / prev.» con marcador discontinuo, leyenda «Libre prev.», vista Semana, hoja del día, buscador y chip del editor («Libre prev.» si la fecha es futura, también al cambiar la fecha en la hoja) lo nombran así. Sin tipo nuevo en los datos: sigue siendo «libre» y lo previsto se deriva de la fecha; al llegar el día pasa a libre a secas. Sync, formato y SCHEMA intactos. Test primero en rojo (`tests/v230.test.mjs`, 4 casos); expectativas v10/fase0/v219 y de versión ajustadas explicándolo, sin borrar cobertura. v222 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium con raíz 23px a 320/390/402/430 (sin recortes; capturas en el informe de entrega); falta el veredicto de Adri en su iPhone con su tamaño de texto. Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v229 · Chips de Tipo uniformes con texto grande (Adri)

- Hecho: a petición de Adri («Se ve mal», captura 2026-12-21 con texto grande), los chips de «Tipo» en «Turno o día» dejan de salir enormes y desiguales según el largo de la palabra (4 + 2, con el padding asimétrico de los chips de categoría): rejilla 3×2 de celdas iguales, 48px de alto, padding simétrico y letra acotada por ancho de pantalla (`clamp(12px,4.1vw,17px)`) para que «Vacaciones» quepa entera a 320-430 sin recorte. Test primero en rojo (`tests/v229.test.mjs`, 2 casos); expectativas de versión anteriores ajustadas a v229 explicándolo, sin borrar cobertura. v221 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium con raíz 23px (320/390/402/430: seis celdas iguales, sin recorte); falta el veredicto de Adri en su iPhone con su tamaño de texto. Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v228 · Build de Pages en verde: CI preparada sin fingirla activa

- Hecho: el run de Pages de v227 salió rojo y la causa no era C5: en un checkout limpio, los tests v219/v222 exigían en `.github/workflows/ci.yml` la guardia de cancelados, tsc 5.9.3, check-cache-version y build, pero ese contenido solo vivía en local/`docs/` —la integración no puede escribir workflows (403) y el `ci.yml` real sigue antiguo—. Reproducido en local con el `ci.yml` real y Node 22: 900/902, exactamente esos 2 fallos.
- Hecho: expectativas corregidas explicándolo, sin borrar cobertura: la guardia se exige donde sí está (`docs/ci-workflow.yml` preparada y `pages.yml` creado por Adri, que sí falla con cancelados) y el `ci.yml` local del checkout queda igualado al real para que un verde local no vuelva a mentir. Test primero en rojo (`tests/v228.test.mjs`, 2 casos). v220 archivada (≤8 entradas).
- Parcial: actualizar el `ci.yml` real sigue siendo paso manual de Adri (pegar `docs/ci-workflow.yml`); hasta entonces CI corre la suite sin guardia y con tsc 5.6.3, aunque Pages sí lleva guardia. C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions tras build en verde. Nada declarado «verificado en iPhone».
- No hecho: C2 sigue sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v227 · C5 en curso: workflow de Pages creado, test corregido (Adri)

- Hecho: con el OK de Adri, C5 avanza un paso: él mismo creó `.github/workflows/pages.yml` en GitHub el 2026-12-21 (la integración no puede escribir workflows, 403), con tests con guardia de fallos/cancelados, `check-cache-version`, build de `dist/` (46 archivos, sin tests/docs/experimental) y configure/upload/deploy cerrados tras la variable `AINE_PAGES_ACTIONS`. La copia documentada `docs/pages-workflow.yml` queda sincronizada con el workflow real (mismo cuerpo, acciones Pages v5/v4/v4) y `docs/bloque-c-diseno.md`/`README.md` cuentan el estado real.
- Hecho: el primer run destapó que el test histórico de v210 exigía que `pages.yml` NO existiera; corregida esa expectativa y las de v173/v204/v205/v226 explicándolo, sin borrar cobertura. Test primero en rojo (`tests/v227.test.mjs`, 3 casos). v219 archivada (≤8 entradas).
- Parcial: C5 aún no despliega. Faltan, en la misma sentada y tras ver build en verde, la variable `AINE_PAGES_ACTIONS=true` y Settings → Pages → Source: «GitHub Actions»; hasta entonces Pages sigue sirviendo la raíz de `main` y el job deploy se omite. Nada declarado «verificado en iPhone» por esta versión documental/test.
- No hecho: C2 sigue sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v226 · C3 activado: Supabase endurecido en producción (Adri)

- Hecho: con el OK explícito de Adri, C3 se ejecutó primero en Aine pruebas y después en producción Aine. La verificación devolvió RLS forzada, `anon` sin lectura, los cuatro privilegios de `authenticated` y el CHECK de objeto JSON; una lectura anónima posterior contra producción devolvió 401 / 42501. El endurecimiento queda incorporado a `schema.sql` y al SQL embebido de `SUPABASE.md` (`force row level security`, revoke a `public`/`anon`, CHECK `aine_data_data_object`, `search_path = ''` en el trigger y grant solo a `authenticated`), para que una instalación nueva nazca endurecida. `docs/bloque-c-diseno.md` y la migración quedan actualizados como registro; rollback preparado sin re-conceder nada a `anon`/`public`.
- Hecho: test primero en rojo (`tests/v226.test.mjs`, 3 casos); expectativas históricas de v204/v205/v210 y de versión actualizadas explicándolo, sin borrar cobertura. v218 archivada (≤8 entradas).
- Parcial: falta que Adri sincronice desde la app tras C3 (subir y bajar) para cerrar la comprobación con su sesión; la denegación anónima en producción sí está verificada. Nada declarado «verificado en iPhone» por esta versión documental/SQL.
- No hecho: C2 y C5 siguen sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v225 · Animaciones arregladas, no simplificadas (Adri)

- Hecho: a petición de Adri («No es del todo fluida cuando cierras la pestaña, revisa todas y cada una de las animaciones de la app entera»), los plegables (Tu semana, vencidos, categorías, fecha, privacidad, hojas) cierran y abren fluidos: altura del cuerpo envuelto con `contain:layout paint`, interrumpible a mitad desde la altura visual, chevron y `aria-expanded` al momento, semana persistida al tocar y reduced-motion instantáneo. Durante el movimiento se apaga el `backdrop-filter` de barra y compacta (Safari repintaba el cristal en cada frame: era el tirón), también con hoja abierta.
- Hecho, revisión de todas las animaciones: la lente de la barra ya no transiciona `width/height/top/box-shadow/background` (iba por detrás del dedo) y al arrastrar no lleva transición; fuera la `transition:transform .5s` de la hoja que peleaba con entrada, cierre y arrastre, y corregida la transición inválida de `#app`; la hoja cierra bajando entera en 280ms sin la cola muerta de 350ms de las hojas con navegación; push/pop de 400 a 320ms; swipe de calendario con capa propia; salida de fila de pago solo transform/opacity. Quedan transform/opacity cortos en segmentado, interruptor, swipe de filas, toast, teclado y pulsación, ya correctos. Test primero en rojo (`tests/v225.test.mjs`, 4 casos) y E2E de altura intermedia al cerrar Tu semana con interrupción; expectativas v223/v224/ui ajustadas explicándolo. v217 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez real al cerrar Tu semana y la hoja). Nada declarado «verificado en iPhone».
- No hecho: ledger en observación, registro público abierto, espejo localStorage, producción Supabase/SQL/RLS/grants, sync, cifrado, formato/SCHEMA y C2/C3/C5 sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v224 · Animaciones simplificadas, no arregladas (Adri)

- Hecho: a petición de Adri («Siguen estando mal las animaciones», «simplifica no arregla animaciones»), fuera la animación de altura de v223: los plegables (Tu semana, vencidos, categorías, fecha, privacidad y hojas) abren y cierran al instante, sin recalcular el layout de toda la página en cada frame; solo gira el chevron (transform). Cambiar de día con Anterior/Siguiente también instantáneo (`day-swap`, sin slide, sin morph de altura y sin la entrada de hoja que aún se aplicaba), con scrim fijo sin parpadeo.
- Hecho: fuera las entradas escalonadas de página, tarjetas, pestaña, mes y barras/sobres (cascadas y slides que repintaban la pantalla entera al cambiar), y fuera el escalado de toda la app tras la hoja alta (queda atenuado por opacidad). Quedan solo animaciones cortas de transform/opacity: entrada/salida de hoja, cápsula/lente de la barra, segmentado, interruptor, chevron, pulsación y toast. Test primero en rojo (`tests/v224.test.mjs`, 5 casos); expectativas antiguas de animación ajustadas explicándolo, sin borrar cobertura. v216 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez real). Nada declarado «verificado en iPhone».
- No hecho: ledger en observación, registro público abierto, espejo localStorage, producción Supabase/SQL/RLS/grants, sync, cifrado, formato/SCHEMA y C2/C3/C5 sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v223 · Bote entero en calendario y animaciones de Tu semana/día (Adri)

- Hecho: a petición de Adri («El número de dinero del bote en el horario está cortado, y cuando pones por ejemplo 100 euros también»), la celda del calendario (Mes y tira «Tu semana») pinta el bote en formato compacto de celda («100 €», «58,9 €», «127,55 €») en vez del importe completo sin espacio («100,00€») que se cortaba a 12px; exacto bajo 1.000 € y completo en aria/hoja del día. El importe largo escala por ancho de pantalla (excepción documentada al suelo de 12px: entero antes que cortado). Test primero en rojo (`tests/v223.test.mjs`) y E2E de geometría a 402 raíz 23 con 100 € y 127,55 €.
- Hecho: a petición de Adri («animaciones Tu semana abrir/cerrar cambiar día mal, revisa corrige todas»), todo plegable (Tu semana, vencidos, categorías, fecha, privacidad y hojas) anima su altura al abrir/cerrar, interrumpible a mitad y con `aria-expanded`; reduced-motion conserva el nativo instantáneo. Cambiar de día con Anterior/Siguiente en la hoja ya no cierra/reabre: desliza en su dirección con morph de altura y scrim fijo sin parpadeo. Chevron de «Más detalles»/CSV con transición.
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez real). Nada declarado «verificado en iPhone».
- No hecho: ledger en observación, registro público abierto, espejo localStorage, producción Supabase/SQL/RLS/grants, sync, cifrado, formato/SCHEMA y C2/C3/C5 sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros. v215 archivada (≤8 entradas).

## aine-v222 · Tests sin cancelados, vencidos visibles y pulidos 195/hoja

- Hecho 1: fuera `unref()` de `storage-adapter.js` y `toast.js`; temporizadores inyectables en el adaptador y CI que falla si hay fallos/cancelados o baja el total. Suite con desglose completo en RESULTADOS.md.
- Hecho 2: pastilla de vencidos dentro de «Mi dinero» solo si hay vencidos, ≥44px, nombre accesible con recuento/importe y destino Finanzas › Pagos; orden Hoy de Adri intacto.
- Hecho 3: roles tipográficos 12/15/16/20px; presupuestos a ≤300px con barra debajo a todo ancho; barra a ≤260px con márgenes reducidos e iconos sin solape en barrido 195–430.
- Hecho 4: importe de Gasto/Ingreso/Transferencia ≥40px a 375×667 y ≥56px a 390×844, campos en dos columnas para conservar teclado completo y Guardar sin scroll; keypad y parseo intactos.
- Parcial 5: baseline de sellado incremental por filas tocadas y `lastSavedState` perezoso (sin reparsear en cada guardado); `touchedSinceStamp` sigue recorriendo identidades y los mutadores aún no declaran tocadas, así que el guardado no es O(tocadas) completo. WebKit/iPhone pendientes de veredicto.
- No hecho: ledger en observación, registro público abierto, espejo localStorage, producción Supabase/SQL/RLS/grants, sync, cifrado, formato/SCHEMA y C2/C3/C5 sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros. v214 archivada (≤8 entradas).

## aine-v221 · Números del finde igual que el resto (Adri)

- Hecho: a petición de Adri («Los números de los días del finde semana ponlos igual que el resto»), fuera el atenuado (`--dim`) del numeral de sábado y domingo en el calendario: vista Mes (`.day.weekend .num`, que también cubre la tira de «Tu semana» en Hoy) y vista Semana (`.week-day-row.weekend .week-day-date`). El número se pinta ahora como el de cualquier otro día; se conserva el borde de celda del finde en modo relleno y los marcadores con forma, paleta e importes intactos. Test primero en rojo (`tests/v221.test.mjs`, 2 casos); expectativas de versión de tests anteriores ajustadas a v221 explicándolo, sin borrar cobertura. v213 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura Calendario con texto grande en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync, cifrado y formato de datos sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v220 · Hoy: Mi dinero, Este mes y Tu semana debajo (Adri)

- Hecho: a petición de Adri («Cambio el nombre de la tarjeta mi patrimonio por Mi dinero, la tarjeta de debajo quítala, este mes y tu semana ponlos debajo de mi dinero» y «quita Cómo se calcula, debajo Banco cuánto puedo gastar»), la tarjeta principal de Hoy se llama «Mi dinero» (también en su nombre accesible), desaparece la tarjeta de debajo (Cierre previsto / Próx. 7 días) y el orden de Hoy queda Mi dinero → Este mes → Tu semana → Lo que viene. Fuera el desplegable «Cómo se calcula» y su cableado muerto (`hero-detail`/`calc-details`). Un turno que termina de madrugada (19:00–03:00) sigue siendo el día de ayer pasada la medianoche y «Cerrar el día» se eleva al terminar, a las 3:00. Bajo Banco, en el desglose, va «Puedo gastar» con la misma cifra del forecast (`puedesGastar`), sin fórmula nueva; el banner de Finanzas no se toca. Test primero en rojo (`tests/v220.test.mjs`, 3 casos); expectativas anteriores ajustadas explicándolo, sin borrar cobertura. v212 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura Hoy con texto grande en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync, cifrado y formato de datos sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v219 · Auditoría v218: correcciones, tipografía, pantallas, rendimiento e higiene

- Hecho A: hoja Gasto/Ingreso/Transferencia con teclado completo sin scroll a 375×667 (también raíz 23) y separación ≥8px; «Transferencia» en una línea de 320 a 430; leyenda 4+3 sin huérfano; reloj/desempate determinista (+12/+23/+24/+36h) que cierra el intermitente v12; geometría E2E para afirmaciones visuales. Corrección honesta: v217 V2/V4 y «Transferencia envuelve» no se cumplían en las capturas v218 a 375×667/390/leyenda; v219 lo corrige sin reescribir el histórico.
- Hecho B/C: suelo tipográfico 12px con clamp, sin encoger bajo el suelo al estrechar/zoom; Hoy con franja compacta de una acción y Patrimonio compacto; Finanzas con «Puedes gastar» arriba, título «Pagos» y alineación; Calendario con cabecera baja; Ajustes con cabecera compacta y subtítulo en Avanzado; títulos de hoja centrados. Barra V3/S1, Patrimonio en Hoy, «Puedes gastar» en Finanzas, semana abierta, Entra/Sale, marcadores y Semana intactos; sin subnavegación.
- Hecho D: sellado por filas tocadas con fallback a diff completo y equivalencia por propiedad (1 edición entre 20.000: 2 rowContent, ~41ms frente a ~465ms); debounce IndexedDB 275ms con espejo síncrono y flush; merge/normalize optimizados sin cambiar resultados (~806→~571ms y ~391→~198–249ms a 20k); aviso si el espejo localStorage no cabe, con boot/export desde IndexedDB verificados.
- Hecho E: muertos seguros borrados (test_ui.py, capturas_regresion.py, requirements.txt, fixture-v3.json raíz, alex.webp, aine.svg); CI alineado a TypeScript 5.9.3 con check-cache-version y build; ASSETS medidos (46 entradas; cifra final en RESULTADOS.md). Screenshots SVG y CAMBIOS/CHANGELOG-archive no se borran/mueven: propuesta en docs/v219-propuestas.md.
- Parcial: WebKit E2E no ejecutado por dependencias del sistema ausentes; editar movimiento existente con Borrar no garantizado sin scroll a 375×667; importe de celda de 3 cifras a 12px puede asomar a 320. Verificación Node/Chromium y capturas; falta veredicto de Adri en iPhone. Nada declarado «verificado en iPhone».
- No hecho F: ledger, registro público y archivado por años solo redactados en docs/v219-propuestas.md, sin ejecutar. Ledger en observación, registro abierto, producción Supabase/SQL/RLS/grants, sync, cifrado, formato y SCHEMA sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros. v211 archivada (≤8 entradas).

## aine-v218 · V3+S1: pestaña activa visible y botón central Añadir (Adri)

- Hecho V3: a petición expresa de Adri («Quiero V3 y S1 aunque cambien mi barra actual»), en oscuro la pestaña activa va en azul de acento sobre cápsula clara (rgba(255,255,255,.16), contraste acento/cápsula ≈4,2:1 y acento/barra ≈6,9:1) y las inactivas quedan atenuadas al 62 %; se retira el óvalo negro con icono blanco de v182, que apenas se distinguía. En claro se mantiene el criterio que ya había (acento sobre cápsula gris). Animación de cápsula/lente y gestos sin cambio.
- Hecho S1: «Añadir» se lee como acción: círculo relleno de 44px en color de acento (--ios-fill, el relleno con blanco ≥4,5:1) con el trisquel blanco de 26px dentro, en claro y oscuro. Sigue abriendo la hoja sin cambiar de página, con aria-haspopup="dialog" y nombre accesible «Añadir»; al arrastrar la lente sobre él se agranda como antes. Sin nombres visibles, iconos a 30px, barra de 64px subida (v211/v212) y trisquel intacto como motivo.
- Hecho: test primero en rojo (tests/v218.test.mjs, 4 casos: 3 en rojo); expectativas de versión de tests anteriores ajustadas a v218 explicándolo. v210 archivada en CHANGELOG-archive.md (≤8 entradas).
- Parcial: verificación en Node/Chromium con captura de la barra en claro y oscuro; falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync, cifrado y formato de datos sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v217 · Prompt visual sobre v216: zoom, hojas, calendario Semana y estructura

- Hecho V1: a ≤260px (zoom 200%) las filas de pago pasan a dos líneas sin partir títulos letra a letra ni solapar importe/Apuntar/···, los tiles de Hoy envuelven etiquetas sin «…» y cabeceras/filas de las pestañas y hojas envuelven; la barra ya iba sin nombres por decisión de Adri, así que no hay etiqueta que truncar.
- Hecho V2: hoja Nuevo gasto/ingreso compacta (filas y teclas a 44px, importe y pie con menos aire) para que la fila de la coma entre completa sobre «Guardar» a 390×844 y 375×667 sin scroll; Guardar de arriba y de abajo siguen haciendo exactamente lo mismo. Sin tocar keypad.js ni el parseo.
- Hecho V4: leyenda del calendario en rejilla de 3 sin huérfanos, marcadores con forma además de color (círculo, anillo, cuadrado, triángulo, rombo y discontinuo), fin de semana con numeral atenuado y «Libre»/«Fest.» en la celda; paleta pastel, modo puntos/relleno e importes de celda intactos.
- Hecho V5/V6/V7: Entra en verde y Sale en rojo suave, ambos con signo, en Finanzas y listas; importe de la previsión de bote en negrita sin cambiar texto ni fórmula; separador de tiles a hairline, «···» a pleno contraste, «Transferencia» envuelve sin apretarse, «Apuntar» sobre fondo sólido ≥4,5:1 y bolt solo para «Cerrar el día» (paleta para Apariencia, vibración y alerta con icono propio).
- Hecho S2/S3/S5: hoja Añadir agrupada en Dinero/Trabajo con los mismos data-menu; «Cerrar el día» elevado como tarjeta destacada con «Tu turno acabó a las HH:MM» y resumen «Día cerrado ✓» sin cambiar cuándo se eleva; vencidos de Finanzas plegables con contador y total; tarjeta de estado en Ajustes (sincronización real y última copia, aviso con el umbral vigente de 30 días) con Cuenta y Datos justo debajo.
- Hecho S4: vista Semana en Calendario (selector Mes|Semana, nace en Mes en instalaciones existentes y se recuerda como pref local), una fila por día con tipo/festivo, horario y partido, horas, bote y pagos que vencen o vencidos, pie con horas frente a contrato y total de bote, navegación anterior/siguiente/Hoy y la misma hoja del día que Mes. Agrupación pura `calendarWeek` en el modelo con test; sin campos nuevos en el estado sincronizado.
- Hecho: test primero en rojo (`tests/v217.test.mjs`, 12 casos, 12 en rojo); expectativas de versión ajustadas a v217 explicándolo. v209 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: V3 (pestaña activa en oscuro) y S1 (botón central diferenciado) no se aplican: Adri pidió la barra igual a su captura de WhatsApp, sin nombres, iconos SF a 30px y trisquel central sin fondo, y eso manda sobre el prompt. El swipe horizontal en Semana no se añade (botones anterior/siguiente/Hoy) para no chocar con el deslizar entre pestañas. Verificación en Node/Chromium con capturas antes/después a 195/260/320/375/390/430 en claro y oscuro (es-ES, Europe/Madrid); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync, cifrado y formato de datos sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v216 · Auditoría externa v207 aplicada sobre v215: F2-F7 y M seguros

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

## aine-v215 · Tarjeta Patrimonio total rediseñada, nativa iOS (Adri)

- Hecho: a petición de Adri («Rediseña la tarjeta de patrimonio total»), la tarjeta de Hoy pasa a lenguaje nativo iOS: cabecera como fila de Ajustes —icono € en cuadrado verde de sistema, «Patrimonio total» y chevron, tocable a las cuentas de Finanzas—, cifra protagonista y desglose por cuentas como lista agrupada con separadores finos (nombre, nota «fuera del margen»/«sin fijar» cuando toca e importe a la derecha), para ver de un vistazo cuánto hay y dónde. El desglose suma exactamente el total del modelo (`accountBalance` por cuenta) y no duplica acciones: ajustar cuentas sigue en Finanzas; «Cómo se calcula» queda como pie con separador y el aviso de margen cero/negativo se conserva. Sin barra de color bajo la cifra ni degradados; importes acotados por ancho de pantalla (vw) para el texto grande. Test primero en rojo (`tests/v215.test.mjs`, 4 casos); expectativas de versión de tests anteriores ajustadas a v215 explicándolo, sin borrar cobertura. v207 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura Hoy a 402px con raíz 23px en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v214 · Patrimonio total manda en Hoy; «Puedes gastar» solo en Finanzas (Adri)

- Hecho: corrección de v213 a petición literal de Adri («El banner de puedes gastar en inicio sustitúyelo por mi patrimonio total, para tener una vista clara de cuánto tengo, en la pestaña finanzas quita el banner de entre todas tus cuentas y sustitúyelo por el de puedes gastar de la pantalla de inicio»). En v213 el banner principal de Hoy seguía siendo «Puedes gastar» y Patrimonio quedaba debajo como tile ancho, duplicado con Finanzas. Ahora el banner principal de Hoy es Patrimonio total (misma cifra del modelo, tocable a las cuentas de Finanzas como el tile anterior), sin tile Saldo/Patrimonio duplicado debajo: quedan Cierre previsto y Próx. 7 días en dos columnas, también a 320. «Puedes gastar» no aparece en Hoy, ni en el estado sin saldo fijado ni con «Cómo se calcula» abierto (la cuenta excluida se nombra «fuera del margen» y el cálculo habla del margen y del cierre previsto). La línea €/día y el extra del horizonte se van con el banner; el aviso de margen cero/negativo se queda como alerta. En Finanzas, «Puedes gastar» sigue sustituyendo a «Entre todas tus cuentas» como en v213, con las filas de cuentas debajo y el ancla fin-cuentas intacta. Test primero en rojo (`tests/v214.test.mjs`, 4 casos: 3 en rojo y el de Finanzas ya verde); expectativas de fase2-v9, v10, v11-fase2, v11-fase4, E2E y versión ajustadas explicándolo, sin borrar cobertura. «Tu semana» abierta por defecto e iconos SF de la barra (trisquel intacto, sin nombres, 30px, barra subida) sin cambio. v206 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite 821/821, tsc 0 errores, E2E Chromium 52/52 y capturas Hoy/Finanzas a 402px con raíz 23px en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync/cifrado/almacenamiento sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v213 · «Tu semana» abierta, iconos SF Symbols y banners (Adri)

- Hecho: a petición de Adri («En la pestaña de hoy, que por defecto tu semana esté siempre fija» / «abierta por defecto»), el desplegable «Tu semana» de Hoy nace abierto. La preferencia antigua `weekOpen:false` era el defecto viejo guardado sin elegir y se ignora, así que también se abre en aparatos que ya la tenían guardada; si Adri lo cierra desde v213 queda cerrado (`weekClosed`, pref local de este aparato, nunca dato ni sync). Test primero en rojo (`tests/v213.test.mjs`, 3 casos); expectativa de `modules.test` ajustada explicándolo. v205 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Hecho: a petición de Adri, los iconos de la barra son los SF Symbols de iOS —house, calendar (sin puntos), creditcard y slider.horizontal.3 (tres mandos)— con su variante .fill en la pestaña activa como la tab bar nativa; el trisquel de Añadir intacto, sin nombres visibles e iconos a 30px (v211) y barra subida (v212) sin cambio. Expectativas de versión de tests anteriores ajustadas a v213 explicándolo.
- Hecho: banner «Patrimonio total» en Hoy (sustituye al tile «Saldo total», misma cifra del modelo, sin duplicar) y banner «Puedes gastar» en Finanzas en lugar de «Entre todas tus cuentas» (importe y €/día del forecast vigente; las filas de cuentas quedan debajo para ajustarlas y el ancla fin-cuentas se conserva). Cifras y fórmulas intactas.
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v212 · barra inferior un poquito más arriba (Adri)

- Hecho: a petición de Adri («Sube la barra inferior un poquito»), el hueco bajo la barra crece 6px en todas las pestañas, incluida Ajustes: de `max(12px, safe-area-13px)` a `max(18px, safe-area-7px)`, en el anclaje 100dvh de v200 y en su respaldo con `bottom`. Altura (64px), iconos de 30px sin nombres (v211), colores WhatsApp, óvalo negro y lente contenida intactos. Test primero en rojo (`tests/v212.test.mjs`, 3 casos); expectativas de v200 (hueco) y de versión ajustadas explicándolo, sin borrar cobertura. v204 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y geometría en el informe de entrega); falta el veredicto en el iPhone de Adri de si ese poquito es el que quería. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v211 · barra inferior sin nombres e iconos más grandes (Adri)

- Hecho: a petición de Adri («Quita el nombre de los iconos de la barra inferior y haz los iconos más grandes»), la barra ya no pinta Hoy/Calendario/Añadir/Finanzas/Ajustes bajo los iconos y estos suben de 25 a 30px (trisquel de Añadir incluido, mismo trazo), centrados en la misma barra de 64px: ni la altura ni la posición cambian en ninguna pestaña, incluida Ajustes, y el óvalo negro, los colores WhatsApp y la lente sin salirse quedan intactos.
- Hecho accesibilidad: el nombre de cada pestaña se conserva como nombre accesible (`aria-label`, con `aria-current` en la activa y `aria-haspopup` en Añadir), así VoiceOver sigue anunciando Hoy/Calendario/Añadir/Finanzas/Ajustes; el icono va `aria-hidden`. Objetivo táctil intacto: 56px de alto por pestaña (≥44). Fuera las reglas CSS de etiqueta (`span:last-child`), que sin nombre caerían sobre el icono. Test primero en rojo (`tests/v211.test.mjs`, 3 casos); expectativas de v75/v89/v96/v182/v190/v209, auditoría, referencia iOS y E2E ajustadas explicándolo (etiqueta visible → nombre accesible, icono 25→30px), sin borrar cobertura. v203 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura en el informe de entrega); falta el veredicto en el iPhone de Adri: iconos a 30px sin nombres con su texto grande y lente al deslizar hasta Ajustes. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v210 · Fase 3 bloque C: C2/C3/C5 preparados sin activar

- Hecho: vigencia del bloque C revisada tras v208/v209 y preparación completada sin cambiar el comportamiento (solo sube la versión, como en v204). C1 sigue activado desde v205 y no se rehace; C4 sigue abierto por decisión de Adri. Diseño reescrito en `docs/bloque-c-diseno.md` con activación, verificación, rollback y recomendación en llano por punto: C3 primero (probado antes en Aine pruebas), C5 cuando Adri haga los pasos manuales en GitHub, C2 solo como guarda en `mergeStates` y sin prisa. Cada punto necesita su OK explícito aparte.
- Hecho C2: el informe de duplicados (`experimental/bloque-c-propuestas.js`) distingue copias que difieren de verdad (`distintos`, contando `updatedAt`) de idénticas, informa las filas sin clave que también colapsan en el `Map` de `mergeStates` (`sinClave`, antes se saltaban) y dice cuál sobreviviría hoy (`sobrevive`: la última del array, aunque su marca sea más vieja, verificado con reproducción). Documentado por qué el riesgo actual es bajo: `sync-ui.js` fusiona sobre `normalizeState(cloud.data)` y la normalización ya resuelve duplicados; activar revisando la nube en crudo no se recomienda sin un caso real. Expectativas de v204 ajustadas al informe enriquecido.
- Hecho C3: migración propuesta con preflight y verificación de solo lectura comentados y `lock_timeout` de 5 s, y rollback preparado en `docs/bloque-c-migracion-rollback.sql` (deshace force y CHECK sin re-conceder nada a `anon`/`public`). Nada ejecutado contra producción ni contra ningún proyecto.
- Hecho C5: cabecera de `docs/pages-workflow.yml` con los pasos manuales exactos y en orden seguro (crear el workflow, variable, Source, verificar; rollback a la rama `main`); `dist/` verificado limpio (48 archivos de runtime, sin tests/docs/experimental/`schema.sql`, misma URL y CSP estricta intacta).
- Hecho: guardas nuevas en `tests/v210.test.mjs` (6 casos, primero en rojo) que garantizan que C2/C3/C5 no están activados: ningún módulo de runtime importa la propuesta, `mergeStates` sigue colapsando sin conflicto (pin del comportamiento vigente), `schema.sql` sin el endurecimiento, sin `.github/workflows/pages.yml` y `dist/` sin el taller. `experimental/README.md` nombra ya `bloque-c-propuestas.js`.
- Parcial: verificación en Node/Chromium (suite, tsc y E2E en el informe de entrega); la migración C3 no se ha probado contra PostgreSQL en este entorno (sin Docker) y el workflow C5 no se ha corrido en Actions: ambas cosas forman parte de su activación con OK, primero en Aine pruebas. Falta el veredicto en el iPhone de Adri de v209 (texto grande), sin cambios de interfaz en v210.
- No hecho: activar C2, C3 o C5 (cada uno con su OK); ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; Pages sigue sirviendo la raíz de `main`. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v209 · Fase 2 interfaz: texto grande sin solapes ni títulos partidos

- Hecho: con el texto grande de Adri (raíz 125 % en Chromium), «Venció hace 14 días» ya no se mete bajo el botón Apuntar en Hoy: el detalle vencido envuelve dentro de su columna (fuera el nowrap de v195) y el detalle de fila baja a 3,1vw acotado por ancho: a tamaño normal «Venció hace 14 días» y «En 9 días · Pendiente» quedan en una línea, con texto grande envuelven sin solapar. La cifra «Puedes gastar» sigue mandando, sin barrita azul y sin acciones duplicadas: el «+» sigue siendo el único alta.
- Hecho: etiqueta de tile «Cierre previsto» entera con texto grande (3,6vw → 3,35vw, acotada por ancho); cabecera «Lo que viene» y su resumen de vencidos en una línea acotados por vw, sin el margen que la partía.
- Hecho: título de mes «Diciembre de 2026» en una línea a 390 con texto grande y a 320 (font-size acotado por vw + nowrap); importes de celda del calendario sin cambio (v201: € entero acotado por ancho, completo en hoja del día y aria-label).
- Hecho: hoja de día con título corto entero entre Anterior y Siguiente («Martes, 1 dic», rejilla 1fr/auto/1fr, nowrap acotado por vw); la fecha completa queda en el aria-label de la hoja. Expectativa de auditoría ajustada explicándolo.
- Hecho: «Calendario» entero en la barra a 320 (etiqueta 3,4vw → 3,05vw solo ≤340px). Barra sin cambio de altura ni colores: misma en todas las pestañas incluida Ajustes (medida 64px en Chromium), gris WhatsApp rgba(42,42,44,.82), iconos/texto blancos, activo óvalo negro y lente Liquid Glass contenida (clampPillX v192). Test primero en rojo (`tests/v209.test.mjs`, 7 casos).
- Parcial: verificación en Chromium (390/320 y texto grande raíz 125 %); falta el veredicto en el iPhone de Adri. Con texto grande algunos detalles de fila envuelven en dos líneas dentro de su columna: sin cortarse ni solapar.
- No hecho: ledger sin activar; registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v207 · auditoría entera, segunda tanda segura

- Hecho: `ui-state` rechaza tab inválida (null) y claves iniciales desconocidas; el vigilante de arranque solo cuenta como fallo de carga scripts y LINK de stylesheet/modulepreload (un icono caído ya no borra cachés); salto de mes con año <1000 bien formado y tipo de día desconocido con texto de reserva en vez de «undefined»; keypad sin keydown físico duplicado al enlazar dos veces. Test primero en rojo (`tests/v207.test.mjs`, 4 casos).
- Parcial: verificación en Node/Chromium; falta veredicto iPhone de Adri. Quedan hallazgos con su OK/diseño aparte listados en v206.
- No hecho: ledger sin activar; registro público abierto sin tocar; espejo intacto; producción Supabase sin tocar. Cifras intactas.

## aine-v206 · auditoría entera: fallos seguros corregidos

- Hecho: auditoría completa por áreas (modelo/dinero, sync/cifrado/almacén, UI/gestos, hojas/CSV/CSS) sobre v205, con reproducciones. Corregidos con test primero en rojo (`tests/v206.test.mjs`, 14 casos): IndexedDB más nuevo que el espejo ya no se pisa al arrancar (marca más reciente; espejo corrupto con IndexedDB válido recupera; edición previa sobre espejo viejo no sobrescribe IndexedDB) y el espejo de estado de app.js se refresca tras recuperar; copias automáticas serializadas; listeners de borde duplicados que dejaban pestaña null (un solo listener, handler mutable) y clon push inerte sin ids; en marco ajeno no hay save/hash/sync/SW, solo el aviso; vigilante de arranque respeta load+6 s; cerrar día no trabajado con bote 0 no pisa vacaciones ni crea bote; resumen/sobre por categoría agrupa variantes de grafía; turno partido no eleva la franja en el descanso; `parseEUR`/CSV rechazan €/divisa y espacios en mitad del número y doble signo; CSV con tope de 128 columnas y misma columna no vale fecha+importe; diagnóstico redacta JSON/Bearer/JWT; `hasData` ve vacationDays 49, cuenta borrada/reordenada y categorías reordenadas; firma de vencidos incluye día/nombre/fecha; hoja «nube borrada» puede reabrir tras cerrarla; categoría se recorta antes de duplicados, renombrar a `__proto__` avisa y día de pago fijo estricto; `fmtDate` no corrige fechas imposibles.
- Parcial: verificación en Node/Chromium; WebKit no arranca aquí y falta el veredicto en el iPhone de Adri (barra en Ajustes, euros calendario, texto grande). Hallazgos que necesitan su OK o diseño aparte, sin aplicar: importar copia vieja sellada como nueva, ediciones durante copia previa de sync, contaminación E2E entre cuentas y código de recuperación heredado, seq E2E quemado antes de subir, restore de tecleados que pisa reseteos, hojas que cierran si guardar falla, y C2/C3/C5.
- No hecho: ledger sin activar (solo observación); registro público abierto por decisión de Adri, sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas salvo bugs demostrados; dinero en céntimos enteros.

## aine-v205 · C1 activado: hasData ve ajustes y cuentas (H1)

- Hecho: con el OK de Adri («Activa C1»), `hasData` en `sync.js` suma la lógica preparada en v204: cuenta como «con datos» todo ajuste distinto del perfil de partida (`boteIncome:false`, `dayCutoffHour`, `weeklyContractMinutes`, `spendHorizon`, `nextPayDate`, `salaryCents:0`, `region`, `vibration`; tema excluido por local) y toda cuenta renombrada, de otro tipo, con `excludeFromSpendable` o con `openingDate`. En un aparato nuevo con solo ajustes, `decideSync` pregunta antes de bajar la nube en vez de pisar en silencio; el estado de partida sigue sin datos. Test primero en rojo (`tests/v205.test.mjs`, 5 casos); expectativas de v204/fase0/sync ajustadas explicándolo. Riesgo asumido: preguntar alguna vez de más. Rollback: revertir este cambio.
- Parcial: verificación en Node/Chromium (suite, tsc y E2E en el informe de entrega); WebKit no arranca aquí y falta el veredicto en el iPhone de Adri (checklist D).
- No hecho: C2, C3 y C5 sin activar (cada uno con su OK); C4 registro público abierto por decisión de Adri, sin tocar. Ledger sin activar (solo observación); espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v204 · bloque C preparado, sin activar nada

- Hecho: diseño y tests de C1–C5 en `docs/bloque-c-diseno.md`, con pasos de activación y rollback por punto. C1 (`hasData` ampliado, H1) y C2 (informe de duplicados de `mergeStates`, H11) implementados como funciones puras en `experimental/bloque-c-propuestas.js` con tests en `tests/v204.test.mjs`: cada caso de H1 pasa de no verse a verse en la propuesta y el estado de partida sigue sin datos. C3: migración SQL idempotente en `docs/bloque-c-migracion.sql`, no ejecutada. C4: registro público abierto por decisión de Adri, sin tocar; opciones de endurecimiento en el panel anotadas. C5: pipeline de `dist/` sigue en `docs/pages-workflow.yml`, con el paso manual exacto.
- Hecho: test que garantiza que nada del bloque C está activado: el runtime no importa la propuesta, `schema.sql` no lleva el endurecimiento y el workflow de Pages no está en `.github/workflows/`. Sin cambio de comportamiento ni de aspecto; solo sube la versión.
- Parcial: verificación en Node/Chromium (suite en el informe de entrega); WebKit no arranca aquí y falta el veredicto en el iPhone de Adri (checklist D).
- No hecho: activar C1–C5, cada uno con su OK explícito (recomendación: C1 primero). Ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v203 · auditoría B: tsc limpio, arranque paciente e higiene

- Hecho B1: `storage-adapter.js` tipa `tail` como `Promise<unknown>`; con A1, `tsc --checkJs` queda a cero errores. README fija `typescript@5.9.3`; el CI actualizado con la misma versión y paso explícito de `check-cache-version` (que ya cubría la suite, v12-fase1) queda en `docs/ci-workflow.yml`: escribir en `.github/workflows/` devolvió 403 al publicar, con el paso manual exacto en su cabecera.
- Hecho B2: vigilante de arranque paciente: suelo de 12 s y espera a `load` + 6 s de margen; las cachés `aine-*` solo se borran (y se recarga una vez) con señal real de fallo de carga de script/módulo y con conexión; sin esa señal, pantalla de rescate sin tocar cachés. El rescate exporta lo más reciente entre localStorage e IndexedDB (`aine-backups`: principal y copias automáticas), no solo el espejo. Test con DOM falso.
- Hecho B3: `scripts/build.mjs --help` enseña el uso y un argumento desconocido sale con código 2 sin construir; `.gitignore` gana `dist/`; `scripts/package-audit.mjs` genera el zip de auditoría sin dependencias excluyendo `node_modules`, `dist/`, capturas y PNG que no sean iconos (mencionado en README).
- Hecho B4: `scripts/check-holidays.mjs` testeable en Node (desde octubre, código 3 y título/cuerpo de issue si falta la tabla oficial del año siguiente; heurística «estimado» intacta) y workflow mensual que abre el issue sin duplicarlo, en `docs/holidays-workflow.yml` por el mismo 403, con el paso manual exacto en su cabecera.
- Hecho B5: clickjacking: dentro de un marco ajeno (`window.top !== window.self`) `boot.js` muestra un aviso en lugar de la app y `app.js` no pinta; en ventana normal y en E2E no cambia nada.
- Parcial: verificación en Chromium/Node (suite, tsc y E2E en el informe de entrega); WebKit de Playwright no arranca en este entorno y falta el veredicto en el iPhone de Adri. Escribir en `.github/workflows/` devolvió 403 «Resource not accessible by integration» (reintentado una vez): B1/B4 quedan Parcial hasta que Adri pegue los dos workflows desde `docs/` (paso exacto en cada cabecera).
- No hecho: bloque C sin OK de Adri (ni preparado en rama); bloque D, checklist en su iPhone. Ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v202 · auditoría A: arranque, frase de cifrado y entradas estrictas

- Hecho A1: `theme-boot.js` en IIFE con `const`/`let` y `statusMeta`; `var status` chocaba con `window.status` y en tema claro la barra de estado se quedaba en `black-translucent`. Sin globales nuevas; test en `vm` con `status` como accesor a texto (claro → `default`, oscuro → `black-translucent`).
- Hecho A2: frase generada de 6 palabras de una lista real de 1024 palabras en español sin tildes ni duplicados (≈60 bits, muestreo de 16 bits con máscara de 10, sin sesgo); antes 64 × 5 = 30 bits etiquetada «Fuerte». UI: «Generar frase (6 palabras · ≈60 bits)». Fuerza por bits estimados penalizando repeticiones («a» × 12 y «casa» × 6 quedan en Débil o menos; nada por debajo de 60 bits dice «Fuerte»). Sobre, `iter` y AAD intactos: una frase antigua sigue abriendo (test). Sin flujo de cambio de frase, solo aviso en la hoja de cifrado activado de que las generadas antes de v202 tienen ~30 bits y cómo regenerar (desactivar y reactivar).
- Hecho A3: parser compartido `parseHoursText`/`parseIntStrict` en `util.js` (7, 7,5, 7.5, 7:30, 7h30 → minutos; `8abc`, `1e1`, `Infinity`, `-1` → inválido) aplicado en jornada, contrato semanal, vacaciones y hora de cambio de día, con los mismos rangos y toast de error sin guardar. La regex de `sheets-dia.js` no se toca.
- Hecho A4: la puesta en marcha valida todo antes de mutar («abc» en banco con efectivo válido avisa y no avanza) y aplica con `dispatch({undo:false})`, que restaura la foto si guardar falla (test con `save()` a false: estado intacto).
- Hecho A5: `__proto__` rechazado como nombre de categoría en alta, `setBudget`, renombrado/borrado con destino y normalización de importados (categorías y sobres), con mensaje claro; ya no pierde su sobre en silencio.
- Hecho: expectativas E2E del importe del calendario ajustadas a la excepción documentada en v201 (suelo 10px acotado por ancho); estaban en rojo desde v201 sin que el CSS cambiara.
- Parcial: verificación en Chromium/Node (suite y E2E en el informe de entrega; captura de la hoja de cifrado); WebKit de Playwright no arranca en este entorno y falta el veredicto en el iPhone de Adri, en especial la barra de estado en tema claro.
- No hecho: bloque C sin OK de Adri (ni preparado en rama); bloque D, checklist en su iPhone. Ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

## aine-v201 · euros del calendario enteros (captura de Adri)

- Hecho: en v200 «41,20€» (6 caracteres) seguía cortado porque solo bajaba el importe de 3 cifras (≥7). Medido en la captura de Adri: el texto mide ~46px en celda de ~49px a 402px con su texto grande (SF Pro tabular ~3,54em a 12,86px), sin margen y con el € contra el borde redondeado. Ahora todo importe del calendario baja acotado por ancho de pantalla, max(10px,min(.72rem,2.75vw)) (~11px a 402, texto ~39px, ~5px de margen por lado; suelo 10px a 320), el de 3 cifras un paso más, max(9.5px,min(.68rem,2.5vw)), y la tarjeta del calendario cede aire lateral (padding 8px 4px) para ensanchar la celda. Excepción documentada al mínimo de 12px de la fase 2 en esta celda: entero antes que grande; el importe completo sigue en la hoja del día y en el aria-label. Test primero en rojo (tests/v201.test.mjs); expectativas de v200/v175 ajustadas explicándolo. Cifras y fórmulas intactas; dinero en céntimos.
- Parcial: verificación solo en Chromium (suite Node y geometría en el informe de entrega); WebKit de Playwright no arranca en este entorno y falta el veredicto en el iPhone de Adri: euros de 2 y 3 cifras enteros en el calendario con su texto grande.
- No hecho: ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

## aine-v200 · barra en Ajustes y euros del calendario (capturas de Adri)

- Hecho: 1) En Ajustes la barra inferior «se subía» respecto al resto de pestañas (capturas de Adri a las 16:08 comparando Ajustes y Finanzas). Ajustes es la única página corta: en Safari/PWA con viewport-fit=cover, si el documento no llena la pantalla, el fixed anclado con bottom puede quedar referido a un viewport recortado por el safe-area inferior. Ahora la página llena siempre el viewport (html,body y #app con min-height:100dvh) y la barra se ancla por arriba al alto visible real (top:calc(100dvh - hueco de siempre) con translateY(-100%), dentro de @supports; sin dvh manda la regla base con bottom): el borde inferior queda idéntico en toda pestaña, con el mismo hueco max(12px, safe-area - 13px) y los colores WhatsApp intactos. 2) Euros del calendario cortados con texto grande: el importe de 3 cifras («127,00€») a 12,86px medía 45,9px en celda de 48,9 a 402/raíz 23 en Chromium (1,5px de margen por lado, que SF Pro se come y el € se corta). Solo el importe largo (≥7 caracteres, clase amt-long en dayCell) baja acotado por ancho de pantalla, max(11px,min(.72rem,2.9vw)): margen de ~4px por lado a 402/raíz 23 y ~2,9px a 320; el importe corto conserva el mínimo de 12px de la fase 2. Expectativas ajustadas explicándolo: suelo de 11px permitido solo para amt-long (v175/ui) y versión vigente aine-v200 en los tests de fase. Test primero en rojo (tests/v200.test.mjs, 3 casos). Cifras y fórmulas intactas; dinero en céntimos.
- Parcial: verificación solo en Chromium (geometría a 402/390/320 raíz 20/23: hueco inferior de la barra 12px idéntico en Hoy/Calendario/Finanzas/Ajustes e importe largo con margen en celda; suite Node y E2E en el informe de entrega); WebKit de Playwright no arranca en este entorno y falta el veredicto en el iPhone de Adri: barra en Ajustes a la misma altura que en Finanzas y euros de 3 cifras enteros en el calendario con su texto grande.
- No hecho: ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

## aine-v199 · fase 7 auditoría v192: segunda pasada (última fase)

- Hecho: lista de hallazgos antes de editar en `docs/fase7-hallazgos.md` (H1-H21, severidad y evidencia archivo:línea, demostrado o sospecha) sobre model.js, sheets*.js, sync.js, ledger-queue*, gestures.js, schema.sql/RLS en lectura, tests E2E y capturas 320/375/430, zoom 200 % y «Relleno» (geometría Playwright + muestras visuales a raíz 20/23). Corregidos con test primero en rojo (`tests/v199.test.mjs`, 10 casos): barra inferior recortada en el iPhone de Adri con texto grande (H21, captura suya en Ajustes: iconos cortados por abajo y barra sin quedar abajo al bajar; en Chromium a 402 raíz 20/23 y 320 la geometría salía bien, así que es de Safari/PWA: fuera el recorte solo en X de `#tabbar` —la lente sigue dentro por clampPillX, v192—, alto mínimo 64px en barra y `.tabs` para que crezca con Dynamic Type en vez de recortar, y capa propia con `translateZ(0)` para que fixed+backdrop-filter no se corte al hacer scroll; colores WhatsApp en oscuro y bottom con safe-area intactos, E2E nuevo a 402 raíz 23 tras scroll al final en las 4 pestañas); hojas que mutaban la fila capturada al abrir y ahora la rebuscan por id en el estado fresco, con aviso si ya no está (H2); texto inválido ya no se traga en silencio: gasto del día «abc»/«-5» en Cerrar el día, saldo ilegible al crear cuenta y mes de inicio `0000-01` avisan y no guardan (H3); ajuste de bolsa de 0 minutos imposible (H4); nivel del sobre por fracción exacta, no por el % redondeado —79,6 % ya no es «cerca», el % mostrado no cambia— (H5); el CHECK de tamaño de la nube (23514) es permanente y no se reintenta en bucle (H6) y un error de Auth en objeto ya no pinta «[object Object]» (H7); etiquetas del gráfico de 6 meses acotadas por ancho («AgoSep» se pegaba a 320 con raíz 23) y «Transferencia» de Finanzas con margen a 320/375 (H8/H9, E2E de geometría); en CI, E2E sin navegador es rojo y no verde (H10); periodos con año negativo ya no producen fechas imposibles (H12); vacaciones por rango con tope de un año también en el modelo (H13); lente con entradas no finitas saneadas sin cambiar el aspecto aprobado (H15). Expectativas ajustadas explicándolo: versión vigente aine-v199 en los tests de fase y la regla de la barra en ios-reference; sin borrar cobertura. Cifras y fórmulas intactas; dinero en céntimos.
- Parcial: verificación solo en Chromium (suite Node 732/732; tsc@5.9 solo los 3 errores preexistentes storage-adapter/theme-boot; E2E Chromium 52/52; 63 capturas 320/375/390/430 claro/oscuro, subpantallas, hojas, zoom 200 %, «Relleno» y Ajustes 402 raíz 23 tras scroll en aine-v199-capturas); WebKit de Playwright no arranca en este entorno y falta el veredicto en el iPhone de Adri, en especial de la barra H21 y de la lente, que no se simplifica sin evidencia de riesgo nuevo y queda aislada/documentada. «Calendario» se elipsa en la barra a 320 con raíz 23 (a 375/430 entra; no se toca la barra aprobada por un ancho que no es el suyo).
- No hecho: propuestas que exigen decisión de Adri o reescritura, documentadas en docs/fase7-hallazgos.md sin aplicar: `hasData` que no ve ajustes/cuentas renombradas y colapso de duplicados en mergeStates (sync, H1/H11), purga de confirmadas de la cola ledger (H17), endurecimiento SQL solo como propuesta en docs/fase7-schema-propuesta.md (H18) y fragilidad E2E de esperas fijas (H19); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Con esto se cierra la auditoría v192 (fases 1-7).

## aine-v198 · fase 6 auditoría v192: limpieza del repositorio

- Hecho: 1) `views.css` y `forms.css` fuera: no los enlazaba `index.html` ni iban en ASSETS/dist (grafo de `scripts/reachability.mjs`). 2) Huérfanos `demo.js`, `design.js`, `interactions.js`, `navigation.js`, `overview.js`, `profile.js`, `search.js` y `symbols.js` fuera tras confirmar con el grafo de imports y los tests que ningún módulo de runtime los importa (solo se importaban entre ellos); expectativas que leían el huérfano pasan a la superficie viva (`pushFrom` en `actions.js`, «Transferencia» en vistas/hojas, cierre estimado con `~` y «bote estimado» en Hoy). Los ocho `ledger-*.js` no activos (auth-lifecycle, batches, commit, coordinator, legacy-inventory, queue-runner, read, rehearsal) viven ahora en `experimental/` con su README, sin importarse desde runtime y sin activar el ledger; sus tests y el pilot de Supabase desechable importan desde `../experimental/`, el E2E de commit desde `/experimental/ledger-commit.js` y `checkJs` sigue cubriéndolos. La observación (`ledger-observe.js`, `ledger-sync-observer.js`, `ledger-rollout.js`, `ledger-rollout-store.js`, `ledger-capabilities.js`, `ledger-queue.js`) sigue en la raíz, servida y precargada. 3) Fuera los 40 shims `*.test.mjs` de la raíz (una línea que importaba `tests/`) y los 10 scripts duplicados de raíz (`aine.e2e.mjs`, `bench.mjs`, `capturas.mjs`, `check-cache-version.mjs`, `contrast.mjs`, `count-tests.mjs`, `helpers.mjs`, `run.mjs`, `seed.mjs`, `sources.mjs`): una sola copia viva en `tests/` o `tests/e2e/`, que es la que usan CI y los tests; el `check-cache-version.mjs` de raíz era la copia obsoleta. `package.json` de raíz se queda: su `"type": "module"` es lo que hace ESM a los `.js` de la app. 4) Los docs de diseño del ledger ya vivían en `docs/` (`tombstone-ledger-*.md`, `ledger-*.md`); `CHANGELOG.md` queda con lo reciente (v193 en adelante) y v192 y anteriores pasan a `CHANGELOG-archive.md` sin perder historial; README de 469 a 130 líneas con publicación (GitHub Pages y pipeline sin activar), tests y Supabase enlazado. Test de alcance primero en rojo (`tests/v198.test.mjs`, 5 casos) con el inventario exacto de borrados; `reachability` tolera que un pendiente ya no exista y sigue prohibiendo código muerto nuevo. Sin cambio de aspecto ni de comportamiento; cifras y fórmulas intactas.
- Parcial: borrados en GitHub hechos, los 68 aprobados archivo a archivo (views.css `9464c63`, forms.css `fb98e41`, demo `c0eb9f6`, design `c2fd028`, interactions `15ab700`, navigation `27ee8fe`, overview `9ff052a`, profile `759cd94`, search `ef29bb2`, symbols `5f20c75`; copias raíz ledger auth-lifecycle `9bd8503`, batches `04d244c`, commit `6ce92a0`, coordinator `43c36bd`, legacy-inventory `c70ae9c`, queue-runner `6f45592`, read `f859910`, rehearsal `55bc721`; los 40 shims y los 10 duplicados de raíz, último `sources.mjs` `9df7e52`), más los pendientes de la fase 5 `inter.woff2` e `inter-LICENSE.txt` (`0b9d14a`). Verificación solo en Chromium (suite Node 722/722; tsc@5.9 solo los 3 errores preexistentes storage-adapter/theme-boot; E2E Chromium 50/50; 62 capturas 320/375/390/430 claro/oscuro, subpantallas, hojas y zoom 200 % en aine-v198-capturas); WebKit de Playwright no arranca en este entorno y falta el veredicto en el iPhone de Adri.
- No hecho: resto de fases de la auditoría v192 (solo fase 6); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

## aine-v197 · fase 5 auditoría v192: CSS y tipografía

- Hecho: 2) Inter borrada: Adri pidió aspecto nativo iOS (SF Pro del sistema) y inter.woff2 no se usaba (sin @font-face ni referencias en HTML/CSS/SW/manifest); sin referencias a inter.woff2/inter-LICENSE.txt (borrado de ambos archivos del repo pendiente: la tarjeta de aprobación de delete_file caducó sin respuesta) y una sola declaración de --font con la pila efectiva de siempre (-apple-system, «SF Pro Text», system-ui), body con font-family:var(--font). 3) Manifest con orientation «any» (la app se usa en horizontal, hoja de día a 844×390; no se bloquea a portrait) y dos screenshots reales 390×844 en oscuro (Hoy y Calendario, datos de ejemplo genéricos, tests/e2e/manifest-screenshots.mjs) servidas en la raíz como SVG con el PNG embebido en base64 (el conector de GitHub solo sube texto UTF-8; un PNG binario no puede viajar en el push), fuera de ASSETS porque las pide la UI de instalación con red y dentro del dist de scripts/build.mjs; theme_color/background_color #000000 y meta apple (theme-color #000000, black-translucent, capable) coincidiendo con el fondo oscuro, verificado en Chromium. 1) Consolidación intra-hoja: styles.css 822→735 reglas e ios.css 546→486, grupos duplicados (mismo contexto y selector) 67+50→0, .segmented una sola regla pelada por hoja (y fuera de styles lo que la capa iOS pisaba siempre), hex literales fuera de tokens 2→0 (.seg-thumb a --seg-sel/--white; styles ya estaba tokenizado) y !important 15→5 (queda la universal de reduced-motion ×2, transform de reduced-motion, pointer-events de sheet-open y .pressing; fuera las específicas de reduced-motion subsumidas por la universal y la de duraciones .15s de ios.css, muerta porque la universal en @layer ganaba a la sin capa). Sin cambio visual: snapshot de estilos computados de todos los elementos en 20 escenas (4 pestañas + hoja Añadir, claro/oscuro, con y sin reduced-motion) idéntico salvo el token --font nuevo, y 57/62 capturas idénticas por píxel (5 difieren por el texto de versión y animaciones en curso). Test primero en rojo (tests/v197.test.mjs, 7 casos); expectativas de texto ajustadas a la regla fusionada y a valores efectivos que antes estaban sombreados (p. ej. trisquel 25px/1,4, margin-top 6px de details.calc), sin borrar cobertura. Cifras y fórmulas intactas.
- Parcial: punto 1 entre archivos: styles.css (@layer aine, base) e ios.css (sin capa, capa nativa que gana) siguen siendo dos hojas con 141 selectores presentes en ambas y 303 declaraciones de styles sombreadas por ios; es la arquitectura de override vigente y retirarlas en bloque (o fundir en un archivo) arriesga la paridad visual en el iPhone de Adri, así que queda inventariado y no ejecutado. Punto 3: Chrome puede ignorar screenshots SVG para su diálogo rico de instalación (pide PNG/JPG), así que quedan como referencia servida y no como garantía de rich install; la pantalla de arranque real en iOS (sin destello blanco al abrir desde pantalla de inicio) no se puede comprobar aquí: solo manifest/meta en Chromium; WebKit de Playwright no arranca en este entorno por librerías del sistema y falta el veredicto en el iPhone de Adri.
- No hecho: resto de fases de la auditoría v192 (solo fase 5); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

## aine-v196 · fase 4 auditoría v192: datos y robustez

- Hecho: 1) Cuota de localStorage: si el espejo no puede escribirse por cuota, `save()` sigue intentando IndexedDB y solo avisa («No se ha podido guardar») si fallan ambas vías; si IndexedDB aún no ha arrancado, el guardado queda pendiente y se resuelve al iniciar, y si IndexedDB está bloqueado por texto no válido no se sobrescribe nada y el llamante revierte. El espejo localStorage no se retira ni se pisa a medias. Test con cuota simulada (tests/v196.test.mjs). 2) Estado de UI agrupado en un solo objeto con `setUI()` (ui-state.js: pestaña, scrolls, meses, filtros, push/pop, subvista…) migrando los sitios principales de app.js, y restauración de foco/scroll/valores tecleados encapsulada en render-restore.js con tests de comportamiento; las vistas siguen pintando por innerHTML. 3) Lint esc(): todo texto de usuario/importado en el JS servido (ASSETS) solo entra en HTML vía `esc()`, con correcciones de salidas antes crudas (fechas, horas, tipos, periodos, etiquetas aria) y test con payload hostil en Hoy/Calendario/Finanzas/Ajustes; `textContent`/`setAttribute` revisados sin esc() (ya seguros). 4) Lote de tests de fuente convertido a comportamiento: v176 (Hoy pintado), v177 (theme-boot ejecutado), v178 (recuperación IndexedDB), v180/v195 «Ir a un mes» capturando la hoja, v181 dayCell, v182/v190 barra pintada, v183/v185-v189 estructura DOM + geometría real en el escenario E2E nuevo «geometría v180-v195» (barra WhatsApp, lente dentro al arrastrar, 320/raíz 23, horizontal, tema claro/oscuro), v191/v192 arrastre con DOM falso, v193 TAB_ORDER/pendingItems/septiembre pintado, v194 medidas en el E2E v194 ya existente y v195 iconos reales. Test primero en rojo (tests/v196.test.mjs, 14 casos); expectativas ajustadas explicándolo, sin borrar cobertura. Cifras y fórmulas intactas.
- Parcial: punto 2 sin migrar a ui-state el estado local de sync-ui, gestos, hojas, importación CSV, caché de vencidos de Hoy, preferencias y estado interno de app.js (seenTabs, recuperación, SW), ni la pastilla de segmentados a render-restore; punto 4 quedan tests [texto] en ui.test.mjs (48), ios-reference (9), fase4 (4) y archivos v74-v100/v168/v170 e invariantes (CSP, ASSETS, versión, código muerto, huérfanos no servidos design/navigation/overview/interactions/search/profile/demo fuera del lint esc), porque convertirlos enteros no cabe en una versión sin debilitar la suite. Verificación solo en Chromium (suite Node 710/710; tsc@5.9 solo los 3 errores preexistentes storage-adapter/theme-boot; E2E Chromium 50/50; capturas 320/375/390/430 claro/oscuro, subpantallas, hojas y zoom 200 % en aine-v196-capturas); WebKit de Playwright no arranca en este entorno por librerías del sistema y falta el veredicto en el iPhone de Adri.
- No hecho: resto de fases de la auditoría v192 (solo fase 4); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

## aine-v195 · fase 3 auditoría v192: diseño y estructura

- Hecho: 1) Hoy: tiles con etiquetas en una línea («Próx. 7 días») e importes en la misma línea base (filas compartidas por subgrid); decisión documentada sin tocar el cálculo: «Próx. 7 días» suma solo gastos de hoy a +7 días, los vencidos no entran, y se rotula «sin vencidos». Menos aire inferior del hero, «Cerrar el día» sigue elevado justo bajo los tiles cuando toca cerrar (franja compacta) y «Venció hace 14 días» en una línea con ancho. Pista de presupuesto visible (--surface3, 8 px, relleno contra pista ≥3:1 en claro y oscuro). Fila de pago unificada en Hoy y Finanzas (icono de tono, texto, importe, «Apuntar», menú) y glifos «⋯»/«›» sustituidos por iconos del set (ellipsis/chevR, también en movimientos). 2) Calendario: una sola página (mes, leyenda, festivos y bolsa arriba) con la analítica (gráficos, año en cifras, listas) en pantalla push «Resumen del año» con fila de entrada, reutilizando push/pop y gesto de borde; «Ir a un mes» solo con selector de año (‹ 2026 ›) y rejilla de 12 meses, sin selector nativo de mes ni chips ±1. 3) Finanzas: gráfico de 6 meses con cuadrícula y valores, gastos con relleno sólido en punta (forma, no solo color), mes atípico con escala recortada, marca e importe real encima y nota; acciones Gasto/Ingreso/Transferencia arriba, tras la navegación de mes. 4) Ajustes: índice estilo iOS con subpantallas push Dinero, Turnos y bote (jornada, contrato, cambio de día, vacaciones y festivos —región, municipio y locales— en un solo sitio), Apariencia, Datos y copia, Cuenta y sincronización y Avanzado; a Avanzado (oculto por defecto) van Diagnóstico, Tombstones, Ledger, Registro de errores, Últimas acciones y Gestos avanzados, sin términos técnicos en la pantalla principal. Ayudas de una línea y el resto tras un icono ⓘ. Test primero en rojo (tests/v195.test.mjs, 9 casos); expectativas de fase2/v10/v11/v74/v88/v89/v94/v98/v180/v193/v194 e ios-reference ajustadas a la nueva estructura, sin borrar tests. Cifras y fórmulas intactas.
- Parcial: verificación solo en Chromium (suite Node 691/691; tsc solo los 3 errores preexistentes; E2E Chromium 49/49; capturas 320/375/390/430 claro/oscuro, subpantallas y zoom 200 % en aine-v195-capturas); WebKit de Playwright no arranca en este entorno por librerías del sistema y falta el veredicto en el iPhone de Adri (tiles con texto grande, push de Ajustes/Resumen y gesto de borde en Safari).
- No hecho: resto de fases de la auditoría v192 (solo fase 3); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

## aine-v194 · fase 2 auditoría v192: accesibilidad

- Hecho: 1) Mínimo 12px en el contenido: celdas del calendario («Fes.»/«Lib.»/importe/horas con suelo `max(12px,min(.75rem,3.2vw))`, acotadas por ancho por arriba para que con texto grande no se corte el €), etiquetas del gráfico anual (suelo 12px; a 320 la tarjeta va a sangre y «Ene»…«Dic» caben enteras) y «media €/día» de Este mes (el `<small>` ya no hereda el 0,83em del navegador, 10,8px). Un solo dato por celda ya se cumplía (bote o horas o palabra; el resto va en el aria-label y la hoja de día) y queda fijado con test. 2) Objetivos ≥44: segmentados a 44px de alto (ios.css los bajaba a 32), barras del gráfico anual con zona táctil ampliada por pseudo-elemento (≥44px de ancho; como los pseudos se solapan sobre el centro de la vecina, el clic elige el mes por centro más cercano) y celdas de día/tira semanal ≥44px reales a 320 (44,3 y 44,0px medidos: a ≤380 el contenido cede aire lateral y a ≤340 las tarjetas de calendario y trabajo van a sangre). 3) Contraste: el azul de botón en oscuro pasa de #0a84ff a #0066d6 (blanco de 3,65 a 5,42:1) en «Cerrar el día», «Exportar», círculo de hoy y todo relleno `--ios-fill`; el medidor E2E ya no exime el blanco sobre azul y el escenario de contraste de las 4 pestañas (oscuro y claro) pasa sin exenciones. 4) Encabezados sin saltos: los H3 de Finanzas son H2 con el mismo aspecto y Ajustes tiene un único grupo «Dinero» (enlaces a Finanzas y ajustes de dinero fusionados en su sitio de siempre). 5) Segmentados de Ajustes y Finanzas con `aria-pressed` en el HTML de la vista y grupo con nombre en Finanzas (app.js ya lo sincronizaba al pintar). 6) Test E2E nuevo que falla si hay botón/enlace/campo visible sin nombre accesible en las 4 pestañas y la hoja Añadir. Test primero en rojo (tests/v194.test.mjs, 8 casos, 7 en rojo); expectativas de v87/v175/v180/v181/v187/v190/v193 ajustadas a lo corregido, sin borrar tests. Cifras y fórmulas intactas.
- Parcial: verificación solo en Chromium (suite Node 682/682; tsc solo los 3 errores preexistentes; E2E Chromium 49/49, con el rojo preexistente del barrido a 320 resuelto: «Fes.» ya mide 12px); WebKit de Playwright no arranca en este entorno por librerías del sistema y falta el veredicto en el iPhone de Adri. La etiqueta de la barra inferior a 320 sigue acotada por ancho (10,88px) para no elipsar «Calendario» —la barra no se toca salvo objetivo táctil, que cumple— y a ≥353px ya mide 12px.
- No hecho: resto de fases de la auditoría v192 (solo fase 2); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

# Áine — cambios (archivo histórico)

Entradas anteriores a aine-v193 (v192 y antes, incluidas las de v9 y
aine-v54 y antes), separadas del `CHANGELOG.md` en aine-v198 para que
el principal solo lleve lo reciente. Nada se ha borrado: esto es el
resto, tal cual.

## aine-v193 · fase 1 auditoría v192: correcciones rápidas

- Hecho: 1) Plurales: «1 día natural/laborable» concuerda con el número (bolsa y confirmación de vacaciones por rango, helper `diasConModo` en util.js) y «1 apuntado / N apuntados» en Ajustes de bolsa. 2) Movimientos del bote sin repetir «Bote»: si título y categoría coinciden se omiten la categoría y el prefijo «Bote cobrado ·» (la fila queda «Bote / Efectivo»); en bote mixto la categoría tampoco se repite tras el prefijo. 3) Bolsa de horas sin «saldo a …» duplicado (queda una vez, en la línea de la jornada) y vacaciones del año mostrado, sin la heurística que saltaba al año siguiente: si solo hay vacaciones marcadas en el año siguiente, aviso explícito. 4) «Sep» en toda la app (Intl daba «sept»: normalizado en `fmtDate` y en las marcas directas de Calendario, Finanzas, Ajustes y sync) y «Transferencia» en toda la app en vez de «Mover» visible (acción rápida de Finanzas, hoja y segmentado de Nuevo gasto, design.js; el `data-kind="mover"` interno no cambia). 5) Fuera el ternario de ramas idénticas de festivosFold, el bloque `let main=''; {…}`, el parámetro muerto de `pendingItems` y la constante de pestañas repetida (una sola: `TAB_ORDER` en constants.js, usada por app.js y gestures.js). 6) Fuera «Bienvenido, Adri.» fijo (toast «Áine está lista.») y el onboarding termina con 0 días de vacaciones o el campo vacío (validado antes de tocar saldos). 7) Detalle de «Entra» y previsión de bote visibles como línea secundaria en Finanzas, ya no solo en `.visually-hidden`. Test primero en rojo (tests/v193.test.mjs, 9 casos); expectativas de v96 e ios-reference ajustadas a la nueva estructura/texto, sin borrar tests. Cifras y fórmulas intactas.
- Parcial: verificación solo en Chromium (suite Node 674/674; tsc solo los 3 errores preexistentes; E2E Chromium 46/47, con el mismo rojo preexistente de v192 en el barrido a 320 —«Fes.» a 10,24px por el acotado de v190—, ajeno a esta fase); WebKit de Playwright no arranca en este entorno por librerías del sistema y falta el veredicto en el iPhone de Adri.
- No hecho: resto de fases de la auditoría v192 (solo fase 1); ledger sin activar (solo observación); registro público de Supabase sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar.

## aine-v192 · la burbuja ya no se sale por Ajustes en Safari

- Hecho: vídeo de Adri en v191 —la burbuja seguía saliendo por Ajustes en su iPhone aunque en Chromium quedaba dentro—. La composición de la propiedad individual `translate` con `scale` no es fiable en Safari (la traslación puede salir multiplicada por la lente, como en v190) y `overflow-x:clip` tampoco garantiza el recorte allí. Ahora la lente crece por ancho/alto reales (ancho 1,24× en JS, alto 73pt en CSS) y se mueve con un único `transform:translate3d`, sin propiedades individuales que componer en otro orden; el centro sigue 1:1 con el dedo y el límite lateral cuenta el ancho real de la lente. Test primero en rojo; sonda del gesto completo en Chromium (402 raíz 20/23 y 320 raíz 23, arrastrar Hoy→Ajustes manteniendo y soltar): salida máxima −2px, siempre dentro, lente 87×73 a 402.
- Parcial: falta verificar en el iPhone de Adri; si aún se sale, puede ser que siga en v191 sin aceptar la actualización.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v191 · la burbuja de la barra ya no se sale por Ajustes

- Hecho: captura de Adri en v190 —al deslizar hasta Ajustes la burbuja se salía por la derecha—. Causa raíz medida en Chromium (402px, raíz 23): la cápsula se movía con `transform:translate3d(289px)` y la lente con la propiedad `scale:1,24`, y el navegador multiplica también la traslación por ese scale (289×1,24): asomaba 67px y viajaba por delante del dedo; el límite de v184 era correcto en papel pero no en pantalla. Ahora la cápsula se mueve con la propiedad individual `translate` (la traslación no se escala, lente centrada en su sitio), `currentTranslate` la lee para re-agarrar sin salto, el muelle anima `translate`, al asentarse en un extremo se limita mientras la lente se encoge y luego relaja a reposo exacto, y la barra recorta solo en X como garantía (la lente sigue sobresaliendo por arriba/abajo). Test primero en rojo; sonda del gesto completo (arrastre Hoy→Ajustes manteniendo, soltar, toques a ambos extremos) a 402 raíz 20/23 y 320 raíz 23: salida máxima −2px, siempre dentro.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v190 · texto grande: altos de línea restantes y «Calendario» entero a 320

- Hecho: sonda de superficies no cubiertas (844×390 raíz 23 oscuro y raíz 16 claro, 402/320 raíz 23 claro; 33 superficies: pestañas, Buscar, detalle de Hoy, Cerrar día, Añadir y sus seis hojas, mes/día/bolsa/vacaciones de Calendario, pago fijo/fecha exacta/cuenta/categoría/filtros/movimiento de Finanzas y Ajustes con Cuentas/Presupuestos/Categorías, Entrar, Crear cuenta e importar): sin salidas de pantalla ni desbordes. Quedaban los altos de línea fijos que v189 no tocó, recortando o pegando líneas a raíz 23: etiqueta de barra con `line-height:1` heredado (17,25px de fuente en línea de 17,25 en horizontal, descendentes de «Hoy»/«Ajustes» recortados por el `overflow:hidden`) pasa a 1.18; «Fes.»/«Lib.» del calendario a 17,25px en línea de 12px: palabra acotada por ancho `min(.75rem,3.2vw)` como el importe y línea `max(12px,1.15em)`; título/detalle de las filas de Hoy (21,6px en líneas de 20/18) y título de la hoja de día a `max(px,em)`, mismo valor a tamaño normal. A 320/raíz 23 «Calendario» se elipsaba (61px en columna de 56 a 12px): acotada a 3.4vw y cabe entera, también a 340. Test primero en rojo; sonda repetida sin recortes ni salidas y body exacto.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v189 · horizontal: hoja de día dentro de pantalla

- Hecho: sonda nueva a 844×390 (raíz 16 y 23) y claro 402/320 raíz 23 en pestañas, hoja de día, Añadir y Nuevo gasto. En horizontal la hoja de día salía por arriba (top −30, asa fuera de pantalla) porque su `min-height:420px` supera los 390px de alto: ahora `min(420px,100dvh−12px)`, queda a top 12 con el asa visible y el contenido con scroll. Los altos de línea fijos en px (título 41, importe de Hoy 50, importe de hoja 64, Bienvenida 38) recortaban con texto grande —importe de Hoy a 63px en línea de 50px a raíz 23 en horizontal—: pasan a `max(px,em)`, mismo valor a tamaño normal y crecen con Dynamic Type. Test primero en rojo; sonda repetida sin salidas ni recortes nuevos (solo paneles del carrusel fuera de pantalla).
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v188 · 320px con texto grande: hoja de día y resumen sin desbordes

- Hecho: sonda a 402/320px con raíz 20/23px en hoja de día, Añadir turno (seguido y partido), resumen de Calendario, Finanzas completa y Ajustes>Cuentas/Presupuestos/Categorías; a 402 todo limpio (barra y gráfico ya en v187). A 320/raíz 23: título de la hoja de día letra a letra entre Anterior/Siguiente (botones y título acotados a ≤360px), «Vacaciones por rango» fuera de pantalla con body a 344px (la fila de botones ahora envuelve), botón de búsqueda de Calendario fuera (título acotado `min(2.125rem,11vw)`), importe semanal del gráfico recortado (acotado por ancho), etiqueta de barra elipsada a 16,5px (acotada a 12px exactos a 320) y tabla `visually-hidden` de Finanzas ensanchando el body otra vez (`white-space:normal`, sigue legible para lector de pantalla). Test primero en rojo; sonda repetida sin desbordes ni recortes y body exacto en todas las superficies.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v187 · texto grande: barra y gráfico sin solapar

- Hecho: sonda 320px/raíz 20px y 402px/raíz 23px en pestañas, hojas y subvistas. A 320 con texto grande «Calendario» y «Añadir» se solapaban en la barra inferior (el clamp de la etiqueta tenía mínimo en rem, que crece con Dynamic Type, y el span llevaba overflow:visible): etiqueta a min(.75rem,3.4vw) con elipsis de seguridad, sin cambio a 390-402px. «Mar»/«May»/«Ago»/«Nov» se cortaban en el gráfico anual (.625rem en columna de ~20px): min(.625rem,2.8vw). Test primero en rojo; sonda repetida sin recortes (solo paneles del carrusel fuera de pantalla).
- Parcial: a 320px con texto grande «Calendario»/«Finanzas» se elipsan en la barra en vez de solaparse; falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v186 · texto grande: título de hoja sin elipsis

- Hecho: sonda a 402px con raíz 23px en hojas Añadir: «Nuevo gasto» y «Nuevo ingreso» salían «Nuevo …» entre Cancelar y Guardar (nowrap + ellipsis en `.sheet-nav h2`). El título ahora envuelve con `overflow-wrap:anywhere` y la rejilla de la cabecera acota la columna central (`minmax(0,1fr)`), sin tocar cifras. Test primero en rojo.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v185 · texto grande: «Este mes» y tabla oculta

- Hecho: sonda a 402px con raíz 20/23px en pestañas y hojas Añadir/Gasto. A 23px el importe de Ingresos de «Este mes» («+1.508,60 €») se cortaba: rem + nowrap en columna estrecha; ahora acotado por ancho `min(1rem,4vw)`, como los tiles de v183. La tabla `visually-hidden` de Finanzas ignoraba `width:1px` y ensanchaba el body a 482px; contenida con `table-layout:fixed;max-width:1px` (sigue legible para lector de pantalla). Test primero en rojo; sonda repetida sin desbordes y body a 402px en las cuatro pestañas.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v184 · burbuja de la barra dentro de la barra

- Hecho: al deslizar el dedo hasta Hoy/Ajustes la burbuja ya no se sale de la barra inferior. La goma de 14px en los extremos se sustituye por un tope seco que cuenta el crecimiento de la lente (escala 1,24 en X): la burbuja entera queda dentro, también al formarse la lente tocando la primera/última pestaña. En el centro sigue 1:1 con el dedo. Test de comportamiento primero en rojo.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v183 · texto grande sin recortes

- Hecho: el importe de los tiles de Hoy pasa de clamp con mínimo en rem (crecía con Dynamic Type y cortaba el € a raíz 23px) a min(1.0625rem,4.2vw); etiquetas de Ajustes y detalle de fila envuelven con overflow-wrap:anywhere en vez de cortarse. Sonda a 402px con raíz 20/23px en las cuatro pestañas. Test primero en rojo.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v182 · barra inferior como WhatsApp

- Hecho: en oscuro, barra gris oscuro, iconos y texto blancos y pestaña activa en óvalo negro, como la captura de WhatsApp de Adri. Test primero en rojo.
- Parcial: falta verificar en su iPhone.
- No hecho: ledger sin activar; cifras intactas.

## aine-v181 · euros sin cortar en iPhone

- Hecho: importe del calendario en px acotado por ancho (Dynamic Type ya no lo agranda hasta cortar el €) y sin espacio antes del € en la celda; «Cierre previsto» y demás tiles de Hoy con importe en px acotado. Hoja «Ir a un mes»: años a ancho completo centrados con chips simétricos y recuadro del mes sin apariencia nativa, redondeado igual por ambos lados. Vista relleno: hoy sin borde azul de celda, número en círculo azul como iOS. Test primero en rojo.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

## aine-v180 · importe del calendario legible

- Hecho: el importe de cada día del calendario sube a 12px sin el tracking negativo heredado que aplastaba el € contra el borde de la celda (captura de Adri); la tarjeta del calendario cede padding lateral (12→8px) y la celda el suyo para que «41,20 €» quepa con aire. A ≤360px se mantiene 11px para no desbordar. Test primero en rojo. Hoja «Ir a un mes»: años centrados y recuadro del mes entero, redondeado igual a izquierda y derecha. Vista relleno: hoy con un solo borde azul sobre el pastel, sin círculo azul ni doble anillo; importe a plena opacidad y previsto sólido sin rayas.
- Parcial: a 320px el importe sigue a 11px por ancho de celda.
- No hecho: ledger sin activar; registro público de producción sin tocar; cifras visibles intactas; iPhone real.

## aine-v179 · escrituras IndexedDB en orden

- Hecho: las escrituras del almacén principal se serializan; dos guardados seguidos ya no pueden terminar desordenados en IndexedDB ni resucitar el texto antiguo al recuperar sin espejo local. La lectura espera a que acabe la cola. Test primero en rojo y espera determinista en el test de Deshacer que fallaba por carga en la suite completa.
- Parcial: el espejo local sigue como arranque/fallback; retirarlo queda para tras verificar en iPhone.
- No hecho: ledger sin activar; registro público de producción sin tocar; cifras visibles intactas; iPhone real.

## aine-v178 · recuperación desde IndexedDB

- Hecho: si falta el espejo local al arrancar, Áine lee el dato principal confirmado en IndexedDB y lo recupera antes de escribir; el guardado de arranque ya no puede pisarlo con un estado vacío. Si el texto de IndexedDB no es válido, no se sobrescribe. Tests primero en rojo (2 nuevos).
- Parcial: el espejo local sigue existiendo como arranque/fallback; retirarlo queda para tras verificar en iPhone.
- No hecho: ledger sin activar; registro público de producción sin tocar; cifras visibles intactas; iPhone real.

## aine-v177 · barra de estado según tema

- Hecho: la barra de estado de iOS sigue el tema antes del primer pintado y al cambiarlo (`black-translucent` en oscuro, `default` en claro), para que hora y batería se lean también con tema claro. Test primero en rojo.
- Parcial: iOS puede aplicar el estilo solo al arrancar la PWA; queda verificarlo en el iPhone de Adri.
- No hecho: ledger sin activar; registro público de producción sin tocar; cifras visibles intactas.

## aine-v176 · IndexedDB por etapas y Hoy

- Hecho: adaptador IndexedDB como almacén principal confirmado por lectura, con migración desde aine-data-v1, marcador aine-data-idb-v1, espejo localStorage de arranque/fallback y sin borrar el original; si IndexedDB falla se sigue en local. Hoy separa «Incluye …» en línea secundaria sin cambiar cifras. Tests primero en rojo (2 nuevos).
- Parcial: etapa segura de doble escritura; retirar el espejo local queda para una versión posterior tras verificar en iPhone.
- No hecho: ledger sin activar; registro público de producción sin tocar; iPhone real.

## aine-v175 · Fase 5 auditoría v170: iOS e interfaz

- Hecho: 5.1 Dynamic Type: los font-size en px literales de styles.css/ios.css pasan a rem (mismo tamaño por defecto; suelo 16px en inputs y raíz) y hero/importe/etiquetas de barra acotados con min/clamp para no desbordar. 5.2 el interruptor de vibración ya solo se pinta si `'vibrate' in navigator` (inerte en iPhone), fijado con test. 5.5 festivos extraídos a `holidays.js` (datos puros, reexportados desde model.js sin cambio de API) y aviso en Diagnóstico desde el 1 de diciembre si falta la tabla oficial del año siguiente. Tests primero en rojo (3 nuevos).
- Parcial: 5.3 barra de estado en tema claro sin verificar en iPhone real; háptica switch opcional no aplicada.
- No hecho: 5.4 texto de Hoy sin OK de Adri; cifras visibles; iPhone real (Dynamic Type XXL, barra de estado, gestos); ledger sin activar, sin migración ni grants.

## aine-v174 · Fase 4 auditoría v170: calidad del modelo y pruebas

- Hecho: 4.1 fuzz con semilla fija en CI (`AINE_FUZZ_SEED` para explorar): 400 operaciones aleatorias (bote, cerrar día, mover, ingreso del bote, pagos fijos y con fecha, borrar, ajustar cuenta) con `assertInvariants` vacío tras cada paso; fusión idempotente, conmutativa sin conflicto y sin resucitar borrados sellados; ida y vuelta parseEUR/fmtEUR y fmtEURCell bajo 1.000 € (por encima es compacto con pérdida, «1,2 k €», fijado en el test). 4.4 `repeatShiftWeeks` crea previsto como `copyWeek` (antes copiaba trabajado y la bolsa subía sola: +240 min en el caso reproducido) y no pisa días con bote; `parseEUR('-0')` es 0; `scripts/unused-exports.mjs` lista 7 de 120 exports de model.js sin importadores. 4.5 aviso global de errores filtrado por mismo origen, deduplicado y máximo uno por minuto (`createErrorNoticeGate` en diagnostics.js); el registro en diagnóstico sigue completo. Tests primero en rojo (7 nuevos).
- Parcial: 4.3 cobertura verificada en local (`node --test --experimental-test-coverage`) pero sin añadir a CI: la integración de GitHub sigue sin poder escribir en `.github/workflows/` (403, fase 3); comando y recuento de tests [texto] (108) en `docs/fase4-cobertura.md`, sin conversión en bloque.
- No hecho: 4.2 campo `mode` para el bote sin OK de Adri (el fuzz no encontró combinaciones inválidas); cifras visibles; iPhone real; ledger sin activar, sin migración ni grants.

## aine-v173 · Fase 3 auditoría v170: estructura, ledger y despliegue

- Hecho: 3.1 `tests/reachability.test.mjs` recorre el grafo de imports desde app.js (+ boot/theme-boot/sw, sin JSDoc) y fija que todo .js/.css de la raíz o es runtime o está en la lista explícita de no-runtime (UI heredada demo/design/interactions/navigation/overview/profile/search/symbols + views/forms.css, ocho ledger experimentales y types.js solo-tipos); ASSETS y modulepreload cuadran con el grafo. 3.3 `scripts/build.mjs` (Node sin dependencias, sin bundler) calcula el runtime desde el grafo + hojas enlazadas + manifest/iconos, copia solo eso a `dist/` (42 archivos) e inyecta VERSION, ASSETS y huella en `build-manifest.json`; el workflow de Pages queda preparado en `docs/pages-workflow.yml` (la integración de GitHub devuelve 403 al escribir en `.github/workflows/`, así que crearlo ahí es paso manual de Adri al activarlo). 3.4 `CHANGELOG.md` única fuente: `CAMBIOS.md` se genera con `node scripts/build.mjs --cambios`, README sin «acento silver» ni `cd aine-plano`, con árbol de runtime generado y publicación documentada. Tests primero en rojo (5 de 6; el de lista explícita ya cuadraba).
- Parcial: 3.1 los archivos muertos (225.585 bytes con inter.woff2/aine.svg) siguen en el repo: borrarlos exige una aprobación de GitHub por archivo; quedan fuera de ASSETS, modulepreload y dist, y la lista explícita impide que crezca en silencio. 3.3 el despliegue por GitHub Actions no está activado: Pages sigue publicando desde la rama main (fallback vigente) hasta que Adri cree `.github/workflows/pages.yml` desde `docs/pages-workflow.yml`, cambie Source a «GitHub Actions» y ponga la variable `AINE_PAGES_ACTIONS=true`; el job de despliegue además se salta sin fallar si la variable no está.
- No hecho: 3.2 retirar/congelar el ledger del bundle sin OK de Adri (propuesta con diff y costes en `docs/fase3-ledger-bundle-propuesta.md`; los seis módulos de observación, 67.231 bytes, siguen en ASSETS/modulepreload y el ledger sigue sin activar, sin migración ni grants); cifras visibles; iPhone real.

## aine-v172 · Fase 2 auditoría v170: almacenamiento y rendimiento

- Hecho: 2.1 tope real de localStorage medido una vez con clave temporal y cacheado, `navigator.storage.estimate()` consultado y avisos al 60 % y 80 % en Ajustes > Datos. 2.3 guardado sin reparsear lo último guardado y contenido canónico de filas cacheado en WeakMap con validación profunda (una mutación no queda oculta). 2.4 tema en clave local `aine-theme` con migración desde el estado antiguo; ya no se sella ni se fusiona desde la nube. 2.5 Diagnóstico muestra recuento/tamaño de tombstones, test del comportamiento actual de categorías como una clave y propuesta sin aplicar en `docs/fase2-tombstones-presupuestos.md`. Tests primero en rojo (4 nuevos).
- Parcial: objetivo de guardado <30 ms con 20.000 movimientos no afirmado sin medición en iPhone; la caché evita recalcular filas intactas pero serializar el estado sigue siendo O(n).
- No hecho: 2.2 IndexedDB como almacén principal sin OK de Adri; purga de tombstones y fusión por categoría/presupuesto sin OK; iPhone real; ledger/SQL/grants/RLS de producción.

## aine-v171 · Fase 1 auditoría v170: integridad y seguridad

- Hecho: 1.1 nube en claro con E2E local o sobre con `syncSeq` menor que el mayor visto abre hoja de decisión (aceptar/desactivar, volver a cifrar y subir lo mío, cancelar), siempre con copia automática previa; cada subida cifrada lleva `syncSeq` monótono dentro del texto cifrado y el mayor visto vive en sync-meta. 1.2 mutadores del modelo atómicos sobre borrador y `dispatch` sin deshacer restaura y relanza si la mutación lanza. 1.3 guardar ya no borra `argent-data-v1`; borrado manual confirmado en Ajustes > Datos. 1.4 cerrar sesión usa `scope=local` y existe acción aparte global. 1.5 frase mínima 12, generador de 5 palabras, medidor y NFKC en sobres nuevos (`norm:1`) con apertura compatible de sobres antiguos NFC/NFD. Tests primero en rojo (5 nuevos).
- Parcial: 1.6 verificado sin tocar producción: registro público abierto (`disable_signup:false`), confirmación por correo activa (`mailer_autoconfirm:false`); desactivarlo o exigir invitación/CAPTCHA necesita OK de Adri porque la app también es para otra persona con sus datos.
- No hecho: cambios visibles de cifras, ledger/SQL/grants/RLS de producción, iPhone real.

## aine-v170 · mover bote sin perder patas y aviso de inicio pasado

- Hecho: `moveBote` en el modelo mueve la entrada sin borrarla y recrearla (recrear devolvía las patas al Efectivo/Banco por defecto y convertía un bote incomeOff en histórico que cuenta como ingreso); la hoja de bote lo usa siempre al guardar un bote existente. `recurringAnchorWarning`: «Mes en que empieza» anterior a la creación avisa al guardar de que esos meses no vencen, sin cambiar ninguna cifra. Tests primero en rojo (6 nuevos).
- Parcial: honrar de verdad un inicio pasado (que esos meses venzan) cambiaría cifras visibles y espera OK de Adri; segmentado 32px nativo y Dynamic Type pleno siguen pendientes.
- No hecho: cambios visibles de dinero y downgrade E2E, que necesitan OK de Adri; iPhone real; ledger sin activar, sin migración ni grants.

## aine-v169 · pulido seguro de la auditoría v168

- Hecho: CSV rechaza importes con miles mal agrupados («12.34.56», «1.23,45») y decimales incompletos; un toast sin deshacer ya no vacía la pila y el «Deshacer» pendiente reaparece al caducar el aviso o tras una acción como «Actualizar». Tests primero en rojo.
- Parcial: segmentado de 32px se mantiene como el nativo iOS de la referencia; Dynamic Type pleno y cluster muerto siguen pendientes.
- No hecho: cambios visibles de dinero y downgrade E2E, que necesitan OK de Adri; iPhone real; ledger sin activar, sin migración ni grants.

## aine-v168 · auditoría exhaustiva (seguridad, dinero, UI, código)

- Hecho: Hoy con separación uniforme 14px (tiles pegados a «Lo que viene» y hueco 26px arriba); fila de Hoy a 320px sin solape; grupos de hoja Añadir/día redondeados 20px con separador; chevron del mes con aire; fold sin radio de píldora. Merge entre aparatos poda patas enlazadas no referenciadas por la fila ganadora: mismo bote en dos aparatos ya no suma (50+60=110) y desapuntar en uno no reabre el pago. tsc --checkJs limpio (7 errores del clon de fila v164). Formateadores Intl cacheados (util/model). Chevron AA en claro y blanco sobre azul en «Cerrar el día»; prefers-contrast/reduced-transparency/forced-colors redeclardos en la capa iOS que los anulaba; 75KB de módulos muertos fuera de modulepreload y de la caché SW (siguen en el repo).
- Parcial: downgrade E2E (nube en claro con cifrado activado local) y replay de sobre antiguo quedan documentados sin corregir: bloquearlos puede dejar fuera a quien desactive el cifrado en otro aparato; necesita decisión de Adri. Módulos muertos heredados (design/navigation/overview/forms/views) siguen en el repo sin ejecutarse.
- No hecho: iPhone real; ledger sin activar, sin migración ni grants.

## aine-v167 · barra inferior Liquid Glass como la nativa de iOS

- Hecho: cápsula de 64pt inset 16 radio 32 sin borde lateral (solo hairlines especulares arriba/abajo); indicador en reposo plano y oscuro de 56pt ocupando un tab casi entero; al tocar se forma la lente de 73pt (scale 1.24x1.30, sobresale 4,5pt) con laterales oscuros y arrastre 1:1. Geometría de pista actualizada (padding 4). Test primero en rojo.
- Parcial: refracción/dispersión del cristal nativo no reproducibles en web; aproximación especular sin filtros por frame.
- No hecho: iPhone real; ledger sin activar, sin migración ni grants.

## aine-v166 · barra inferior Liquid Glass, sin sombras en iconos y arrastre entre pestañas

- Hecho: Liquid Glass en barra y cápsula (gradiente especular + blur 24px saturate 1.8, solo transform/opacity al arrastrar); cápsula activa de 58px cubriendo icono+etiqueta (antes solo el icono, geometría heredada), sin sombra/borde/filtro en cápsula ni iconos y trazo activo 1.7 (antes 2.5 heredado); `touch-action:none` en barra y pestañas y `lostpointercapture` ya no cancela el arrastre, así mantener y deslizar selecciona al soltar. Test primero en rojo.
- No hecho: iPhone real; ledger sin activar, sin migración ni grants.

## aine-v165 · trisquel sin fondo y título sin recuadro

- Hecho: el icono central de la barra inferior queda solo el trisquel, sin fondo, borde ni sombra heredada; el título de la hoja («¿Qué apuntas?») no muestra el recuadro de foco al abrirse. Test primero en rojo.
- No hecho: iPhone real; ledger sin activar, sin migración ni grants.

## aine-v164 · salida animada de fila de pago

- Hecho: al confirmar «Apuntar», la fila sale con fundido + colapso (clon visual `pay-row-exit`, 320 ms, `cubic-bezier(.32,.72,0,1)`); el dato se apunta y repinta antes de animar, así ninguna cifra espera ni se muestra falsa. `prefers-reduced-motion` lo desactiva. Test primero en rojo.
- Parcial: numeric-text por dígito sigue sin hacerse: las cifras aparecen finales, como pidió Adri.
- No hecho: iPhone real; ledger sin activar, sin migración ni grants.

## aine-v163 · contraste AA de chevrones

- Hecho: `--chev` pasa de `#5d5d63` (3,21:1 sobre negro) a `#8e8e93`, gris de sistema, con contraste AA (≥4,5:1) sobre fondo y tarjeta; test de contraste primero en rojo. Trabajo directo en `main` autorizado por Adri, apuntando a producción.
- Parcial: el blanco sobre `#0a84ff` sigue siendo el literal iOS de la referencia.
- No hecho: iPhone real; ledger sin activar, sin migración ni grants.

## aine-v162 · auditoría externa

- Hecho: v95–v100 ejecutándose desde tests/ (33/33, con expectativas desfasadas corregidas caso por caso: contraste con tokens cortos, trisquel de un path, «otro importe» en el menú, capturas en Relleno); raíz sin contenido duplicado (shims) y cache-version.json coherente; título del día sin cortar; filas de Hoy sin envolver; pie libre de la barra; Apuntar 44 px y pestañas 12 px; un chevron; textos de Añadir/Bienvenida; CSS muerto fuera.
- Parcial: los shims de la raíz siguen existiendo como archivos (borrarlos en GitHub exige una aprobación por archivo); el contenido ya no se duplica ni se desfasa.
- No hecho: iPhone real; ledger ni activado ni congelado; model.js/migrations.js sin partir (riesgo sin beneficio claro hoy).
- Hecho: `sync.js` y la CSP apuntan al proyecto de producción `maektudgytoaygyetsoj` con su clave publishable, para subir v162 a `main` con autorización de Adri; respaldo `aine-v102` sobre el main anterior. Ledger sin activar, sin migración ni grants.

## aine-v161 · push iOS desde Ajustes

- Hecho: Cuentas/Presupuestos/Categorías entran con push desde la derecha (400 ms, curva de la referencia), la página anterior se mueve −30% en paralaje con sombra de borde, y el swipe desde el borde izquierdo sigue al dedo y vuelve a Ajustes por distancia o velocidad; con `prefers-reduced-motion` no hay desplazamiento. Solo transform/opacity; el clon saliente es visual y se retira al acabar.
- Parcial: sigue conservándose el contenido avanzado bajo la composición de referencia al hacer scroll.
- No hecho: verificación en el iPhone de Adri (gesto de borde real frente al de Safari, fluidez); Chromium/Linux no la sustituye.
- Sin tocar producción, sin activar el ledger y sin merge: solo rama `diagnostico-sync-e2e`.

## aine-v160 · pantallas de referencia iOS de Adri

- Hecho: Hoy sin la barrita/gráfico azul bajo «Puedes gastar»; trisquel exacto tintable en Añadir; captions de mes en Calendario y Finanzas; pagos justo tras el resumen del mes; Ajustes empieza Dinero → Turnos y bote → Apariencia → Datos; Añadir con orden fijo y sin detalles; Nuevo gasto/ingreso con Mover, importe grande, grupo Categoría/Cuenta/Fecha/Nota y teclado; día con Anterior/Siguiente en la cabecera; Bienvenida a pantalla completa sin barra y con el icono real; tokens y medidas de la referencia en oscuro (fondo negro, tarjetas #1c1c1e radio 20, barra flotante 66/radio 33, hojas radio 28 con detentes) y scroll conservado por pestaña.
- Parcial: el contenido avanzado existente (cuenta/sincronización, diagnósticos, gráficos, bolsa de horas, movimientos) se conserva debajo de la composición de referencia en vez de eliminarse, así que la pantalla completa no es idéntica a la referencia al hacer scroll. La navegación push desde Ajustes con gesto de borde no se ha implementado; las filas enlazan a su sección.
- No hecho: verificación en el iPhone de Adri (fluidez, safe areas, SF Pro real); Chromium/Linux no la sustituye.
- Sin tocar producción, sin activar el ledger y sin merge: solo rama `diagnostico-sync-e2e`.

## aine-v107 · actualización de caché

- Se registra la huella del contenido actual y se incrementa la versión de caché para que los dispositivos reciban correctamente los cambios de la rama de pruebas.

## aine-v106 · aislamiento de sesiones durante sincronización

- Las peticiones autenticadas quedan vinculadas a la cuenta que las inició; no se reintentan ni adoptan credenciales de otra cuenta durante un refresh.
- Añadidas pruebas de cambio de cuenta durante una respuesta 401 y durante una renovación entre pestañas.

## aine-v105 · protección frente a renovaciones de sesión tardías

- Una renovación de token que termina después de cerrar sesión o iniciar sesión con otra cuenta ya no puede restaurar ni sustituir la sesión actual.
- Las peticiones que cruzan un cambio de sesión se cancelan antes de continuar con la cuenta nueva.
- Añadidas dos pruebas de regresión: cierre de sesión y cambio de cuenta durante una renovación.

## aine-v104 · aislamiento de sincronizaciones entre cuentas

- Las subidas, descargas y fusiones comprueban que la sesión y la generación siguen siendo las mismas después de operaciones asíncronas (copias automáticas y cifrado), antes de modificar datos o escribir en Supabase.
- Una sincronización invalidada por cambio de cuenta se cancela sin reintentar ni mostrar un error engañoso; también vuelve a comprobar la sesión tras descifrar y tras recibir la respuesta de una subida.
- Añadida una prueba de regresión para proteger las comprobaciones de sesión.

## aine-v103 · confirmación de transacciones IndexedDB

- Las escrituras de copias automáticas solo se consideran guardadas cuando termina correctamente la transacción IndexedDB, no solo cuando responde la petición.
- Añadida una prueba de regresión para verificar el fallback cuando la transacción se aborta.

## aine-v103 (2026-12-16) — Validación E2E y documentación de cuenta

- CI completo validado: pruebas de Node, TypeScript, E2E Chromium y E2E WebKit en verde.
- Corregida en README la ruta de borrado de cuenta: ahora refleja la acción «Borrar mi cuenta» disponible en Ajustes y aclara que los datos locales permanecen en el dispositivo. Recomienda exportar antes porque el borrado remoto es irreversible.
- Sin cambios en el modelo de datos ni en el esquema de Supabase.
- Corregida la documentación de sincronización: los tombstones no se purgan a los 90 días, porque se conservan para impedir que dispositivos que vuelven tras meses sin conexión resuciten registros borrados.

# Áine — cambios

## aine-v102 (2026-12-16) — Correcciones de importación y diagnóstico

Corregido
- Decodificación Windows-1252 del CSV: conversión explícita de los bytes 0x80–0x9F para
  evitar que determinados motores devuelvan controles C1 (por ejemplo U+0080) en vez de «€».
  La conversión se procesa por bloques para no crear una matriz de caracteres del tamaño completo
  del archivo.
- Saneamiento del registro de errores: la expresión regular ahora captura el nombre del campo
  sensible antes de sustituir su valor (`token=[oculto]`, etc.). Antes `$1` no tenía grupo y podía
  dejar literalmente «$1=[oculto]».

Pruebas añadidas
- CSV Windows-1252: euro, comillas tipográficas, guiones y límite entre bloques.
- Diagnóstico: access_token, refresh_token, token, password y contraseña conservan la etiqueta
  y no conservan el valor.

Versión de aplicación y caché actualizada a `aine-v102`. No cambia el esquema de datos ni el
modelo financiero.

## aine-v101 (2026-12-15) — Primera revisión con capturas reales

Capturas de v100 en producción (oscuro, móvil de 390 px y escritorio): Hoy, Calendario, Finanzas,
Ajustes, onboarding y hoja «¿Qué apuntas?». Primera vez que se ve pintado lo de v94 a v100.

Confirmado en pantalla
- Tarjeta agrupada de las tres cifras de Hoy, con sus separadores finos y «estimación» en su sitio.
- Trisquel en el botón central de la barra: se lee, con las tres vueltas separadas, sobre el círculo azul.
- Calendario «Puntos»: las pestañitas de color se ven y se distinguen (trabajado, festivo), hoy en círculo
  azul; la leyenda lleva las barritas y el «Previsto» discontinuo; «Fes.» y «45 €» no se tocan con la marca.
- Finanzas: «Entra» en verde y «Sale» en texto normal con el punto rojo; las acciones Gasto, Ingreso y
  Mover con sus colores; el selector «Calendario: Puntos / Relleno» en Ajustes → Apariencia.
- Hoja «¿Qué apuntas?» con los iconos de color de sistema.

Cambiado
- «El bote por semanas»: la semana de hoy salía apagada (55 % de acento, el término medio que usa el
  gráfico anual para «el mes de hoy sin seleccionar») al lado de barras grises. Como aquí no hay selección,
  ahora va con el acento entero (`ios.css`, `.bars.weeks .bar.current`). El gráfico anual no cambia.

Visto y dejado
- Las tres cifras de Hoy tienen el texto unos 6 px más a la izquierda que el resto de tarjetas (relleno de
  10 px frente a 16–20). Igualarlo apretaría 10 px la primera y la última, y «1.095,00 €» ya va justo en
  390 px: se queda como está hasta ver cifras largas (miles) en pantalla.
- En las capturas, el título de las hojas lleva un anillo de foco blanco. Es el foco de teclado de la
  accesibilidad (la hoja enfoca su título al abrirse); en el iPhone con el dedo no se dibuja.

Sin ver todavía: tema claro (todas las capturas son oscuras), pagos pendientes de Finanzas (los datos de
ejemplo no tienen ninguno, así que no se ve la fila tranquila ni la de vencido), la tira semanal de Hoy
(sale plegada), la hoja del día y los importes negativos con «−».

Tests: `tests/v101.test.mjs` (2 `[texto]`). Versión a aine-v101 en los tests que la comprueban.

## aine-v100 (2026-12-15) — Revisión a fondo: código muerto, un fallo mío y pulido

Revisión de código e interfaz sin navegador: análisis estático (`tsc --noUnusedLocals`, clases CSS sin
referencia, interpolaciones sin escapar, controles táctiles, duplicados en `ios.css`) y ejecución de los
scripts de arranque en un contexto aislado. Lo que sigue es lo que salió y lo que se dejó a propósito.

Corregido
- Fallo mío de v94 en `theme-boot.js`: metí el bloque del aspecto del calendario dentro del bucle que lee
  los datos. Funcionaba por casualidad (el bucle se ejecuta al menos una vez), pero estaba mal colocado y
  declaraba una variable global. Ahora va tras el tema, en su propio bloque, y siempre fija un valor
  (`puntos` o `relleno`), también con el almacén bloqueado o la preferencia dañada. Se prueba ejecutando
  el script de verdad (`vm`) con datos válidos, dañados y sin almacén.
- Notas de v94 que no eran ciertas: las reglas `.overdue-label` y `.month-progress i` que añadí no tenían
  efecto, porque ningún JS usa esas clases (son restos de pantallas antiguas). Retiradas. El resto de lo
  que v94 dijo de colores y gráficos sí aplica a elementos que existen.
- Foco de teclado de las tres cifras de Hoy: la tarjeta agrupada recorta lo que sale de ella
  (`overflow:hidden`) y el foco global dibuja hacia fuera, con lo que el anillo se cortaba. Ahora se dibuja
  hacia dentro.
- Bomba de relojería en un test: `tests/v10.test.mjs` exigía que la versión de `sw.js` casara con
  `aine-v9[0-9]`, así que habría fallado al llegar a tres cifras (v100). Ahora admite cualquier número.
- El «›» de «Evolución del mes» lleva texto alternativo vacío (`content:" ›" / ""`) para que VoiceOver no lo
  lea; la declaración anterior queda de respaldo para motores que no entienden esa sintaxis.

Limpieza
- CSS: retiradas 52 reglas y 11 selectores sueltos que apuntaban a 26 clases que ningún JS ni `index.html`
  usa (`.spend-block`, `.flow-row`, `.split-bar`, `.wealth-head`, `.backup-grid`, `.grid2-cards`,
  `.week-foot`, `.bote-big`, `.cal-seg`, `.right`…), con sus variantes en claro/oscuro, `@media` y
  animaciones de entrada. `styles.css` pasa de 90.815 a 86.549 bytes. Y el token `--fs-bote-big`,
  que solo usaba una de ellas. Nada de esto podía casar con ningún elemento: el árbol de la app no cambia.
- Se dejan tres clases heredadas (`.balance-row`, `.unfixed`, `.overdue-label`) porque hay tests que fijan
  su CSS; están en una lista de excepciones en `tests/v100.test.mjs` y el test avisa si se retiran.
- Código: retirados los imports, variables y nombres de contexto que `tsc --noUnusedLocals` marcaba sin uso:
  `fmtDate` en `app.js`; `save` en `actions.js`; `holidayName`, `holidayYearsLoaded`, `dayType`,
  `overdueOn` y `startOffset` en `view-calendario.js`; `field`, `vacUsedCount` y `dias` en `view-hoy.js`;
  `spendHorizon` y `movementIds` en `migrations.js`. Las listas de `pickCtx` de `app.js` se ajustan.

Revisado sin cambios
- Escapado: todo texto de usuario que llega a una plantilla pasa por `esc()`; lo único sin escapar son
  etiquetas calculadas (`S1`, `S2`…) y las de la barra.
- Controles táctiles: ninguno por debajo de 44 px salvo iconos que van dentro de un objetivo mayor.
- Celda de día: el tipo no depende solo del color (dato corto de texto y `aria-label` con el tipo).
- `ios.css`: sin selectores repetidos que se pisen entre sí. Estados de pago del modelo: `pagado`,
  `omitido`, `vencido`, `hoy` y `pendiente`, que son los que usan las filas tranquilas de Hoy y Finanzas.
- Barras grises del gráfico en claro: 3,26:1 sobre la tarjeta (la pista no lleva fondo).

Dejado a propósito
- En `app.js`, 24 nombres de la desestructuración de `late()` que `tsc` marca sin uso: forman parte de la
  fontanería de arranque, que tiene sus propios tests; tocarla no aporta nada visible.
- Variables de la escala (`--space-*`, `--motion-*`…) sin uso directo: no entran en la regla de «sin tokens
  muertos» y pueden servir desde JS.

Capturas
- `tests/e2e/capturas.mjs` saca también Hoy y Calendario en «Relleno» (320 y 390 px, claro y oscuro), pulsando
  el selector real de Ajustes y devolviéndolo a «Puntos». `ci.yml` ya sube la carpeta como artefacto:
  si el proyecto está en GitHub, ahí hay capturas reales de todo lo de v94 a v100 sin ejecutar nada en local.

Tests: `tests/v100.test.mjs` (10: sin clases CSS muertas, excepciones al día, foco y «›», `theme-boot`
ejecutado en 4 escenarios y el resto `[texto]`). Versión a aine-v100 en los tests que la comprueban.
Sigue sin verificarse a ojo: no hay navegador aquí.

## aine-v99 (2026-12-15) — El «−» de verdad en los importes negativos

- Resuelto a medias el pendiente de v90. `fmtEUR` (importes largos: el «Puedes gastar», saldos,
  cierre previsto, hojas) escribía los negativos con guion («-300,00 €») mientras que los gastos de
  filas y flujos, y hasta el «≈ −10,71 €/día» justo debajo del héroe, llevaban el signo menos
  tipográfico. Ahora `fmtEUR` emite «−» (U+2212) y todo coincide: el héroe negativo pasa a
  «−300,00 €». VoiceOver lee «menos» en vez de «guion».
- No cambia `fmtEURCell` (la celda del calendario): el «−» es más ancho que el guion y la celda va
  ajustada a 320 px, así que ahí se conserva «-50 €» hasta verlo en capturas. Esa parte del pendiente
  sigue abierta, ahora acotada a un solo sitio.
- `parseEUR` entiende el «−» además del guion (texto copiado de la app a un campo de importe); la
  ida y vuelta `parseEUR(fmtEUR(x))` no pierde el signo, y se prueba. El export CSV no usa `fmtEUR`
  (usa `csvEUR`, con guion y coma decimal), así que las hojas de cálculo siguen leyendo los negativos
  como números; también se prueba.
- Comprobado que ninguna pieza dependía del guion: no hay texto de `fmtEUR` que vuelva a un campo ni
  lógica sobre su primer carácter (los `startsWith('-')` que quedan leen CSV de entrada o el signo
  del teclado). Un solo test fijaba el guion (`2.1/2.4 UI`, en `v11-fase2`) y se actualizó.
- Archivos de la app que cambian: `model.js`, `constants.js` y `sw.js` (versión).
- Tests: `tests/v99.test.mjs` (5: «−» en los negativos y ninguno en positivos ni cero, `parseEUR` con
  los dos signos y la ida y vuelta, `fmtEURCell` con guion, CSV con guion, y 1 `[texto]`). Versión a
  aine-v99 en los tests que la comprueban.

## aine-v98 (2026-12-15) — «Pagos del mes» de Finanzas con filas tranquilas

- En «Pagos del mes», lo que aún no toca (ni vencido, ni de hoy, ni apuntado u omitido) es una fila
  tranquila (`.pay-row.pay-calm`): estado «Pendiente», importe y «›», que abre el menú del pago.
  «Apuntar» y «Apuntar con otro importe» quedan en vencidos y en lo de hoy; lo apuntado conserva
  «Desapuntar» y lo omitido «Volver a contar». Es el mismo criterio que ya tiene «Lo que viene» de
  Hoy (v94) y quita dos botones de cada fila pendiente.
- No se pierde ninguna acción: el menú «›» ofrece «Apuntar» (fecha exacta) o «Apuntar con otro
  importe» (fijos), «Omitir este mes», «Editar pago» y «Borrar»; el deslizar sigue igual. Para un
  fijo futuro, apuntarlo con el importe previsto pasa de un toque a dos (menú y hoja de pago).
- CSS en `ios.css`: la fila tranquila va en una línea sin envolver (`flex-wrap:nowrap`), con el
  cuerpo ocupando lo que sobra y el «›» a la derecha, centrado. No toca la fila de Hoy.
- E2E adaptado a propósito, sin poder ejecutarlo aquí: «v75 Finanzas: filas de pago con acciones
  alineadas y sin recorte (320/390)» ya no da por hecho que toda fila tiene `.pay-btn`. En la fila
  `.pay-calm` comprueba que no lleva «Apuntar», que «›» queda centrado en la fila y que no pisa el
  cuerpo; en el resto sigue igual (botón alineado con el título, «⋯» en la misma línea, sin
  recorte, y el «⋯» o «›» en la misma columna en todas las filas). Solo se comprobó la sintaxis.
  `tests/v11-fase6.test.mjs` sigue pasando: el botón «pay-other» sigue en la vista.
- Tests: `tests/v98.test.mjs` (5: Finanzas renderizada con fecha fija: vencido y de hoy con
  «Apuntar»/«⋯», lo futuro tranquilo con «›» y sin botones, lo apuntado con «Desapuntar», el menú
  conserva la acción de apuntar, y 2 `[texto]`). Versión a aine-v98 en los tests que la comprueban.
- Sin verificar: no he visto la fila pintada. Lo primero que hay que correr es ese E2E (320 y 390 px
  en Chromium y WebKit) y mirar a ojo una fila tranquila junto a una de vencido.

## aine-v97 (2026-12-15) — La marca del día en el calendario, sin riesgo de solape

- En v94 la marca de color del tipo de día era una barrita pegada al borde de abajo de la casilla.
  Revisando las medidas del calendario mensual (casilla de 56 px) y de la tira semanal de Hoy
  (74 px, con letra del día, número y dato corto), según mis cuentas la barrita podía rozar o
  tapar el dato corto, sobre todo en la tira y con letra grande. Ahora es una pestañita de 18×3 px
  colgada del borde de arriba (`ios.css`, `.day::after`): el contenido empieza 6 px más abajo, así
  que no se toca y, si la letra crece, el contenido baja y la marca se queda donde está. Sigue
  siendo solo del modo «Puntos»; «Relleno» no cambia.
- Retirado de `styles.css` el CSS de `.day-chip` (cuatro reglas): ningún JS lo usaba.
- Tests: `tests/v97.test.mjs` (3: la marca queda dentro del relleno superior de la casilla, anclada
  arriba y sin `bottom`, que es el comportamiento medible; y 2 `[texto]`). Versión a aine-v97 en los
  tests que la comprueban.
- Auditado sin cambios: el resto del Calendario y las hojas de edición (turnos, movimiento, bote)
  usan chips, campos, teclado y botones que `ios.css` ya cubre; las sombras restantes de
  `styles.css` salen de tokens (hoja, aviso, barra). No hay más pasteles de calendario fuera de las
  casillas, la hoja del día y la leyenda.
- Sin verificar, como en v94–v96: no he visto nada pintado aquí. Por eso conviene mirar la pestañita
  en el iPhone, en la rejilla del mes y en la tira de Hoy.

## aine-v96 (2026-12-15) — El trisquel en la barra inferior

- El botón central de la barra (`Añadir`) lleva el trisquel de la app en vez del «+», que era un
  pendiente desde el principio del rediseño. Solo cambia el icono: `id`, etiqueta, `aria-haspopup`
  y comportamiento son los mismos (`gestures.js`, `TABS`). El trisquel ya existía en `util.js`
  (lo usa la bienvenida de Hoy).
- El trazo de 2,6 px y los 21 px del «+» empastan las tres vueltas del trisquel; con 24 px y 1,9 de
  trazo quedan separadas (`ios.css`, `#tabbar .tab.add .svg-ico`). Lo comprobé dibujando el
  contorno a 4× con un script propio, no con el navegador: es una aproximación. Confirma en el
  iPhone que se ve nítido sobre el círculo azul, en claro y en oscuro.
- Tests: `tests/v96.test.mjs` (3: el icono se pinta con tres trazos, y 2 `[texto]` sobre la barra y el
  tamaño). Versión a aine-v96 en los tests que la comprueban.
- Lo de las filas de «Pagos del mes» de Finanzas sigue sin tocarse, y ahora con motivo concreto: el
  E2E «v75 Finanzas: filas de pago con acciones alineadas y sin recorte (320/390)» da por hecho que
  todas las filas tienen `.pay-btn` y `.more-btn` alineados, y lanzaría una excepción si una fila
  tranquila no tuviera `.pay-btn`. Cambiarlo exige tocar ese test sin poder ejecutarlo aquí.

## aine-v95 (2026-12-15) — Finanzas más calmada y hoja del día en «Puntos»

- Corrección de un efecto de v94: al pasar `--danger` al rojo de sistema, cada gasto de la lista de
  movimientos (`.neg`) y el «Sale» del resumen de Finanzas pasaron a rojo vivo, y una lista de
  decenas de filas rojas grita. Ahora los gastos van en texto normal (el signo − ya lo dice) y los
  ingresos siguen en verde. El rojo queda para lo vencido, los sobres superados y los avisos. Es
  solo CSS (`ios.css`): la vista sigue marcando `.neg` y `.pos`, así que volver atrás son dos líneas.
- Radios: `.fin-summary`, `.cal-card` y los desplegables `details.fold` llevaban los 30 y 24 px de la
  paleta antigua mientras el resto de tarjetas va a 20; ahora usan `--radius`. El bloque de tipo de
  día de la hoja de un día (`.day-block`) pasa a `--radius-sm`, como botones y campos.
- Hoja del día en «Puntos»: pastilla neutra (`--surface2`) con el título en `--text`, el detalle
  en `--dim` y la barrita del tipo de día a la izquierda (`--p-*-d`, ≥3:1 sobre `--surface2`).
  En «Relleno» conserva el bloque de color de siempre.
- No toco las filas de «Pagos del mes» de Finanzas (estado, importe, «Apuntar», «Apuntar con otro
  importe» y «⋯»): tienen la misma carga que tenía «Lo que viene» y conviene decidirlo con capturas
  a 320–430 px, no a ciegas. `tests/v11-fase6.test.mjs` fija el botón «Apuntar con otro importe».
- Tests: `tests/v95.test.mjs` (7: contraste de la pastilla y de las barritas en los dos temas, texto
  y verde de ingresos, y 3 `[texto]` sobre fuentes). Versión a aine-v95 en los tests que la
  comprueban.
- Sin verificar, como en v94: sin navegador aquí, nada visto pintado ni E2E ejecutado.

## aine-v94 (2026-12-15) — Colores de estado, calendario con puntos y Hoy más tranquilo

- Estados con los colores de sistema (`ios.css`). Los iconos ya usaban el rojo y el verde vivos de
  iOS, pero los importes, `.pos/.neg` y las píldoras usaban los pasteles de la paleta plata
  (`--ok:#a8c8ae`, `--danger:#e2a08f`): en la misma fila de «Lo que viene» convivían un icono rojo
  intenso y un importe salmón. Ahora `--ok`, `--danger` y `--amber` (y sus fondos en tinte) salen de
  `--sys-green/red/orange` en oscuro. En oscuro el texto rojo es `#ff776f` y no `--sys-red`: con el
  rojo de sistema bajaba de 4,5:1 sobre `--surface2`. En claro los colores de sistema no llegan a AA
  como texto (el verde da 2,2:1 sobre blanco), así que lleva versiones más oscuras del mismo tono
  (`#1e7133`, `#b52a22`, `#8f5400`). `--overdue-dot` y `.overdue-label` siguen el mismo rojo.
- Gráficos con el acento en vez de los grises plateados `--chart*`: la línea de «Evolución del mes»,
  el progreso del mes y la barra seleccionada del gráfico anual (`--accent`), y el resto de barras
  en `--sys-gray`. Las barras de entradas y salidas de Finanzas ya salían de `--ok/--danger` y
  heredan el cambio.
- Materiales: un solo desenfoque (`--material-blur`) y una sola sombra (`--bar-shadow`) para la barra
  compacta y la de pestañas. Antes eran 24 y 22 px, y en claro la barra de pestañas llevaba la
  sombra negra del oscuro, porque la regla de `ios.css` pisaba a la del claro de `styles.css`.
- Calendario «Puntos» (por defecto). Casilla sin fondo con el número, el dato corto de siempre y una
  barrita del color del tipo de día (`--p-*-d`, ≥3:1 sobre `--surface` y `--surface2`). Hoy es el
  número en círculo azul, sin aro; el previsto, borde discontinuo sin rayas; la leyenda lleva
  barritas. Ajustes → Apariencia → Calendario: «Puntos» o «Relleno» (las casillas de color de
  antes). Es una preferencia de este aparato (`aine-prefs-v1`, `calStyle`), no un dato: no entra en
  `settings`, ni en el esquema, ni en la sincronización. `theme-boot.js` pone `data-cal` en
  `<html>` antes del primer pintado. El festivo en claro lleva `--p-fest-d:#917a38`: con el valor
  de `styles.css` quedaba en 3,00:1 sobre `--surface2` (tira semanal de Hoy).
- Hoy. Las tres cifras clave (Saldo total, Cierre previsto, Próximos 7 días) son una sola tarjeta
  agrupada con separadores finos; mismo DOM y mismos botones, solo cambia el pintado (a 320 px, la
  primera arriba y las otras dos debajo). «Evolución del mes» lleva «›» porque es un botón.
  En «Lo que viene» solo lo vencido y lo de hoy lleva «Apuntar»; lo que aún no vence es una fila
  tranquila (`.home-coming-row.calm`) con importe y «›», que abre el mismo menú del pago (para
  los fijos ofrece «Apuntar con otro importe» y «Omitir este mes»). El deslizar no cambia.
- Sin tocar: modelo, sync, esquema, textos de Ajustes salvo la fila nueva, `styles.css` (conserva
  los valores antiguos: quitar el `<link>` de `ios.css` sigue devolviendo el diseño anterior).
- Tests: `tests/v94.test.mjs` (14: contraste AA efectivo de estados y de sus tintes en los dos temas,
  3:1 de barritas y barras, Ajustes con la preferencia, filas de Hoy renderizadas con fechas
  relativas al reloj, y 6 `[texto]` sobre fuentes). Se actualizó el valor esperado de las
  preferencias en `modules.test.mjs` (ahora lleva `calStyle`) y la versión en los tests que la
  comprueban. 358 en verde (291 de comportamiento); `tsc --noEmit --checkJs` sin errores.
- Sin verificar: no hay navegador aquí, así que no he visto nada pintado y el E2E (Chromium y
  WebKit) no se ha ejecutado. Lo que más conviene mirar en el iPhone: la barrita inferior de la
  casilla del calendario junto al dato corto (la casilla mide 56 px y el contenido llega a unos
  48 px; con Dynamic Type alto podrían tocarse), la tarjeta de tres cifras a 320 px, y el
  aspecto de las barras grises del gráfico anual en claro. `tests/e2e/capturas.mjs` genera las
  capturas de 320 a 430 px en claro y oscuro.

## aine-v93 (2026-12-14) — Importar el CSV del banco

- Ajustes → Datos → «Importar CSV del banco». Se elige el archivo y se abre una
  hoja de revisión: nada se apunta hasta pulsar «Importar N movimientos», y un
  solo «Deshacer» lo quita todo (entra por `dispatch`, como cualquier alta).
- Lectura (`import-csv.js`, módulo puro nuevo): UTF-8 y, si no es válido,
  Windows-1252 (ñ, acentos y €); separador `;`, `,`, tabulador o `|` por
  consistencia entre líneas; comillas y saltos de línea dentro de celdas;
  tope de 5 MB y 20.000 filas. Importes a céntimos enteros sin float
  (`1.234,56`, `1,234.56`, `(12,50)`, `12,50-`, `−7`…). Fechas `13/12/2026`,
  `13-12-26`, `2026-12-13`, `20261213`, con hora y «13 dic 2026», con
  validación real del calendario y detección día/mes.
- Columnas: se adivinan por la cabecera (fecha de operación antes que «F. Valor»,
  concepto, importe, cargo/abono, divisa), saltando las líneas previas del
  banco; sin cabecera, por el contenido. Todo se puede corregir en la hoja.
  Un CSV con importes solo positivos se propone como extracto de tarjeta
  (positivos = gastos). El CSV que exporta Áine se vuelve a leer igual.
- Sin repetir lo ya apuntado: «Ya lo tienes» (misma cuenta, día, tipo e
  importe) y «Parecido» (mismo importe hasta 3 días de diferencia) salen sin
  marcar; cada movimiento tuyo casa con una sola fila, así que dos cafés
  iguales el mismo día siguen siendo dos si solo apuntaste uno.
- Categoría sugerida con lo ya apuntado (palabras del concepto → categoría que
  tuvieron); si no sabe, «Otros» / «Otros ingresos». Elegir categoría en una
  fila se propaga a las del mismo comercio que aún no has tocado.
- Saldo: lo anterior o igual a la fecha del saldo fijado ya estaba en ese saldo
  y, con «Mantener el saldo de la cuenta» (marcado por defecto), no se suma
  otra vez (se descuenta del corte `openingBaselineCents`, la misma mecánica
  de `adjustAccount`). La hoja enseña «Saldo: A → B» para compararlo con el
  del banco. Lo posterior al corte sí lo mueve, como cualquier apunte.
- Sin cambio de esquema: las filas entran como movimientos normales
  (`origin: 'manual'`, `link: null`). Solo EUR; otras divisas, filas sin fecha
  o sin importe se omiten y se cuentan en la hoja.
- Tests: `tests/import-csv.test.mjs` (15: importes, fechas, CSV, bytes,
  columnas, filas, duplicados, categorías, aplicar, saldo, límite, ida y vuelta
  con `movementsCSV`, cableado) y un escenario E2E (archivo real → revisión →
  importar → saldo → deshacer). `tsc --noEmit --checkJs` sin errores.
- Sin verificar: WebKit (el E2E nuevo no se ha podido ejecutar aquí con
  WebKit; usa solo APIs estándar de Playwright), el formato exacto del CSV de
  cada banco (la lectura es genérica y la hoja deja corregir las columnas) y
  los `.xls`/`.xlsx` (no se leen: hay que exportar CSV).

## aine-v91 / v92 — reconstruido del diff (sin entrada original)

- No había entrada de changelog para estas dos versiones; esto sale de comparar
  el repositorio con v90. Ajustes que dejó la primera pasada del E2E con WebKit:
  animaciones solo con `transform` (sin `opacity` residual que diluía el
  contraste AA medido), `.btn.secondary` sobre `--surface2`, chevrones y
  detalle del botón «Añadir» sin `opacity`, gráfico anual de 12 columnas con
  `minmax(0,1fr)` y etiquetas que caben desde 320 px, celdas del calendario con
  menos hueco y etiqueta «Fes.» en vez de «Fest.».
- El job de WebKit del CI deja de ser no bloqueante.

## aine-v90 (2026-12-13) — Pulido: sin barra lateral, textos y cifras más limpios

- Sin barra de desplazamiento visible: `*{scrollbar-width:none}` y
  `*::-webkit-scrollbar{display:none}` en `ios.css`, para la página, las hojas
  y las listas. El desplazamiento no cambia; solo se oculta el indicador.
- Saltos de línea: `text-wrap:balance` en títulos (`h1`, `h2`, cabecera de
  hojas, aviso de «Puedes gastar») y `text-wrap:pretty` en textos de apoyo y
  detalles de fila, para evitar palabras sueltas en la última línea. Solo mueve
  dónde se parte la línea, no el ancho; donde el navegador no lo entiende
  (iOS < 17.5 el equilibrado, < 26 el `pretty`) se ignora.
- Cifras tabulares (`font-variant-numeric:tabular-nums`) en lo que lleva
  importes y fechas dentro de una frase: «≈ X al día», avisos de sobre,
  historial, evolución, detalles de fila, toasts y pendientes. Las cifras
  grandes ya las tenían.
- Sin tocar: anchos, desbordes, tamaños de letra, formato de importes
  (`fmtEUR`, `fmtEURCell`), modelo, sync, SW (solo sube la versión).
- Pendiente de decisión, no cambiado: los negativos de `fmtEUR` y `fmtEURCell`
  salen con guion («-50,00 €») mientras que los gastos de filas y flujos llevan
  «−» (U+2212). Unificarlos ensancha la celda del calendario, que está ajustada
  a 320 px; se decide con capturas.
- E2E con WebKit: `AINE_E2E_BROWSER=webkit` en `tests/e2e/run.mjs`; los
  escenarios de arrastre táctil por CDP (solo Chromium) se saltan con aviso.
  `ci.yml` corre Chromium y WebKit; WebKit no bloquea (`continue-on-error`)
  hasta ver una ejecución en verde.
- Tests: `tests/v90.test.mjs` (4, todos `[texto]`: leen la fuente, no miden el
  pintado). Se actualizó la versión esperada en los tests que la comprueban.
  329 en verde; `tsc --noEmit --checkJs` sin errores (6.0.3 local; el CI fija
  5.6.3).
- Sin verificar (no hay WebKit ni navegador aquí): que el indicador de scroll de
  la página desaparezca en Safari de iPhone con la app instalada, y el aspecto
  real del `text-wrap` y de las cifras. Si el indicador de la página siguiera
  saliendo, la salida es hacer scroll en un contenedor propio en vez de en el
  documento.

## aine-v89 (2026-12-13) — Ajustes con sesión sin duplicados y Dynamic Type hasta AX2

- Con sesión, Ajustes tenía el estado de sincronización dos veces: una
  píldora («Sincronizado · 14:39») y el texto bajo ella («Sincronizado · 13
  dic, 14:39»). Se queda el texto, que cubre todos los estados («se
  reintentará solo», última sincronización correcta); la píldora, cuyo botón
  llevaba a la pestaña en la que ya estabas, desaparece con su función
  `syncPill`, sus reglas CSS y sus referencias en `app.js`, `view-hoy.js` y
  `types.js`. La fila queda de dos líneas, como «Sesión iniciada».
- «Borrar mis datos de la nube» y «Borrar mi cuenta» (Opciones avanzadas)
  pasan de botones rellenos a filas rojas, como «Cerrar sesión»; mismos
  `data-action`, y siguen abriendo su hoja de confirmación. La ayuda dice
  «Borrar mi cuenta» en vez de «el segundo botón».
- Campo de fecha de Festivos locales: `.holiday-form input{width:100%}` le
  ganaba en especificidad a `.set-input` y, con `flex:none`, el campo ocupaba
  toda la fila, se salía 12 px por la derecha y aplastaba la etiqueta «Fecha»
  a unos 28 px. `.set-input[type="date"]` lleva ahora `width:auto`: 149 px,
  0 px de desborde a 320/375/390.
- Dynamic Type (la regla `@supports (font:-apple-system-body)` y los `--fs-*`
  con suelo en px ya existían desde v13; esto es lo que faltaba al subir el
  tamaño). Probado en Chromium fijando la raíz a 17/21/23/28/33/40 px.
  Antes: a 28 px el último tab de la barra se salía 9 px y a 33 px 77 px, el
  título «Calendario» se salía, «Puedes gastar» se recortaba y la cifra de
  «Balance del mes» salía de la tarjeta. Ahora:
  - etiquetas de la barra de pestañas fijas a 13 px (`ios.css`; las de iOS
    tampoco escalan, y la barra tiene alto fijo);
  - `--fs-34/30/29/32/40` y `--fs-display` con tope por ancho de pantalla
    (`min(…rem, …vw)`), y el suelo en rem de «Puedes gastar» topado a 11vw;
  - `.fin-flow` y `.queda-row` con `flex-wrap`: si la cifra no cabe junto a la
    etiqueta baja a su línea, alineada a la derecha.
  A raíz 17 px y desde 320 px de ancho los topes no actúan: Hoy, Calendario y
  Finanzas son idénticos píxel a píxel a v88 (320/390, claro/oscuro; también
  con la raíz a 17 px). Única diferencia visible: a 320 px «Balance del mes»
  baja la cifra a su línea (+5 px) en lugar de partir la etiqueta en «Balance
  del / mes». Queda a 40 px (AX3): «2 vencidos · …» (Hoy, 6 px) y «Vacaciones
  por rango» (Calendario).
- Sin tocar: céntimos enteros, sync por marcas, SW atómico, dispatch/undo,
  `buildState`.
- Tests: `tests/v89.test.mjs` (7): estado de sync una sola vez y sin píldora
  en ninguna fuente, filas rojas en avanzadas, `width:auto` del campo de fecha,
  topes que no actúan a 17 px desde 320 px (aritmética), `--fs-display` y
  «Puedes gastar» iguales a v88 a 17 px y topados a 33 px, etiqueta de barra de
  13 px, `flex-wrap` en Finanzas. Mutación comprobada: quitar `width:auto`,
  bajar un tope, volver a botón o quitar el `flex-wrap` rompe su test. Se
  actualizaron `ui`, `modules` (la llamada a `syncPill`), `v74` 3.1 (clase de
  las filas rojas) y el stub de `v88-ajustes`. 325 en verde.
- Sin verificar (no hay WebKit aquí): la píldora nativa del selector de fecha
  de Safari con `appearance:auto`, los interruptores en la fila, las fases 3–7
  de la capa iOS y Dynamic Type real (Chromium no soporta
  `-apple-system-body`; se simuló con la raíz).
- Medido, sin cambiar: `strict` de tsc solo en `model.js` da 798 errores (396
  en `model.js`, 402 en `migrations.js` por importación; 390 son TS7006,
  parámetros sin tipo, y 363 TS2339, propiedades sobre objetos sin tipar).

## aine-v88 (2026-12-13) — Ajustes como Ajustes de iOS

- Ajustes pasa a lista agrupada, en una sola página (sin subpantallas): el
  título de cada sección va fuera de la tarjeta en mayúsculas pequeñas, las
  filas llevan icono en cuadrado de color (cuenta, sincronización, cifrado,
  exportar, importar, bote, vibración, gestos, versión), los campos llevan la
  etiqueta a la izquierda y el valor a la derecha con su unidad, y los textos
  explicativos pasan a ser el pie de cada sección o la ayuda bajo su campo.
- Acciones de texto en azul («Sincronizar ahora», «Entrar»…) y en rojo las
  destructivas («Cerrar sesión», «Borrar registro»); exportar e importar son
  filas con «›». «Copias automáticas», «Festivos locales», «Registro de
  errores» y «Últimas acciones» son grupos propios en vez de subtítulos.
- Sin cambios de comportamiento: mismos `id` y `data-action` (renderizada la
  vista antigua y la nueva en 7 escenarios, los conjuntos coinciden), mismos
  textos de privacidad y cifrado. Cambios de texto, para que quepan a 320 px:
  el marcador del contrato semanal pasa de «Sin contrato semanal» a «Ninguno»
  y su etiqueta de «Contrato semanal (opcional)» a «Contrato semanal» (la ayuda
  ya dice que vacío = solo jornada diaria).
- Cuatro iconos nuevos (`user`, `cloud`, `lock`, `pulse`) y `.tile-ico.gray`.
- Tests: `tests/v88-ajustes.test.mjs` (11): acciones e ids presentes y con
  manejador en `actions.js`, sin `undefined`/`NaN`/`style` en línea, texto de
  usuario escapado (también en estados vacíos), `label for` válidos,
  interruptores con `role`/`aria-checked`, campos a 16 px y 44 px, sin hex
  crudos. El contraste de `--danger` entra en `tests/v87-ios.test.mjs`.
- e2e: la comprobación de ayudas sueltas mira ahora `.set-hint` frente a
  `.set-foot`. Sin ejecutar aquí.
- Verificado en Chromium (390 px oscuro y claro, 320 px oscuro; sin errores de
  página ni desborde horizontal), no en Safari de iPhone. Capturas hechas
  durante el desarrollo detectaron y corrigieron: separadores ausentes entre
  filas `button`/`p` (`border:0` pisaba el separador), estados vacíos pegados
  arriba, bloque de privacidad sin margen superior y el marcador «Ningu…»
  cortado a 320 px. Pendiente de mirar en el iPhone: selector de fecha
  alineado a la derecha, «Opciones avanzadas» con sesión iniciada y el pulso
  de los interruptores dentro de la fila.

## aine-v87 (2026-12-13) — Orden de `ios.css`

- Colores de sistema como tokens (`--sys-red`, `--sys-orange`, `--sys-green`,
  `--sys-blue`, `--sys-purple`, `--sys-gray`): se definen una vez en oscuro y
  una en claro. Desaparecen ~20 reglas duplicadas `html[data-theme="light"]`
  de iconos (Lo que viene, movimientos, acciones rápidas, menú Añadir) y el
  interruptor usa `--sys-green`. Mismos colores que en v86.
- «Este mes» (341–400 px): el importe recupera el `clamp()` de la regla base
  (suelo `--fs-body`, techo `--fs-xl`); v86 lo había dejado en `4.1vw` a secas.
- Los dos `@media (max-width:340px)` seguidos son uno solo, en el mismo orden.
- `ios.css` sigue siendo un archivo aparte (se quita con una línea de
  `index.html` si algo falla); no se fusiona con `styles.css`.
- Tests nuevos (`tests/v87-ios.test.mjs`, 9): el contraste AA se mide con los
  valores efectivos tras `ios.css` (los tests de v74 leían solo `styles.css`,
  que `ios.css` pisa en `--silver`, `--accent`, `--bg` claro y `--dim` claro),
  los `--sys-*` están definidos y usados, no quedan hex de sistema en crudo,
  `--switch-on` se redefine en el bloque claro y los `theme-color` de
  `theme-boot.js`, `app.js`, `index.html` y manifest coinciden con el `--bg`
  efectivo. Todos los pares de texto cumplen AA; el tinte sobre `--surface2`
  en claro (4,33) no se usa y queda fuera de la medición.
- README: documentado `ios.css`. CI: capturas como artefacto (no bloquean).
- Solo CSS en la app. Sin verificar en navegador: revisar a 320/375/390, claro
  y oscuro, y en Safari de iPhone.

## aine-v86 (2026-12-13) — Pulido

- Alta de cuenta: casilla de cifrado antes del botón y texto ajustado.
- Finanzas: las cuentas, bajo el resumen del mes.
- «Evolución del mes» con importes; gráfica con colores y estado vacío.
- Fuera «ancla» y «caracteres» de la interfaz.
- «Añadir» vuelve al «+».
- 375 px: «Cierre previsto» ya no toca el borde.

## aine-v85 (2026-12-13) — Cinco fallos

- «€/día» se reparte hasta la fecha mostrada (antes salía inflado).
- «Próximos 7 días» dice «no incluye vencidos».
- Vacaciones sin cupo: ya no sale «1/0».
- Ficha de Efectivo: el selector «Tipo» ocupa todo el ancho.
- Tests con reloj fijo: dos más caducaban en enero.

## aine-v84 (2026-12-12) — Revisión visual de la capa iOS

- Calendario en claro: «previsto» ya no sale oscuro con anillo azul.
- Barra: «Calendario» ya no se recorta al estar activo.
- 320 px: fichas y «Este mes» sin apreturas, nombres sin cortar y los 12 meses del bote visibles.
- Tests 2.1 y 4.3: fallaban según la hora; ahora usan reloj fijo.
- Revisado en Chromium a 320/375/390, claro y oscuro. Falta Safari en iPhone.

## aine-v83 (2026-12-12) — Capa iOS nativa, fase 8 (contraste y Ajustes)

- Contraste AA medido a mano, par por par, en ambos temas (los tests no leen
  `ios.css`). Corregidos tres fallos: texto secundario oscuro sobre gris medio
  (3,96 → 4,75), azul de acento oscuro sobre botón tintado (3,86 → 4,56) y azul
  de acento claro sobre fondo agrupado (4,33 → 4,66).
- Acento: #66b0ff oscuro y #005ec2 claro; relleno claro #005ec2.
- Ajustes: las filas con interruptor se separan con una línea fina.
- Sin verificar en navegador.

## aine-v82 (2026-12-12) — Capa iOS nativa, fase 7 (hojas de formulario)

- Campos con esquinas de 14 px; segmentados sin borde y con selector gris
  (oscuro) o blanco con sombra fina (claro); teclado de importe con radio 14;
  botón de cerrar en gris suave.
- Solo CSS en `ios.css`. Sin verificar en navegador.

## aine-v81 (2026-12-12) — Capa iOS nativa, fase 6 (listas agrupadas)

- Separadores finos a media fila: empiezan tras el icono (56 px; 48 px en «Lo
  que viene») o a 12 px si la fila no lleva icono. Afecta a movimientos,
  festivos, turnos, categorías y «Lo que viene».
- Cuentas de Finanzas: un solo grupo con separadores en vez de píldoras grises.
- Solo CSS en `ios.css` (usa `:has`, iOS 15.4+). Sin verificar en navegador.

## aine-v80 (2026-12-12) — Capa iOS nativa, fase 5 (hoja Añadir)

- Hoja Añadir: iconos en cuadrado de color (naranja bote, morado turno, rojo
  gasto, verde ingreso, azul transferencia, gris ajuste de bolsa) y «Cerrar el
  día» en azul de sistema con texto blanco.
- Todas las hojas: sin línea ni sombra superior; grabber más visible.
- Solo CSS en `ios.css`. Sin verificar en navegador.

## aine-v79 (2026-12-12) — Capa iOS nativa, fase 4 (Ajustes e icono de la barra)

- Barra inferior: el «+» se sustituye por el icono de la app (trisquel,
  `icon-192.png`) con esquinas de icono iOS. Etiqueta «Añadir» y acción iguales.
- Ajustes: interruptores en verde de sistema y botones tintados en vez de
  rellenos de azul; el azul macizo queda para la acción principal de cada hoja.
- Sin verificar en navegador: revisar el icono a 375/390, en claro y oscuro.

## aine-v78 (2026-12-12) — Capa iOS nativa, fase 3 (Calendario)

- Navegación de mes sin círculos: flechas con el acento y título en color de texto.
- Filas de «Bote del mes» (naranja) y «Ajustes de bolsa» (azul) con icono en
  cuadrado redondeado. Los puntos de color de turnos y festivos se conservan:
  son la leyenda del calendario.
- El «›» de las filas pasa a ser más fino y claro, en todas las pestañas.
- Sin verificar en navegador: revisar capturas en 375/390, claro y oscuro.

## aine-v77 (2026-12-12) — Capa iOS nativa, fase 2 (Finanzas)

- Movimientos: icono en cuadrado redondeado de color de sistema (verde
  ingreso, rojo gasto, naranja bote), igual que «Lo que viene» en Hoy.
- Acciones rápidas (Gasto, Ingreso, Mover): radio 16 e icono con su color.
- Solo CSS en `ios.css`; sin tocar marcado, modelo ni datos.
- Sin verificar en navegador: revisar capturas en 375/390, claro y oscuro.

## aine-v76 (2026-12-12) — Capa iOS nativa, fase 1 (base + Hoy)

- Nueva `ios.css` (sin `@layer`, carga tras `styles.css`): acento systemBlue
  (texto/icono `--accent`, relleno `--ios-fill` con texto blanco), fondo agrupado
  `#f2f2f7` en claro, tarjetas planas sin borde ni sombra, barra compacta y de
  pestañas translúcidas, botones de 50 px con radio 14, acción de fila tintada.
- Hoy · Lo que viene: icono en cuadrado redondeado de color (rojo vencido,
  naranja bote, morado previsto, verde ingreso, azul pago) en cada fila.
- Sin tocar modelo, sincronización, cifrado ni almacenamiento.
- Sin verificar en navegador (el entorno no tenía): revisar capturas en 375/390.
- Tests: 296/298; los 2 que fallan (2.1 y 4.3, orden de Hoy) ya fallaban en v75.

## aine-v75 (2026-12-12) — Áine v15 · Apple Balanced, fase 4 (pulido de interfaz)

Revisión visual de las cuatro pestañas completas (no solo lo visible sin
desplazar), en claro y oscuro, a 320/375/390/430 px. Solo CSS y una clase;
sin tocar modelo, sincronización, cifrado ni almacenamiento.

### Defectos corregidos
- **Finanzas · Pagos del mes**: cada fila colocaba sus acciones de forma
  distinta y el «⋯» quedaba huérfano en otra línea. Ahora, a ≤430 px, dos
  niveles iguales en todas las filas: nombre + importe / detalle + estado /
  acciones (botón alineado con el título, «Apuntar con otro importe»
  flexible, «⋯» a la derecha).
- **Hoy · Lo que viene**: filas de 3-4 líneas y sin jerarquía (la fila no es
  `.row`, no heredaba el estilo). Ahora dos niveles: nombre en semibold,
  importe a la derecha, detalle atenuado y acciones debajo.
- **Ajustes · Calendario laboral**: las ayudas de «Contrato semanal» y «Hora
  de cambio de día» salían en blanco, grandes y pegadas a la etiqueta
  siguiente (`.help` solo estaba estilado dentro de `.field`). Ahora tono
  secundario y tamaño pequeño, junto a su campo.
- **Calendario · El bote por meses**: las 12 columnas (mín. 24 px por
  objetivo táctil) no cabían en 316 px útiles: «Dic» salía cortado y había un
  scroll horizontal oculto. Tarjeta con `card-bars` (relleno 12 px) y hueco de
  2 px: caben a 375/390/430 sin scroll y sin bajar de 24 px por barra. Por
  debajo de ~372 px puede seguir desplazándose (conservado a propósito).
- **Barra inferior a 320 px**: «Calendario» salía truncado. Ahora, a ≤340 px,
  menos margen/relleno y etiqueta algo más compacta: las cinco completas.
- **Hoja Añadir · Cerrar el día**: título y descripción iban en la misma
  línea («Cerrar el díaTurno, bote y gasto…»). `.add-hero .menu-detail` pasa a
  bloque, en ambos temas.

### Pruebas
- E2E: 5 escenarios nuevos «v75 …» (filas de pago alineadas y sin recorte a
  320/390; jerarquía y altura de «Lo que viene»; gráfico anual sin recorte a
  375/390/430 con objetivo ≥24 px; etiquetas de la barra de 320 a 430; hoja
  Añadir y ayudas de Ajustes). Verificado que los 5 **fallan sin los
  arreglos** y pasan con ellos. Total E2E: 22.
- `tests/v75.test.mjs` (3, todas [texto]): guardas de las reglas y de la clase.
- Versión pineada a aine-v75 en 7 archivos de test; hash de caché registrado.

### Capturas frente a v74 (46)
- 22 idénticas. Cambian solo las zonas tocadas: filas de Hoy, hoja Añadir,
  barra inferior a 320 px y Calendario.
- Calendario (375/390 y la hoja de día, que lo lleva detrás): maquetación
  idéntica (135 elementos con las mismas coordenadas, altura de página igual)
  y diferencias solo de antialiasing en bordes de glifos (≈0,6 % de píxeles,
  determinista). Coherente con que ya no existe el scroll horizontal oculto
  del gráfico (todas las variantes que lo eliminan cambian el rasterizado y la
  que lo conserva es idéntica a v74). No aislé el compositor para demostrarlo.

### Revisado y no cambiado (con motivo)
- Mini-gráfica de Hoy: parte de cero a propósito, para no exagerar la caída.
- Hoja de día, Movimientos, Categorías, Dinero, Apariencia y Diagnóstico:
  sin defectos que justificaran tocarlos.
- Celdas «previsto» oscuras en claro y orden de Ajustes: como en v74.

### No verificado desde aquí
- iPhone real (VoiceOver, Dynamic Type, gestos, horizontal, iPad, PWA) y
  Supabase real. `tsc` con TypeScript 6.0.3 (el CI fija 5.6.3).

## aine-v74 (2026-12-12) — Áine v15 · Apple Balanced, fases 1-3

Auditoría del plan «Apple Balanced» contra el código real de v14
(`aine-v73`) y ejecución solo de lo que el código demostraba necesario.
Conclusión de la auditoría: Hoy, Calendario y Finanzas ya cumplían casi
todo lo que el plan pedía (claro/oscuro, pila SF, categorías pastel del
calendario, tokens, áreas seguras, reduced-motion, Dynamic Type). Lo que
faltaba era orden en el sistema de variables, contraste medido sobre lo
pintado y un Ajustes menos pesado. Línea base v73: 282/282, E2E 14/14,
46 capturas. Final: **295/295** (242 de comportamiento + 53 `[texto]`,
conteo generado), E2E **17/17** en Chromium, `tsc --checkJs` sin errores.

### Fase 1 · Tokens — sin cambio visual
- 97 variables con nombre hash (`--c-6a4882`, `--fsx-265b84`,
  `--radius-4678bd`) pasan a nombres de uso (`--overdue-dot`,
  `--tabbar-shadow`, `--fs-bote-big`) o de escala (`--radius-16`,
  `--fs-34`). Dos blancos idénticos se fusionan en `--white`.
- 36 variables sin ninguna referencia (CSS, JS, tests) borradas.
- Verificado: las 46 capturas (4 pestañas × claro/oscuro × 320/375/390/430,
  hojas y zoom 200 %) idénticas por md5 a las de v73 tras esta fase.
- Pruebas: 7 fallaban porque afirmaban el *formato del nombre viejo*
  (`--c-[0-9a-f]+`). Solo se cambió ese patrón (3 archivos); los valores y
  la estructura que comprueban no se tocaron.

### Fase 2 · Contraste AA medido
- Medidor sobre la UI pintada (`tests/e2e/contrast.mjs`): 4 pestañas y hoja
  Añadir en claro y oscuro. Oscuro: 0 fallos. Claro: 2 reales
  (`.menu-context.secondary` 3,95:1 y chevrón del mes 4,07:1, ambos por
  `opacity`) → opacidad quitada. Otros 3 son falsos positivos de las celdas
  «previsto» (fondo de degradado que el medidor no resuelve).
- Todos los pares de tokens de texto y estado superan 4,5:1 en ambos temas
  (mínimo 4,74:1: aviso sobre su fondo en claro). Fijado en test.

### Fase 3 · Ajustes y Hoy
- Ajustes con cuenta: el estado del cifrado de extremo a extremo queda
  visible en negrita (no plegado) y «Borrar mis datos de la nube» /
  «Borrar mi cuenta» pasan a «Opciones avanzadas» plegable con estilo de
  peligro. Mismos `data-action`, mismos flujos y confirmaciones. Sin cuenta
  no cambia nada. El orden de secciones no se toca (lo fijan dos pruebas).
- Hoy · «Lo que viene»: «Venció hace 7 días · Vencido» → «Venció hace 7
  días» y «Hoy · Vence hoy» → «Vence hoy». El estado sigue dicho con
  palabras. Las filas ocupan menos alto.
- Diferencias de capturas frente a v73, acotadas por bounding box: Hoy
  (filas de «Lo que viene»), chevrón del mes (5-6 px de alto en Calendario,
  Finanzas y hoja de día) y etiqueta «También puedes» (hoja Añadir). Nada más.

### Pruebas nuevas
- `tests/v74.test.mjs` (13): tokens sin hash y sin variables sin definir ni
  sin usar; contraste AA de pares de tokens en ambos temas; Ajustes con y
  sin cuenta. 5 de ellas fallan contra el código v73 (verificado).
- E2E (3): contraste AA de lo pintado, fila vencida sin repetición y
  plegable de Ajustes con cuenta.
- Versión pineada en 7 archivos de test actualizada a aine-v74; hash de
  caché registrado con `check-cache-version.mjs --write`.

### Decisiones tomadas de NO hacer (con motivo)
- **Paleta del plan** (#101113, texto terciario #777B82, claro #73767D):
  da 3,75:1 y 4,16:1, por debajo de AA; v73 está entre 4,74:1 y 19:1. Y
  cambia el negro OLED #000 nativo de iOS por un gris.
- **«Próximos ingresos»**: exige lógica nueva; la previsión es «sin salario
  medio» a propósito. **«Dinero disponible»**: renombraría «Puedes gastar».
  **Notificaciones**: no existen.
- **Reordenar Ajustes** en las 9 categorías del plan: choca con dos pruebas
  de comportamiento y con una decisión previa defendible (cuenta y copias
  primero). Pendiente de decisión de producto.
- **Radios 18-22 px y px fijos**: v73 usa rem con Dynamic Type; fijar px
  lo rompería.

### No verificado desde aquí
- iPhone real: VoiceOver, Dynamic Type, gestos, horizontal, iPad,
  instalación PWA (siguen en el checklist de dispositivo).
- Supabase real: el E2E usa respuestas simuladas.
- `tsc` se ejecutó con TypeScript 6.0.3 (el CI fija 5.6.3).
- En claro, las celdas «previsto» son oscuras y pesan más que los días
  trabajados: decisión documentada de v73, no tocada; queda señalada.

## aine-v73 (2026-12-12) — Cierre de parciales de código

«Haz lo que te falte»: se cierran los dos parciales de código de la
v13. Línea base 281/281; final **282/282** (230 de comportamiento +
52 `[texto]`, conteo generado), E2E 14/14 en Chromium.

- **C3 consolidación CSS — Hecho**: 976 → 841 reglas, selectores
  repetidos (mismo contexto) 120 → 65, apariciones extra 215 → 80,
  `!important` 16 → 13, styles.css 100.249 → ~90,3 KB. Borradas 243
  declaraciones muertas, 61 fusiones seguras y 11 `@keyframes`
  duplicados muertos (ganaba la última definición). Sin cambio
  visual demostrado: mapa canónico (contexto, selector) →
  declaraciones vivas idéntico y 30/30 capturas Playwright idénticas
  por md5 (4 pestañas × oscuro/claro × 320/390/430 + hojas). Los 65
  repetidos restantes están bloqueados por reglas intermedias de
  igual especificidad; fusionarlos arriesgaría la cascada.
- **tsc heredado — Hecho**: 221 errores → 0 con TypeScript 5.6.3;
  `jsconfig.json` incluye todos los `*.js` y CI lo ejecuta con la
  versión fijada. Sin `@ts-nocheck`/`@ts-ignore` ni `any` nuevos;
  `strict` sigue fuera (otra pasada distinta).
- **Bug real cazado por tsc**: `actions.js` pedía por `pickCtx` seis
  nombres ausentes de `appCtx` (sincronizar ahora, borrar nube,
  borrar cuenta, hoja E2E, cerrar sesión habrían lanzado TypeError).
  Test primero en `tests/v11-fase5.test.mjs` y arreglo mínimo.
- Tests `[texto]` de CSS actualizados a los valores efectivos (varios
  afirmaban valores muertos ya sobrescritos: `--dim`, título de mes,
  min-height de acciones rápidas); sin debilitarlos.
- **Sigue pendiente solo de dispositivo/Supabase**: checklist de
  iPhone (Dynamic Type, VoiceOver, gestos, horizontal con isla,
  iPad), pegar los SQL en Supabase y el OK a las decisiones v12.
  Nada de eso se da por verificado desde Node/Chromium.

## aine-v72 (2026-12-12) — Hoy centrada en el dinero + mejoras visuales

Entrega única sin fases. Línea base v71: 276/276. Final: **281/281**
(229 de comportamiento + 52 `[texto]`), E2E Playwright **14/14** en
Chromium y 48 capturas después (4 pestañas y hojas a 320/375/390/430,
oscuro/claro, zoom 200 % y 1024 px) frente a las 46 de v12: solo 4
idénticas pixel a pixel, porque Hoy es nueva y el texto secundario
sube a 13 px en el resto (Bloque B); no se afirma cero cambio visual
fuera de Hoy.

### Inventario de la Hoy vieja y destino de cada pieza (A0)
- Dashboard «Tu día» (bote/bolsa/vacaciones, Cerrar el día, Apuntar
  bote, píldora sync) → franja de trabajo compacta; bolsa y vacaciones
  salen a Calendario con enlace «Horas y vacaciones»; sync normal solo
  en Ajustes y sync crítica como aviso único arriba.
- Avisos de datos dañados/copia arriba → dañados es aviso crítico;
  copia es aviso suave al final con «En 7 días».
- Hero «Puedes gastar» con cierre/cálculo/total → hero + tres datos
  enlazados (Saldo total, Cierre previsto, Próximos 7 días).
- Pendientes (máx. 5) → «Lo que viene» (máx. 4 + «Ver todo (N)»).
- «Tu semana» → franja plegable en la franja de trabajo, cerrada por
  defecto y recuerda estado (`prefs.weekOpen`).
- Siguiente pago y turno → pago en «Lo que viene»/datos; turno en la
  franja de trabajo y la semana plegable.
- Fila «Este mes» → tarjeta Este mes con ingresos/gastos/bote, media
  diaria del bote y los dos sobres más gastados si existen.

### Bloque A · Hoy
- **A0/A1 Hecho**: `home-model.js` puro (sin DOM) compone
  forecast/monthSummary/pendingPayments/paymentsUntil/budgetStatus/
  hoursBankMinutes; `view-hoy.js` solo pinta. Cada elemento una vez,
  testeado recorriendo el modelo.
- **A2 Hecho**: orden avisos críticos (máx. 1, prioridad dañados >
  cifrado bloqueado > nube borrada > error sync > conflicto) →
  cabecera → hero con evolución escalonada ≤48 px y «Cómo se calcula»
  plegado → tres datos → Lo que viene → Este mes → franja de trabajo
  → aviso suave. Elevación contextual a 4bis tras el fin del turno,
  desde las 20:00 sin fin (`HOME_ELEVATION.noEndHour`) o de madrugada
  antes de `dayCutoffHour` con ayer sin cerrar; testeada a
  00:30/06:00/14:00/17:30/21:00/23:59 con corte 0 y 4. Vencidos nunca
  bajo la franja elevada. Próximos 7 días = gastos con fecha de hoy a
  hoy+7, sin vencidos, fijado en test.
- **A3 Hecho**: primer uso/sin saldo fijado sin ceros engañosos,
  puedes gastar 0 y negativo con causas, nada pendiente con siguiente
  pago, offline/bloqueado/nube borrada/dañados solo aviso crítico,
  madrugada con fecha efectiva en cabecera y en todo «hoy».
- **A4 Hecho**: scroll y foco se conservan al repintar la misma
  pestaña; pagar desde Hoy actualiza hero/datos/lista/evolución en el
  mismo pintado con toast/deshacer; atajos `#cerrar-dia`/`#bote` y
  enlaces a secciones de Finanzas intactos; nada nuevo depende de un
  gesto sin alternativa visible (⋯).
- **A5/A6 Hecho**: microcopy es-ES corta, una sola «estimación»,
  un h1, tarjetas con `aria-label`, cifra principal anunciada con
  contexto, alternativa textual de la evolución y `aria-live` al
  elevarse. **Parcial**: criterios medibles verificados en capturas
  Chromium (375/390/430 y 1024), no en iPhone; VoiceOver real en la
  checklist. Bench: homeModel 5,1 ms con 10.000 movimientos y
  11,2 ms con 20.000 (sin empeorar >20 % frente a forecast).

### Bloque B · Texto
- **B1 Parcial**: `html{font:-apple-system-body}` bajo `@supports`
  con fallback 16 px y tokens `--fs-*` recalibrados con suelo en px;
  Chromium no emula Dynamic Type, queda en checklist de iPhone.
- **B2 Hecho**: texto secundario mínimo 13 px efectivos, títulos de
  fila 15-16 px, contraste AA testeado en ambos temas.
- **B3 Hecho en código**: importes y notas seleccionables con clase
  `.selectable`; copiar en iPhone y gestos tras el cambio, checklist.

### Bloque C · Sistema de diseño
- **C1 Hecho**: cero literales de color/tamaño fuera de `:root` y
  bloques de tema, salvo el fallback justificado
  `html{font-size:16px}`. Tokens de radio, sombra, overlay y z-index
  (escala 1/48/49/50/60/61/70/80 documentada en `:root`).
- **C2 Hecho**: `--tabbar-h` y padding inferior = barra + 24 px +
  safe-area (antes 224 px fijos); último elemento despeja la barra.
- **C3 Parcial**: CSS muerto de la Hoy vieja retirado y duplicados
  exactos eliminados, pero la consolidación fina de selectores
  repetidos sigue sin hacerse: con el cambio de tamaños de B2 no se
  puede demostrar cero cambio visual fuera de Hoy (4/46 capturas
  idénticas), así que no se cuenta como hecho.

### Bloque D · Datos visuales
- **D1 Hecho**: gráfico «Ingresos y gastos · 6 meses» en Finanzas,
  SVG/HTML propio con tokens `--chart*`, valor al tocar el mes,
  tabla oculta para VoiceOver y `monthlyTotals` pura testeada
  (meses vacíos a cero).
- **D2 Hecho**: `spendEvolution` pura; último escalón =
  `forecast.puedesGastar`, suma de deltas = `-horizonPendingCents`,
  sin pagos no se pinta. Nada depende solo del color: gastos rayados
  y con etiqueta, sobres con texto de estado.

### Bloque E · Pantallas grandes
- **E1 Hecho en Chromium**: desde 900 px Hoy y Finanzas en dos
  columnas (captura 1024); la elevación pone la franja arriba de la
  columna derecha. iPad real en checklist.
- **E2 Parcial**: safe-areas laterales en barra, toast, hojas y
  cabecera compacta; horizontal con Dynamic Island en checklist.

### Tests actualizados y por qué
- Tests de la Hoy vieja (fase2-v9, v10, v11-fase4, ui, fase4) pasan a
  afirmar el orden y las piezas nuevas; no se debilitan.
- Regex de literales CSS pasan a tokens (auditoria-v54, ui, fase2-v9,
  fase3-v9) y la versión esperada a aine-v72.
- Nuevos: `tests/home-model.test.mjs` (5) y 3 escenarios E2E (pagar
  vencido desde Hoy, primer uso, franja elevada y cerrar el día).
- `tsc`: módulos hoja en verde (jsconfig) y `home-model.js` sin
  errores propios con la strictness del proyecto; seguir sus imports
  destapa errores heredados de model/migrations, sin empeorar.
- Decisiones: umbral sin fin 20:00; turnos previstos pasados se
  conservan al final de «Lo que viene» para no perder pendientes;
  pagar un vencido no mueve el hero (ya estaba descontado).
- **Pendiente de tu iPhone**: checklist ampliada en README.

## aine-v71 (2026-12-12) — v12: Fases 1-6 de una

Línea base: 259/259 tests y 46 capturas (4 pestañas y hojas a
320/375/390/430, oscuro/claro y zoom 200 %). Final: **276/276**
(224 de comportamiento + 52 `[texto]`), E2E Playwright **11/11** en
Chromium y 46 capturas después (19 idénticas pixel a pixel; el resto
difiere por campos nuevos en Ajustes y animaciones acotadas).

### Fase 1 · Sincronización y datos
- **1.1 Parche JSON canónico — Hecho**: aplicado
  `fix-merge-orden-claves.patch` y tests de anidados (budgets,
  paidPeriods, localHolidays, link).
- **1.2 decideSync — Hecho**: decide solo con marcas del servidor
  (`cloudUpdatedAt` vs `lastSyncedAt`) + `dirty`; el reloj del móvil
  ya no decide. Tests de la regla vieja actualizados y explicados
  (sync, fase0, interaction). Ganador por fila con reloj híbrido:
  editar tras ver una marca futura la supera.
- **1.3 Nube borrada — Hecho**: con sync previa, hoja de decisión
  (resubir / cerrar sesión sin tocar / cancelar), nunca en silencio.
- **1.4 Borrado de cuenta — Hecho en código**: RPC
  `aine_delete_account` security definer en `schema.sql`/`SUPABASE.md`
  y hoja de confirmación. **Pendiente tuyo**: pegar el SQL nuevo en
  Supabase; sin él, el botón fallará con error accionable.
- **1.5 Cifrado E2E — Hecho**: ofrecido al crear la cuenta (marcado,
  recomendado), clave derivada una vez por sesión con IV nuevo por
  subida, AAD de versión/iter en sobres nuevos e iter acotado
  (100k-2M). Sobres antiguos sin AAD siguen abriendo.
- **1.6 Tombstones — Hecho**: sin purga por antigüedad; tras >90 días
  sin sincronizar no resucita lo borrado.
- **1.7 Cachés argent-* — Hecho**: `sw.js`/`boot.js` ya no las borran.
- **1.8 Versión por contenido — Hecho**: `tests/check-cache-version.mjs`
  falla si cambia un asset sin subir versión (hash registrado).

### Fase 2 · Estructura y flujos
- **Hecho**: cerrar el día de madrugada con hora de cambio de día
  opcional (`dayCutoffHour`); contrato semanal opcional
  (`weeklyContractMinutes`) con resumen en Calendario; estados
  vacío/sin conexión/cifrado bloqueado/datos dañados con texto y
  acción; plural de la fusión corregido. Una acción primaria por
  pantalla ya venía de v11 y se mantiene.

### Fase 3 · Diseño visual
- **Hecho**: tokens de espacio/radio/movimiento/sombra, CSS en
  `@layer aine` con el orden histórico, reglas exactas duplicadas
  retiradas, animaciones acotadas a ≤250 ms, `prefers-contrast`,
  foco visible, estados pressed/disabled/busy. **Parcial**: la
  consolidación fina de selectores repetidos sigue pendiente.

### Fase 4 · Accesibilidad
- **Hecho en código/tests**: foco atrapado y devuelto al cerrar
  hojas, errores de formulario con `aria-describedby` + `role=alert`,
  alternativa sin gesto (⋯) para acciones de swipe. VoiceOver real
  sigue en la checklist de iPhone.

### Fase 5 · Código
- **Hecho**: `migrations.js` extraído (model.js 2.822 → 1.999 líneas),
  E2E en el repo y en CI con tsc, presupuestos medidos
  (`tests/bench.mjs`: 6.000 movimientos normalizar 105 ms, resumen
  1,5 ms, forecast 5,5 ms; 20.000: 253/2,4/3,6 ms), README al día
  (app.js 682 líneas) y plan IndexedDB documentado sin hacer.
- **Parcial**: `tsc --checkJs` en verde solo en módulos hoja
  (jsconfig); el resto conserva errores heredados. Los 52 tests
  `[texto]` siguen marcados y sin contar como cobertura.

### Fase 6 · Cierre
- **Hecho**: checklist QA de iPhone ampliada en README, capturas
  antes/después fuera del zip y zip plano listo para subir.
- **Pendiente de probar en iPhone**: todo lo de la checklist, en
  especial nube borrada, borrado de cuenta tras pegar el SQL,
  cifrado al crear cuenta, madrugada y gestos.
- **Decisiones que necesitan tu OK** (sin bloquear lo demás):
  cifrado marcado por defecto al crear cuenta; tombstones sin purga
  para siempre; animaciones acotadas a 250 ms; plan IndexedDB.

## aine-v69 (2026-12-12) — v11 Fase 7: pulido y robustez (entrega final v11)

- **7.1 Registro de errores — Hecho**: buffer circular local de 50
  (mensaje, origen, hora y versión), también tras el arranque, visible,
  exportable y borrable en Ajustes → Diagnóstico. Importes, correos y
  tokens se redactan antes de guardar.
- **7.2 Rescate — Hecho en tests**: JSON corrupto, colección no lista,
  almacenamiento lleno y bloqueado no pisan el original y `save()` falla
  en claro. Módulo ausente: la caché atómica no activa la versión nueva.
- **7.3 Accesibilidad — Parcial**: foco atrapado, inert, aria-live,
  objetivos y contraste ya cubiertos por tests; VoiceOver y zoom 200 %
  reales quedan en la checklist de iPhone, sin marcar.
- **7.4 Rendimiento — Parcial medido en Node**: con 6.000 movimientos
  sintéticos, normalizar mediana 81,8 ms, resumen del mes 0,6 ms y
  previsión 1,5 ms en esta VM. Presupuesto Playwright CPU 4× no medido:
  Playwright no está instalado en este entorno; no se afirma en iPhone.
- **7.5 Gestos — Hecho el interruptor, pendiente iPhone**: Ajustes →
  Diagnóstico permite apagar gestos avanzados (cuerpo de hojas y swipe
  de filas); quedan asa, cabecera, ✕ y botón ⋯.
- **7.6 Actualización/offline — Hecho en código/tests**: caché atómica,
  aviso «Nueva versión · Actualizar», boot sin borrar cachés offline y
  versión visible en Ajustes. Prueba real pendiente en iPhone.
- **7.7/7.8 Documentación y barrido — Hecho/Parcial**: README y QA por
  líneas actualizados; suite Node y captura Chromium de la vista previa
  con estilos verificadas. E2E Playwright y `tsc --checkJs` no quedan en
  verde en este entorno (Playwright sin instalar; tsc con errores
  heredados de Fase 5), así que no se cuentan como cobertura.
- **Pendiente de probar en iPhone**: todo lo de la checklist QA del
  README, en especial gestos, actualización a aine-v69, modo avión,
  copias, sync entre aparatos, VoiceOver y zoom.

## aine-v68 (2026-12-12) — v11 Fase 6: festivos y generalización

- **6.1 Tablas oficiales — Hecho**: `HOLIDAYS_OFFICIAL` 2026 (Decreto
  100/2025, DOGV 7-7-2025) y 2027 (Decreto 42/2026, DOGV 25-3-2026),
  contrastadas fecha a fecha con la fuente oficial. Años futuros por
  heurística y marcados estimados en Calendario y Ajustes.
- **6.2 Región — Hecho**: `settings.region` opcional; ausente =
  Comunitat Valenciana. «Solo nacionales» en Ajustes, preparado para
  añadir más regiones; importar/sync conserva solo valores conocidos.
- **6.3 Vacaciones sin precargar — Hecho**: instalación nueva arranca
  sin días precargados y el paso 3 pide ponerlos; datos existentes y
  copias antiguas conservan sus días (incluidos los 49 de Adri).
- **6.4 Otro importe — Hecho**: «Apuntar con otro importe» visible en
  la fila de pagos fijos pendientes y en su menú ⋯.
- **Pendiente de probar en iPhone**: selector de región, puesta en
  marcha nueva y otro importe en la PWA instalada.

## aine-v67 (2026-12-12) — v11 Fase 5: arquitectura y calidad

- **5.1 Dominio fuera de la interfaz — Hecho**: `M.monthEntraDetail`,
  `M.forecastBote`, `M.copyWeek`, `M.vacationRangePlan`/
  `M.markVacationRange` y `M.isBoteMovement` viven en el modelo con
  tests; Finanzas y las acciones solo pintan/despachan el resultado.
- **5.2 Mutaciones por dispatch — Hecho**: tema, vibración, modo de
  vacaciones, horizonte, añadir categoría, ajustes `set-*`, filtros y
  navegación pasan por `dispatch`; sin deshacer también restaura la
  foto previa si guardar falla (fuera el rollback a mano).
- **5.3 Tabla de acciones — Hecho**: `actions.js` se crea una vez
  (antes la tabla se recreaba en cada clic); acción desconocida avisa
  por consola. `app.js` baja de 903 a 670 líneas.
- **5.4 Contexto mínimo y tipos — Parcial**: cada factory recibe solo
  la lista explícita de nombres que desestructura (`pickCtx`, con
  test), JSDoc con `@typedef` en `types.js` y el `@param` roto de las
  vistas corregido. `tsc --noEmit --checkJs` (jsconfig incluido) aún
  marca 214 errores heredados de tipado implícito: queda como paso de
  desarrollo, no como puerta en verde.
- **5.5 Pendientes con clave estable — Hecho**: `kind:fecha:id` en
  vez de índice; el botón ya no depende de reevaluar la lista.
- **5.6 Vencidos por fecha — Hecho**: la firma se calcula una vez por
  pintado sin serializar `recurring`/`scheduled` en cada celda.
- **5.7 Toasts con kind explícito — Hecho**: fuera la regex que
  adivinaba el tipo del texto; cada llamada declara ok/info/error.
- **5.8 Carga del estado — Hecho**: `migrateState` ligero para el
  estado canónico propio e `importLegacy` para alias heredados.
  Medido con 10.000 movimientos: `normalizeState` mediana ~155 ms →
  ~16 ms en esta VM (sin el rodeo JSON.stringify/parse).
- **5.9 Tests — Parcial**: 251 en verde (199 de comportamiento + 52
  `[texto]`, conteo generado); los `[texto]` que tocaban esta fase se
  actualizaron al nuevo diseño, pero no se convirtieron en masa.
  E2E sigue en `tests/e2e/` fuera del zip y hay CI opcional
  (`.github/workflows/ci.yml`, solo Node). E2E no ejecutado en esta
  fase: Playwright no está instalado en este entorno.
- **5.10 Carga inicial — Hecho**: `modulepreload` de los 21 módulos;
  verificado en Chromium headless que se piden en paralelo y la app
  arranca. El tiempo absoluto ahí lo domina el arranque del propio
  Chromium, así que no se afirma una mejora en ms.
- **5.11 Versión única — Hecho**: `VERSION` en `constants.js`, la
  misma que la caché de `sw.js` (literal, comparado por test) y la
  visible en Ajustes.
- **Pendiente de probar en iPhone**: actualización a aine-v67,
  acciones tras la extracción (tema, ajustes, copiar semana,
  vacaciones por rango), pendientes desde Hoy, modo avión y copias.


## aine-v66 (2026-12-12) — v11 Fase 4: navegación e interfaz

- **4.1 Finanzas en una página — Hecho**: fuera el selector
  Resumen/Movimientos/Pagos. Orden único: mes → acciones rápidas →
  Pagos del mes → Categorías con sobres y «Gestionar categorías» →
  Movimientos (filtro plegado y «Mostrar más») → Cuentas. Los enlaces
  de Hoy hacen scroll a la sección (`fin-pagos`, `fin-cuentas`).
- **4.2 Calendario siempre mes — Hecho**: fuera Mes/Semana/Resumen;
  swipe de mes como siempre, resumen analítico bajo la rejilla y
  «Copiar esta semana a la siguiente» en el bloque de bolsa.
  **Decisión**: vista semana eliminada; la hoja del día gana
  Anterior/Siguiente. La preferencia antigua `calView` se ignora.
- **4.3 Hoy — Hecho**: Tu día → Puedes gastar como cifra principal →
  Pendientes (máx. 5) → Tu semana → Siguiente pago y turno → Este
  mes. Total en una línea enlazada a Cuentas; una sola etiqueta
  «estimación». Medido en Chromium con seed a 390×844: 1.612 px =
  1,91 pantallas (antes 2,115); Ajustes 3.056 px = 3,62 (antes 3,97).
- **4.4 Cerrar el día — Hecho**: visibles bote y método; fecha,
  horario, descanso, segundo tramo y gasto en «Más detalles» plegado
  con la plantilla precargada. Día normal: teclear y guardar.
- **4.5 Controles duplicados — Hecho**: en pagos y movimientos solo
  se ve la acción principal; Editar/Borrar/Omitir quedan en swipe
  (oculto a tecnología asistiva) y en el botón «⋯» con menú, sin
  gesto. Test de una acción principal por fila.
- **4.6 Ajustes agrupados — Hecho**: Cuenta y sincronización, Datos
  (copia, CSV y lista única de copias automáticas con fecha y
  Restaurar por fila), Calendario laboral (festivos locales dentro),
  Dinero, Apariencia, Privacidad y Diagnóstico (versión aine-v66,
  conteos e histórico). Categorías se gestionan en Finanzas.
  **Parcial**: el registro de errores de Diagnóstico queda para la
  Fase 7.1, como en el prompt completo.
- **4.7 Tipografía y accesibilidad — Hecho**: escala en variables
  `--fs-*` con rem/clamp y suelo real de 12 px también en la barra
  inferior; sin desborde horizontal a 320/375/390/430 ni con zoom
  200 % en Chromium; contraste AA calculado desde las variables de
  ambos temas en test; foco visible y `prefers-contrast`.
- **4.8 CSS y CSP — Parcial**: fuera todos los `style=""` de
  plantillas (geometría dinámica con `data-w/h/left/i` aplicada por
  CSSOM) y fuera `'unsafe-inline'` de `style-src` (queda
  `style-src 'self'`). CSS de la vista semana eliminada retirado y
  utilidades nuevas; los selectores históricos repetidos (capas de
  pulido) se quedan a propósito: consolidarlos sin comparación
  visual en iPhone arriesga el aspecto. Capturas en
  `aine-capturas-v11-fase4/` (fuera del zip).
- **4.9 Textos — Hecho**: menos explicación en pantalla; el detalle
  vive plegado («Cómo se calcula», «Más detalles», privacidad) y una
  sola etiqueta «estimación».
- Arreglo encontrado por el E2E: guardar un movimiento nuevo fallaba
  («Cannot access 'amount' before initialization», desde la Fase
  2.3: el aviso de saldo fijado se pintaba antes de que el teclado
  devolviera el importe vacío). Corregido y cubierto por el E2E de
  gasto de 12,50 €.
- Tests: 244 en verde (192 de comportamiento + 52 `[texto]`, conteo
  generado); 8 nuevos en `tests/v11-fase4.test.mjs`, escritos antes
  del arreglo. E2E Playwright 11/11 en Chromium, actualizado a la
  navegación nueva. Asserts antiguos adaptados a una página por
  pestaña, suelo de 12 px y caché aine-v66, mismo intento.
- **Pendiente de probar en iPhone**: actualización a aine-v66,
  scroll a sección desde Hoy, swipe de mes y de filas, hojas con
  «Más detalles», botón «⋯», zoom/texto grande, modo avión, copias
  y que la CSP sin `unsafe-inline` no rompa nada en Safari/PWA.

## aine-v65 (2026-12-11) — v11 Fase 3: sincronización y privacidad

- **3.1 `updated_at` en servidor — Hecho**: trigger
  `aine_data_touch_updated_at` (`before insert or update`) en
  `schema.sql` y `SUPABASE.md`; el cliente ya no manda `updated_at`,
  pide `return=representation` y usa la marca devuelta como base
  exacta del siguiente PATCH condicional. **Decisión**: hasta que se
  pegue el SQL nuevo en el proyecto, la subida sigue funcionando con
  el `default now()` de la columna en el insert y la marca devuelta;
  en el PATCH sin trigger la marca no cambiaría y la condición
  seguiría casando, así que conviene pegar el SQL cuanto antes.
  No se ha tocado el proyecto Supabase real.
- **3.2 Fusión por registro — Hecho**: `updatedAt` opcional por fila
  (lo sella `store.js` al guardar comparando con lo último guardado;
  lo descargado se aplica sin sellar), tombstones `{c, id, at}` con
  purga a los 90 días, `mergeStates` puro en el modelo (unión por id,
  turnos/bote por fecha, gana la edición más reciente, borrado
  posterior gana, ajustes por clave con `settingsUpdatedAt`). Solo en
  `conflict-*`: sin conflictos se une con resumen («Se unieron N
  cambios de tu otro aparato») y copia automática previa de ambos
  lados; misma fila sin desempate, hoja de decisión. Sin base común
  sigue preguntando como antes. Copia/sync conservan marcas y
  tombstones.
- **3.3 Cifrado de extremo a extremo — Hecho**: opcional y apagado por
  defecto, en Ajustes. Frase distinta de la contraseña de la cuenta,
  PBKDF2-SHA256 con 600.000 iteraciones y AES-GCM-256 (WebCrypto,
  `crypto.js`); en la nube va `{v:1, salt, iv, ct, iter, rec}`, donde
  `rec` guarda la frase cifrada con el código de recuperación
  mostrado una vez y exportable. Sin frase ni código no se pueden
  recuperar los datos de la nube, dicho en claro al activar. Activar
  cifra la fila, desactivar la resube en claro, bloqueado no sube nada
  en claro y el tope de 5 MB mide el sobre cifrado. La frase solo vive
  en memoria: al recargar hay que desbloquear.
- **3.4 Contraseña — Hecho**: mínimo 8 caracteres al crear cuenta o
  cambiarla (cliente y hoja); entrar con una antigua de 6 sigue
  valiendo.
- **3.5 Errores de red — Hecho**: mensajes accionables por tipo
  (sin conexión, sesión caducada, servidor, límite, permiso, tabla),
  reintento con espera creciente 5 s → 60 s solo si merece reintento,
  y la píldora muestra la hora de la última sincronización correcta.
- Tests: 236 en verde (184 de comportamiento + 52 `[texto]`, conteo
  generado con `tests/count-tests.mjs`); 8 nuevos de comportamiento
  en `tests/v11-fase3.test.mjs`, escritos antes del arreglo. Dos
  asserts antiguos adaptados al comportamiento nuevo (marca del
  servidor y resumen de privacidad con cifrado opcional), mismo
  intento.
- **Pendiente de probar en iPhone**: actualización a aine-v65, pegar
  el SQL nuevo en Supabase y comprobar el trigger, fusión entre dos
  aparatos reales, activar/desbloquear/desactivar el cifrado en
  Safari/PWA, código de recuperación, modo avión e importar/compartir
  copia.

## aine-v64 (2026-12-11) — v11 Fase 2: reglas de dinero

- **2.1 Horizonte de «puedes gastar» — Hecho**: por defecto mira hasta
  fin de mes descontando también los pagos que vencen en los 7 días
  siguientes, y Hoy lo dice («incluye 600 € del 1 ene»). El cierre
  previsto sigue siendo el de fin de mes. Opcional en Ajustes > Dinero:
  «Hasta tu próximo cobro» con fecha (`settings.spendHorizon` /
  `settings.nextPayDate`, opcionales y conservados en la copia); solo
  descuenta lo que vence antes de cobrar y la fecha rueda mes a mes si
  pasa. **Decisión**: el €/día se reparte hasta fin de mes en el modo
  por defecto y hasta la víspera del cobro en el modo cobro.
- **2.2 `projectedBote` — Hecho**: media de los últimos 90 días si hay
  al menos 5 días con bote cobrado; si no, la del mes; si tampoco, 0 y
  no se pinta. El día 1 con histórico ya proyecta. Finanzas usa la
  misma media (`boteAveragePerDay`).
- **2.3 Saldo fijado y movimientos anteriores — Hecho (aviso)**:
  cálculo intacto. La hoja de movimiento avisa en vivo si la fecha es
  anterior o igual a la del saldo fijado («ese saldo ya incluía ese
  día; al apuntarlo bajará X €»). **Propuesta de semántica, no
  aplicada**: que un movimiento nuevo anterior al corte ajuste también
  `openingBaselineCents` para no mover el saldo fijado, con aviso
  inverso; se deja para decidir con datos reales, porque cambia qué
  significa fijar el saldo y puede esconder gastos olvidados.
- **2.4 Omitir este mes — Hecho**: `skippedPeriods` opcional en pagos
  fijos, estado `omitido` en `recurringStatus`, `pendingPayments`,
  `allPaymentsForMonth`, filtros y previsión. Acción «Omitir este mes»
  en el swipe y en el menú del pago (pulsación larga), con deshacer;
  «Volver a contar» para desomitir. Apuntar un mes omitido lo desomite.
  Importar, exportar y sync lo conservan; pagado y omitido a la vez se
  resuelve a favor del dinero real al cargar.
- **2.5 Cerrar el día en el modelo — Hecho**: `M.closeDay` con tests
  sustituye la lógica de `sheets-dia.js`. El gasto se enlaza con
  `origin: 'cierre-dia'` en vez de por la nota; los movimientos
  antiguos con esa nota y sin link se marcan al cargar, y los manuales
  nuevos llevan `origin: 'manual'` para que una copia no los confunda.
- **2.6 Bote aleatorio — Hecho**: 240 secuencias con semilla fija
  (3.360 operaciones de `upsertBote`, `deleteBote`, `setBoteIncome` y
  exportar/importar) comprobando `assertInvariants` y el saldo total
  contra un oráculo independiente. Sin cambiar el modelo guardado.
- Tests: 228 en verde (176 de comportamiento + 52 `[texto]`, conteo
  generado con `tests/count-tests.mjs`); 8 nuevos de comportamiento
  en `tests/v11-fase2.test.mjs`, escritos antes del arreglo. Dos
  `[texto]` adaptados al texto nuevo, mismo intento.
- **Pendiente de probar en iPhone**: actualización del service worker
  a aine-v64, horizonte y omitir en la app instalada, aviso de saldo
  fijado con el teclado de importe, menú de pago por pulsación larga,
  modo avión e importar/compartir copia.

## aine-v63 (2026-12-11) — v11 Fase 1: integridad de datos y almacenamiento

- **Paso previo (línea base, sin cambios de código)**: suite y recuento,
  capturas de referencia y medidas anotadas en el informe de la fase.
- **1.1 Carga sin pérdida silenciosa — Hecho**:
  `normalizeStateWithReport` devuelve `{state, report}` con
  `dropped` por colección y `repaired`; `normalizeState` lleva el
  informe como propiedad no enumerable (no se persiste). Si al cargar
  se descarta alguna fila, el texto original se respalda en
  `aine-corrupt-backup-*`, Hoy avisa («Faltan filas en tus datos
  guardados», botón «Exportar original») y `save()` queda bloqueado
  hasta decidir, como en el flujo de datos dañados. Importar avisa en
  la confirmación si la copia trae filas ilegibles; la descarga de
  sync avisa y la subida respalda el texto crudo de la nube si al
  normalizarla se descartara algo; otra pestaña con filas ilegibles
  no se aplica en silencio.
- **1.2 Copias automáticas fuera de `localStorage` — Hecho**: la
  rotación de 3 huecos con fecha vive en IndexedDB
  (`aine-backups/auto`), con escritura temporal y confirmación de
  lectura antes de rotar; los llamadores (importar, sync, restaurar)
  esperan con `await`. Al abrir se migran las copias antiguas de
  `localStorage` (leer → escribir → confirmar → borrar). Sin
  IndexedDB se sigue en localStorage con aviso visible en Ajustes.
  La misma copia no rota aunque cambie `exportedAt`. El medidor de
  Ajustes cuenta ambos almacenes por separado.
- **1.3 Almacenamiento persistente — Hecho**: Ajustes muestra
  «Almacenamiento protegido: sí/no» según
  `navigator.storage.persist()`/`persisted()`.
- Tests: 220 en verde (168 de comportamiento + 52 `[texto]`, conteo
  generado con `tests/count-tests.mjs`); 5 nuevos de comportamiento
  en `tests/v11-fase1.test.mjs`, escritos antes del arreglo. Con
  cuota simulada de 5M caracteres y 10.000 movimientos, el estado
  cabe y las copias previas quedan confirmadas en IndexedDB.
- **Pendiente de probar en iPhone**: migración de copias a
  IndexedDB en Safari/PWA, aviso de filas descartadas, actualización
  del service worker a aine-v63, modo avión, importar/compartir
  copia y gestos de hojas.

## aine-v62 (2026-12-11) — cerrar hojas con gesto + inventario de gestos

- **Hojas**: todas cierran tirando hacia abajo desde el asa, la
  cabecera **y el cuerpo** (menú del +, hoja del día de Calendario,
  encadenadas y menús contextuales). Antes el gesto solo nacía en
  asa/cabecera y el dedo en el cuerpo lo capturaba el scroll. El
  táctil va por `touchmove` no pasivo: con el cuerpo arriba del todo
  y tirando hacia abajo manda la hoja (1:1, asentamiento smooth tipo
  iOS, cancelar vuelve); con el cuerpo desplazado o tirando hacia
  arriba manda el scroll interno. Campos, teclado, segmentados,
  chips, interruptores y botones principales conservan su gesto; las
  filas de menú arrastran sin encadenar al soltar (escudo
  anti-ghost-tap). Zona de agarre del asa ampliada.
- **Swipe de filas**: en táctil se cancelaba solo en el primer
  movimiento horizontal —la transferencia de la captura implícita
  (botón → fila) disparaba `lostpointercapture` y se trataba como
  pérdida—. Ahora solo cancela si la fila no tiene la captura; misma
  guarda en la barra de pestañas.
- **Interruptor «El bote cuenta como ingreso»**: lanzaba
  `openContextMenu is not defined` (estaba en `extracted` pero no
  desestructurado en `app.js`). Corregido.
- **Inventario de gestos verificado en Chromium** (E2E con arrastres
  táctiles reales): barra (arrastre, selección, +), hojas (cuerpo,
  cabecera, encadenadas, contexto, cancelar, scroll interno, ✕),
  calendario (swipe de mes y vuelta), swipe de filas (abrir y tocar
  fuera), pulsación larga, segmentados (calendario y método),
  interruptor, toast con Deshacer, teclado (mantener borrar repite),
  barra compacta y cambio de pestaña. **Pendiente de probar en
  dispositivo** (iPhone): sensación del gesto de cierre y del swipe
  de filas en Safari/PWA.
- Tests: 215/215 en Node y E2E 11/11 en Chromium.

## v10 (aine-v61, 2026-12-11)

Siete puntos de pulido y producto sobre la v9, cada uno con test que
fallaba antes de corregirlo. Sin dependencias ni bundler, CSP intacto,
compatibilidad de copias v3–v9/Argent/Muse y campo nuevo opcional sin
migración destructiva ni cambio de `schemaVersion`. Conteo generado con
`node tests/count-tests.mjs`: **215 tests = 163 de comportamiento + 52
`[texto]`, 215/215 en verde** en ambas copias. E2E Playwright **9/9**
en Chromium (solo tests, zip aparte `aine-e2e-v10.zip`, fuera de ASSETS
y del zip de la app). Todo lo medido en Chromium/Node queda
**pendiente de probar en dispositivo** (iPhone).

1. **Hecho — «puedes gastar» sin ahorro**: campo opcional por cuenta
   `excludeFromSpendable` (ausente = comportamiento v9 exacto, con
   fixture). `forecast` calcula «puedes gastar» y €/día sin las cuentas
   excluidas; «Tienes en total» y «Entre todas tus cuentas» siguen
   sumando todas. Interruptor «No contar en «puedes gastar»» al crear y
   editar cuenta, etiqueta «fuera de «puedes gastar»» (12 px) en Hoy y
   Finanzas y «Cómo se calcula» nombra las excluidas. Importar,
   `normalizeState`, exportar y sync conservan el campo (las cuentas se
   reconstruyen campo a campo al importar: se añadió ahí). E2E marca
   Ahorro y ve Hoy actualizado.
2. **Hecho — chips «Repetir esta semana»**: rejilla de 7 columnas en una
   fila (`repeat(7,minmax(0,1fr))`, hueco 6 px, alto 44 px) sin salto
   entre 320 y 430 px, medido en E2E (misma coordenada superior). El
   scroll de hojas con pie fijo reserva 84 px + zona segura al final.
3. **Hecho — KPI de Hoy sin truncar**: fuera el ellipsis en valores,
   reparto 1fr/1,25fr/1fr, `clamp()` en el tamaño y etiquetas cortas
   («Vacaciones», «de 49»). E2E con bolsa extrema: ningún valor cumple
   `scrollWidth > clientWidth` a 320/375/390/430.
4. **Hecho — tipo de día no solo por color**: segunda línea de la celda
   de Mes con «Lib.», «Vac.», «Fest.» o «Baja» a 12 px (coherente con la
   tira de semana; «Libre» pasa a «Lib.» en `TYPE_SHORT`). Con bote se
   muestra el importe y en previsto las horas, como antes.
5. **Hecho — Hoy sin redundancias**: fuera el chip «Sin apuntar» que
   repetía el titular (se conserva «Bote pendiente» cuando aporta).
   «Este mes» con «Diciembre» de subtítulo, 3 mini-datos (Entra, Sale,
   Bote con media) y «Balance del mes» a la derecha. Medido con el seed
   a 390×844: Hoy 2,11 pantallas (objetivo ≤2,4).
6. **Hecho — Ajustes más corto**: privacidad plegada en `<details>` con
   resumen de 2 líneas y el texto completo al abrir, sin perder ninguna
   afirmación (administrador puede leer, RLS entre cuentas, exportar,
   borrar la nube, borrar la nube no borra la cuenta de acceso).
   Placeholder «Nueva categoría» sin recorte a 320–430 (medido con
   canvas) y tarjetas de Ajustes compactadas: 3,95 pantallas a 390×844
   con el seed (objetivo ≤4; a 320 sigue siendo más largo).
7. **Hecho — detalles menores**: a) celda de día 46 px a 390 y ~44 px a
   375 reduciendo el padding de la tarjeta del calendario a 12 px; se
   corrige la afirmación v9 de ~44,6 px (medido entonces: 43 a 390, 41
   a 375). b) barras de «El bote por meses» con área tocable ≥24 px y
   scroll horizontal del gráfico. c) eje con abreviaturas de 3 letras
   (Ene…Dic) sin recorte. d) una sola barra por categoría: la del sobre
   si hay techo, la de proporción si no. e) `late()` ya fallaba al
   arrancar recorriendo los nombres registrados; queda cubierto por
   test. f) README sin la mención obsoleta a la copia con carpetas.

- Extra cazado por el barrido E2E de recortes: el título de Pendientes
  en Hoy se elipsaba a 320 px; ahora parte en dos líneas.
- Capturas antes/después de Hoy, Calendario Mes, editor de turno y
  Ajustes en oscuro y claro (16 PNG) fuera del zip, en
  `aine-capturas-v10/`.
- **Checklist manual en iPhone, pendiente de probar**: actualizar el
  service worker a aine-v61, exportar y compartir copia, importar,
  modo avión, entrar en un segundo aparato con onboarding vacío (debe
  preguntar, no subir), chips de repetir (punto 2) y bolsa de horas
  (punto 3) a mano.

## aine-v103 · protección del borrado de cuenta

- La confirmación de «Borrar mi cuenta» recuerda exportar una copia antes del borrado remoto irreversible; los datos locales permanecen en el dispositivo.
- Añadida una aserción para evitar que desaparezca ese aviso de seguridad.


## aine-v103 · orden seguro de copias automáticas

- Al migrar copias de localStorage a IndexedDB, combina ambas fuentes por fecha válida, elimina duplicados y conserva al final las copias sin fecha sin inventarles antigüedad.
- Añadida una prueba de regresión para una migración interrumpida con copias mezcladas.

## Corrección final v9 (aine-v60, 2026-12-11)

- **Hoy, fila «Sin copia»**: a 390 px el subtítulo se elipsaba
  («nunca exp…») porque «Recordármelo en 7 días» dejaba sin sitio al
  texto. Ahora el subtítulo es «nunca exportada» y el botón «En 7
  días» (texto completo en su `aria-label`); el subtítulo ya no se
  elipsa, parte en dos líneas antes que cortarse. Medido en Chromium
  a 320/375/390: sin truncar y misma altura de fila (58 px).
- **Finanzas, cuenta sin fijar**: la píldora «sin fijar · toca para
  fijarlo» empujaba el nombre a «Efectivo …». Ahora la píldora es
  «sin fijar» (la pista completa va en el `aria-label` de la fila,
  con el saldo) y el nombre vive en su propio span: solo un nombre
  larguísimo se elipsa, la píldora nunca se corta y a 320 baja de
  línea si hace falta. Medido a 320/375/390: «Efectivo» y píldora
  enteros, fila a 56 px, sin desborde horizontal.
- Test de comportamiento/CSS nuevo en `tests/fase2-v9.test.mjs`;
  caché subida a `aine-v60` por cambiar JS/CSS servidos. Suite:
  **206 tests = 154 de comportamiento + 52 `[texto]`, 206/206 en
  verde** en ambas copias. Zip y vista previa regenerados; sin
  publicar.

## Fase 4 v9: calidad, mantenimiento y entrega (aine-v59, 2026-12-11)

### 4.1 Tests de comportamiento

- **Hecho — tests solo-texto marcados**: los 48 de `ui.test.mjs` y los 4
  de `fase4.test.mjs` llevan prefijo `[texto]` en el título y cabecera
  que lo explica: leen fuentes con regex y **no cuentan como cobertura
  de comportamiento**. No se ha roto ni borrado ninguno.
- **Hecho — conteo generado, no a mano**: `tests/count-tests.mjs`
  ejecuta la suite con el reporter TAP de `node:test` y clasifica por
  título. Resultado de esta entrega: **205 tests = 153 de
  comportamiento + 52 `[texto]`, 205/205 en verde** en ambas copias
  (`aine-plano/` y `argent-pwa/`).
- **Hecho — E2E Playwright solo tests**: `tests/e2e/` con su propio
  `package.json` (`playwright-core`), fuera de ASSETS del service worker
  y fuera del zip de la app; si Playwright o Chromium no están, se salta
  con aviso y código 0 sin tocar la suite de Node. 7 escenarios:
  arranque sembrado, barrido sin `undefined`/`NaN` en todas las
  pestañas y subvistas, tipos de turno con etiquetas, importe de
  12,50 € con el teclado, cerrar día (turno + bote), pagar un vencido
  con persistencia tras recarga, offline con service worker y decisión
  de sincronización sin base común (Supabase interceptado; Cancelar no
  sube ni baja nada). **Validado en esta entrega: 7/7 en verde en ambas
  disposiciones**, con `playwright-core` instalado solo en `/tmp` y el
  Chromium del entorno (ninguna dependencia entró en la app).
- **Hecho — seed desde el modelo**: `tests/seed.mjs` construye el estado
  con `emptyState`/`upsertBote`/`payRecurring`/`adjustAccount` (nada de
  JSON a mano que diverja); lo usan los tests de la fase, el E2E y el
  generador de la vista previa.
- **Parcial — fixture v3 y compatibilidad v3→v9**:
  `tests/fixture-v3.json` + tests en `tests/fase4-v9.test.mjs` comprueban
  saldos exactos (Efectivo 195,00 €, Banco 1.959,22 €), resumen de
  noviembre/diciembre, cero filas perdidas, invariantes vacíos,
  `normalizeState` idempotente e ida y vuelta de copia. Parcial porque
  no se conserva una exportación literal de la época v3 en el workspace:
  la fixture está reconstruida con el formato antiguo que
  `importBackup` acepta (schemaVersion 1, sin sobres, sin
  `movementIds`, sin `everyMonths`, categorías en lista única), que es
  lo que protege la compatibilidad real.
- **Hecho — arreglo cazado al validar**: una categoría con sobre y sin
  gasto pintaba «−0,00 €» en Finanzas; ahora usa `fmtSignedEUR` como el
  resto (test de comportamiento en rojo antes del cambio). Es el único
  cambio de código de la app en esta fase y el motivo de subir la caché
  a `aine-v59`.

### 4.2 Documentación

- **Hecho**: este `CHANGELOG.md` lleva solo la v9 (Fases 0–4); el resto
  (aine-v54 y antes) vive en `CHANGELOG-archive.md`, sin borrar nada.
- **Hecho — README**: tests con `node --test tests/*.test.mjs`, conteo
  generado, E2E (instalación, salto si falta, qué cubre), actualización
  del service worker (aviso, caché atómica, qué hacer si no llega),
  revisión anual de festivos contra el DOGV, rutina de copias en el
  iPhone y privacidad (sin cuenta no sale del aparato; con cuenta va a
  Supabase sin cifrado de extremo a extremo). Conteo de archivos del zip
  actualizado.
- **Hecho — SQL suelto sincronizado**: `aine-supabase.sql` (fuera del
  paquete) era una copia obsoleta sin el CHECK de tamaño; ahora es
  idéntico a `schema.sql` para que no diverja. No se ha borrado.

### 4.3 Estructura

- **No hecho, a propósito**: no se ha reestructurado más código. Los
  módulos ya salieron de `app.js` en la Fase 1 de arquitectura, el
  modelo es cohesivo y está cubierto por tests de comportamiento, y
  partirlo o consolidar la cascada CSS en la entrega final arriesga
  regresión visual/datos sin ganancia para el uso diario. Las deudas
  conscientes ya están documentadas en el README.

### Entrega v9 (sin publicar)

- `aine-plano.zip` y `aine-planov9.zip` regenerados (52 archivos:
  34 en raíz + 18 en `tests/`, sin `tests/e2e/`), verificados
  extrayendo en limpio y corriendo la suite dentro; ASSETS del service
  worker cubre todos los imports reales (test existente en verde).
- `aine-preview.html` regenerada sembrada con los datos de diciembre y
  **sin sesión** (borra sesión y metadatos de sync al sembrar); la PWA
  real sigue arrancando vacía.
- Capturas antes/después fuera del zip (`aine-capturas-v9/`, 20 PNG:
  Hoy, Finanzas, Calendario Mes/Semana y Ajustes, en oscuro y claro).
  **Parcial**: el «antes» es la última vista previa conservada antes de
  la v9 (semilla de diciembre, época aine-v34), no la v58 inmediata,
  porque esa preview ya no existía; aun así se ve el P0 original
  («undefined» en Semana) frente al después ya corregido.
- Sin publicar: nada se ha subido a GitHub Pages ni a ningún sitio.

### Checklist iPhone pendiente de probar (no consta probado)

- [ ] Actualizar a aine-v60 desde la PWA instalada: aviso, aceptar y
      recarga limpia con los datos intactos.
- [ ] Hoy/Finanzas/Calendario Mes y Semana/Ajustes en oscuro y claro:
      sin solapes y con la cápsula de la barra deslizando suave.
- [ ] Cerrar día y Apuntar bote con el teclado de importe.
- [ ] Pagar un vencido desde Finanzas · Pagos y comprobar el saldo.
- [ ] Modo avión tras instalar: abre y funciona sin conexión.
- [ ] Exportar copia a Archivos e importarla de vuelta.
- [ ] Con cuenta: «Sincronizar ahora» sin errores entre aparatos.
- [ ] Tema claro: contraste y barra de estado legibles.

## Fase 3 v9: pulido y accesibilidad (aine-v58, 2026-12-11)

- **Objetivos táctiles ≥44 px**: renombrar categoría (antes 33–41 de
  ancho con nombres cortos) y su papelera sin margen negativo que
  recortara el área; chips de una letra (repetir día) también a 44.
  Celda de día con hueco de 2 px entre celdas: a 390 px llega a
  ~44,6 px de ancho sin recortar el margen de la tarjeta; a 320 gana
  aire y nada desborda.
- **Texto ≥12 px** en todo lo informativo (meta de celda, etiqueta de
  estimación, balance de «Este mes», gráficas); etiquetas de pestaña
  fijas a 11 px, sin encoger con `vw` en pantallas estrechas. La
  palabra corta de la tira de semana se acorta («Prev.», «Fest.»,
  «Vac.») para caber a 12 px en 320; el nombre completo sigue en el
  `aria-label`.
- **Cerrar día / Apuntar turno**: precargan el turno previsto de ese
  día o, si no lo hay, el último trabajado (horas, modo partido,
  segundo tramo y descanso); 09–17 solo queda de reserva sin
  histórico. Si la fecha es hoy, el campo Fecha va plegado tras un
  resumen tocable de 44 px; otro día se muestra como siempre.
- **Título de mes a 320 px**: «Diciembre de 2026» completo en dos
  líneas dentro de la fila, sin ellipsis ni abreviatura.
- `<meta name="color-scheme" content="dark light">`. Sin imágenes de
  arranque iOS (`apple-touch-startup-image`): limitación documentada
  en el README (un PNG por tamaño frente a la subida plana; el fondo
  negro del manifiesto cubre la transición).
- Foco atrapado en hojas incluyendo `summary` (la Fecha plegada es
  alcanzable y no se salta al tabular hacia atrás); `inert`,
  `aria-live` del teclado y nombres accesibles intactos.
- 200/200 tests en verde en ambas copias (11 nuevos de comportamiento
  en `tests/fase3-v9.test.mjs`, en rojo antes del cambio). Sin publicar
  y sin regenerar zip/preview en esta fase.

## Fase 2 v9: reestructurar la interfaz (aine-v57, 2026-12-11)

- **Hoy**: cabecera «Hoy» con la fecha; aviso de copia en una fila de
  ~56 px con «Exportar» y «Recordármelo en 7 días» (preferencia local
  en `aine-prefs-v1`, sin tocar datos ni sincronización). Orden: Tu día
  (Cerrar el día y Apuntar bote visibles sin scroll en 375×667; turno y
  gasto solo desde el +), Pendientes si los hay, total y puedes gastar,
  Tu semana, Siguiente pago y turno, y fila compacta «Este mes» hacia
  Finanzas. Fuera las tarjetas El mes/Bote y los datos duplicados.
- **Finanzas**: selector Resumen | Movimientos | Pagos, con Resumen por
  defecto. Resumen: mes («Balance del mes», ya no «Queda»), cuentas,
  Gasto/Ingreso/Mover y una sola lista por categoría con el sobre
  integrado en la fila. Movimientos: filtros plegados tras «Filtrar»,
  chip conmutable «Solo pendientes» y lista por día. Pagos: Vencidos,
  Pendientes, Ya apuntados y Con fecha fija; los pendientes de Hoy
  enlazan aquí.
- **Calendario**: Mes | Semana | Resumen. Mes es calendario, leyenda y
  festivos plegados; Resumen concentra la analítica (cifras, gráficas,
  año, bolsa) y las listas plegables de turnos, bote y ajustes.
- **Ajustes** en orden: Cuenta y sincronización, Copia de seguridad,
  Calendario laboral, Dinero, Categorías, Festivos locales (formulario
  apilado, sin recorte del placeholder), Apariencia y Privacidad.
- **Barra de pestañas** más opaca (96–97 %) con desenfoque y degradado,
  etiquetas legibles en oscuro y claro, y aire inferior del contenido
  por encima de la barra más la zona segura.
- 189/189 tests en verde en ambas copias (9 nuevos de comportamiento en
  `tests/fase2-v9.test.mjs`, en rojo antes del cambio; la base medida
  antes de empezar era 180, no 181). Sin publicar y sin regenerar
  zip/preview en esta fase.

## Fase 1 v9: fiabilidad, privacidad y docs (aine-v56, 2026-12-11)

- **Privacidad coherente**: README con una sola sección de privacidad
  (fuera la contradicción «sin servidor, sin cuentas») y la misma
  redacción en Ajustes (Privacidad y Cuenta), bienvenida y hojas de
  cuenta/borrado: sin cuenta los datos no salen del aparato; con cuenta
  van a Supabase **sin cifrado de extremo a extremo** y quien administra
  el proyecto puede leerlos (las demás cuentas no, por RLS). Exportar y
  borrar la nube desde Ajustes; borrar la nube no borra la cuenta de
  acceso y se explica cómo pedir su eliminación a quien administra el
  proyecto, pensado para quien no es admin.
- **Supabase real y endurecido**: `schema.sql` en la raíz del paquete
  plano (no `supabase/`, para no romper la subida desde el iPhone),
  sincronizado con el bloque SQL de `SUPABASE.md`, con CHECK de tamaño
  `pg_column_size(data) <= 5242880` (~5 MiB, idempotente sobre tablas ya
  creadas), RLS y grants documentados. `SUPABASE.md` ya describe la
  subida real (PATCH condicionado a la marca leída / POST insert si no
  había fila; fuera el upsert con `on_conflict` también del código) y
  documenta desactivar el alta abierta o captcha en uso privado,
  confirmación por correo y contraseñas.
- **Menos subida**: hash canónico del estado (`stateHash`, claves
  ordenadas porque `jsonb` las reordena); si el contenido coincide con
  el de la nube no se resube el estado entero. Tamaño medido antes de
  subir (`stateBytes`, tope 5 MiB con aviso en claro). Crecimiento
  documentado: ~385 KB/año, ~1,9 MB a los cinco años por guardado, con
  plan (trocear o comprimir con migración) antes de acercarse al tope.
- **boot.js**: sin conexión (`navigator.onLine === false`) no se borra
  ninguna caché —es lo que permite abrir sin red— y se va directo a la
  pantalla de rescate, que no toca los datos guardados.
- **Copys**: tarjeta de copia con dos estados en Hoy y Ajustes (nunca
  exportada frente a antigua de N días); tipo de cuenta oculto si
  coincide con el nombre («Efectivo · Efectivo»); fuera el subtítulo
  huérfano «Dinero» de Finanzas; medidor de almacenamiento con los
  caracteres de las claves de Áine frente al tope práctico de 5M y aviso
  al 70 %, sin mezclar la caché de la app; interruptor de vibración solo
  si `'vibrate' in navigator`; fuera «si vienes de Argent en Muse» de la
  bienvenida (queda «Importar copia», importación intacta).
- **Colores de gráfica**: `--chart1`–`--chart4` nuevos en oscuro y claro,
  todos ≥3:1 frente a tarjeta y pista, distintos entre sí (≥1,4:1 por
  pares) y sin duplicados; test de contraste desde las variables CSS.
- **Festivos**: 2026 contrastado por web con el Decreto 100/2025 del
  Consell (DOGV de 7-7-2025) y la relación del BOE: los 12 festivos
  nacionales/autonómicos coinciden fecha a fecha, sin cambios. 2028 en
  adelante marcados estimados en Calendario y ahora también en Ajustes.
- 181/181 tests en verde (8 nuevos en `tests/fase1-v9.test.mjs`, que
  reproducían cada fallo antes de corregirlo). Sin publicar y sin
  regenerar zip/preview en esta fase.

## Fase 0 P0 v8→v9: undefined, celda y sync (aine-v55, 2026-12-11)

- **Tipos sin undefined**: `TYPE_LABEL`, `TYPE_SHORT` y `LEGEND` viven
  en `constants.js` y se importan directamente en Hoy, Calendario y
  hojas. Ya no pasan por `late()` de `app.js` (que envuelve funciones
  y al indexarlas daba `undefined` y el selector de turno vacío);
  `late()` solo admite funciones y lanza un error claro, también al
  arrancar, si un destino deja de serlo.
- **Celda de mes**: formateador compacto único `fmtEURCell` en el
  modelo (céntimos enteros, NBSP conservado): «25 €», «58,9 €»,
  «58,95 €» y desde 1.000 € «1,2 k €». La celda lleva día, color y un
  solo dato (bote si hay, si no horas), sin la barrita gris y sin
  encoger la letra por debajo de 11px.
- **Sync no pisa la nube**: `hasData` ya no cuenta `onboarded` solo;
  exige movimiento, turno, bote, pago, ajuste, saldo ≠ 0 o fijado, o
  ajustes/categorías distintos de los de partida (`PROFILE` y
  `DEFAULT_CATEGORIES` importados del modelo). Con datos en ambos
  lados y sin base común se abre hoja de decisión (usar la nube /
  usar este aparato / cancelar) en vez de pisar por marca de tiempo;
  cancelar no toca nada. Copias automáticas con rotación de tres
  huecos con sello, confirmadas en temporal antes de rotar, y la
  tercera restaurable desde Ajustes.

## Antes de la v9

El histórico anterior (aine-v54 y antes) vive en
[`CHANGELOG-archive.md`](CHANGELOG-archive.md).

## Auditoría general: datos, sync, interfaz y animaciones (aine-v54, 2026-12-11)

Auditoría honesta pedida por Adri («alguna mejora de código o detalle
por pulir: interfaz, animaciones, etc.»), con dos revisiones en
paralelo. Se aplicó solo lo que aporta; lo demás queda documentado
abajo como deuda consciente, sin forzar.

- **Sync, crítico**: la app vacía «tenía datos» porque `hasData`
  contaba los sobres vacíos `{gasto:{}, ingreso:{}}` que crea
  `emptyState()`: un aparato nuevo podía subir su vacío y pisar los
  datos reales del otro. Ahora un sobre solo cuenta si tiene techos.
- **Sync, carrera entre aparatos**: la subida ya no es un upsert
  incondicional; va condicionada a la marca `updated_at` leída
  (PATCH con condición, o insertar si no había fila). Si el otro
  aparato subió entre lectura y escritura, no se pisa nada: se
  redecide enseguida y, si hay conflicto, queda copia automática.
- **Datos dañados parseables**: un `aine-data-v1` que es JSON válido
  pero escalar, lista o con una colección que no es lista ya no se
  sanea en silencio ni se sobrescribe al arrancar: entra en el flujo
  de datos dañados, con respaldo del texto y decisión de Adri.
- **Versión futura enmascarada**: importar ya mira el
  `schemaVersion` mayor entre envoltorio y estado (la descarga de
  sync envolvía con la versión propia y degradaba datos de una Áine
  más nueva); `normalizeState` también respeta `version` futura.
- **Copia automática con rotación**: dos huecos
  (`aine-auto-backup` y `-prev`, restaurable desde Ajustes); un
  segundo conflicto/importación ya no destruye el salvavidas del
  primero.
- **Invariantes**: la bolsa de horas (ids, fechas, minutos) y
  `salaryCents` entran en `assertInvariants`, la red que protege
  importaciones y descargas de sync.
- **Código**: fuera los wrappers de respaldo del modelo en `app.js`
  (deuda consciente cerrada: el modelo viaja en la misma caché
  atómica, las ramas «por si falta» eran inalcanzables; quedan
  adaptadores finos), fuera el alias muerto `allPayments` y el
  `'naturales'.toString()` duplicado. `dispatch` respeta
  `persist`/`renderAfter` también en la rama con deshacer, y
  `boot.js` ya no se cuelga si Cache Storage no responde.
- **Interfaz/animaciones**: «pago vencido» en Semana con contraste
  AA en oscuro, claro y sobre pastel (antes 2,1–4,3:1); foco visible
  en `.text-input`; las barras de gráficas/sobres/flujo solo crecen
  al entrar en la pestaña, no en cada repintado (tocar un mes o un
  filtro ya no re-anima todo); etiqueta de importe semanal sin
  solape a ≤380 px; clases CSS probadamente muertas fuera
  (`.state-dot`, `.grid3`, `.big-section`, `.row.divided`,
  `.cat-bar.budget-bar`). Curvas y duraciones smooth tipo iOS
  intactas: no había nada que tocar ahí.
- Dejado a propósito: consolidación grande de la cascada CSS
  (150 selectores repetidos por capas históricas; riesgo visual sin
  ganancia), encadenado de hojas a 80 ms (velocidad deliberada; si
  en el iPhone se nota «pop», se revisa), previsión contando bote
  pendiente antiguo (es «si cobras lo pendiente», estimación
  etiquetada), virtualización, TypeScript, selección múltiple,
  háptica/Liquid Glass en web iPhone y QA en dispositivo.
- 163/163 tests en verde (8 nuevos en `tests/auditoria-v54.test.mjs`);
  caché `aine-v54`. `aine-data-v1` intacto. Sin publicar: subir el
  zip a GitHub y tocar «Actualizar». Esta subida importa: lleva las
  correcciones de sync y datos dañados.

## Media de bote, gráfico de sobres y pago vencido (aine-v53, 2026-12-11)

- Tres retoques de lectura rápida propuestos y aprobados por Adri,
  sin ruido nuevo y con la identidad dark/silver intacta:
  - **Hoy**: el bote del mes lleva al lado su media diaria
    (total ÷ días con bote, céntimos exactos) en la métrica del
    dashboard y en el bloque «Bote»; sin bote este mes no se inventa
    ninguna media.
  - **Finanzas**: «Sobres del mes» es ahora un gráfico por categoría
    frente a su techo: cada barra llega hasta lo gastado y una marca
    vertical señala el techo, con escala honesta (el carril es el
    mayor de techo/gastado, así pasarse se ve más allá de la marca
    sin recortar el exceso). Nivel ámbar al acercarse y rojo al
    pasarse, como antes; sin sobres, un estado vacío explica cómo
    poner el primer techo desde «Por categoría».
  - **Calendario**: punto rojo discreto en la esquina de los días
    con pago vencido (mes, semana y tira de Hoy), con leyenda
    «Pago vencido» y etiqueta accesible con nombre e importe; en
    Semana también se lee «pago vencido: …» en la fila. Solo vencidos
    de verdad: hoy, futuro y apuntados no marcan. Se calcula una vez
    por pintado con firma, no por celda.
- Animación de las barras de sobres con la curva iOS del sistema
  smooth (transform, reduced motion respetado); punto y marca
  legibles en oscuro, claro, pastel y colores forzados.
- 155/155 tests en verde (2 nuevos: vencidos por fecha en el modelo
  y regresión de interfaz de los tres retoques); caché `aine-v53`.
  Datos, sync y `aine-data-v1` intactos. Sin publicar: subir el zip
  a GitHub y tocar «Actualizar».

## Swipe de calendario paginado (aine-v52, 2026-12-11)

- Captura de Adri en Calendario Mes: al desplazar con el gesto, la
  rejilla se movía sin las letras de la semana, quedaba cortada y
  desalineada, asomaba fuera de la tarjeta y el mes vecino no entraba.
  Causa: el swipe transformaba solo `#cal-grid` (y `#week-rows` en
  Semana) sin recorte, con las letras quietas y huecos de columna
  distintos (5 px frente a 4 px).
- Ahora mes y semana paginan tipo iOS: cada panel lleva letras +
  rejilla (o las 7 filas) y los paneles anterior/siguiente ya están
  pintados a los lados, inertes y sin acciones, dentro de un viewport
  con `overflow:hidden`. Seguimiento 1:1 con el dedo, goma solo pasado
  el panel vecino, asentamiento smooth con la curva iOS y altura que
  acompaña a la del vecino (meses de 5/6 semanas sin salto). Al soltar
  sin llegar o al cancelar (`touchcancel`, segundo dedo) vuelve exacto
  a 0 y limpia los estilos en línea; re-agarrar a mitad parte de la
  posición visual. El repintado tras paginar no re-anima la entrada.
- Flechas, Hoy y salto de mes intactos: su animación mueve ahora el
  bloque entero. Gestos equivalentes revisados: filas swipe ya
  recortaban (`overflow:hidden`) y la cápsula de la barra vive dentro
  de la barra; sin cambios ahí.
- 153/153 tests en verde (regresión nueva del swipe paginado); caché
  `aine-v52`. Datos y `aine-data-v1` intactos. Sin publicar: subir el
  zip a GitHub y tocar «Actualizar».

## Animaciones smooth tipo iOS (aine-v51, 2026-12-11)

- Todas las animaciones con muelles y curvas nativas de iOS, sin
  volver lentas las duraciones de v50: `--ease-ios`
  cubic-bezier(.32,.72,0,1) en hojas/páginas/calendario, `--spring`
  (.25,1.08,.35,1) en la cápsula y `--spring-soft` (.28,1.03,.36,1),
  casi críticamente amortiguado, en segmentados, swipe, toast,
  botones, interruptor y latido del importe. Fuera el overshoot
  1.25/1.3 que rebotaba. Bloque final de CSS que unifica cada
  selector animado (botones, filas, chips, teclado, barra compacta,
  pestañas, páginas, tarjetas, hojas, scrim, segmentados, switch,
  onboarding, calendario, swipe, desplegables, búsqueda, toast,
  gráficas y barras de progreso por transform). Solo
  transform/opacity; reduced motion intacto.
- **Cierre de hojas rápido y smooth** (Cerrar el día, Apuntar bote,
  Apuntar turno, Gasto y el resto): 240→190 ms (contextuales
  220→160), arranca ya sin pendiente muerta, parte de la posición
  visual actual al interrumpir la entrada o la vuelta del arrastre,
  timer exactamente igual a la animación y encadenado
  menú→formulario a 80 ms con entrada corta de 280 ms, sin espera
  muerta. Cierre por arrastre 140–220 ms según inercia, con timer
  de seguridad; cancelar el arrastre vuelve sin rebote y el scrim
  acompaña al dedo.
- Continuidad al interrumpir en todo: la cápsula parte de su
  posición visual (no del destino anterior), escala gradual al
  arrastrar sin pop, fundido continuo sobre Añadir y momento iOS
  al soltar (flick proyecta la pestaña destino). Segmentados
  continúan desde la pastilla visible; toast sale desde donde se ve.
- Gestos 1:1 con goma elástica iOS y velocidad suavizada (media
  exponencial): barra, filas swipe (asentamiento 170–320 ms según
  distancia/inercia) y calendario mes/semana, que ahora siguen al
  dedo con flick y vuelta suave en vez de no moverse hasta soltar.
- Página sin doble transform (fundido + tarjetas), pestañas con
  dirección real de 16 px, cascada más corta y suave, hoja sin pop
  de opacidad, toast de recorrido corto y presión de botones/teclas
  sin escala exagerada. Sin parpadeos: doble rAF al colocar cápsula
  y pastillas, y reduced motion sin fotogramas intermedios.
- 152/152 tests en verde (nueva regresión que inventaría cada
  animación del sistema smooth); caché `aine-v51`. Datos y
  `aine-data-v1` intactos. Sin publicar: subir el zip a GitHub y
  tocar «Actualizar». La sensación final se comprueba en el iPhone.

## Animaciones ágiles y auditoría general (aine-v50, 2026-12-11)

- Adri notaba animaciones lentas: era la cola de asentamiento, no la
  fluidez (sin blur ni layout animado; solo transform/opacity). Hoja
  550→400 ms (contextual 550→320, con su animación propia recuperada),
  cápsula 560→360, página 380→280, cascada de tarjetas 550+340 de
  delay → 360+125, barras 850+35·i → 550+20·i con tope, segmentado y
  swipe 450→300, toast 450→320, botón 380→100 al pulsar/220 al soltar,
  mes/semana 380/440→280/300, barra compacta 360→260.
- Timers que bloqueaban: escudo anti-ghost 800→400 ms (se comía toques
  legítimos), busy de botones 600→300, encadenado menú→formulario
  285→170, cierre de hoja igualado a su animación (240), pulsación
  larga 480→450. Curvas e identidad intactas.
- **Crítico corregido**: `$` sin importar en sheets-dia/dinero/misc y
  view-calendario, y `syncClient` sin desestructurar en view-hoy:
  Hoy caía a rescate y guardar en hojas lanzaba ReferenceError en la
  PWA modular (la vista previa concatenada lo enmascaraba). Regresión
  que escanea cada módulo real buscando helpers sin importar.
- **Sync**: guardar sin cambios al arrancar ya no marca dirty (abrir un
  segundo aparato podía sobrescribir la nube más nueva); una edición
  durante la descarga ya no se pisa; logout/borrado invalidan un sync
  en vuelo; errores permanentes no se reintentan en bucle; `hasData`
  cuenta sobres y categorías propias.
- **Datos**: «solo pendientes» funciona en febrero y meses de 30 días
  y en «Todo» incluye vencidos sin listar un año futuro; importar y
  restaurar piden confirmación con resumen y guardan lo actual como
  copia automática (intercambio); CSV con protección anti-fórmulas;
  dispatch ya no anuncia éxito si guardar falla; vacaciones por rango
  sin doble conteo y desglosadas por año; otra pestaña cierra la hoja
  abierta en vez de guardar sobre objetos huérfanos.
- **Interfaz**: turno sin fin ya no imprime «9:00–null» ni rompe la
  semana; bolsa admite ajustes de minutos exactos (100 min); descanso
  importado no estándar se conserva; etiquetas de Finanzas según
  rango/mes y filtros huérfanos ignorados; festivos con copy honesto
  (nacionales y valencianos, calculados por reglas fuera de 2026–2030);
  la oferta de actualización del SW se reofrece si caduca.
- 151/151 tests en verde; caché `aine-v50`. Datos y `aine-data-v1`
  intactos. Sin publicar: subir el zip a GitHub y tocar «Actualizar».

## Pie de hoja limpio y botón centrado (aine-v49, 2026-12-11)

- Fuera el degradado sobre el pie de las hojas: oscurecía el selector
  Estado (Ya cobrado/Pendiente) en Bote. El contenido se ve limpio
  hasta el botón de guardar, separado solo por la línea del pie.
- Botón de guardar centrado en todas las hojas: el pie sangra hasta
  los bordes con ancho explícito y márgenes simétricos; antes el
  `max-width:100%` de los hijos de la hoja lo capaba y, con el margen
  negativo, el botón quedaba desplazado a la izquierda.
- Revisados los fundidos equivalentes: bajo la barra inferior queda
  uno corto y muy suave (sin banda oscura; fuera con transparencia
  reducida) y la cabecera compacta ya era opaca, sin degradado.
- Regresión en `tests/ui.test.mjs`; caché `aine-v49`.

## Pie de hoja sin solapes (aine-v48, 2026-12-11)

- **Fallo de la captura de Adri corregido**: el pie «Guardar bote» era
  `sticky` dentro del scroll de la hoja y al abrir se pegaba sobre el
  selector de método Efectivo/Tarjeta/Mixto (igual en Cerrar el día).
  Ahora la hoja normal es flex en columna: asa y cabecera fijas, el
  cuerpo desplaza en `.sheet-scroll` y el pie queda en el flujo
  reservando su alto, con fundido de borde de scroll que no captura
  toques. Al desplazar hasta el final, el último campo queda entero
  sobre el pie. Aplica a todas las hojas con botón de guardar.
- Revisados los demás fijos: con hoja abierta el toast va arriba (abajo
  taparía el pie); la barra inferior y la compacta ya quedan inertes
  tras la hoja y el contenido de página reserva 224 px bajo la barra.
- Regresión en `tests/ui.test.mjs`; caché `aine-v48`.

## Rendimiento y cierre, Fase 5 (aine-v47, 2026-12-11)

- **Fallo grave encontrado y corregido**: `view-finanzas.js` usaba
  `swipeRow` sin desestructurarlo del contexto ni estar en `appCtx`, así
  que la app modular publicada lanzaba `ReferenceError` en cuanto Finanzas
  pintaba un movimiento o un pago. La vista previa concatenada lo
  enmascaraba (allí todo comparte ámbito) y ningún test pintaba Finanzas
  con filas. Ahora `swipeRow` va en el contexto y hay regresión que pinta
  Finanzas con movimientos de verdad.
- Rendimiento medido (10.000 movimientos sintéticos): el modelo filtra en
  ~3 ms; el cuello es el DOM. Finanzas pinta como mucho 120 filas de
  movimientos/pendientes y amplía de 120 en 120 con «Mostrar más»;
  cambiar filtro o mes reinicia el límite. Sin virtualización a propósito
  (rompería swipe/long-press/foco); queda documentado en el README.
- Validación final: 149/149 tests en verde en ambas copias y desde el zip
  limpio (3 nuevos en `tests/fase5.test.mjs`: regresión swipeRow, límite
  de pintado y coste de filtrar 10.000 movimientos). Flujos clave cubiertos
  por tests/código: onboarding, cerrar día, bote, pago recurrente,
  import/export, login/sync y errores de red, actualización SW atómica
  manual, claro/oscuro con contraste WCAG. La sensación en iPhone sigue
  siendo comprobación en dispositivo (QA del README).
- README al día: arquitectura por módulos, subida desde iPhone contando
  archivos (41 en el zip; 32 de app en raíz + 9 de tests), rendimiento y
  lista final de deudas conscientes con motivos.
- Datos, sync e identidad intactos; `aine-data-v1` sin tocar. Caché
  `aine-v47`.

## Pulido UI/UX/A11y, Fase 4 (aine-v46, 2026-12-11)

- Hoy: bote pendiente de cobrar destacado con banda ámbar tocable (días esperando, desde cuándo e importe si consta) y métrica «Por cobrar»; la previsión se etiqueta siempre como estimación («Cierre previsto · estimación») y su bloque se anuncia así.
- Calendario: la vista semanal anuncia con VoiceOver fecha, hoy, tipo de día, festivo, turno y bote (o pendiente); segmentado Mes/Semana con `aria-pressed`; salto rápido con rejilla de los 12 meses del año mostrado además del campo mes y los años; legibilidad reforzada a ≤360 px (tarjetas, leyenda, semana y navegación).
- Hojas: Tab/Shift+Tab ciclan dentro de la hoja (el fondo ya era inert); el importe del teclado y los toasts ya vivían en regiones `aria-live`.
- Modo claro: acento silver con más personalidad (grafito azulado `#4c5261`, sin perder el carácter silver) y contraste de chips/pasteles del calendario verificado en el test WCAG (pares texto/fondo pastel en oscuro y claro ≥4,5:1).
- Háptica diferenciada donde la plataforma la permite (toque, guardado y error con patrones distintos); en iPhone web `navigator.vibrate` no existe y Ajustes lo dice en claro, sin fingirla.
- Empty states, toasts tipados (✓/i/!) y microcopy cercano mantenidos. Datos y sync intactos; `aine-data-v1` sin tocar. Caché `aine-v46`; 146/146 tests en verde en ambas copias y desde el zip limpio (4 nuevos en `tests/fase4.test.mjs`).

## Producto, Fase 3 (aine-v45, 2026-12-11)

- Presupuestos/sobres ligeros por categoría: techo mensual opcional en `settings.budgets` (campo nuevo retrocompatible, sin subir `schemaVersion` ni tocar `aine-data-v1`; una copia anterior sin el campo se migra a `{}` y está testeado), aviso visual al acercarse (≥80 %) y al pasarse en Finanzas, sección «Sobres del mes» y edición desde el menú de cada categoría. Renombrar una categoría mueve su sobre; borrarla lo quita sin resucitarlo en el destino.
- Filtros rápidos en Finanzas: cuenta, categoría, rango (mes, 30 días, 3 meses, todo) y solo pendientes (pagos por apuntar y bote por cobrar, incluido el pendiente sin importe). Selección múltiple no entra: con swipe/editar por fila ya se resuelve sin complicar la lista.
- Recurrentes: «Último día del mes» explícito (`lastDay`, importable también como `day: 'last'`), calendario de vencimientos próximos 30 días y estados pendiente/hoy/vencido/pagado como ya se pintaban, ahora también en esa lista.
- Export CSV de movimientos y de bote desde Ajustes, además del JSON: separador `;`, coma decimal y BOM para Excel/Numbers es-ES, con escapado de notas.
- Privacidad en claro en Ajustes y en la bienvenida: sin cuenta todo vive en el dispositivo; con cuenta, en tu Supabase y solo tu sesión lo ve; sin publicidad ni rastreadores; ojo con compartir copias/CSV.
- Histórico local ligero de últimas acciones en Ajustes: solo etiquetas y fecha, máximo 20, en `localStorage` aparte (no entra en `aine-data-v1` ni se sincroniza), borrable.
- De paso, Ajustes recibía `syncClient`/`localHolidayEntries` sin inyectar: ahora van en el contexto como el resto.
- Caché `aine-v45`; 142/142 tests en verde en ambas copias y desde el zip limpio (5 nuevos en `tests/fase3.test.mjs`).

## Robustez y tests, Fase 2 (aine-v44, 2026-12-11)

- Sin cambio visible salvo robustez: 18 tests nuevos de interacción en `tests/interaction.test.mjs` con DOM mínimo propio (sin jsdom ni dependencias): cerrar día con Deshacer, bote pendiente/cobrado/editar sin duplicar, pago recurrente sin doble cobro, import/export e import dañado sin mutar, conflictos de sync no cubiertos, errores de red de sync (offline, 500 no-JSON, 401 con refresh, timeout, sin sesión) y accesibilidad básica (roles, nombres y contraste WCAG calculado de las variables reales, 13 pares oscuro/claro ≥4,5:1).
- `assertInvariants` ahora se aplica tras importar/restaurar copia y tras descargar de la nube: un estado con problemas graves no sobrescribe lo local. Único tolerado: pago fijo apuntado fuera de su ciclo actual (dinero real ya apuntado). El chequeo va en los puntos de entrada, no dentro de `importBackup`, porque `normalizeState` lo usa al arrancar y rechazar ahí vaciaría lo local.
- `sw.js`: `ASSETS` agrupado por categorías con comentarios, mismos assets, atómico y actualización manual sin `skipWaiting` automático, como siempre.
- `SUPABASE.md` nuevo: contrato de `public.aine_data`, SQL completo, RLS + grants (lección 42501), claves publishable/`service_role`, Site/Redirect URL, conflictos y borrado de nube frente a cuenta.
- `aine-data-v1` intacto. Caché `aine-v44`; 137/137 tests en verde en ambas copias y desde el zip limpio.

## Arquitectura Fase 1, Pasos 8, 9 y 10 (aine-v43, 2026-12-11)

- Sin cambio visible ni de comportamiento: `app.js` baja de 2.486 a 827 líneas y queda como raíz de composición (arranque en orden, cabecera, `renderInner` + binding de eventos y listeners globales).
- Paso 8: renders por pestaña en `view-hoy.js`, `view-calendario.js`, `view-finanzas.js` y `view-ajustes.js` (constructores HTML; el binding sigue en `renderInner`). Paso 9: hojas de acción en `sheets-dia.js` (bolsa, bote, turno, cerrar día, día y menús), `sheets-dinero.js` (movimientos, pagos, cuentas y categorías) y `sheets-misc.js` (menú Añadir, búsqueda y copia de seguridad). Todas factories con un único contexto inyectado: estado siempre fresco con `getState()`, navegación con getters/setters y funciones entre módulos con envoltorios tardíos, sin ciclos de imports ni estado capturado.
- Paso 10: `dispatch.js` con `dispatch({ msg, mutate, undo, persist, renderAfter, after })` envolviendo `withUndo` (foto previa -> mutación -> save -> render -> toast con Deshacer; `scheduleSync` ya va dentro de `save()`). Migrados todos los `withUndo` sueltos (35) y la navegación save/render suelta de acciones (cat-kind, goto, hora-more, month, today, fin-cat-kind); los guardados con rollback propio (tema, vibración, ajustes, categoría nueva) se quedan como están a propósito, porque su orden de recuperación es deliberado.
- Tests nuevos (2): dispatch con/sin deshacer (orden mutación/save/render/toast/after y navegación sin save) y `view-finanzas` pintando con `getState` fresco tras reasignar el estado entero. Asserts existentes adaptados a la extracción con el mismo intent (`getState()`, `getCatKind()`, `setSkipTypedOnce`, slice de Finanzas y caché v43).
- Los 8 módulos nuevos en `ASSETS` de ambos `sw.js` y en el script `sync-aine-argent.sh`; `aine-data-v1` intacto. Caché `aine-v43`; 119/119 tests en verde en ambas copias y desde el zip limpio. Ojo al subir desde el iPhone: son 8 archivos más que seleccionar (dispatch, view-* y sheets-*); si falta uno, la caché atómica no activa la versión nueva y la anterior sigue sirviendo.

## Arquitectura Fase 1, Pasos 6 y 7 (aine-v42, 2026-12-11)

- Sin cambio visible ni de comportamiento: sigue la extracción incremental de `app.js` (de 2.774 a 2.487 líneas).
- Paso 6: `store.js` con carga/guardado, flujo de datos dañados, preferencias y el estado con `getState`/`setState`, como factory `createStore(ctx)`. Orden de arranque exacto: crear el store carga el estado y respalda el texto dañado antes que nada, las preferencias se cargan con `loadPrefs()` en el mismo punto de antes y `save()` sigue bloqueado mientras la decisión sobre datos dañados esté pendiente. `onLocalChange`/`notify` enlazan tarde con sync-ui/toast; en `app.js` queda un espejo local del estado y toda reasignación pasa por `setState`.
- Paso 7: `sync-ui.js` con el pegamento de cuenta/sync (runSync con conflictos y copia automática previa, hojas de auth/recuperación/borrado de nube, píldora de estado) como factory `createSyncUI(ctx)`, creado en el mismo punto del arranque; `sync.js` no se toca.
- Tests de módulos nuevos (2): datos dañados bloquean `save()` hasta decidir con respaldo del texto y preferencias con `calcOpen` conservado; sync-ui sin sesión es local, `runSync` no-op y errores 42501/404 clasificados. Un assert existente adaptado a la extracción (`corrupt.decisionPending`), mismo intent.
- `store.js` y `sync-ui.js` añadidos a `ASSETS` de ambos `sw.js` y al script `sync-aine-argent.sh`; `aine-data-v1` intacto. Caché `aine-v42`; 117/117 tests en verde en ambas copias y desde el zip limpio.

## Arquitectura Fase 1, Pasos 4 y 5 (aine-v41, 2026-12-11)

- Sin cambio visible ni de comportamiento: sigue la extracción incremental de `app.js` (de 3.354 a 2.774 líneas).
- Paso 4: `sheets.js` con el escudo anti-ghost-tap y open/close/chain/history + arrastre para cerrar, movidos verbatim sin mejorar nada en el mismo paso, como factory `createSheets(ctx)` con `render` y `consumeDayRefresh` inyectados; `chainToken` vive en el módulo y fuera solo se invalida con `bumpChainToken()`.
- Paso 5: `gestures.js` con la barra de pestañas y su cápsula, pulsación larga, filas deslizables y swipe de calendario (mes y semana), como factory `createGestures(ctx)`; de `sheets.js` solo depende por el escudo y `bumpChainToken` inyectados, la pestaña se lee/escribe con `getTab`/`setTab` y el swipe avisa con `onSwipeWeek`/`onSwipeMonth`, sin capturar estado.
- `currentTranslate` y `scrollTopSmooth`, puros y compartidos por hojas/gestos/app, pasan a `util.js` tal cual.
- Tests de módulos nuevos (2): el escudo de `sheets.js` consume solo el click fantasma tras abrir hoja y el toque real queda intacto; `gestures.js` sin DOM (swipeRow, supresión de click, swipe de calendario sin rejilla). Dos asserts existentes adaptados a la extracción con el mismo intent (límite del snippet del ghost-tap e indentación de la factory).
- `sheets.js` y `gestures.js` añadidos a `ASSETS` de ambos `sw.js` y al script `sync-aine-argent.sh`; `aine-data-v1` intacto. Caché `aine-v41`; 115/115 tests en verde en ambas copias y desde el zip limpio.

## Arquitectura Fase 1, Pasos 2 y 3 (aine-v40, 2026-12-11)

- Sin cambio visible ni de comportamiento: sigue la extracción incremental de `app.js` (de 3.493 a 3.354 líneas).
- Paso 2: `keypad.js` con el teclado de importe (HTML, rápidos aprendidos, repetición al borrar, teclado físico) como factory `createAmountKeypad({ getState, vibrate })`; los rápidos se leen del estado fresco en cada pintado, nunca de un objeto capturado.
- Paso 3: `toast.js` con toasts tipados y deshacer en cadena como factory `createToast(ctx)`, con `ctx = { getState, setState, save, render, closeSheet, bumpChain, vibrate }`; el círculo toast↔hojas/render se resuelve por inyección, sin imports circulares. `clearUndo()` sustituye a tocar la pila desde fuera (descarga de sync y evento `storage`); `snapshot`/`pushUndo` se exportan para importar/restaurar copia, que ya los usaban.
- Tests nuevos `tests/modules.test.mjs` (2) con DOM mínimo: deshacer tras reasignar el estado entero vuelve a la foto correcta y la cadena no resucita tras `clearUndo()`; los rápidos del teclado siguen al estado fresco. El temporizador del toast usa `unref` si existe para no retener Node en tests (en el navegador no cambia nada).
- `keypad.js` y `toast.js` añadidos a `ASSETS` de ambos `sw.js`; `aine-data-v1` intacto. Caché `aine-v40`; 112/112 tests en verde (los 110 anteriores más los 2 de módulos) en ambas copias y desde el zip limpio.

## Arquitectura Fase 1, Pasos 0 y 1 (aine-v39, 2026-12-11)

- Sin cambio visible ni de comportamiento: preparación y primera extracción de módulos, incremental y verificable.
- Paso 0: helper `tests/sources.mjs` que concatena las fuentes de interfaz (los tests ya no dependen de que todo viva en `app.js` ni de la disposición plana/con carpetas), test nuevo que cruza los imports reales contra `ASSETS` de `sw.js` y comprueba que todo asset existe, y script `sync-aine-argent.sh` (fuera del paquete) que sincroniza aine-plano → argent-pwa verificando cada archivo con `cmp`.
- Paso 1: `util.js` puro y sin estado con `$`, `esc`, `fmtDate`, `monthName`, `capFirst`, `reducedMotion`, `announce` e `ICON_PATHS`/`icon`, extraídos tal cual de `app.js`; import relativo válido en raíz y en `js/`, y `util.js` añadido a `ASSETS` de ambos `sw.js`.
- `aine-data-v1` intacto. Caché `aine-v39`; 110/110 tests en verde (los 109 anteriores más el de imports↔ASSETS) en ambas copias y desde el zip limpio.

## Meses con mayúscula inicial (aine-v38, 2026-12-11)

- Títulos de mes con la primera letra en mayúscula («Diciembre de 2026») en la navegación del Calendario y de Finanzas, en «El mes · …» de Hoy, en «Por categoría · …» y en las etiquetas/aria de la gráfica por meses. Dentro de frases sigue en minúscula por gramática («Turnos de diciembre», «El mes de diciembre, en claro»).
- Caché `aine-v38`; 109/109 tests en verde en ambas copias y desde el zip limpio.

## Pulido fino y perfeccionamiento (aine-v37, 2026-12-11)

- Hoy definitivo: cabecera con estado, bote de hoy/del mes, bolsa y vacaciones restantes, próximo pago como línea tocable, acciones rápidas jerarquizadas y empty cálido con salida clara.
- Feedback consistente: toast único con ✓ guardado / i aviso / ! revisar (nunca check verde en un error), duración por tipo y deshacer pausable.
- Semana útil: tipo, horario, horas, bote e impacto en bolsa, hoy evidente y acción rápida + para apuntar el bote de ese día sin salir de la semana.
- Menú Añadir contextual con frecuentes arriba y secundarias discretas («También puedes»).
- Listas: movimientos agrupados por día con ingreso/gasto/bote diferenciados (monedas ámbar para bote), swipe editar/borrar y vacíos con CTA.
- Sync transparente: píldora de estado visible en Hoy y Ajustes (sincronizado, en cola, sin conexión, problemas) con última sincronización en Ajustes.
- Precisión visual e interacciones: targets ≥44px, botones unificados, claro al nivel del oscuro, teclado numérico tabular y microcopy cercano sin textos técnicos.
- Caché `aine-v37`; 109/109 tests en verde en ambas copias y desde el zip limpio.

## Rediseño de interfaz (aine-v36, 2026-12-11)

- Hoy es dashboard del día: tipo de día con chip de estado, bote de hoy y del mes, bolsa, próximo pago y acciones rápidas visibles (Cerrar el día, Apuntar bote, Apuntar turno, Gasto); día en blanco con mensaje útil.
- Onboarding guiado en 3 pasos (dinero, jornada, vacaciones) con explicación de cada dato y campos limpios sin botones ±.
- Empty states humanos con CTA en Finanzas, Calendario, búsqueda y año; mes en blanco en Calendario con acciones directas.
- Finanzas: Entra/Sale diferenciados por color y punto, «sin fijar · toca para fijarlo» en píldora ámbar, movimientos agrupados por día con icono de tipo y swipe editar/borrar.
- Calendario: etiqueta de estado en cada celda (Libre, Vacac., Festivo…) más barra de estado, hoy con doble anillo reforzado, semana con chip de tipo denso y leyenda discreta.
- Navegación: pestaña activa con más peso, barra con contraste reforzado en claro, menú Añadir contextual según pestaña con frecuentes arriba, buscador en píldora menos invasivo y toasts con check de confirmación.
- Pulido: cards con más profundidad en claro, contraste tipográfico, radios y targets consistentes. Identidad intacta: dark principal, silver contenido, premium iOS.
- Caché `aine-v36`; 108/108 tests en verde en ambas copias y desde el zip limpio.

## Cuenta completa y pasada de detalle (aine-v35, 2026-12-11)

- «He olvidado mi contraseña» en Entrar: correo de recuperación, enlace que vuelve a Áine y hoja de contraseña nueva; el token de confirmación ya no se queda en la URL.
- Al volver a primer plano se comprueba la nube aunque no haya cambios locales (freno de 30 s): editar en otro aparato se descarga sin reabrir.
- «Borrar mis datos de la nube» en Ajustes: borra la fila de Supabase y cierra sesión; lo local queda intacto.
- Conflicto en ambos sentidos: si ambos aparatos editaron, lo que se pisa queda antes en la copia automática previa, también cuando gana lo local; un reloj adelantado ya no bloquea la sincronización. Refresco de sesión deduplicado y consciente de otras pestañas; peticiones con timeout.
- Interfaz: toast sobre las hojas, menú contextual arrastrable sin cancelación, descarga de sync cierra la hoja obsoleta, barra coherente al arrastrar a Añadir, detalle apilado en Hoy/Añadir, nombres accesibles en pagos, importe anunciado, semántica de pestañas válida, contraste de gráfica/etiqueta, deshabilitados visibles, foco en búsqueda, festivo local escapado y cifras que no se truncan.
- Modelo: previsión respeta «el bote cuenta como ingreso» apagado, editar el bote no mueve la pata de cuenta, una colección dañada no vacía el resto del estado y los enlaces colgantes se sueltan al importar.
- Caché `aine-v35`; 107/107 tests en verde en ambas copias y desde el zip limpio.

## Ghost tap del botón Añadir (aine-v34, 2026-12-11)

- Al soltar en el + la hoja «¿Qué apuntas?» se abría en pointerup y el click sintético posterior caía sobre la fila bajo el dedo (Ingreso/Transferencia), encadenando otra hoja sin tocarla. Escudo anti-ghost-tap en captura: consume solo ese primer click si llega pronto y cerca del punto de suelta; el siguiente toque real funciona.
- Mismo escudo para hojas abiertas con el dedo aún abajo (pulsación larga), arrastre de hoja capturado y cambio de pestaña desde la barra; encadenar desde una fila no hereda escudo.
- Modal desde el primer instante: raíz de hojas a pantalla completa, fondo sin toques e inerte también durante la salida de la hoja.
- Caché `aine-v34`; 101/101 tests en verde en ambas copias y desde el zip limpio, con simulación del escenario del vídeo.

## Permiso de tabla Supabase (aine-v33, 2026-12-11)

- La tabla aine_data existía pero sin grant para el rol authenticated: PostgREST devolvía 42501 «permission denied» y Áine lo clasificaba como tabla ausente. SQL actualizado con grant select/insert/update/delete a authenticated y recarga de esquema; el error 42501 ahora se muestra como falta de permiso.

## Cuenta y sincronización con Supabase (aine-v32, 2026-12-11)

- Cuenta opcional por correo y contraseña (API REST de Supabase Auth, sin SDK): sesión persistente, refresco de token, cerrar sesión en Ajustes y «Entrar con mi cuenta» en la bienvenida para recuperar datos en otro aparato. Sin cuenta, Áine sigue local como siempre.
- Tabla `public.aine_data` (una fila por usuario, `data` jsonb) con RLS: cada persona solo lee/escribe su fila (`auth.uid() = user_id`). SQL de creación en `aine-supabase.sql` (fuera del paquete).
- Sincronización: al entrar, nube más nueva se descarga y nube vacía recibe lo local; cada guardado sube con debounce de 1,5 s; sin conexión queda en cola con reintento creciente y al volver la red. Conflictos: gana el `updated_at` más reciente, avisando y guardando antes copia automática de lo local.
- CSP permite solo el dominio del proyecto Supabase; el service worker no cachea la API. Importación/exportación intactas.
- Caché `aine-v32`; 99/99 tests en verde en ambas copias y desde el zip limpio (6 nuevos de auth/sync simulados).

## Importación de la copia real de Argent (aine-v31, 2026-12-11)

- La exportación real de Argent trae `settings` como tabla de una sola fila (`[{...}]`), no como objeto: el importador acepta esa forma exacta sin aflojar la validación (lista vacía, varias filas o filas no-objeto se siguen rechazando enteras).
- Campos propios de Argent reconocidos tal cual: `refMinutesPerDay`, `salaryNetCents`, `boteCountsAsIncome` (1/0) y `vacationDaysYear`; colección `horas`; cuentas con `kind`; turnos con `kind` seguido/partido/vacaciones, `planned` y `start1/end1`; movimientos enlazados con `boteEntryId`/`recurringId`+`recurringPeriod`; pagos fijos con `endsOn` y `createdAt` en epoch ms.
- Verificado importando la copia real de Adri: Banco 1.115,15 €, bote 2026 11.232,80 € en 190 días, bolsa −1 h, vacaciones 2027 49 días, previstos 12–13 dic sin confirmar e invariantes en verde.
- Caché `aine-v31`; 93/93 tests en verde en ambas copias y desde el zip limpio.

## Legibilidad fina y documentación (aine-v30, 2026-12-11)

- Textos secundarios +1 px: tira de semana (letra 13 px, meta 12 px), «sin fijar», detalles de fila, leyenda, etiquetas de mini-estadísticas y gráficas, ayudas de campo y contadores. Sin tocar cifras ni bloques de Inicio, que sigue cabiendo de un vistazo, y sin solapes nuevos.
- Asomo bajo la barra flotante intencional: el contenido se funde hacia el fondo (scroll-edge tipo iOS) en vez de cortarse contra la barra; sin capturar toques, respetando transparencia reducida y colores forzados.
- README al día (92 pruebas) y este CHANGELOG ordenado de más reciente a más antiguo, sin secciones repetidas.
- Caché `aine-v30`; 92/92 tests en verde en ambas copias y desde el zip limpio.

## Auditoría completa contra Argent (aine-v29)

- Solapes de Ajustes corregidos: título/detalle de fila en bloque sin `<br>` fantasma, detalle que envuelve sin pisar importe ni interruptor, barra compacta opaca, margen inferior 224px como Argent, interruptor 64×32 con pomo 28 y recorrido 28, sin filas de cuenta en Ajustes (viven en Hoy/Finanzas).
- iPhone: fila de pago envuelve a ≤430px, chips de categorías a 44px, papelera 44×44, etiquetas de gráfica y cifras sin partirse, toast bajo las hojas, pie de hoja fijo.
- Modelo: bote pendiente suelta patas conservando el dinero, IDs duplicados desambiguados, normalize no vacía estados grandes, import rechaza colecciones no-lista y `accounts:[{}]`, numéricos en texto coherentes, método desde cuentas reales, categorías deduplicadas normalizadas, topes y tipos validados, filas sin fecha toleradas, sin cero negativo.
- 92/92 tests en verde en ambas copias.

## Auditoría de modelo y datos (2026-12-11)

- La versión actual (schemaVersion 2) ya no se marcaba como «datos dañados» al recargar, que bloqueaba todos los guardados; solo una versión futura de verdad conserva el texto original y espera decisión.
- Importación reconciliada sin tocar el saldo: patas de bote que no suman (manda el dinero en cuentas), gasto u otro día enlazado como pata, un movimiento apuntando dos pagos, transferencia huérfana o descuadrada, copia con BOM y céntimos con decimales en texto.
- Pago fijo con meses apuntados ya no puede cambiar de gasto a ingreso (al recargar se desapuntaba solo y se podía apuntar dos veces); la lista de pagos del mes sale del modelo y respeta el ancla; Efectivo/Banco son papeles únicos al cambiar el tipo de cuenta.
- Sin sitio en el almacenamiento, deshacer y los ajustes directos revierten en memoria en vez de fingir guardado; lo guardado en otra pestaña manda y limpia el deshacer viejo.
- `pendingPayments` ya no entra en bucle infinito en diciembre de 9999 ni inventa vencidos del año 0000; service worker acotado a su propia caché (`aine-v28`) y watchdog de arranque sin bucle de recarga.
- 82/82 tests en verde en ambas copias.

## Auditoría interfaz, animaciones y accesibilidad (2026-12-11)

- Celda del calendario con horas y bote a la vez ya no recorta el importe; importes largos (112,5 €, 112,55 €) caben enteros en la celda y en la tira de semana.
- Bote pendiente en la vista de semana con contraste real sobre el pastel (antes ámbar sobre rosa: 1,1:1 en oscuro).
- Gestos: toque en la cabecera de una hoja sin desplazamiento residual, menú contextual arrastrable hacia abajo, filas deslizables con flick tipo Mail, cierre al tocar fuera y sin filas muertas al salir el ratón.
- Foco: al guardar desde una hoja vuelve a la celda/fila equivalente tras el repintado; barra de pestañas con flechas/Home/End; segmentados y chips como grupos con nombre; teclado de importe etiquetado y sin anuncios por dígito.
- Barra compacta con la lupa a la derecha, salida deslizándose y estado correcto al cargar con scroll restaurado; semana, Finanzas, vista Mes/Semana y salto de mes con animación en la dirección correcta.
- Pantallas estrechas/anchas y texto grande: cifras que no desbordan su tarjeta, rejillas `minmax(0,1fr)`, pagos que envuelven sin salirse y barra compacta alineada en ancho grande. CSS `color-mix` dentro de `@supports` (había una llave suelta).
- Caché `aine-v28`; regresión UI nueva en ambas copias.

## Hojas fijas sin desplazamiento horizontal (2026-12-11)

- Todas las hojas y menús contextuales anclados con `left:0;right:0;margin-inline:auto` y ancho `min(672px,100%)`, sin depender de `left:50%`, `translateX(-50%)` ni `100vw` (que en el webview de iPhone desplazaba la hoja y cortaba título y etiquetas).
- Entrada, salida y arrastre para cerrar solo con `translateY`; al asentarse la hoja queda exactamente centrada.
- Sin desbordamiento lateral: `overflow-x:clip` en html/body, hoja con `overflow-x:hidden` y scroll vertical propio, fondo bloqueado, rejillas e inputs con `minmax(0,1fr)`/`min-width:0`.
- Caché `aine-v27`; 77/77 tests en verde en ambas copias.

## Animaciones igualadas a la especificación de Argent (2026-12-11)

- Curvas exactas de Argent: spring `cubic-bezier(.32,.72,0,1)` (asienta sin rebotar), spring-soft `cubic-bezier(.34,1.25,.4,1)` (pelín de muelle) y ease-out `cubic-bezier(.22,.9,.3,1)`.
- Hojas y menús emergen 72 px con fundido en 0,55 s y salen en 0,3 s; arrastre para cerrar con umbrales de Argent (110 px o 45 px con velocidad) y vuelta con muelle de 0,45 s.
- Swipe de mes/semana sin seguir al dedo (umbral 42 px, entrada de 26 px), filas con clamp duro y asentamiento por mitad, toast 4 s/7 s con Deshacer, gráficas 0,85 s en cascada de 35/45 ms, teclado con hundido 0,92 y latido de cifra 1,022, cascada de tarjetas solo en la primera apertura de cada pestaña.
- Caché `aine-v26`; 76/76 tests en verde en ambas copias y desde el zip limpio.

## Animaciones premium iOS (2026-12-10)

- Muelles con rebote sutil y asentamiento suave en barra, segmentados, interruptor, hojas, menús, toast, filas y calendario; curvas iOS (`cubic-bezier(.32,.72,0,1)`) en páginas y hojas, que ahora entran deslizando desde abajo del todo.
- Continuidad gesto→animación: cierre de hoja según velocidad del dedo, vuelta con muelle, rubber-band en filas deslizables, cápsula siguiendo el dedo sin transición y viajando con muelle al soltar.
- Sin cascada de tarjetas al cambiar de pestaña (cifras inmediatas), gráficas en cascada leve, importe del teclado con micro-muelle. Solo transform/opacity, `will-change` solo durante el gesto y reduced-motion respetado. Caché `aine-v25`.

## Paridad barra y Finanzas con Argent (2026-12-10)

- Barra: cápsula activa a 11 px del borde (6 de padding + 5 dentro de la pista de 58), ya no se ve el óvalo desplazado; cálculo de ancho/posición contra la pista real (`clientWidth` menos padding, origen en 6), escala 1,05 al arrastrar y muelle de 560 ms `cubic-bezier(.34,1.25,.4,1)`. Pestañas con gap 4, etiquetas 11 px/1 y Añadir de 35 px como en Argent.
- Finanzas: sin botón Hoy en la navegación de mes (Calendario lo conserva), mes capitalizado a 16 px semibold con chevron y salto de mes al tocarlo. Tarjeta del mes radio 30 sin barras Entra/Sale: detalle «Ingresos apuntados · bote cobrado (aparte de tu nómina)» con variantes si el bote está apagado o sin cobrar, Sale atenuado, Queda con separador y previsión de bote (media por día trabajado × previstos restantes + bote actual) solo cuando hay datos.
- Cuentas: total 48 px, filas de 56 radio 16 y «+ Otra cuenta» centrada de 48 px; botones Gasto/Ingreso/Mover de 64 px radio 24.
- Vista previa sembrada v4 con los datos de diciembre de Argent (Banco 1.115,15 € confirmado, Efectivo 0,00 € sin fijar, bote histórico 210,60 € sin patas, Coche 327,35 € apuntado el día 5 sin descuadrar el saldo) y arranque en Finanzas; la PWA real sigue vacía.
- Caché del service worker subida a `aine-v24`; 75/75 tests en verde en ambas copias.

## Sombra de la barra igual a Argent (2026-12-10)

- Sombra del contenedor flotante idéntica en oscuro y claro (`0 18px 44px rgba(0,0,0,.52)` + filete interior), como en el Argent del espacio; fuera la sombra clara más suave que la diferenciaba.
- Velo de la cápsula activa en claro exacto `rgba(60,60,67,.13)`; cápsula sin sombra exterior, solo realce interior; márgenes laterales de 12 px y sombra del botón Añadir a .35.
- Caché del service worker subida a `aine-v23`.

## Paridad con Argent guardado y recalibración (aine-v22, 2026-12-10)

- Medidas y colores tomados del espacio Argent como fuente de verdad: márgenes de 16 px, título de 34 px, lupa y navegación de mes de 44 px, segmentado de 50 px, tarjeta de calendario radio 28, celdas de 56 px radio 16 con número de 24 px/14 px y meta de 11–12 px, pastel trabajado `#dbb3a9` y libre `#b1c9b4`, celda sin estado `surface2` al 40 %, barra con cápsula de 32 px solo tras el icono, iconos Lucide de 22 px, etiquetas de 11 px y Añadir de 35 px.
- Caché del service worker subida a `aine-v22`; 74/74 tests en verde en ambas copias.
- Adri vio la vista previa «súper grande»: proporciones recalibradas a la captura real de Argent en iPhone (~393 pt): cabecera 34 px, segmentado de 44 px, flechas/Hoy de 48 px con título de 17 px, celdas de 68 px radio 17 con número de 17 px y meta de 12,5–13 px, leyenda de 12,5 px, barra radio 34 con iconos de 23 px, etiquetas de 11,5 px, Añadir de 42 px y cápsula de 34 px solo tras el icono.
- Caché del service worker subida a `aine-v22`; 74/74 tests en verde en ambas copias.

## Calendario igual a Argent (2026-12-10)

- Consolidado el CSS del calendario en una sola definición (fuera las capas contradictorias de 66 px): celdas de 84 px radio 20, número 19 px, horas/importe/Libre a 14–15 px legibles, navegación con flechas de 54 px y título de 19 px, leyenda «Día libre» a 14 px.
- Barra inferior con proporciones de Argent: más alta (radio 38), iconos de 26 px, etiquetas de 13 px, Añadir de 46 px y cápsula de 40 px solo tras el icono, sin sombra cuadrada.
- Vista previa (`aine-preview.html`) sembrada con los datos de diciembre de la captura de Argent para comparar en igualdad; la PWA real sigue arrancando vacía.
- Caché del service worker subida a `aine-v19`; 74/74 tests en verde.

- Navegación de mes fuera de la tarjeta (flechas circulares, «diciembre de 2026» en minúscula, Hoy píldora) y leyenda también fuera.
- Solo días del mes actual, con huecos vacíos: sin días de meses vecinos.
- Celdas altas muy redondeadas teñidas enteras en pastel, con horas e importe dentro («8 h», «58,9 €») o la palabra «Libre»; días sin estado oscuros con punto discreto.
- Hoy con número blanco en círculo negro y doble anillo; previsto rayado oscuro con borde discontinuo.

## Lo mejor de Grok, ChatGPT y Claude (2026-12-10)

### Hecho
- Festivos nacionales + Comunitat Valenciana 2026–2030 por reglas (2028–2030 estimados hasta el DOGV), locales editables en Ajustes con municipio y aviso de año no cargado. Las Fiestas de Benidorm ya no vienen hardcodeadas sin verificar: añádelas como festivos locales si quieres.
- Copia de seguridad fiable en iPhone: compartir archivo con `navigator.share`, fallback de descarga, `persist()`, aviso en Hoy si la copia tiene más de 30 días e input de importación fuera de Ajustes.
- Datos corruptos: no se sobrescribe nada hasta decidir; respaldo con marca de tiempo y exportación del texto original.
- Service worker atómico versionado (`aine-v16`), cache-first, aviso de nueva versión con actualización controlada y sin borrar cachés ajenas.
- Pantalla de rescate ante errores, watchdog de arranque y CSP por meta.
- Modelo: `crypto.randomUUID`, constantes centralizadas, `schemaVersion` 2 con migraciones, `assertInvariants`, interruptor de bote como ingreso sin descuadre, metadatos de turno conservados, cerrar el día sin pisar vacaciones/baja/festivo, vacaciones por rango con confirmación y modo laborables/naturales, pagos fijos con frecuencia e importe real al apuntar, cambio de día, historial de hojas, pestañas múltiples, búsqueda ordenada con «ver más», rendimiento y formato es-ES.
- UX/accesibilidad: semana navegable, pagos accesibles sin swipe, bolsa editable, resumen por categoría con filtro, renombrar/reasignar categorías, ajustes con guardado inmediato, contraste y textos revisados, manifest con shortcuts, deshacer de 8 s pausable e indicador de almacenamiento.
- Tests del modelo y de UI en el paquete (`tests/` dentro del zip): 72/72 en verde en ambas copias, verificados en limpio con `node --test tests/model.test.mjs tests/ui.test.mjs` (sin navegador ni DOM; los de UI leen los archivos del proyecto).
- README 100 % Áine: sin rutas `argent-pwa`, con `theme-boot.js`/`boot.js`/`CHANGELOG.md`, festivos 2026–2030 con locales editables, comandos reales de local y tests, publicación Áine y checklist QA de iPhone.
- Accesibilidad residual: cápsula con `tablist`/`tab`/`aria-selected` y panel `tabpanel`, hojas con focus trap y devolución de foco, teclado de importes con `aria-label` por tecla, y `#announcer` al cambiar de mes y en import/export/ajuste de cuenta.
- Copy de previsión visible en Hoy: el cierre es estimación (media de bote del mes × turnos previstos restantes), no dato contable.
- Festivos: aviso claro fuera de 2026–2030 y 2028–2030 marcados como estimados pendientes del DOGV.

### Parcial
- Barra de estado en modo claro y Dynamic Type de iOS: limitaciones conocidas de la PWA.
- Pendiente de probar en el iPhone de Adri: compartir copia, actualización del service worker, gesto atrás con hojas encadenadas, modo avión y sensación visual fina.

### No hecho (a propósito)
- Presupuestos, objetivos, notificaciones, estadísticas nuevas e IndexedDB (propuestas de ChatGPT): romperían la sencillez y la paridad con Argent. Plan documentado: si el uso de almacenamiento supera el 70 % de forma sostenida, migrar a IndexedDB con migración verificada; presupuestos/objetivos solo si Adri los pide.
- Refactor de `app.js` en módulos: riesgo alto sin beneficio visible; se hará por partes si el archivo sigue creciendo.

## aine-v208 · auditoría v206/v207: seq E2E, cuentas, importado y hojas

- Hecho: el seq E2E ya no se quema antes de subir: se sella en meta solo tras una subida confirmada, así una subida fallida no convierte la nube anterior en un falso «replay» (si la respuesta se pierde pero la subida llegó, el seq mayor de la nube se adopta al leerla). Test primero en rojo (`tests/v208.test.mjs`, 6 casos).
- Hecho: cambiar de cuenta en el mismo aparato limpia todo lo heredado de la anterior —frase, sesión y sobre E2E con su código de recuperación, bandera de cifrado, seq, oferta de cifrado pendiente y marca de importado— y el material E2E en memoria lleva dueño: nunca cifra lo de una cuenta con la frase de otra.
- Hecho: importar/restaurar una copia ya no la sella como edición nueva (guardado sin sello: las filas conservan sus marcas y no nacen tombstones contra lo actual) y queda marcada como pendiente de decisión: la siguiente sync pregunta qué copia manda, con copia previa de la sustituida, en vez de ganar a la nube o fusionarse en silencio. Deshacer la importación no quita la marca: preguntará una vez, por seguridad.
- Hecho: editar durante la copia automática previa de una descarga o de una fusión ya no se pisa: se redecide con la edición dentro. Editar con la hoja «¿Qué datos mandan?» abierta también re-pregunta en vez de aplicar la elección sobre datos cambiados.
- Hecho: las hojas de día y dinero ya no cierran como guardado cuando `save()` falla: el cierre va condicionado al resultado de `dispatch` (como ya hacía importar CSV) y la hoja sigue abierta con lo tecleado; el aviso de error y la restauración del estado ya existían.
- Parcial: verificación en Node/Chromium; falta veredicto iPhone de Adri. Los menús contextuales sin tecleado (desapuntar, omitir) siguen cerrando al tocar, pero sin toast de éxito y con el aviso de error si guardar falla. Quedan de la auditoría, con su OK/diseño aparte: C2/C3/C5 y restore de tecleados que pisa reseteos.
- No hecho: ledger sin activar; registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.
