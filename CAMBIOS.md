<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v319

## Auditoría: IndexedDB, espejo y rescate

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

# Cambios · aine-v318

## Auditoría nocturna: defectos reales corregidos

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

# Cambios · aine-v317

## Fase 4d: CSS unido por secciones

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

# Cambios · aine-v316

## Fase 4c: model.js dividido con fachada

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

# Cambios · aine-v315

## Fase 4b: tests por función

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
