<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v278

## Llave suelta en Datos y CSV bancario por concepto (2026-12-26)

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

# Cambios · aine-v277

## Segmentado Apariencia sin partir (cierre animaciones)

- **Hecho:** la regla v276 apuntaba a `.seg` y el segmentado real es
  `.segmented`, así que «Oscuro/Sistema» aún se partía a texto grande
  en la captura a mitad de push. Ahora nowrap en `.segmented`, ancho
  `min(248px,68vw)` en filas de Ajustes y fuente acotada por ancho.
  Test en rojo primero (`tests/v277.test.mjs`).
- **Parcial:** veredicto en iPhone pendiente. Nada «verificado en iPhone».
- **No hecho:** cifras, sync, Supabase/SQL, formato, ledger,
  tombstones, scripts, workflows reales, barra YouTube/trisquel.

# Cambios · aine-v276

## Ghosting push/pop (vídeo iPhone) + Mi dinero tocable (Adri)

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

# Cambios · aine-v275

## Animaciones revisadas todas (Adri: «van un poco mal»)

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

# Cambios · aine-v274

## Revisión exhaustiva: UI, accesibilidad y código (Adri)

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

# Cambios · aine-v273

## Revisión exhaustiva: datos (Adri)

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

# Cambios · aine-v272

## 2026-12-26

- **Hecho:** documentación honesta y al día tras la revisión exhaustiva: PRUEBAS-MANUALES ya describe Hoy con «Puedes gastar» héroe, día con bote pendiente como trabajado, bolsas 95/49 naturales, Resumen del año, índice de Ajustes, modo claro y pulsación larga del «+»; README dice que Pages sirve solo dist/, que el build calcula su propio grafo, que sin cuenta los datos viven en IndexedDB con espejo y que el aviso de copia antigua no salta con sesión de sincronización; fuera el comentario caducado del workflow CI preparado y RESULTADOS marcado como histórico de v237.
- **Hecho:** los tres E2E que la v270 dejó en rojo, corregidos por
  causa: importe de la hoja protagonista a 390 sin dejar de acotar por
  ancho, fuera el relleno fantasma de 84px que empujaba el teclado a
  375×667 (Fecha/Nota visibles y teclado entero sin scroll) y el E2E
  de animaciones espera el cristal apagado durante el plegable.
- **Parcial:** veredicto en iPhone y WebKit siguen pendientes; nada declarado «verificado en iPhone».
- **No hecho:** sin tocar cifras, formato, sync, Supabase/SQL, cifrado, ledger, tombstones, scripts viejos ni workflows reales (la copia manual de los preparados sigue siendo de Adri).

# Cambios · aine-v271

## 2026-12-26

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
