<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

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

# Cambios · aine-v224

## Animaciones simplificadas, no arregladas (Adri)

- Hecho: a petición de Adri («Siguen estando mal las animaciones», «simplifica no arregla animaciones»), fuera la animación de altura de v223: los plegables (Tu semana, vencidos, categorías, fecha, privacidad y hojas) abren y cierran al instante, sin recalcular el layout de toda la página en cada frame; solo gira el chevron (transform). Cambiar de día con Anterior/Siguiente también instantáneo (`day-swap`, sin slide, sin morph de altura y sin la entrada de hoja que aún se aplicaba), con scrim fijo sin parpadeo.
- Hecho: fuera las entradas escalonadas de página, tarjetas, pestaña, mes y barras/sobres (cascadas y slides que repintaban la pantalla entera al cambiar), y fuera el escalado de toda la app tras la hoja alta (queda atenuado por opacidad). Quedan solo animaciones cortas de transform/opacity: entrada/salida de hoja, cápsula/lente de la barra, segmentado, interruptor, chevron, pulsación y toast. Test primero en rojo (`tests/v224.test.mjs`, 5 casos); expectativas antiguas de animación ajustadas explicándolo, sin borrar cobertura. v216 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez real). Nada declarado «verificado en iPhone».
- No hecho: ledger en observación, registro público abierto, espejo localStorage, producción Supabase/SQL/RLS/grants, sync, cifrado, formato/SCHEMA y C2/C3/C5 sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v223

## Bote entero en calendario y animaciones de Tu semana/día (Adri)

- Hecho: a petición de Adri («El número de dinero del bote en el horario está cortado, y cuando pones por ejemplo 100 euros también»), la celda del calendario (Mes y tira «Tu semana») pinta el bote en formato compacto de celda («100 €», «58,9 €», «127,55 €») en vez del importe completo sin espacio («100,00€») que se cortaba a 12px; exacto bajo 1.000 € y completo en aria/hoja del día. El importe largo escala por ancho de pantalla (excepción documentada al suelo de 12px: entero antes que cortado). Test primero en rojo (`tests/v223.test.mjs`) y E2E de geometría a 402 raíz 23 con 100 € y 127,55 €.
- Hecho: a petición de Adri («animaciones Tu semana abrir/cerrar cambiar día mal, revisa corrige todas»), todo plegable (Tu semana, vencidos, categorías, fecha, privacidad y hojas) anima su altura al abrir/cerrar, interrumpible a mitad y con `aria-expanded`; reduced-motion conserva el nativo instantáneo. Cambiar de día con Anterior/Siguiente en la hoja ya no cierra/reabre: desliza en su dirección con morph de altura y scrim fijo sin parpadeo. Chevron de «Más detalles»/CSV con transición.
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone (fluidez real). Nada declarado «verificado en iPhone».
- No hecho: ledger en observación, registro público abierto, espejo localStorage, producción Supabase/SQL/RLS/grants, sync, cifrado, formato/SCHEMA y C2/C3/C5 sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros. v215 archivada (≤8 entradas).

# Cambios · aine-v222

## Tests sin cancelados, vencidos visibles y pulidos 195/hoja

- Hecho 1: fuera `unref()` de `storage-adapter.js` y `toast.js`; temporizadores inyectables en el adaptador y CI que falla si hay fallos/cancelados o baja el total. Suite con desglose completo en RESULTADOS.md.
- Hecho 2: pastilla de vencidos dentro de «Mi dinero» solo si hay vencidos, ≥44px, nombre accesible con recuento/importe y destino Finanzas › Pagos; orden Hoy de Adri intacto.
- Hecho 3: roles tipográficos 12/15/16/20px; presupuestos a ≤300px con barra debajo a todo ancho; barra a ≤260px con márgenes reducidos e iconos sin solape en barrido 195–430.
- Hecho 4: importe de Gasto/Ingreso/Transferencia ≥40px a 375×667 y ≥56px a 390×844, campos en dos columnas para conservar teclado completo y Guardar sin scroll; keypad y parseo intactos.
- Parcial 5: baseline de sellado incremental por filas tocadas y `lastSavedState` perezoso (sin reparsear en cada guardado); `touchedSinceStamp` sigue recorriendo identidades y los mutadores aún no declaran tocadas, así que el guardado no es O(tocadas) completo. WebKit/iPhone pendientes de veredicto.
- No hecho: ledger en observación, registro público abierto, espejo localStorage, producción Supabase/SQL/RLS/grants, sync, cifrado, formato/SCHEMA y C2/C3/C5 sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros. v214 archivada (≤8 entradas).

# Cambios · aine-v221

## Números del finde igual que el resto (Adri)

- Hecho: a petición de Adri («Los números de los días del finde semana ponlos igual que el resto»), fuera el atenuado (`--dim`) del numeral de sábado y domingo en el calendario: vista Mes (`.day.weekend .num`, que también cubre la tira de «Tu semana» en Hoy) y vista Semana (`.week-day-row.weekend .week-day-date`). El número se pinta ahora como el de cualquier otro día; se conserva el borde de celda del finde en modo relleno y los marcadores con forma, paleta e importes intactos. Test primero en rojo (`tests/v221.test.mjs`, 2 casos); expectativas de versión de tests anteriores ajustadas a v221 explicándolo, sin borrar cobertura. v213 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura Calendario con texto grande en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync, cifrado y formato de datos sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v220

## Hoy: Mi dinero, Este mes y Tu semana debajo (Adri)

- Hecho: a petición de Adri («Cambio el nombre de la tarjeta mi patrimonio por Mi dinero, la tarjeta de debajo quítala, este mes y tu semana ponlos debajo de mi dinero» y «quita Cómo se calcula, debajo Banco cuánto puedo gastar»), la tarjeta principal de Hoy se llama «Mi dinero» (también en su nombre accesible), desaparece la tarjeta de debajo (Cierre previsto / Próx. 7 días) y el orden de Hoy queda Mi dinero → Este mes → Tu semana → Lo que viene. Fuera el desplegable «Cómo se calcula» y su cableado muerto (`hero-detail`/`calc-details`). Un turno que termina de madrugada (19:00–03:00) sigue siendo el día de ayer pasada la medianoche y «Cerrar el día» se eleva al terminar, a las 3:00. Bajo Banco, en el desglose, va «Puedo gastar» con la misma cifra del forecast (`puedesGastar`), sin fórmula nueva; el banner de Finanzas no se toca. Test primero en rojo (`tests/v220.test.mjs`, 3 casos); expectativas anteriores ajustadas explicándolo, sin borrar cobertura. v212 archivada en `CHANGELOG-archive.md` (≤8 entradas).
- Parcial: verificación en Node/Chromium (suite, tsc, E2E y captura Hoy con texto grande en el informe de entrega); falta el veredicto en el iPhone de Adri. Nada declarado «verificado en iPhone».
- No hecho: ledger sin activar (solo observación); registro público abierto sin tocar; espejo localStorage intacto; producción Supabase/SQL/RLS/grants sin tocar; C2/C3/C5 sin activar; sync, cifrado y formato de datos sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.
