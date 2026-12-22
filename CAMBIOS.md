<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v245

## Barra YouTube: pastilla ancha y cristal ligero (Adri)

- Hecho: Adri probó la v244 y la barra seguía sin estar como la de YouTube o no iba fluida. Medida fina de su captura (515×1120, escalada a 402pt): cápsula inset ~21, alto ~51 y pastilla ancha (~80×39, casi todo el segmento); la nuestra era inset 16, alto 56 y pastilla estrecha de 64×48, y ahí estaba la diferencia. Ahora inset 20, alto 52, radio 26, pastilla de segmento+4 × 40 centrada en el icono (v240) y cristal más translúcido y ligero: `rgba(15,15,15,.48)` con blur 18px/saturate 160% en oscuro y `.55` en claro, un solo material en reposo, arrastre y asentamiento. Fluidez: el blur de 28px obligaba a Safari a repintar el cristal cada frame; baja a 18px, la pastilla ya no transiciona opacidad y el muelle pasa de k=340 a k=520 (asentamiento corto, sin flotar), todo en transform/WAAPI como siempre. Test primero en rojo (`tests/v245.test.mjs`, 2 casos); expectativas históricas de barra/versión actualizadas explicándolo, sin borrar cobertura. v237 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (barra como YouTube: cápsula baja, pastilla ancha, translucidez y fluidez al cambiar de pestaña). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v244

## Barra YouTube más arriba y translúcida (Adri)

- Hecho: Adri comparó la v243 con su captura de YouTube («parece estar situada un poco más para arriba» y «un poco translúcida; déjala exactamente igual»). Medida sobre la captura (515×1120): el borde inferior de la cápsula queda a ~42px del borde, ~32px escalado a 390–402pt, así que el hueco inferior pasa a `max(32px, safe-area - 2px)` en la regla base y en el ancla `100dvh` (misma posición en toda pestaña). El cristal baja de `rgba(18,18,18,.78)` a `rgba(15,15,15,.55)` con blur 28px/saturate 180% en oscuro y a `.62` en claro, un solo material en reposo, arrastre y asentamiento; `prefers-reduced-transparency` sigue opaco. Test primero en rojo (`tests/v244.test.mjs`, 2 casos); expectativas históricas de barra/versión actualizadas explicándolo, sin borrar cobertura. v236 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (altura y translucidez como YouTube, burbuja centrada y fluidez del cristal). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v243

## Barra exactamente YouTube (Adri)

- Hecho: Adri («¿Puedes hacerla exactamente igual?»): medidas y colores tomados de su captura de YouTube escalada a 390pt —cápsula inset 16, 56px de alto, radio 28, cristal negro translúcido `rgba(18,18,18,.78)` con blur 24px/saturate 160% y borde claro, pastilla gris `rgba(255,255,255,.18)` de 48px a 4px del borde, iconos blancos de 26px (casa maciza siempre, resto trazo, sin cambiar al seleccionar) y Añadir como círculo de trazo de 28px con el trisquel blanco dentro, como el «+» de YouTube; sin nombres visibles, muelle WAAPI y arrastre intactos, un solo material de cristal en todo estado. En claro, cristal blanco con iconos negros. Sustituye el silver de v239 y la cápsula opaca de 64px de v242. Test primero en rojo (`tests/v243.test.mjs`, 2 casos); expectativas históricas de barra y de versión actualizadas explicándolo, sin borrar cobertura. v235 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (barra idéntica a YouTube, burbuja centrada y fluidez del cristal). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v242

## Barra flotante tipo YouTube sin nombres (Adri)

