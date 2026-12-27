<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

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
