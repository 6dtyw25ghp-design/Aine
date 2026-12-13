# Cambios · rama arena/cd111067-aine

## Acento plata en toda la app — aine-v95

- `ios.css` (capa que gana a styles.css) deja el systemBlue y usa la
  plata de la marca en `--accent/--silver/--ios-fill`, con texto de
  tinta en primarios y hero. Iconos de colores intactos. `aine-v95`.

## Actualización a prueba de cachés — aine-v94

- Botón con verdad cruda (fetch no-store de URL única), registro del
  sellado por versión (`sw.js?v=`), activación con recarga garantizada
  (fallback2,5 s) y recarga con URL única si la página va desfasada.

## Ajustes estilo iOS — aine-v93

- Cabeceras de sección fuera del grupo (gris13 regular), grupos sin
  borde de16 px, separadores hairline entre filas/campos, etiquetas
  peso400. `aine-v93`.

## Botón «Comprobar actualización» — aine-v92

- Botón en Ajustes → Diagnóstico que fuerza la comprobación, activa la
  versión nueva al momento y recarga, o confirma que ya estás en la
  última. Antes solo existía un aviso automático de 30 s. `aine-v92`.

## Barra sin parpadeo durante el rebote — aine-v91

- Capa de composición (`translateZ(0)`) en `#tabbar` y `body::after`
  para el parpadeo de WebKit (fixed + backdrop-filter) durante el
  rebote elástico. Versión `aine-v91`.

## Animaciones: rebote de página arreglado — aine-v90

- Auditoría completa (20 keyframes, ~40 transiciones): todo ≤250 ms,
  transform/opacity, reduced-motion cubierto.
- Fixes en los bordes de página: (1) se quita
  `overscroll-behavior-y:none` del `body` (por propagación llegaba al
  viewport y alteraba el rebote nativo); (2) histérisis en
  `syncScrolled` (96/48) para que la barra compacta no parpadee
  durante el rebote; (3) `.segmented{overflow:hidden}` para que el
  muelle del pulgar no asome en la primera/última opción; (4) chevón
  de «Tu semana» al timing común. Versión `aine-v90`.

## Rediseño nativo iOS (todas las pestañas) — aine-v89

- Capa final en `styles.css` (solo CSS): títulos grandes, tarjetas
  inset grouped planas, encabezados de grupo de 13 px gris, filas a
  17 regular con hairlines en Ajustes, botones radio 14/12, segmentados
  con esquina redonda, navegación de mes estilo Calendario, hojas a
  radio 16 y campos a 12 px. Sin tocar JS ni variables de color.
  Versión `aine-v89`.

## Barra: máscara sin recorte — aine-v88

- La máscara v87 quedaba flush (glow cortado en el borde → «se ve
  cortado»): regenerada **cuadrada** con 15 px de margen, sin cortar el
  glow ni deformar; botón de 28 px. Asset en ASSETS → `aine-v88`.

## Barra: el trisquel real del icono de app — aine-v87

- El glifo del set SVG no se parecía al icono de app: la barra pasa a
  usar `trisquel-mask.png` (silueta del `icon-192.png` sin fondo) como
  máscara CSS sobre `currentColor` — idéntico al icono, teñido como el
  resto de botones. Asset nuevo en ASSETS; versión `aine-v87`.

## Barra: trisquel sin caja — aine-v86

- «Añadir» perdía el PNG del icono de app (fondo negro horneado + anillo)
  y pasa al trisquel SVG en `currentColor`: mismo tratamiento que el resto
  de botones de la barra, tinte por estado y por tema.
- `gestures.js` (`ico: 'trisquel'`) + `ios.css` (regla plana). Sin asset
  nuevo; versión `aine-v86` con caché reescrita.

## Lint (ESLint) y código muerto — aine-v85

