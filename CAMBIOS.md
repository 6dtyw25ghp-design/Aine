<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v310

## CAS rollout: localStorage obsoleto en WebKit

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

# Cambios · aine-v309

## Calendario siempre con relleno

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

# Cambios · aine-v308

## Aviso de copia estrecho sin desborde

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

# Cambios · aine-v307

## WebKit: contenido bajo el pliegue visible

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

# Cambios · aine-v306

## Estrecho 195 con fuentes anchas: Finanzas y Ajustes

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

# Cambios · aine-v305

## Márgenes CI con fuentes anchas

Hecho:
- Rejilla de acciones rápidas con columna ancha para
  «Transferencia» y guarda anti-desborde horizontal en estrecho,
  tras los rojos E2E de GitHub Actions con fuentes Linux.

Parcial:
- Veredicto iPhone y verde completo de Actions pendientes.

# Cambios · aine-v304

## Resúmenes solo con lo ocurrido y workflows copiados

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
