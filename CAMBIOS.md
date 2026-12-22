<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v232

## Barra fluida en Safari e iconos rediseñados (Adri)

- Hecho: Adri probó la v231 en su iPhone («sigue sin ir fluida») y pidió rediseñar los iconos de la barra con el trisquel intacto. Perfil de Safari de la v231 y arreglo sin simplificar la animación: el `backdrop-filter` volvía al soltar el dedo y Safari repintaba el cristal en cada frame del muelle (ahora la clase `moving` lo apaga durante todo el viaje, arrastre y asentamiento, y vuelve solo en reposo); `pointermove` leía `getBoundingClientRect`/`clientWidth` y reescribía clases/aria de las cinco pestañas en cada evento (ahora geometría cacheada medida una vez al agarrar, pintura una vez por frame con la última posición y `paintTabs` solo al cambiar de pestaña); al cruzar de pestaña se parseaba un SVG nuevo con `innerHTML` (ahora outline y fill van precargados apilados y el cambio es crossfade opacity/transform). Muelle, lente 1,07, clamp, háptica y funciones intactos.
- Hecho: iconos de barra rediseñados como set propio coherente (esquinas muy redondas, trazo uniforme, detalle distintivo: puerta en Hoy, puntos de día en Calendario, bolsillo con moneda en Finanzas, mandos en Ajustes con su fill nuevo); trisquel de Añadir sin tocar, 30px y sin nombres visibles como aprobó Adri. Test primero en rojo (`tests/v232.test.mjs`, 3 casos); expectativas históricas de iconos (ui/v213) y de versión ajustadas explicándolo, sin borrar cobertura. v224 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez de la barra e iconos nuevos con su texto grande). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v231

## Barra inferior rediseñada, animación incluida (Adri)

- Hecho: a petición de Adri («Rediseña por completo la barra inferior animación incluida»), la barra se rehace por dentro y por fuera conservando lo aprobado (5 pestañas sin nombres visibles, iconos 30px, activa en acento sobre cápsula clara en oscuro, Añadir círculo de acento 44px con trisquel blanco, barra subida +6px, arrastre manteniendo el dedo, re-tocar sube, aria/teclado). DOM persistente: antes se recreaba en cada render y el muelle nacía de cero; ahora la cápsula viaja con muelle físico interrumpible (rigidez/amortiguación tipo iOS) que hereda la velocidad del dedo al soltar y se puede agarrar a mitad sin salto. La lente al arrastrar crece solo con transform (scale en el mismo translate3d, contado en el clamp para no asomar por Hoy/Ajustes), sin tocar width/height/top por frame y sin backdrop-filter mientras el dedo mueve. Iconos con escala muelle al activarse, háptica al cruzar de pestaña arrastrando donde la plataforma la permite, cristal con borde especular en claro y oscuro, reduced-motion instantáneo. Test primero en rojo (`tests/v231.test.mjs`, 2 casos); expectativas de versión ajustadas a v231. v223 archivada (≤8 entradas).
- Hecho: libre previsto automático de v230 confirmado por Adri («automático bien»); sin cambios ahí.
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez y tacto de la barra con su texto grande). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v230

## Horario del previsto y libre previsto en el calendario (Adri)

- Hecho: a petición de Adri («En el calendario, los días de previsto pon el horario» y «día libre también previsto»), la celda del previsto (Mes y tira «Tu semana») enseña el horario compacto («9–17», «19–3») en vez de las horas («8 h»); con minutos o turno partido va en dos líneas enteras (inicio/fin o tramo/tramo), con la letra acotada por ancho de pantalla y celda más alta (68px Mes, 90px tira) para que a texto grande no se corte. El horario completo sigue en el aria y en la hoja del día; el trabajado sin bote sigue enseñando sus horas y con bote, el importe.
- Hecho: un día libre futuro es un «Libre previsto»: celda «Libre / prev.» con marcador discontinuo, leyenda «Libre prev.», vista Semana, hoja del día, buscador y chip del editor («Libre prev.» si la fecha es futura, también al cambiar la fecha en la hoja) lo nombran así. Sin tipo nuevo en los datos: sigue siendo «libre» y lo previsto se deriva de la fecha; al llegar el día pasa a libre a secas. Sync, formato y SCHEMA intactos. Test primero en rojo (`tests/v230.test.mjs`, 4 casos); expectativas v10/fase0/v219 y de versión ajustadas explicándolo, sin borrar cobertura. v222 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium con raíz 23px a 320/390/402/430 (sin recortes; capturas en el informe de entrega); falta el veredicto de Adri en su iPhone con su tamaño de texto. Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v229

## Chips de Tipo uniformes con texto grande (Adri)

- Hecho: a petición de Adri («Se ve mal», captura 2026-12-21 con texto grande), los chips de «Tipo» en «Turno o día» dejan de salir enormes y desiguales según el largo de la palabra (4 + 2, con el padding asimétrico de los chips de categoría): rejilla 3×2 de celdas iguales, 48px de alto, padding simétrico y letra acotada por ancho de pantalla (`clamp(12px,4.1vw,17px)`) para que «Vacaciones» quepa entera a 320-430 sin recorte. Test primero en rojo (`tests/v229.test.mjs`, 2 casos); expectativas de versión anteriores ajustadas a v229 explicándolo, sin borrar cobertura. v221 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium con raíz 23px (320/390/402/430: seis celdas iguales, sin recorte); falta el veredicto de Adri en su iPhone con su tamaño de texto. Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v228

## Build de Pages en verde: CI preparada sin fingirla activa