- `npm run lint` en verde con ESLint 10: solo reglas de bug, sin estilo;
  config en `eslint.config.mjs` (un `.js` nuevo en raíz rompe la paridad
  de `modulepreload`, lo descubrió el test 5.1).
- Muerto retirado: destructuras sin usar en `app.js`/`actions.js`/vistas,
  imports sin usar (`fmtDate`, `spendHorizon`, `decideSync`, `unpayR2`),
  `movementIds` sin leer, asignaciones inútiles y `catch (e)` vacíos.
- Test v11-fase7: `notified` ahora se aserciona (guardar sin espacio no
  notifica); ui.test: `hoy` vuelve a leerse en su `assert.match`.
- CI: `npm ci` + ESLint + tsc ×2 + suite + conteo.
- Versión `aine-v85` (ASSETS cambiados) y registro de caché reescrito.

## Restauración del layout de tests + CI (PR #1)

### Tests
- El snapshot estaba plano pero los tests asumen `tests/` + `tests/e2e/`: los 28 ficheros morían con `ERR_MODULE_NOT_FOUND`. Layout restaurado según el README (`git mv`, historia preservada).
- `npm test` → **298/298** (242 comportamiento + 56 `[texto]`); `check-cache-version` ok (`aine-v85`); E2E se salta con código 0 sin Playwright.

### Estructura
- `package.json` nuevo en raíz (`type: module`; scripts `test`, `test:count`, `test:e2e`, `check:cache`); el de Playwright queda en `tests/e2e/`.
- 8 módulos muertos (`demo/design/interactions/navigation/overview/profile/search/symbols.js`) a `legacy/`: no cargaba nadie y rompían la paridad `modulepreload` (test 5.1) y de ASSETS (test SW).
- `.gitignore` nuevo (`node_modules/`, salidas de capturas/Python, `.DS_Store`).

### CI y tipos
- `.github/workflows/ci.yml`: `node --test` + conteo generado + `tsc 5.6.3` con `jsconfig.json` **y** `tsconfig.json`.
- `tsconfig.json`: `lib` ES2022 → ES2023 (`useGrouping: 'always'` se tipa desde `lib.es2023.intl`); ambos configs pasan a 0 diagnósticos con TS 5.6.3.

### Docs
- `ESTADO.md` en la raíz: objetivo, tecnologías, estado, errores abiertos y siguiente paso.
- README: entrada de `legacy/`.

Sin cambios de modelo, datos ni interfaz. Rama subida y PR #1 abierto contra `main` sin tocarla.

# Cambios · aine-alba-24

## Auditoría final · micro-pulido

### Accesibilidad
- Badge «Ejemplo»: `aria-label="Datos de ejemplo · Abrir perfil"`.
- Campana: el label indica si hay novedades.
- Buscar: title sin atajo de teclado (el ⌘K sigue activo en desktop).
- Cierre de hoja: área táctil ampliada (hit target ≥ 44 px).

### Tipografía
- Tabbar estrecho: vuelve a `var(--fs-caption)` (≥ 12 px), no 11 px.

### Detalle visual
- `::selection` con acento azul pizarra suave.
- Avisos vacíos: «Nada pendiente» alineado con el tono del resto.

Sin cambios de modelo ni datos. `tsc` 0 avisos; suite UI + modelo en verde.

# Cambios · aine-alba-23

## Calidad de código 10/10

### TypeScript checkJs
- `tsc -p tsconfig.json` → **0 diagnósticos** en todos los módulos de la app.
- JSDoc corregido (`fmtDate`, `closeDay.boteStatus`, `Storage` del vault, `HTMLMetaElement`, `HTMLDetailsElement`).
- Guards de tipo en hojas (`values` de turno/bote) sin cambiar la lógica de negocio.
- Tests Node excluidos del check (no necesitan DOM types).

### CSS
- Capas `tokens` / `components` / `overrides` operativas.
- `!important` residual mínimo (~12: a11y + reduced-motion).

