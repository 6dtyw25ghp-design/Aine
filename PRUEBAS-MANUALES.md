# Pruebas manuales de Áine (estado aine-v319)

Checklist para probar a mano lo que los tests automatizados no pueden
certificar. Marcar solo lo probado de verdad en el aparato indicado:
que la suite Node, tsc o el E2E en Chromium estén en verde **no**
marca ninguna casilla de iPhone, VoiceOver ni WebKit.

## v313 · Fase 3 Finanzas e Informes (pendiente veredicto iPhone)

- [ ] Finanzas: balance compacto, Puedes gastar/saldos, movimientos,
      pagos, categorías e Informes al final; texto grande sin cortes.
- [ ] Informes entra con push iOS y vuelve con botón y gesto atrás;
      resumen anual, gráfico, ingresos por tipo y categorías del año.

## v311 · Fase 1 gráfico (pendiente veredicto iPhone de Adri)

- [ ] Finanzas → Informes → Ingresos y gastos · 6 meses: el mes actual suma
      lo ocurrido después del día 15 y no suma movimientos futuros.
- [ ] Al ver un mes pasado, el gráfico termina en ese mes y sus
      cifras están completas.

## v303 · arranque al apoyar (pendiente veredicto iPhone de Adri)

- [ ] iPhone desde el icono: tocar Calendario/Finanzas/Ajustes y
      soltar despacio: la pantalla cambia al apoyar, no al soltar.
      Arrastrar la barra a otra pestaña cambia a esa; arrastrar
      fuera en vertical o mantener pulsado vuelve a la de partida.
      Añadir: tap abre menú al soltar, pulsación larga abre Bote.
- [ ] Plegables (semana, resumen del año, filtros): abren/cierran
      al apoyar; empezar scroll desde el título no lo deja cambiado.
- [ ] Push/pop de Ajustes, buscar, segmentados y chips responden
      al apoyar; arrastrar fuera cancela. Guardar/borrar/switches
      siguen respondiendo al soltar, como siempre.
- [ ] Tick suave al tocar pestañas/plegables/segmentados; apagar
      «Vibración suave» en Apariencia lo quita.
- [ ] Tema claro: al abrir desde el icono el splash ya no sale
      negro. Calendario: «los 95 días libres van aparte de
      vacaciones». Cerrar el día enseña el bote pendiente antiguo.
- [ ] Filas «Fluidez» (Ajustes → Avanzado → Diagnóstico) tras
      abrir Hoy/Calendario y un plegable: dedo en pantalla aparte,
      dedo→handler pequeño, DOM→paint y primer frame reales.

## v302 · auditoría final (pendiente veredicto iPhone de Adri)

- [ ] iPhone desde el icono, texto grande: celdas de Calendario y
      Tu semana con bote de 3 cifras y turno previsto con minutos o
      partido: importe y horario enteros en líneas, nada cortado.
- [ ] VoiceOver: «Mi dinero» se anuncia una sola vez; swipe de
      fila abierto y abrir otra fila deja la primera cerrada para
      VoiceOver/teclado; toast tras hoja modal no se alcanza salvo
      «Deshacer».
- [ ] Enlace de recuperación del correo: abre contraseña nueva;
      enlace de confirmación solo confirma. Dentro de un iframe
      solo se ve el aviso, sin sincronizar.
- [ ] Cifrado: activar, recargar antes de subir y desbloquear con
      frase errónea (no sube nada), con la frase y con el código.
- [ ] Fluidez general y barra/degradado como en v301; si algo va
      mal, pasar las filas «Fluidez» de Ajustes → Avanzado →
      Diagnóstico tal cual.

## v298 · animaciones iOS (Adri: «Vuelve a las animaciones de iOS»)

- [ ] iPhone desde el icono, texto grande: push a subpantalla
      de Ajustes y atrás con botón, con gesto completo y
      cancelando a mitad; la página sigue el dedo 1:1, la de
      debajo entra con paralaje y velo, sin escala ni salto.