- Hecho: a petición de Adri (barra YouTube flotante sin nombres, como su captura), interpretación aplicada: cápsula flotante opaca de 64px con solo iconos iOS fijos de 28px centrados, indicador pastilla 64×44 tras el activo viajando con el muelle WAAPI y el arrastre de siempre, sin etiquetas visibles (los nombres quedan en `aria-label`) y sin ripple Material. Añadir conserva el círculo silver de 40px con el trisquel oscuro intacto. Sustituye las etiquetas de v235 y su acotado de v241. Test primero en rojo (`tests/v242.test.mjs`, 2 casos); expectativas históricas de etiquetas/altura/ripple y de versión actualizadas explicándolo, sin borrar cobertura. v234 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (barra tipo YouTube sin nombres, burbuja centrada y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v241

## Etiqueta «Calendario» entera en la barra (Adri)

- Hecho: Adri mandó captura («Calendario se corta cuando está seleccionado»): la etiqueta activa va en semibold y «Calendario» a 12px con letter-spacing superaba el ancho de su pestaña (~74px a 402) en Safari, y el `overflow:hidden` de la pestaña la recortaba por ambos lados. La etiqueta pasa a `clamp(8.5px,2.65vw,11px)` sin letter-spacing, acotada por ancho de pantalla con margen en 320–430px; el resto de la barra (flotante Material, silver, burbuja centrada v240, iconos fijos, fondo opaco, muelle WAAPI) intacto. Test primero en rojo (`tests/v241.test.mjs`, 2 casos); expectativas de versión actualizadas explicándolo, sin borrar cobertura. v233 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (etiqueta «Calendario» entera seleccionada y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v240

## Burbuja de la barra centrada en cada icono (Adri)

- Hecho: Adri («Las burbujas cuando estás en un icono no terminan de estar centradas, revísalas»). Causa: `.tabs` lleva padding lateral (4px; 2px en estrecho) y el reposo de la burbuja repartía el ancho total de la barra entre 5 ignorándolo, así que quedaba 3,2px corrida a la izquierda en Hoy y 3,2px a la derecha en Ajustes, centrada solo en Añadir. Ahora la geometría mide el centro real de cada botón (`centers`, una vez por agarre/repintado/redimensión, nunca por `pointermove`: fluidez v232 intacta), el reposo es centro menos medio indicador y el dedo cambia de pestaña en el punto medio entre centros reales. Test primero en rojo (`tests/v240.test.mjs`, 3 casos); expectativas de versión actualizadas explicándolo, sin borrar cobertura. v232 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (burbuja centrada en cada icono, etiquetas enteras y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v239

## Barra silver y círculo silver al trisquel (Adri)

- Hecho: a petición de Adri («Ponle un color silver»), el rojo de v238 pasa a silver en toda la barra: círculo del trisquel en degradado silver (`rgb(241,243,244)` → `rgb(192,192,192)` → `rgb(218,220,224)`) con el trisquel oscuro `rgb(32,33,36)` dentro —blanco sobre silver no se leería; contraste 8,85:1 sobre el tono medio—, indicador pastilla `rgb(95,99,104)` en oscuro con icono activo blanco (6,05:1) y `rgb(218,220,224)` en claro con icono oscuro (11,73:1), ripple en el mismo par silver. Sin rastro del rojo anterior en la barra; iconos fijos de v237, etiquetas, fondo opaco sin cristal y muelle WAAPI intactos. Test primero en rojo (`tests/v239.test.mjs`, 2 casos); expectativas históricas de color y de versión actualizadas explicándolo, sin borrar cobertura. v231 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (barra silver, círculo silver, etiquetas enteras y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v238

## Círculo rojo al trisquel y barra en rojo (Adri)

- Hecho: a petición de Adri («Vuelve a ponerle el círculo al trisquel y cambia el azul por el rojo»), Añadir recupera el círculo de acento con el trisquel blanco dentro —ahora rojo sólido `rgb(179,38,30)`, 40px con márgenes de -4px para que la etiqueta siga alineada con el resto en la barra con nombres— y los tonos azules de la barra pasan a rojo en oscuro y claro: indicador pastilla `rgb(147,0,10)`/`rgb(255,218,214)`, icono activo y ripple en el mismo par tonal, etiqueta enfocada en claro `rgb(65,0,2)`. Sin rastro del azul anterior en la barra; iconos fijos de v237, etiquetas, fondo opaco sin cristal y muelle WAAPI intactos. Test primero en rojo (`tests/v238.test.mjs`, 2 casos); expectativas históricas de color y de versión actualizadas explicándolo, sin borrar cobertura. v230 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (círculo rojo del trisquel, barra en rojo, etiquetas enteras y fluidez sin transparentarse). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.