### Sin tocar
Modelo de reglas, persistencia ni migraciones de datos de usuario.

# Cambios · aine-alba-22

## Pulido final (10/10)

### Estados vacíos
- `blank()` con `role="status"` y CTA `btn secondary` (antes solo text-link).
- Textos más claros en Hoy y Finanzas; alerta de almacenamiento efímero más precisa.

### Foco
- `:focus-visible` unificado en botones, tabs, chips, filas, iconos y enlaces.
- Tabbar con offset adaptado.

### Layout
- Más aire entre tarjetas en móvil.
- Tabbar a 360 px: etiquetas y letter-spacing ajustados (Calendario no desborda).
- Pie de hoja: padding inferior con safe-area real.
- Handle de hoja ligeramente más legible.

### Prueba anti-regresión
- `test_quick_action_glyphs_stay_neutral_on_home`: los iconos de acciones rápidas no se saturan.

Modelo intacto. Pruebas: 10/10 modelo, 10/10 interfaz.

# Cambios · aine-alba-21

## Deuda CSS · @layer real y menos !important

### Capas
Cada hoja declara el orden `tokens → reset → base → components → utilities → overrides`.
- **tokens**: `@font-face`, `:root` y variables de tema.
- **components**: reglas de UI.
- **overrides**: `prefers-reduced-motion` / `prefers-reduced-transparency` y correcciones de cascada.

### !important
De **~75 a 12**. Solo quedan los imprescindibles:
- `[hidden]`, `.sr-only` (accesibilidad)
- `animation/transition: none` bajo `prefers-reduced-motion`
- fundidos de toast en reduced-motion

Sin cambios de modelo ni migraciones. Pruebas: 10/10 modelo, 9/9 interfaz.

# Cambios · aine-alba-20

## Fase 6 · Código, pruebas y listas

### TypeScript checkJs
- `tsconfig.json` con `allowJs` + `checkJs` + `noEmit` (sin build; solo diagnóstico).
- Script `npm run check` → `tsc -p tsconfig.json`.
- `types.js` sigue siendo la fuente de JSDoc compartido.

### Comentarios
- Eliminadas etiquetas de fases del estilo «Fase 1, Paso 10», «v12 Fase 1.7» en 21 módulos JS. Se conserva el contenido útil del comentario.

### Listas paginadas
- Actividad (Finanzas): primera carga **40** filas (antes 120); «Mostrar más» suma 40.
- Al cambiar mes o filtros se reinicia a 40.
- Búsqueda ya paginaba por grupo con «Ver más».

### Pruebas nuevas
- `test_body_text_keeps_four_point_five_contrast_in_both_themes`: contraste de texto ≥ 4,5:1 (3:1 si es grande) en Hoy, Calendario, Finanzas y Ajustes, claro y oscuro.
- `tests/capturas_regresion.py`: capturas 390×844 @2x para diff visual entre versiones.

### IndexedDB
- No se migra todavía. localStorage + JSON sigue bastando con el volumen típico y el tope de ~5 MB. Si el informe de almacenamiento en Ajustes se acerca al límite o las listas superan varios miles de filas de forma habitual, el plan sería: store por colección (movements, shifts, …), misma API de `store.js`, migración atómica desde el JSON actual y tests de ida y vuelta. Sin ese umbral, no aporta.

Sin cambios en modelo de negocio ni migraciones de datos. Pruebas: 10/10 del modelo; interfaz ampliada con contraste de texto.

# Cambios · aine-alba-19

## Fase 5 · Refactor del CSS

### Líneas legibles
- `styles.css`, `views.css` y `forms.css` dejan de ser bloques de 600–4000 caracteres por línea: reglas y propiedades en líneas separadas (mantenimiento y diffs legibles).

### Breakpoints (4)
Antes: 345, 359, 364, 370, 460, 475, 640, 641, 755, 960, 961, 1240, 1325, 1660 (+ container 304–555).
Ahora media queries de ancho:
- **360** — móvil estrecho
- **640** — móvil grande / tablet
- **960** — escritorio
- **1325** — escritorio ancho