- Hecho: el run de Pages de v227 salió rojo y la causa no era C5: en un checkout limpio, los tests v219/v222 exigían en `.github/workflows/ci.yml` la guardia de cancelados, tsc 5.9.3, check-cache-version y build, pero ese contenido solo vivía en local/`docs/` —la integración no puede escribir workflows (403) y el `ci.yml` real sigue antiguo—. Reproducido en local con el `ci.yml` real y Node 22: 900/902, exactamente esos 2 fallos.
- Hecho: expectativas corregidas explicándolo, sin borrar cobertura: la guardia se exige donde sí está (`docs/ci-workflow.yml` preparada y `pages.yml` creado por Adri, que sí falla con cancelados) y el `ci.yml` local del checkout queda igualado al real para que un verde local no vuelva a mentir. Test primero en rojo (`tests/v228.test.mjs`, 2 casos). v220 archivada (≤8 entradas).
- Parcial: actualizar el `ci.yml` real sigue siendo paso manual de Adri (pegar `docs/ci-workflow.yml`); hasta entonces CI corre la suite sin guardia y con tsc 5.6.3, aunque Pages sí lleva guardia. C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions tras build en verde. Nada declarado «verificado en iPhone».
- No hecho: C2 sigue sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v227

## C5 en curso: workflow de Pages creado, test corregido (Adri)

- Hecho: con el OK de Adri, C5 avanza un paso: él mismo creó `.github/workflows/pages.yml` en GitHub el 2026-12-21 (la integración no puede escribir workflows, 403), con tests con guardia de fallos/cancelados, `check-cache-version`, build de `dist/` (46 archivos, sin tests/docs/experimental) y configure/upload/deploy cerrados tras la variable `AINE_PAGES_ACTIONS`. La copia documentada `docs/pages-workflow.yml` queda sincronizada con el workflow real (mismo cuerpo, acciones Pages v5/v4/v4) y `docs/bloque-c-diseno.md`/`README.md` cuentan el estado real.
- Hecho: el primer run destapó que el test histórico de v210 exigía que `pages.yml` NO existiera; corregida esa expectativa y las de v173/v204/v205/v226 explicándolo, sin borrar cobertura. Test primero en rojo (`tests/v227.test.mjs`, 3 casos). v219 archivada (≤8 entradas).
- Parcial: C5 aún no despliega. Faltan, en la misma sentada y tras ver build en verde, la variable `AINE_PAGES_ACTIONS=true` y Settings → Pages → Source: «GitHub Actions»; hasta entonces Pages sigue sirviendo la raíz de `main` y el job deploy se omite. Nada declarado «verificado en iPhone» por esta versión documental/test.
- No hecho: C2 sigue sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v226

## C3 activado: Supabase endurecido en producción (Adri)

- Hecho: con el OK explícito de Adri, C3 se ejecutó primero en Aine pruebas y después en producción Aine. La verificación devolvió RLS forzada, `anon` sin lectura, los cuatro privilegios de `authenticated` y el CHECK de objeto JSON; una lectura anónima posterior contra producción devolvió 401 / 42501. El endurecimiento queda incorporado a `schema.sql` y al SQL embebido de `SUPABASE.md` (`force row level security`, revoke a `public`/`anon`, CHECK `aine_data_data_object`, `search_path = ''` en el trigger y grant solo a `authenticated`), para que una instalación nueva nazca endurecida. `docs/bloque-c-diseno.md` y la migración quedan actualizados como registro; rollback preparado sin re-conceder nada a `anon`/`public`.
- Hecho: test primero en rojo (`tests/v226.test.mjs`, 3 casos); expectativas históricas de v204/v205/v210 y de versión actualizadas explicándolo, sin borrar cobertura. v218 archivada (≤8 entradas).
- Parcial: falta que Adri sincronice desde la app tras C3 (subir y bajar) para cerrar la comprobación con su sesión; la denegación anónima en producción sí está verificada. Nada declarado «verificado en iPhone» por esta versión documental/SQL.
- No hecho: C2 y C5 siguen sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v225

## Animaciones arregladas, no simplificadas (Adri)

- Hecho: a petición de Adri («No es del todo fluida cuando cierras la pestaña, revisa todas y cada una de las animaciones de la app entera»), los plegables (Tu semana, vencidos, categorías, fecha, privacidad, hojas) cierran y abren fluidos: altura del cuerpo envuelto con `contain:layout paint`, interrumpible a mitad desde la altura visual, chevron y `aria-expanded` al momento, semana persistida al tocar y reduced-motion instantáneo. Durante el movimiento se apaga el `backdrop-filter` de barra y compacta (Safari repintaba el cristal en cada frame: era el tirón), también con hoja abierta.
- Hecho, revisión de todas las animaciones: la lente de la barra ya no transiciona `width/height/top/box-shadow/background` (iba por detrás del dedo) y al arrastrar no lleva transición; fuera la `transition:transform .5s` de la hoja que peleaba con entrada, cierre y arrastre, y corregida la transición inválida de `#app`; la hoja cierra bajando entera en 280ms sin la cola muerta de 350ms de las hojas con navegación; push/pop de 400 a 320ms; swipe de calendario con capa propia; salida de fila de pago solo transform/opacity. Quedan transform/opacity cortos en segmentado, interruptor, swipe de filas, toast, teclado y pulsación, ya correctos. Test primero en rojo (`tests/v225.test.mjs`, 4 casos) y E2E de altura intermedia al cerrar Tu semana con interrupción; expectativas v223/v224/ui ajustadas explicándolo. v217 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez real al cerrar Tu semana y la hoja). Nada declarado «verificado en iPhone».
- No hecho: ledger en observación, registro público abierto, espejo localStorage, producción Supabase/SQL/RLS/grants, sync, cifrado, formato/SCHEMA y C2/C3/C5 sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.
