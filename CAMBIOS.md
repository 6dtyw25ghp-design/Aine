<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v322

## Riesgo 2: el logout no borra la intención E2E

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

# Cambios · aine-v321

## Riesgos 1 y 4: transferencia atómica y sync sin atasco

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

# Cambios · aine-v320

## Auditoría UI: texto grande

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