- [ ] Pestañas seguidas: cambio inmediato, solo viaja la
      pastilla de la barra; arrastrar la barra y soltar.
- [ ] Añadir y hojas encadenadas, menú contextual, cerrar
      arrastrando y cancelar el arrastre; día Anterior/Siguiente.
- [ ] Segmentado Mes/Semana, switches, plegables y Tu semana,
      swipe de fila y de mes, toast, título compacto al hacer
      scroll, press en botones/filas (sin ripple ni encoger).
- [ ] Si algo no va fluido o no es igual a iOS: decir qué
      gesto exacto y pasar las filas «Fluidez» de Ajustes →
      Avanzado → Diagnóstico tal cual.

## v295 · sonda coherente y prewarm

- [ ] iPhone desde el icono: pestañas seguidas, Añadir, push a
      Avanzado/Dinero y atrás. Fluidez debe mostrar filas v295
      con origen, cache hit/miss, nodos y componentes que suman
      el primer frame; ninguna fila vieja con ceros.
- [ ] Si sigue con lag: pasar tal cual las filas nuevas de
      Ajustes → Avanzado → Diagnóstico → «Fluidez».

## v294 · primer frame sin espera

- [ ] iPhone desde el icono: pestañas seguidas, Añadir, push a
      Dinero y atrás; la respuesta al soltar debe ser inmediata.
- [ ] Si sigue con lag: Ajustes → Avanzado → Diagnóstico →
      «Fluidez» y pasar las filas nuevas (dedo→handler y
      handler→frame) tal cual.

## v293 · fluidez arquitectónica

- [ ] iPhone desde el icono, texto grande: abrir cada subpantalla
      de Ajustes y volver con botón y gesto; cancelar el gesto a
      mitad. Sin espera muerta ni tirón al arrancar.
- [ ] Pestañas Hoy/Calendario/Finanzas/Ajustes seguidas y tras
      unos segundos en reposo; Añadir y hoja del día; plegables
      Tu semana, gráfico y categorías de Finanzas; segmentados
      Mes|Semana y Apariencia.
- [ ] Si algo sigue sin ir fluido: Ajustes → Avanzado →
      Diagnóstico → «Fluidez» y pasar esas filas tal cual.

## v292 · abrir sin lag (vídeo v291: vacío negro y tirones)

- [ ] Ajustes → Turnos y bote / Dinero / Cuenta: la vista anterior se
      ve debajo durante todo el push, sin vacío negro ni recorte.
- [ ] Atrás con botón y gesto: sin salto al soltar; cancelar a mitad
      vuelve suave.
- [ ] Añadir, hoja del día y formularios: la hoja arranca al tocar,
      sin espera muerta ni salto a mitad de recorrido.
- [ ] Cambio de pestaña: la pastilla viaja sin frenarse al repintar.

## v291 · atrás con scroll y hojas

- [ ] En una subpantalla de Ajustes con scroll, «‹ Ajustes» sigue visible en la barra compacta y vuelve.
- [ ] En la raíz, arrastrar desde el borde izquierdo no hace nada.
- [ ] Hoja del día: Anterior/Siguiente desliza en su dirección; encadenar Añadir → formulario sin parpadeo del fondo.

## v290 · animaciones iguales a iOS nativo

- [ ] Atrás con botón y con gesto de borde en Ajustes → Apariencia:
      la vista anterior se ve debajo con paralaje, al soltar no hay
      salto y cancelar el gesto a mitad vuelve suave.
- [ ] Hojas: Añadir abre/cierra y se arrastra abajo con la velocidad
      del dedo; menú contextual y confirmaciones sin tirón.
- [ ] Barra: arrastre entre pestañas, flick y pulsación larga en
      Añadir (Bote de hoy) fluidos, pastilla sin salirse.