Container queries muy bajos (304/308/342/349) alineados a 320/360.

### @layer
- Orden declarado: `tokens, reset, base, components, utilities, overrides`.
- Capa `overrides` reservada para correcciones que antes dependían solo de `!important`.

### Reglas anuladas eliminadas
- `.c0`–`.c6` saturados (#2587fa, #9365ec…) — ya ganaban los tokens `--series-*`.
- `.toggle.on` verde iOS (#34c759) — ya ganaba `--blue-solid`.
- `.come` / `.leave` hex saturados — ya ganaban `--bar-in` / `--bar-out`.

### !important
- Reducción parcial: colores positivo/negativo, `backdrop-filter:none` y barras de serie ya no usan `!important` donde el orden de cascada basta.
- Quedan ~75 usos (antes ~86), sobre todo en estados de tema oscuro, reduced-motion y anulación de gradientes legacy; eliminarlos del todo exige reordenar más selectores (fase de deuda menor).

Sin cambios en modelo, almacenamiento ni migraciones. Pruebas: 10/10 del modelo y 8/8 de interfaz.

# Cambios · aine-alba-18

## Fase 4 · Animaciones, backdrop-filter y reduced-motion

### View Transitions (pestañas y meses)
- `withViewTransition(fn)` en `interactions.js` (generaliza el helper de tema).
- Al cambiar de pestaña o de mes, si el navegador soporta View Transitions y no hay `prefers-reduced-motion`, el repintado va dentro de `document.startViewTransition`.
- Si no hay soporte VT, se mantienen las clases CSS `tab-in-*` / `month-in-*` (leftFlow/rightFlow).
- CSS `::view-transition-*` con duración 0,28 s; desactivado bajo reduced-motion.

### backdrop-filter
- Eliminados blurs sin efecto visible sobre fondos ya opacos o anulados después: `.reveal`, `.hero-metrics`, `#compact-bar`, menús de contexto, toast.
- Se conserva el blur del **scrim** de hojas (único uso con fondo semitransparente sobre contenido).

### prefers-reduced-motion
- Ya no se aplica `animation:none` a todo el árbol (anulaba también los toasts).
- Se desactivan solo las animaciones de página, pestaña, mes, donut, barras, hojas y muelles de controles.
- Los **toasts** pasan a un fundido de opacidad (`toastFadeIn` / `toastFadeOut`).

Sin cambios en modelo, almacenamiento ni migraciones. Pruebas: 10/10 del modelo y 8/8 de interfaz.

# Cambios · aine-alba-17

## Fase 3 · Pulido de componentes

- **Versión visible**: Ajustes mostraba «Áine · Alba 1.0»; ahora usa `VERSION` (`aine-alba-17`).
- **Hero · divisor**: el trazo vertical de `.hero-metrics:after` sube el inset (20 %→28 %, 18 %→26 %) para no rozar «Cierre previsto».
- **Barra de pestañas secundaria**: margen superior de 6 px bajo el título de página (p. ej. «Calendario»).
- **Leyenda del calendario**: gaps más compactos y `white-space:nowrap` en ítems para favorecer una sola línea sin región con scroll (axe).
- **Selector de tema «Sistema»**: miniatura mitad clara / mitad oscura con colores fijos legibles; las reglas posteriores con `!important` la dejaban rota.
- **Chips de importes rápidos** (Nuevo movimiento): `fmtEURCell` mezclaba «84 €» y «153,5 €»; pasan a `fmtEUR` (siempre dos decimales, formato es-ES).
- **Campo Fecha** (Nuevo movimiento): deja el layout en línea (etiqueta + input) y usa el mismo patrón que el resto de campos (etiqueta arriba, input a ancho completo).
- **Hoja Añadir**: se restauran los iconos en círculo coloreados (como en Hoy); reglas posteriores los habían dejado planos con `background:transparent!important`.

Sin cambios en modelo, almacenamiento ni migraciones. Pruebas: 10/10 del modelo y 8/8 de interfaz.

# Cambios · aine-alba-16

## Fase 2 · Escala tipográfica y zonas táctiles

### Fuente
- **Decisión: Inter en todo.** Se mantiene Inter como fuente principal (precargada y en el service worker) para métricas consistentes entre plataformas. En Apple la pila anterior priorizaba SF y Inter no se usaba; al poner Inter primero la interfaz mide igual en Chromium/Linux (pruebas) y en dispositivos reales.
- Pila: `Inter, -apple-system, BlinkMacSystemFont, "SF Pro Text", …`.

### Escala tipográfica (4 pesos, tokens en rem)
- Nuevos tokens en `:root`:
  - Pesos: `--fw-regular:400`, `--fw-medium:500`, `--fw-semibold:600`, `--fw-bold:700`.
  - Tamaños: `--fs-caption:0.75rem` (12 px), `--fs-fine:0.8125rem` (13), `--fs-secondary:0.875rem` (14), `--fs-body:1rem` (16), `--fs-title:1.0625rem` (17), `--fs-heading:1.25rem` (20), más clamps de display en rem.
- Se eliminaron ~90 pesos variables (435–721) mapeándolos a los 4 tokens.
- Mínimo legible **12 px** (`--fs-caption`): subían de 10–11,75 px (calendario, etiquetas, hero-sub en anchos estrechos).
- Unidades en **rem** (y clamps en rem); se eliminaron los `font-size` absolutos en px del texto de UI.
- **`font-variant-numeric: tabular-nums`** ampliado a importes, métricas del hero, celdas del calendario, display de teclado, chips de importes rápidos y valores de gráficos (antes solo en 5 reglas `.amount`).

### Zonas táctiles (≥ 44×44)
- Segmentados (barra secundaria, tip-switch, tip-method): `min-height` 32–36 → **44**.
- Flechas de mes / `month-tools`: `min-width` 35–42 → **44**.
- Botones de pago, chips y quick-amounts: 39–43 → **44**.
- `.reveal` (ocultar importes): 36–40 → **44**.
- Herramientas de cabecera (buscar, avisos, avatar): 36–42 → **44** (también en media queries estrechas).
- `.text-link` («Ver todo»): `min-height:44` + flex de alineación.
- `.toggle`: geometría visual iOS (~51×31) con área de toque ampliada vía `::after`; `.switch` ya tenía 44 de alto.

### Ajuste colateral
- Barra de pestañas un poco más ancha (`100vw - 12px` en lugar de 28 px de margen) y menos padding horizontal para que la etiqueta «Calendario» quepa a 12 px en 320 px de ancho (requisito de la prueba de regresión).

### Versión
- `constants.js` y `sw.js`: `aine-alba-15` → **`aine-alba-16`**.

Sin cambios en modelo, almacenamiento, migraciones ni lógica. Pruebas: 10/10 del modelo y 8/8 de interfaz.

# Cambios · aine-alba-15

## Fase 1 · Paleta y contraste

Se midió en Chromium (390 px, claro y oscuro) qué colores saturados se ven realmente en reposo y se corrigió solo lo activo.

- **Texto secundario y terciario**: `--secondary` #666a6d → #585c5f y `--tertiary` #777c80 → #656a6d. Ahora llegan a 4,5:1 o más sobre fondo, tarjeta, capa y grupo (el terciario daba 3,6–3,9:1 y se usaba en placeholders y etiquetas).
- **Ingresos legibles**: `--positive` pasa de un gris verdoso (#4d5952) a verde (#2f6b4a en claro, #9bcaab en oscuro); los importes `.positive` ya no dependen solo del signo. `--red` en oscuro #d2aaa5 → #e3a29b.
- **Token nuevo `--alert`** (#c0443f, 5,1:1 con texto blanco) para el punto de avisos y el botón de borrar deslizable (antes #ff4544 y #ef4946 sueltos).
- **Barra de contrato semanal** (Calendario): el degradado violeta pasa a `--bar-fill`, como el resto de barras.
- **26 sombras con tinte azul** (hero, barra de pestañas, hojas, controles) pasan a una sombra neutra con el mismo alfa.
- Eliminada la línea de alias sin uso (`--accent`, `--text`, `--muted`, `--danger`, `--ok`, `--card`, `--sep`, `--amber`).
- `constants.js` y `sw.js`: versión `aine-alba-14` → `aine-alba-15`.

Comprobado: 10/10 del modelo y 8/8 de interfaz (incluye axe y contraste de gráficos). Diferencia de píxeles frente a la versión anterior: hasta 1,7 % en claro y 0,5 % en oscuro, localizada en texto secundario, ingresos, punto de avisos y barra semanal.

Pendiente (fase 5): quedan reglas con hex saturado antiguo que no se ven en reposo porque otras posteriores las anulan. Algunas podrían ser estados hover o avisos que no se probaron; se eliminarán con el refactor del CSS.

# Cambios · aine-alba-14

## Contraste de los gráficos (WCAG 1.4.11)

Se midió en Chromium el contraste de barras, puntos y sectores frente a su superficie, en claro y oscuro. Había 8 marcas por debajo de 3:1:

- Barras de **Ingresos** en Finanzas, tema oscuro: 2,16:1 (casi invisibles sobre la tarjeta).
- Barras de **Gastos** en Finanzas, tema claro: 2,74:1.
- Anillo de **Gastos del mes** (Hoy): la serie principal quedaba a 1,85:1 en oscuro y la última a 1,81:1 en claro; además, dos tonos de gris eran casi idénticos y no se distinguían las categorías.
- Barras de progreso (`.bar-track`), tema oscuro: 2,61:1.

Cambios:

- `styles.css`: nuevos tokens `--series-0…6`, `--bar-in`, `--bar-out`, `--bar-base`, `--bar-fill`, con valores propios para el tema oscuro. La serie del anillo usa los tonos apagados que ya definía el sistema (pizarra, ocre, verde grisáceo, malva), sin saturación nueva.
- `views.css`: las reglas de barras usan esos tokens en vez de hex fijos con `!important` que ignoraban el tema.
- `constants.js` y `sw.js`: versión `aine-alba-12` → `aine-alba-13` para que las instalaciones existentes descarguen la caché nueva.
- `tests/test_ui.py`: prueba nueva que mide el contraste de las marcas de gráfico en ambos temas y falla si alguna baja de 3:1.

Sin cambios en datos, modelo, almacenamiento ni lógica. Pruebas: 10/10 del modelo y 8/8 de interfaz.

## Calendario más legible (aine-alba-14)

El tipo de día se distinguía solo por un punto de 5–6 px en tonos grisáceos casi iguales, y el texto de apoyo («8 h») era idéntico para trabajado y previsto.

- Ahora cada tipo se lee por forma y tono: **tinte suave** bajo el número (trabajado, libre, vacaciones, baja, festivo) y **aro** para lo previsto. Hoy y la selección mantienen el círculo sólido.
- El texto de apoyo (`8 h`, `Lib.`, `Vac.`) pasa a gris neutro; el color deja de ser lo único que informa. El punto solo se conserva para pagos vencidos.
- La leyenda reproduce las mismas formas.
- Misma codificación en la tira «Mi semana» de Hoy.
- Tonos fuertes `--p-*` con ≥3:1 sobre su superficie y tintes `--pb-*` solo como apoyo; valores propios para el tema oscuro.
- Solo CSS (`views.css`); versión de caché `aine-alba-14`. Sin cambios en datos ni lógica.
