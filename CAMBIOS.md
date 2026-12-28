<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v311

## Fase 1: gráfico con mes y corte separados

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