- [ ] Plegables (Tu semana, Finanzas, Ajustes), segmentados
      Mes|Semana y Apariencia, interruptores y swipe de mes/filas
      sin saltos ni duplicados.

## v289 · animación del título al scroll

- [ ] iPhone desde el icono, texto grande: en Finanzas y Hoy,
      scroll lento y rápido arriba/abajo sin hueco sin título,
      sin título grande y compacto plenos a la vez y sin recorte
      al volver arriba; el fundido sigue al dedo.
- [ ] Cambio de pestaña con scroll (Finanzas abajo → Hoy y al
      revés): la compacta no sale sobre el título nuevo.
- [ ] Sin degradado superior en reposo ni con scroll (v288).

## v288 · degradado superior sin reinstalar

- [ ] iPhone desde el icono (sin reinstalar otra vez), oscuro y
      claro: Hoy y Finanzas sin degradado arriba en reposo y con
      scroll; la compacta entra del color de la página.
- [ ] Si sigue el degradado: Ajustes → Avanzado → Diagnóstico →
      «Borde superior» y pasar esa fila tal cual (versión,
      standalone, safe-area, #top-edge, elementFromPoint).

## v286 · degradado y Año Nuevo

- [ ] iPhone instalada, oscuro: fecha de Hoy y título compacto de
      Finanzas sin degradado en reposo y con scroll.
- [ ] Madrugada tras turno nocturno: Añadir → Cerrar el día/Bote
      abren el día del turno, no el nuevo.

## Antes de empezar: datos y cuenta

- [ ] Probar con datos ficticios en un perfil/aparato de prueba. No
      importar datos privados para «probar rápido».
- [ ] La app publicada apunta al proyecto Supabase de **producción**
      (la URL vive en `sync.js`): crear una cuenta o entrar desde la
      app publicada escribe en producción. No hay un interruptor en
      la app para apuntar a «Aine pruebas»; las pruebas de cuenta,
      sincronización y cifrado de abajo exigen una copia local
      apuntando al proyecto de prueba o cuentas ficticias asumidas
      como de producción. Nunca usar la cuenta ni los datos reales.
- [ ] Sin cuenta, los datos viven solo en el aparato
      (`aine-data-v1`, espejo localStorage + IndexedDB).
- [ ] v283: ayuda ⓘ de Ajustes legible entera; fecha de la hoja
      de día sin solapar Anterior/Siguiente; importar una copia y
      abrir otra hoja mientras guarda no la cierra al terminar;
      deslizar la hoja para descartarla no deja tocar Guardar;
      bote cambiando la fecha a un día con bote avisa sin pisarlo.
- [ ] v282: vencidos una vez en Hoy (píldora), pagos fijos sin
      repetir en Finanzas, resumen sin totales repetidos y «% neto
      registrado», barra de categorías con % y leyenda, vacío de
      Movimientos correcto por filtro, sin campo Municipio, hoja de
      cuenta con un solo «Guardar cuenta», cambiar
      Gasto/Ingreso/Transferencia conserva lo tecleado y búsqueda sin
      bote triplicado.
- [ ] v281: con cuenta de prueba, sincronizar y cerrar la app justo
      al terminar; al reabrir no debe decir «Sincronizado» si el
      guardado local no se confirmó (queda pendiente/error con
      reintento) y los datos no se duplican. Doble toque en
      importar/restaurar y en elecciones de sync no aplica dos veces.

## Bienvenida y arranque

- [ ] Primer arranque sin datos: bienvenida «Bienvenido a Áine» con
      «Fijar mi dinero», «Importar copia» y «Entrar con mi cuenta».
      No hay datos de ejemplo ni nada precargado.
- [ ] «Fijar mi dinero» en 3 pasos (banco/efectivo, jornada,
      vacaciones): importes inválidos avisan sin avanzar; dejar
      vacaciones vacío o a 0 termina sin precargar días.
- [ ] Recargar tras terminar: entra directa a Hoy, sin repetir la
      bienvenida.
- [ ] Datos dañados en el almacén: aviso en Hoy con decisión
      (restaurar copia o empezar de cero), sin sobrescribir en
      silencio; el texto dañado queda respaldado.

## Hoy, barra y navegación

- [ ] Hoy gira en torno al dinero: «Mi dinero» con «Puedes gastar»
      como cifra héroe → «Este mes» → «Tu semana» → «Lo que viene».
- [ ] Barra inferior flotante tipo YouTube, solo iconos iOS sin
      nombres, pastilla centrada en el icono activo y «+» con el
      trisquel: deslizar el dedo entre pestañas, tocar una pestaña,
      volver a tocar la activa sube al principio y cada pestaña
      nueva empieza arriba.
- [ ] El «+» es el único sitio para apuntar gasto, ingreso, bote o
      turno; la pulsación larga del «+» abre el bote directamente y
      mover el dedo tras abrir no arrastra la barra. Las hojas se
      abren/cierran con gesto, X y Escape sin descartar cambios en
      silencio; en gasto/ingreso/transferencia, Fecha y Nota se
      alcanzan con texto grande y un importe de cinco cifras se ve
      entero con su €.
- [ ] Tema oscuro/claro/sistema y recarga; «Reducir transparencia»
      del sistema deja barra y hojas legibles.

## Dinero, bote y turnos

- [ ] Gasto/ingreso/transferencia con el teclado propio de importe
      (rápidos aprendidos incluidos) y un solo «Guardar» en el pie;
      editar importe, cuenta, categoría, concepto y fecha después.
- [ ] Ingreso futuro no incrementa el saldo real antes de su fecha y
      se ve como «Programado»; un gasto futuro dentro del horizonte
      resta en «Puedes gastar» sin bajar hoy el saldo, y apuntar por
      adelantado un pago fijo no infla la cifra. Bote pendiente no se
      marca cobrado, pero todo día con bote (también pendiente o a 0)
      queda marcado como trabajado; un turno previsto sin bote no.
- [ ] Turno partido y nocturno (cierre de madrugada con hora de
      cambio de día): cambiar fecha/horas sin perder bote ni notas;
      bolsa de horas y vacaciones se ven en Calendario.
- [ ] Finanzas fuera del mes en curso oculta lo de hoy (banner,
      cuentas, vencidos) y enseña el mes visto; vencidos cuentan lo
      mismo que suman.
- [ ] Cifras grandes, saldo negativo y fecha inválida: no se guarda
      lo rechazado; dinero siempre en céntimos enteros.

## Calendario

- [ ] Selector Mes|Semana (nace en Mes; la elección se guarda solo
      en el aparato); días previstos con horario compacto, libre
      futuro como «Libre prev.», festivos de Benidorm marcados y
      números de fin de semana sin atenuar.
- [ ] Leyenda solo con lo presente en el mes; cada día se distingue
      por forma además de color (punto/palabra), no solo por color.
- [ ] Tarjeta de bolsas: días libres X/95, vacaciones X/49 días
      naturales y bolsa de horas; «Resumen del año» plegable en la
      misma página suma solo el bote cobrado, sin nóminas. Finanzas
      → «Resumen financiero» sí detalla ingresos (nóminas, bote y
      otros) y gastos del mes y del año.
- [ ] Ajustes con índice agrupado (Cuenta / Tu dinero y tu trabajo /
      La app) y tarjeta de estado de sincronización/copia arriba;
      modo claro completo legible en todas las páginas y hojas.

## Copias, dos pestañas y sin conexión

- [ ] Exportar copia (JSON) y CSV; importar una copia válida en el
      perfil de prueba y rechazar un JSON inválido sin tocar lo
      local. En Ajustes, «Última copia exportada» solo cuenta
      exportaciones: la copia automática no la actualiza.
- [ ] Datos y copia: bajo «CSV bote» no se ve ningún resto blanco y la
      tarjeta termina pegada a la última fila.
- [ ] Importar el CSV del banco: los movimientos nuevos con importe
      repetido vienen marcados; al reimportar el mismo archivo no entra
      ninguno dos veces.
- [ ] Dos pestañas abiertas: al guardar en una, la otra **adopta la
      última guardada** sin recargar (manda la última; el deshacer
      de la pestaña que adopta se limpia). No hay hoja de «elige
      versión» entre pestañas. Si lo guardado trae filas ilegibles,
      no se aplica y salta el aviso de datos dañados.
- [ ] Cargar una vez con HTTPS o `localhost`, dejar instalar el
      service worker y recargar sin conexión: la app abre con los
      datos locales. Al publicar versión nueva avisa «Nueva versión
      · Actualizar» y actualiza cuando la persona decide.
- [ ] Anchos 320, 390, 431, 768, 1024 y 1440 px: sin desplazamiento
      horizontal accidental ni acciones inaccesibles.

## Cuenta, sincronización y cifrado (proyecto de prueba)

Solo con cuentas y datos ficticios, y con la copia local apuntando
al proyecto de prueba (ver «Antes de empezar»). Antes, pegar y
ejecutar el SQL de `schema.sql` en ese proyecto y comprobar que
`aine_delete_account()` existe.

- [ ] Crear cuenta de prueba, confirmar el correo (el enlace vuelve
      a la URL de Áine, sin 404) y entrar.
- [ ] Guardar un cambio y verlo en un segundo aparato al
      sincronizar; editar registros distintos sin conexión en ambos
      y reconectar: se fusionan.
- [ ] Editar el mismo registro en ambos: hoja de decisión con copia
      automática previa de lo que se sustituya; importar una copia
      tampoco sube en silencio, pregunta qué manda.
- [ ] Borrar la fila de la nube desde el panel: el otro aparato
      pregunta y no la resube en silencio.
- [ ] Activar cifrado E2E: exige teclear el primer grupo del código
      de recuperación antes de activar; la fila en Supabase es un
      sobre cifrado, no el estado legible. Recargar y desbloquear
      con la frase; repetir con el código en otro perfil.
- [ ] Desactivar el cifrado y recargar antes de que suba: la
      desactivación no se revierte sola; la siguiente subida vuelve
      a ser legible en el proyecto de prueba.
- [ ] «Borrar mis datos de la nube» conserva la cuenta y lo local;
      «Borrar mi cuenta» elimina la cuenta y su fila y conserva lo
      local. Sin la función SQL desplegada, el error se muestra sin
      cerrar sesión ni borrar datos locales.
- [ ] Ledger: sigue en **observación** (Ajustes → Avanzado →
      diagnóstico); no activa escrituras ni cambia la sync.

## Pendientes reales: iPhone, VoiceOver y WebKit

Sin declarar hechos: esto sigue pendiente de probar en aparato
real y no lo cubren Node/Chromium.

- [ ] iPhone (Safari/PWA instalada) con texto grande (Dynamic
      Type): importes enteros sin corte de euros, barra fluida al
      deslizar/cambiar de pestaña, pastilla centrada, translucidez
      como YouTube, hojas con teclado propio y modo avión.
- [ ] VoiceOver real en iPhone: recorrer Hoy, barra, Calendario
      (etiqueta completa de cada día), hojas y Ajustes; anuncios de
      importe y de sincronización.
- [ ] WebKit (Safari de escritorio o E2E `AINE_E2E_BROWSER=webkit`):
      suite E2E completa y capturas; el E2E de referencia de cada
      versión es Chromium, WebKit no se da por verde sin correrlo.
- [ ] iPad y horizontal con isla dinámica; sincronización entre
      aparatos reales con la misma cuenta de prueba.

Estas pruebas complementan `node --test tests/*.test.mjs`, tsc y el
E2E; no certifican conformidad normativa ni sustituyen probar en
dispositivos reales.
