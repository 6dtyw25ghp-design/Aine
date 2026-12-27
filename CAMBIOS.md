<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v287

## Banda superior siempre opaca (Adri: degradado en v286)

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

# Cambios · aine-v286

## Revisión finita tras v285: degradado completo y año nuevo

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

# Cambios · aine-v285

## Degradado superior fuera (Adri: «Se sigue viendo degradado»)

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

# Cambios · aine-v284

## Fecha de Hoy sin sombra encima + resumen mensual (Adri)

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

# Cambios · aine-v283

## Revisión finita tras v282 (Adri: «Más cosas a mejorar?»)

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

# Cambios · aine-v282

## Duplicados anotados fuera (Adri: «Quita los duplicados anotados»)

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

# Cambios · aine-v281

## Guardado durable de sync (2026-12-26)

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

# Cambios · aine-v280

## Tanda finita de auditoría fresca: datos, gestos e interfaz (2026-12-26)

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
