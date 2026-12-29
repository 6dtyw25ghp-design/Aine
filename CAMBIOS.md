<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v314

## Fase 4a: ledger fuera del runtime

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

# Cambios · aine-v313

## Fase 3: Finanzas operativa e Informes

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

# Cambios · aine-v312

## Fase 2: cifras y textos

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
