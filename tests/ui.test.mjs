// [texto] Tests SOLO de texto (Fase 4 v9): leen las fuentes y comprueban
// regex/copys/constantes CSS. NO cuentan como cobertura de comportamiento:
// eso lo dan model/interaction/fase*-v9 y la suite E2E (tests/e2e/).
// Cada título lleva el prefijo [texto] para que el conteo generado
// (tests/count-tests.mjs) los separe del resto sin contar a mano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join, normalize } from 'node:path/posix';
import { app, css, html, manifest, sw, boot, jsSources, projectFileExists, readProject } from './sources.mjs';

test('[texto] la barra recuerda la pestaña pulsada: la captura del puntero no se come el toque', () => {
  // setPointerCapture reasigna pointerup a #tabbar; el destino debe salir
  // de lo guardado en pointerdown, no de e.target al soltar.
  assert.match(app, /downTab = TABS\[downIdx\]/);
  assert.match(app, /const target = moved \? TABS\[projected\]\?\.id : \(downTab/); // destino con momento iOS
  assert.match(app, /bar\.onclick =/); // respaldo teclado / sin Pointer Events
  assert.doesNotMatch(app, /e\.target\.closest\('\[data-tab\]'\)\?\.dataset\.tab;\n    if \(!target\)/);
});

test('[texto] sin onboarding no se pinta el panel en ceros', () => {
  const hoy = app.slice(app.indexOf('function renderHoy()'), app.indexOf('function onboardingCard()'));
  assert.match(app, /if \(!getState\(\)\.onboarded\) return[\s\S]*onboardingCard\(\)/);
  assert.ok(hoy.indexOf('onboardingCard()') < hoy.indexOf('const parts'));
  assert.match(app, /Fija al menos tu banco o tu efectivo/);
});

test('[texto] la app se llama Áine en título, manifest y bienvenida', () => {
  assert.match(html, /<title>Áine<\/title>/);
  assert.equal(manifest.name, 'Áine');
  assert.equal(manifest.short_name, 'Áine');
  assert.match(app, /Bienvenido a Áine/);
});

test('[texto] iconos SVG de un solo grosor y sin glifos de texto en la barra', () => {
  assert.match(app, /const ICON_PATHS = \{/);
  assert.match(css, /\.svg-ico\{[^}]*stroke-width:1\.8/);
  assert.doesNotMatch(app, /ico: '[⌂▦▤⚙]'/);
});

test('[texto] sin cero con signo y sin mayúsculas en cada palabra', () => {
  assert.match(app, /fmtSignedEUR\(ms\.sale, '−'\)/);
  assert.doesNotMatch(css, /text-transform:capitalize/);
  assert.doesNotMatch(app, /text-transform:capitalize/);
});

test('[texto] barra flotante sin sombra cuadrada y cápsula solo tras el icono', () => {
  const bar = css.slice(css.indexOf('#tabbar{'), css.indexOf('/* ---------- Calendario'));
  // v234 (Adri: se transparentaba): material opaco sin cristal,
  // sin sombra cuadrada. Antes desenfoque intencional v9 2.5.
  assert.match(readProject('ios.css'), /#tabbar\{[^}]*backdrop-filter:blur\(18px\)/); // v243 cristal YouTube
  assert.match(bar, /background:rgb\(36,36,40\)/);
  assert.match(css, /#tabbar \.pill-bg\{[^}]*top:11px;height:32px/); // v197: regla fusionada fuera del corte
  assert.match(bar, /#tabbar \.tab \.svg-ico\{width:22px;height:22px/);
  assert.match(bar, /tab\.active \.ico[^{]*\{transform:scale\(1\.16\)\}/);
});

test('[texto] calendario: días normales oscuros con punto y palabra Libre en la celda', () => {
  assert.match(css, /\.day\{[^}]*background:color-mix\(in srgb,var\(--surface2\) 40%,transparent\)/);
  assert.match(css, /\.month-nav \.title\{[^}]*white-space:normal;overflow:visible/); // efectivo: parte en dos líneas a 320 (v9 3.7)
  assert.match(app, /meta word/); assert.match(app, /libre: 'Libre'/);
  assert.doesNotMatch(app, /state-bar/); // barrita eliminada: manda el color
  assert.doesNotMatch(css, /\.day\.today,\.week-row\.today\{box-shadow:inset 0 0 0 2px/);
});

test('[texto] animaciones: muelle de cápsula; página instantánea sin slide (v224)', () => {
  assert.match(app, /let lastPillIdx = null/);
  assert.match(app, /springTo\(restingX\(activeIdx\)\)/ /* v231: DOM persistente + muelle */);
  assert.doesNotMatch(app, /tab-in-(right|left)/); // v224: sin slide de página
  assert.doesNotMatch(css, /\.page\.tab-in-right\{animation/);
  assert.match(css, /#tabbar \.pill-bg\{[^}]*transition:transform 250ms var\(--spring\)/);
});

test('[texto] animaciones: hojas y menús entran y salen, swipe de mes como Argent', () => {
  assert.match(app, /sheet\.classList\.add\('closing'\)/);
  assert.match(css, /\.sheet\.closing\{animation:sheet-out/);
  assert.match(css, /\.sheet\.context\{[^}]*animation:context-in 250ms/);
  assert.match(app, /Math\.abs\(dx\) > 72/); // umbral de paginación iOS
  assert.match(css, /\.toast\.leaving\{animation:toast-out/);
  assert.doesNotMatch(css, /transition:height/);
});

test('[texto] hojas ricas: método del bote, turno partido y categorías separadas', () => {
  assert.match(app, /data-method/);
  assert.match(app, /En efectivo \(€\)/);
  assert.match(app, /Nota \(opcional\)/);
  assert.match(app, /Seguido/);
  assert.match(app, /Partido/);
  assert.match(app, /Descanso/);
  assert.match(app, /Repetir esta semana/);
  assert.match(app, /normalizeCategories\(getState\(\)\.categories\)\[getFinCatKind\(\)\]/);
  assert.match(app, /categoryOptions\(m\.category, kind\)/);
});

test('[texto] teclado de importe con rápidos aprendidos en Bote, Movimiento y Cerrar el día', () => {
  assert.match(app, /function amountKeypadHTML/);
  assert.match(app, /function bindAmountKeypad/);
  assert.match(app, /quickAmountsFor\(getState\(\), quickSource\)/);
  assert.match(app, /amountKeypadHTML\('b'\)/);
  assert.match(app, /amountKeypadHTML\('m', \{ compact: true, part: 'display' \}\)/);
  assert.match(app, /amountKeypadHTML\('c', \{ label: 'Bote', compact: true \}\)/);
  assert.match(app, /amount\.setSource\(kind\)/); // rápidos por Gasto/Ingreso
  assert.doesNotMatch(app, /\[25, 40, 45, 50, 60, 75\]/); // ya no son fijos
  assert.doesNotMatch(app, /id="m-amount"|id="c-bote"/);
  assert.match(css, /\.keypad\.compact button\{min-height:46px/);
  assert.match(css, /\.quick-amounts button\.active\{background:var\(--silver\)/);
});

test('[texto] cuenta con tipo Tarjeta/Otra y borrado seguro desde su hoja', () => {
  assert.match(app, /data-ac-type/);
  assert.match(app, /\['tarjeta', 'Tarjeta'\], \['otra', 'Otra'\]/);
  assert.match(app, /accountDeleteBlocker\(getState\(\), a\.id\)/);
  assert.match(app, /deleteAccount\(getState\(\), a\.id\)/);
  assert.match(app, /Guardar nombre y tipo/);
  assert.match(app, /ACCOUNT_TYPES\[a\.type\]/);
});

test('[texto] ajuste de bolsa con atajos, puesta a cero y fecha', () => {
  assert.match(app, /data-hora-quick/);
  assert.match(app, /Dejar la bolsa a cero/);
  assert.match(app, /id="h-date"/);
  assert.match(app, /Saldo actual:/);
});

test('[texto] auditoría: método del bote en el listado y movimiento del bote redirige', () => {
  assert.doesNotMatch(app, /Cobrado · en Efectivo/);
  assert.match(app, /existing\?\.link\?\.type === 'bote'/);
  assert.match(app, /Con bote, el día queda como trabajado/);
});


test('[texto] auditoría app: corrupto con aviso, mover sin pisar y enlaces protegidos', () => {
  assert.match(app, /aine-corrupt-backup/);
  assert.match(app, /datos guardados están dañados/);
  assert.match(app, /Ese día ya tiene bote: edítalo o bórralo antes de mover este/);
  assert.match(app, /Ese día ya tiene una marca/);
  assert.match(app, /su marca de trabajado no se puede mover/);
  assert.match(app, /M\.moveBote\(getState\(\), date, data\)/); // mover sin borrar ni recrear (v170)
  assert.match(app, /Las dos patas siempre iguales/);
  assert.match(app, /no puede cambiar de gasto a ingreso/);
  assert.doesNotMatch(app, /saveWarned/);
  assert.match(app, /recentWorkedDays/);
});

test('[texto] auditoría interfaz: pagos accesibles sin swipe y borrado de movimiento en su hoja', () => {
  assert.match(app, /data-action="edit-payment"/);
  assert.match(app, /'edit-payment': el =>/);
  assert.match(app, />Apuntar<\/button>/);
  assert.match(app, /id="m-delete"/);
  assert.doesNotMatch(app, /Desliza una fila para apuntarla/);
});

test('[texto] auditoría interfaz: foco, historial y gestos cancelados', () => {
  assert.match(app, /sheetHistoryOpen/);
  assert.match(app, /function chainSheet/);
  assert.doesNotMatch(app, /setTimeout\(fn, 285\)/);
  assert.match(app, /!sheet\.contains\(ae\) \|\| ae\.tabIndex < 0/); // trampa si el foco escapó
  assert.match(app, /e\.type === 'pointercancel'\) dx = baseDx/); // swipe cancelado vuelve
  assert.match(app, /e\.type !== 'touchcancel'/); // swipe de mes cancelado no cambia de mes
  assert.match(app, /addEventListener\('resize'/); // cápsula/pastillas al rotar
  assert.match(css, /\.sheet\.closing,\.scrim\.closing\{pointer-events:none\}/);
});

test('[texto] auditoría interfaz: estados accesibles y etiquetas completas', () => {
  assert.match(app, /role="switch" aria-checked/);
  assert.match(app, /const syncPressed/);
  assert.match(app, /bote pendiente de cobrar/); // en la etiqueta del día
  assert.match(app, /aria-pressed="\$\{mo\.period === sel\}"/); // gráfica
  assert.match(app, /aria-label="Repetir el \$\{n\}"/);
  assert.match(app, /id="q-status" role="status"/); // estado en vivo sin anunciar cada botón
  assert.match(app, /role="status" aria-live="polite" aria-label="Importe:/);
  assert.match(app, /const dias = n =>/); // 1 día, no 1 días
  assert.doesNotMatch(app, /\$\{ms\.bote\.days\} días/);
});

test('[texto] auditoría interfaz: contraste, safe-areas y SW con núcleo obligatorio', () => {
  assert.match(css, /--dim:#a7a7ae/); // valor efectivo; el #9a9aa1 estaba muerto, sobrescrito
  assert.match(css, /env\(safe-area-inset-left\)/);
  assert.match(sw, /aine-v[0-9]+/);
  assert.match(sw, /cache\.addAll/);
  assert.equal(manifest.lang, 'es-ES');
});

test('[texto] auditoría 2: deshacer en cadena y guardas de doble toque', () => {
  assert.match(app, /function pushUndo\(msg, before, opts = {}\)/);
  assert.match(app, /undoStack\.pop\(\)/);
  assert.match(app, /if \(already\) return;/);
  assert.match(app, /if \(!paid\) return;/);
  assert.match(app, /if \(!target\) return;/);
  assert.match(app, /Nada que copiar/);
});

test('[texto] auditoría 2: cerrar el día no pisa vacaciones ni duplica bote al cambiar fecha', () => {
  assert.match(app, /muévelo desde su hoja, no desde Cerrar el día/);
  assert.match(app, /M\.closeDay\(getState\(\), \{/); // la lógica vive en el modelo (v11 Fase 2.5)
  assert.match(app, /cerrar el día no lo pisa/);
  assert.match(app, /moveBote/); // mover el bote conserva patas y cuentas (v170)
  assert.match(app, /no se ha guardado/);
  assert.match(app, /M\.vacationRangePlan\(getState\(\), from, to/);
});

test('[texto] auditoría 3: meses con límite, pendiente sin importe y repetir sin heredar', () => {
  assert.match(app, /const clampPeriod =/);
  assert.match(app, /calMonth = shiftPeriod\(calMonth|nav\.calMonth = shiftPeriod\(nav\.calMonth/);
  assert.match(app, /nav\.finMonth = shiftPeriod\(nav\.finMonth/);
  assert.match(app, /Pendiente puede ir sin importe/);
  assert.match(app, /M\.moveBote/); // incomeOff no se convierte en histórico al mover (v170)
  assert.match(app, /previousType: null, convertedFromPrevisto: false, confirmedFromPrevisto: false/);
  assert.match(app, /Nada que marcar: esos días tienen bote/);
  assert.match(app, /demasiado grande para ser una copia/);
  assert.match(app, /warnCorrupt: false/);
  assert.match(app, /Puedes gastar/); // v220: sin «Cómo se calcula» en Hoy
});

test('[texto] auditoría interfaz 3: la captura tardía no se come el toque en filas ni en la ✕', () => {
  // setPointerCapture en pointerdown reasigna el click al contenedor:
  // capturar solo cuando el gesto ya es arrastre de verdad.
  assert.doesNotMatch(app, /content\.addEventListener\('pointerdown'[\s\S]{0,400}setPointerCapture/);
  assert.match(app, /if \(!horizontal && Math\.abs\(mx\) > 12[\s\S]{0,200}setPointerCapture/);
  assert.match(app, /captured = true;\n            sheetEl\.style\.transition = 'none'/);
  assert.match(app, /if \(!captured\) \{ \/\/ fue un toque/);
  // La transferencia de la captura implícita táctil no cancela el swipe.
  assert.match(app, /!content\.hasPointerCapture\?\.\(e\.pointerId\)/);
  assert.match(css, /\.sheet \.grab,\.sheet \.sheet-head\{touch-action:none\}/);
});

test('[texto] auditoría interfaz 3: multitáctil, pinch y re-agarrar animaciones sin salto', () => {
  assert.match(app, /e\.touches\.length > 1\) \{\s*if \(active && horizontal\) goBack\(\);/); // pinch no es swipe y vuelve suave
  assert.match(app, /const currentTranslate = el =>/);
  assert.match(app, /baseDx = currentTranslate\(content\)\.x/);
  assert.match(app, /baseDy = Math\.max\(0, currentTranslate\(sheetEl\)\.y\)/);
  assert.match(app, /grabOffset = \(barState\.x \+ g\.pw \/ 2\)/);
  assert.match(app, /e\.pointerId !== pid/);
  assert.match(app, /lostpointercapture/);
  assert.match(app, /suppressClickUntil = Date\.now\(\) \+ 450;/);
});

test('[texto] auditoría interfaz 3: hojas encadenadas sin historial huérfano ni reapertura', () => {
  assert.match(app, /closeSheet\(false, true, true\); \/\/ reutiliza la entrada de historial/);
  assert.match(app, /let chainToken = 0/);
  assert.match(app, /if \(my !== chainToken\) return;/);
  assert.match(app, /if \(fromPop\) chainToken\+\+;/);
  assert.match(app, /el\.inert = true/);
  assert.match(app, /el\.inert = false/);
});

test('[texto] auditoría interfaz 3: foco y valores sobreviven al repintado', () => {
  assert.match(app, /const focusTab = ae\?\.closest\?\.\('#tabbar'\)/);
  assert.match(app, /const typed = \{\};/);
  assert.match(app, /input\[id\]:not\(\[type="file"\]\)/);
  assert.match(app, /document\.title = `\$\{TAB_TITLES\[ui\.tab\]\} · Áine`;/);
  assert.match(app, /thumb\.style\.width = `calc\(\(100% - 8px\) \/ \$\{btns\.length\}\)`/);
  assert.doesNotMatch(app, /seg\.clientWidth - 8/);
});

test('[texto] auditoría interfaz 3: teclado, signo, anuncio y medianoche', () => {
  assert.match(app, /Teclado físico: dígitos, coma y retroceso/);
  assert.match(app, /data-sign=\"\$\{esc\(id\)\}\"/); // v196 esc()
  assert.match(app, /id="q-status" role="status"/);
  assert.doesNotMatch(app, /id="q-results" aria-live/);
  assert.match(html, /id="announcer" class="sr-only" role="status"/);
  assert.match(app, /const refreshIfNewDay = \(\) =>/);
  assert.match(app, /navigator\.storage\?\.persist/);
  assert.match(app, /Bote pendiente de cobrar/);
});

test('[texto] auditoría interfaz 3: contraste, forced-colors y SW sin caché HTTP vieja', () => {
  assert.match(css, /--switch-on:#3d7a4c/);
  assert.match(css, /--switch-on:#276b3c/); assert.match(css, /--ok:#3d6b49/); // efectivos en claro
  assert.match(css, /@media \(forced-colors:active\)/);
  assert.match(css, /@media \(prefers-contrast:more\)/);
  assert.match(css, /#toast-root\{[^}]*pointer-events:none/);
  assert.match(css, /\.day\{[^}]*height:56px;min-height:56px/);
  assert.match(sw, /new Request\(a, \{ cache: 'reload' \}\)/);
  assert.match(sw, /k\.startsWith\('aine-'\)/);
  // v197: orientation any (la app se usa en horizontal; no bloquear a portrait).
  assert.equal(manifest.orientation, 'any');
});

test('[texto] auditoría interfaz 3: importar no resucita ajustes tecleados', () => {
  assert.match(app, /skipTypedOnce: false/);
  assert.equal((app.match(/setSkipTypedOnce\(true\); render\(\);/g) || []).length, 1); // importar/restaurar comparten confirmReplace
});

test('[texto] residual v4: roles de pestaña, anuncios, previsión y festivos', () => {
  assert.match(app, /aria-current="page"/);
  assert.doesNotMatch(app, /role="tablist"/);
  assert.doesNotMatch(app, /role="tabpanel"/);
  assert.match(app, /Coma decimal/);
  assert.match(app, /announce\('Copia de seguridad exportada\.'\)/);
  assert.match(app, /confirmReplace\(next, 'Importar esta copia'/);
  assert.match(app, /Saldo de \$\{a\.name\} ajustado/);
  assert.doesNotMatch(app, /Cierre previsto|Cómo se calcula/); // v220: fuera tarjeta y cálculo
  assert.match(app, /Puedes gastar/); // v220: bajo Banco
  assert.match(app, /calculados por reglas \(nacionales y valencianos\)/);
  assert.match(app, /pendientes del DOGV oficial/);
});

test('[texto] paridad Argent: cápsula solo-icono, iconos y calendario', () => {
  const css2 = css;
  assert.match(css2, /#tabbar \.pill-bg\{[^}]*top:11px;height:32px/);
  assert.doesNotMatch(css2.match(/#tabbar \.pill-bg\{[^}]+\}/)[0], /box-shadow:(?!inset)/);
  assert.match(css2, /#tabbar\{[^}]*border-radius:var\(--radius-[0-9a-f]+\)/);
  assert.match(css2, /#tabbar\{[^}]*overflow:hidden/);
  // Sombra de barra/cápsula idéntica a Argent en oscuro y claro
  assert.match(css2, /#tabbar\{[^}]*box-shadow:0 18px 44px var\(--[a-z][a-z0-9-]+\),inset 0 1px 0 var\(--[a-z][a-z0-9-]+\)/);
  assert.doesNotMatch(css2, /html\[data-theme="light"\] #tabbar\{box-shadow/);
  assert.match(css2, /--accent-soft:rgba\(76,82,97,\.14\)/);
  assert.doesNotMatch(app, /M8 14\.5h\.01/); // v213: SF calendar sin puntitos (Adri)
  assert.match(app, /M3\.6 6\.4h9/); // v232: sliders rediseñados (Adri), ya no SF Symbols
  assert.match(css2, /\.day\{[^}]*height:56px;min-height:56px;border-radius:var\(--radius-[0-9a-f]+\)/);
  assert.match(css2, /\.day\.today\{box-shadow:inset 0 0 0 2px/);
});

test('[texto] calendario igual a Argent: navegación fuera, sin días vecinos, celdas altas', () => {
  // Panel del mes con huecos vacíos; los vecinos solo existen como
  // paneles laterales inertes para la paginación, nunca mezclados.
  assert.match(app, /const monthPanel = \(period, side = ''\)/);
  assert.doesNotMatch(app, /Array\.from\(\{ length: 42 \}/);
  // Navegación fuera de la tarjeta y mes con mayúscula inicial
  assert.match(app, /viewSwitch\}\$\{monthNav\('', getCalMonth\(\), isCurrent\)\}/); // v217 S4: selector antes del mes
  assert.match(app, /\$\{capFirst\(monthName\(period\)\)\} <span class=\"chev\"/); // «Diciembre de 2026» en Calendario y Finanzas
  assert.doesNotMatch(app, /fin \? capFirst\(monthName\(period\)\) : monthName\(period\)/);
  // Celda de mes: un solo dato (bote si hay, si no horas), formateador único
  assert.match(app, /const meta = amount \?/);
  assert.match(app, /fmtEUR\(bote\.amountCents\)/);
  // Celdas altas muy redondeadas, hoy doble anillo, previsto rayado discontinuo
  assert.match(css, /\.day\{[^}]*height:56px;min-height:56px;border-radius:var\(--radius-[0-9a-f]+\)/);
  assert.match(css, /\.day\.today\{box-shadow:inset 0 0 0 2px var\(--silver\),inset 0 0 0 4\.5px/);
  assert.match(css, /\.day\.previsto[^{]*\{[\s\S]*?border:1\.5px dashed var\(--[a-z][a-z0-9-]+\)/);
  assert.match(css, /\.month-nav \.nav-btn\{width:44px;height:44px/);
});

test('[texto] calendario consolidado: una sola definición .day, meta legible, sin capas 66px', () => {
  assert.equal((css.match(/^\.day\{/gm) || []).length, 1);
  assert.doesNotMatch(css, /\.day\{height:66px\}/);
  assert.doesNotMatch(css, /#cal-grid \.day\{/);
  assert.match(css, /\.day \.meta\.amt[^{]*\{font-size:var\(--fs-xs\)/);
  assert.match(css, /\.month-nav \.title\{[^}]*font-size:var\(--fs-base\)/); // efectivo; fs-lg estaba muerto
  assert.match(app, /'Libre'/); // v230: leyenda corta a 320
});

test('[texto] paridad barra+Finanzas: pista real, sin Hoy en Finanzas, tarjeta del mes sin barras', () => {
  // Barra: pista de 58, capsula a 11 del borde (6 padding + 5 de pista)
  assert.match(css, /#tabbar \.tabs\{[^}]*height:58px/);
  assert.match(css, /#tabbar\{[^}]*border-radius:var\(--radius-[0-9a-f]+\);[^}]*padding:6px/);
  assert.match(css, /#tabbar \.tab\{[^}]*gap:4px;[^}]*font-weight:500;line-height:1;/); assert.match(css, /#tabbar \.tab\{[^}]*font-size:var\(--fs-xs\)/);
  assert.match(css, /#tabbar \.tab\{[^}]*min-height:52px;padding:4px 0/);
  assert.match(css, /#tabbar \.tab\.add \.ico\{width:35px;height:35px/);
  assert.match(css, /#tabbar \.tab\.add \.svg-ico\{width:21px;height:21px;stroke-width:2\.6\}/);
  // Calculo contra la pista real: clientWidth menos padding, origen en 6
  assert.match(app, /centers: rects\.map/); // v240: centros reales de botón (antes bw/5, burbuja corrida por el padding)
  assert.match(app, /pw: bw \/ TABS\.length \+ 4/); // v235: indicador 64×32
  assert.match(app, /const restingX = idx => restingPillX\(geom\(\)\.centers/); // v240: indicador centrado en su icono
  assert.doesNotMatch(app, /pill\.style\.transform = `translate3d\(\$\{px\}px,0,0\) scale/); // la lente crece con la propiedad scale en CSS, no en el transform
  // Finanzas: sin boton Hoy (Calendario lo conserva), titulo capitalizado
  const nav = app.slice(app.indexOf('function monthNav'), app.indexOf('function renderCalendario'));
  assert.match(nav, /fin \? '' : `<button class="today-btn/);
  assert.match(css, /\.month-nav\.standalone \.title\{font-size:var\(--fs-base\);font-weight:600\}/);
  assert.match(css, /\.month-nav \.nav-btn\{width:44px;height:44px/);
  // Tarjeta del mes sin barras Entra/Sale, con detalle y prevision de bote
  const fin = app.slice(app.indexOf('function renderFinanzas'), app.indexOf('function renderHoy'));
  assert.doesNotMatch(fin, /flow-bar/);
  assert.match(fin, /El mes de \$\{monthLabel\}, en claro/);
  assert.match(fin, /M\.monthEntraDetail\(getState\(\), getFinMonth\(\)\)\.text/);
  assert.match(fin, /entraDetail/);
  assert.match(fin, /Previsión: a tu media por día trabajado, y si se cumplen los turnos previstos que quedan,/);
  assert.match(css, /\.fin-summary\{border-radius:var\(--radius-[0-9a-f]+\);padding:20px\}/);
  assert.match(css, /\.fin-flow \.flabel\{color:var\(--dim\);font-size:var\(--fs-base\)\}/);
  assert.match(css, /\.fin-flow \.fvalue\{font-size:var\(--fs-2xl\);font-weight:700/);
  assert.match(css, /\.fin-summary \.queda-row\{[^}]*border-top:1px solid var\(--hairline\);margin-top:12px;padding-top:8px\}/);
  assert.match(css, /\.fin-summary \.queda-row \.flabel\{font-size:var\(--fs-base\);font-weight:500\}/);
  assert.match(css, /\.fin-summary \.queda-row \.fvalue\{font-size:var\(--fs-3xl\);font-weight:700/);
  // Cuentas y acciones
  assert.match(css, /\.big\.fin\{font-size:var\(--fs-[a-z0-9-]+\)\}/);
  assert.match(css, /\.account-row\{[^}]*background:var\(--surface2\);border-radius:var\(--radius-[0-9a-f]+\);min-height:56px/);
  assert.match(css, /\.add-account\{[^}]*justify-content:center;[^}]*color:var\(--accent\);font-weight:700;font-size:var\(--fs-body\);min-height:48px/);
  assert.match(css, /\.quick-actions button\{border-radius:var\(--radius-[0-9a-f]+\)/); assert.match(css, /\.quick-actions button\{[^}]*min-height:68px/); // efectivo 68; 64 estaba muerto
  assert.doesNotMatch(css, /\.quick-actions button\{border-radius:var\(--radius-[0-9a-f]+\)\}/);
});

test('[texto] animaciones premium iOS: muelles, continuidad y solo transform/opacity', () => {
  assert.match(css, /--ease-ios:cubic-bezier\(\.32,\.72,0,1\)/);
  assert.match(css, /--spring:cubic-bezier\(\.25,1\.08,\.35,1\)/); assert.match(css, /--spring-soft:cubic-bezier\(\.28,1\.03,\.36,1\)/);
  assert.match(css, /@keyframes sheet-in\{from\{transform:translateY\(56px\);opacity:0\}/);
  assert.match(css, /\.seg-thumb\{[^}]*transition:transform 250ms var\(--spring-soft\)/);
  assert.match(css, /\.swipe \.content\{[^}]*transition:transform 250ms var\(--spring-soft\)/); // v224: fusionada en su regla base
  assert.doesNotMatch(css, /animation-delay:min\(calc\(var\(--i,0\)\*20ms\),160ms\)/); // v224: sin cascada
  assert.doesNotMatch(css, /transition:(width|height|top|left|margin|padding)/);
  assert.match(app, /Math\.max\(140, Math\.min\(220, 230 - Math\.max\(0, vel\) \* 70/); // cierre por arrastre rápido según velocidad
  assert.match(app, /rubber\(baseDx \+ mx, -width, 0, 26\)/); // filas 1:1 con goma iOS, sin tope seco
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\s+\*,\*::before,\*::after\{animation:none!important;transition:none!important\}/);
  // Duraciones ágiles (v50): sin cola de asentamiento que el dedo espere.
  assert.match(css, /\.sheet\{[^}]*animation:sheet-in 250ms var\(--ease-ios\)/);
  assert.match(css, /\.toast\{[^}]*animation:toast-in 250ms/);
  assert.doesNotMatch(css, /\.bar\{animation:bar-grow/); // v224: barras instantáneas
  assert.doesNotMatch(css, /animation:(sheet-in \.55|bar-grow \.85)s|transition:transform \.(45|56)s/);
  assert.match(app, /performance\.now\(\) \+ 400/); // escudo ghost sin comerse toques legítimos
  assert.match(app, /reducedMotion\(\) \? 0 : 80/); // encadenado menú→formulario sin espera muerta
});

test('[texto] hojas fijas: anclaje sin desplazamiento horizontal', () => {
  assert.match(css, /\.sheet\{[^}]*left:0;right:0;margin-inline:auto;width:min\(672px,100%\);max-width:100%;overflow-x:hidden;overflow-y:auto/);
  assert.match(css, /\.sheet\.context\{[^}]*left:0;right:0;margin-inline:auto/);
  assert.match(css, /html,body\{max-width:100%;overflow-x:clip\}/);
  assert.match(css, /body\.sheet-open\{overflow:hidden;overscroll-behavior:none\}/);
  assert.doesNotMatch(css, /translate\(-50%/);
  assert.doesNotMatch(app, /translate\(-50%/);
  assert.match(app, /translate3d\(0,\$\{dy\}px,0\)/);
});

test('[texto] auditoría interfaz/animaciones/accesibilidad: gestos, foco, contraste y estrecho', () => {
  // Toda hoja cierra tirando hacia abajo desde asa, cabecera y cuerpo
  // (menú del +, día de Calendario, encadenadas y contexto): el táctil
  // va por touchmove no pasivo y el cuerpo desplazado deja el scroll.
  assert.match(app, /sheetEl\.addEventListener\('touchmove'/);
  assert.match(app, /if \(moveDrag\(t\.clientX, t\.clientY\)\) e\.preventDefault\(\)/);
  assert.match(app, /scrollEl\.scrollTop > 0 && target\.closest\('\.sheet-scroll'\)/);
  assert.doesNotMatch(app, /if \(!opts\.context && !e\.target\.closest\('\.grab,\.sheet-head'\)\) return;/);
  // Pie de hoja solo al final; foco de retorno por descriptor tras repintar.
  assert.match(app, /const trailing = \[\]/);
  assert.match(app, /const returnDesc = lastFocused/);
  assert.match(app, /sheetLabel = opts\.label/);
  // Barra con teclado y filas con flick/cierre al tocar fuera.
  assert.match(app, /bar\.onkeydown = e =>/);
  assert.match(app, /ArrowRight.*ArrowLeft.*Home.*End/s);
  assert.match(app, /flick < -0\.5 && dx < -24/);
  assert.match(app, /Tocar fuera de una fila abierta la cierra/);
  assert.match(app, /pointerleave.*active && !horizontal/s);
  // Grupos con nombre, teclado de importe etiquetado y sin anuncios por dígito.
  assert.match(app, /function labelGroups\(root\)/);
  assert.match(app, /aria-label="Teclado de importe"/);
  assert.match(app, /aria-label="Nueva categoría de/);
  // Contraste: bote pendiente sobre pastel ya no va en ámbar (1,1:1 en oscuro).
  assert.doesNotMatch(app, /color:var\(--amber\)">Bote pendiente/);
  // Celda con un solo dato y letra nunca por debajo de 11px.
  // v200: amt-long vuelve solo para el importe de 3 cifras, con suelo
  // de 11px y acotado por vw (el € se cortaba en el iPhone de Adri);
  // amt-xl/amt-xxl siguen fuera.
  assert.doesNotMatch(app, /' both'|amt-xl|amt-xxl/);
  assert.doesNotMatch(css, /\.day\.both|amt-xl|amt-xxl/);
  // CSS válido: color-mix dentro de @supports, sin llave suelta.
  assert.match(css, /@supports \(background:color-mix/);
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);
  // Barra compacta: lupa a la derecha y salida deslizándose.
  assert.match(css, /#compact-bar \.icon-btn\{[^}]*margin-left:auto/);
  assert.match(css, /visibility 0s linear 250ms/);
  assert.match(app, /syncScrolled\(\);/);
  // Estrecho/ancho: cifras y rejillas sin desborde, semana y Finanzas con dirección.
  assert.match(css, /\.mini-stats \.value\{[^}]*font-size:var\(--fs-[a-z0-9-]+\)/);
  assert.match(css, /\.grid2\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(css, /\.page\.month-in-(right|left)/); // v224: mes instantáneo
  assert.match(app, /pendingScroll = el\.dataset\.scroll/); // Fase 2: Mes|Semana|Resumen
  // Cifras es-ES en la puesta en marcha y festivo que no resucita.
  assert.match(app, /draft\.work/);
  assert.match(app, /\$\('#lh-name'\)\.value = ''/);
});

test('[texto] auditoría 4: la versión actual no es «datos dañados» y guardar sin sitio no finge', () => {
  // schemaVersion 2 es la versión de hoy: marcarla futura bloqueaba el guardado.
  assert.match(app, /Number\(parsed\.version\) > M\.SCHEMA_VERSION/);
  assert.doesNotMatch(app, /Number\(parsed\.version\) > 1/);
  assert.match(app, /ensureStateShape/);
  // Deshacer y ajustes directos revierten en memoria si no se pudo guardar.
  assert.match(app, /sin sitio: memoria y disco deben decir lo mismo/);
  assert.match(app, /sin sitio: no se finge guardado/);
  // Otra pestaña manda: el deshacer viejo no pisa su guardado.
  assert.match(app, /clearUndo\(\);\s*\n\s*corrupt\.decisionPending = false/);
  // Pago fijo con meses apuntados no cambia de gasto a ingreso.
  assert.match(app, /desapúntalos antes de cambiarlo de gasto a ingreso/);
  // La lista de pagos del mes sale del modelo (mira el ancla).
  assert.match(app, /const allPaymentsForMonth = period => M\.allPaymentsForMonth/);
  // Efectivo/Banco son papeles únicos al cambiar el tipo de una cuenta.
  assert.match(app, /papeles únicos/);
  // SW: solo su caché, nunca una vieja del mismo origen.
  assert.match(sw, /aine-v[0-9]+/);
  assert.match(sw, /caches\.open\(CACHE\)\.then\(c => c\.match/);
  assert.doesNotMatch(sw, /caches\.match\(e\.request/);
  // Watchdog sin bucle de recarga si sessionStorage no está.
  assert.match(boot, /aine-boot-retry-at/);
  // Legibilidad fina +1px y asomo fundido bajo la barra flotante.
  assert.match(css, /\.balance-row \.unfixed\{[^}]*font-size:var\(--fs-xs\)/);
  assert.match(css, /\.week-strip \.day \.meta\{[^}]*font-size:var\(--fs-xs\)/);
  assert.match(css, /body::after\{[^}]*z-index:var\(--z-fade\);[^}]*pointer-events:none;[\s\S]*?linear-gradient\(to top,var\(--bg\) 0 18%,transparent 100%\)/);
});

test('[texto] ghost tap del +: el click sintético no encadena hojas', () => {
  // Simulación del vídeo: soltar en Añadir abre «¿Qué apuntas?» en
  // pointerup y el click sintético posterior cae sobre Ingreso/
  // Transferencia, bajo el dedo. Debe consumirse solo ese click.
  const start = app.indexOf('let sheetGeneration = 0;');
  const end = app.indexOf('let sheetCleanup = null;', start);
  assert.ok(start > 0 && end > start);
  const snippet = app.slice(start, end);
  const listeners = [];
  const fakeDocument = {
    addEventListener: (type, fn, opts) =>
      listeners.push({ type, fn, capture: opts === true || !!opts?.capture }),
  };
  let now = 1000;
  const fakePerformance = { now: () => now };
  const api = new Function('document', 'performance',
    `${snippet}; return { armGhostClickShield, markSheetChangedForActivePointers };`
  )(fakeDocument, fakePerformance);
  const fire = (type, capture, props = {}) => {
    const e = {
      type, pointerId: 1, pointerType: 'touch', button: 0, detail: 1,
      clientX: 196, clientY: 780, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; },
      stopImmediatePropagation() { this.stopped = true; },
      ...props,
    };
    for (const l of listeners.filter(x => x.type === type && x.capture === capture)) l.fn(e);
    return e;
  };
  // 1) + de la barra: la hoja se abre durante pointerup (antes del click).
  fire('pointerdown', true);
  api.markSheetChangedForActivePointers(); // openAddMenu en el handler de la barra
  fire('pointerup', false);
  const ghost = fire('click', true);
  assert.equal(ghost.prevented, true);
  assert.equal(ghost.stopped, true); // no llega a la fila Ingreso/Transferencia
  // 2) El siguiente toque real, ya con el menú a la vista, sí funciona.
  fire('pointerdown', true);
  fire('pointerup', false);
  const real = fire('click', true);
  assert.equal(real.prevented, false);
  assert.equal(real.stopped, false);
  // 3) Pulsación larga: la hoja se abre con el dedo aún abajo.
  fire('pointerdown', true, { clientX: 80, clientY: 300 });
  api.markSheetChangedForActivePointers();
  fire('pointerup', false, { clientX: 80, clientY: 300 });
  assert.equal(fire('click', true, { clientX: 82, clientY: 302 }).stopped, true);
  // 4) Encadenar desde una fila: el click ya se consumió al elegirla; la
  // hoja siguiente (285 ms después) no hereda escudo y acepta toques.
  fire('pointerdown', true, { clientX: 196, clientY: 600 });
  fire('pointerup', false, { clientX: 196, clientY: 600 });
  assert.equal(fire('click', true, { clientX: 196, clientY: 600 }).stopped, false);
  now += 285;
  api.markSheetChangedForActivePointers(); // chainSheet abre el formulario
  fire('pointerdown', true, { clientX: 196, clientY: 780 });
  fire('pointerup', false, { clientX: 196, clientY: 780 });
  assert.equal(fire('click', true, { clientX: 196, clientY: 780 }).stopped, false);
  // 5) Teclado/lector (detail 0) no se consume ni gasta el escudo; un click
  // lejano tampoco. El fantasma cercano sigue consumiéndose.
  api.armGhostClickShield(196, 780);
  assert.equal(fire('click', true, { detail: 0, clientX: 0, clientY: 0 }).stopped, false);
  assert.equal(fire('click', true, { clientX: 40, clientY: 120 }).stopped, false);
  assert.equal(fire('click', true).stopped, true);
  // Cableado real: barra arma antes de seleccionar; fondo inerte hasta
  // terminar el cierre; raíz de hojas modal desde el primer instante.
  assert.match(app, /armGhostClickShield\(e\.clientX, e\.clientY\);\s*\n\s*selectTab\(target, vel\);/);
  assert.match(app, /El fondo sigue inerte durante toda la salida/);
  assert.match(css, /#sheet-root\{position:fixed;inset:0;z-index:var\(--z-scrim\);pointer-events:none\}/);
  assert.match(css, /body\.sheet-open #app,body\.sheet-open #tabbar,body\.sheet-open #compact-bar\{pointer-events:none!important\}/);
});

test('[texto] cuenta: recuperación, contraseña nueva, borrado de nube y descarga al volver', () => {
  assert.match(app, /He olvidado mi contraseña/);
  assert.match(app, /recoverPassword\(email, location\.origin \+ location\.pathname\)/);
  assert.match(app, /type=recovery/);
  assert.match(app, /openNewPasswordSheet/);
  assert.match(app, /Borrar mis datos de la nube/);
  assert.match(app, /sync-delete-cloud/);
  // Al volver a primer plano se comprueba la nube aunque no haya dirty,
  // con freno de 30 s.
  assert.match(app, /lastForegroundSync/);
  assert.match(app, /Date\.now\(\) - lastForegroundSync < 30000/);
  // El token de confirmación no se queda en la URL.
  assert.match(app, /access_token=/);
});

test('[texto] rediseño: dashboard Hoy, onboarding guiado, Finanzas y Calendario', () => {
  assert.match(app, /home-layout/);
  assert.match(app, /Bote de hoy/);
  assert.match(app, /work-actions/);
  assert.match(app, /add-shift-today/);
  assert.match(app, /Paso 1 de 3/);
  assert.match(app, /Paso 3 de 3/);
  const setup = app.slice(app.indexOf('function openSetup()'), app.indexOf('function dayCell('));
  assert.doesNotMatch(setup, /signField|±/);
  assert.match(app, /movementGroups/);
  assert.match(app, /day-group-title/);
  assert.match(app, /unfixed-pill/);
  assert.doesNotMatch(app, /state-bar/); // barrita eliminada: manda el color
  assert.match(app, /menu-context/);
  assert.match(app, /toast-check/);
  assert.doesNotMatch(css, /\.home-tiles\{/); // v220: tarjeta bajo Mi dinero fuera
  assert.match(css, /html\[data-theme="light"\] #tabbar/);
});

test('[texto] pulido fino: Hoy completo, toast por tipo, semana rápida', () => {
  assert.match(app, /Horas y vacaciones/);
  assert.match(app, /Lo que viene/);
  assert.match(app, /toast-check \$\{kind\}/);
  assert.match(app, /week-bote/);
  assert.doesNotMatch(app, /wr-quick/); // semana de Calendario eliminada (Fase 4)
  assert.match(app, /es-bote/);
  assert.match(app, />Trabajo</);
  assert.match(css, /\.toast-check\.error\{/);
  assert.doesNotMatch(css, /\.wr-quick/);
});

test('[texto] SW: todo import real está en ASSETS y todo ASSET existe en disco', () => {
  // Si un módulo nuevo no entra en ASSETS, cache.addAll falla entero y la
  // versión nueva nunca se activa (fallo seguro, pero silencioso). Este
  // test lo convierte en fallo ruidoso antes de publicar.
  const assetsLine = sw.match(/const ASSETS = \[([^\]]+)\]/)[1];
  const assets = [...assetsLine.matchAll(/'([^']+)'/g)].map(m => m[1]);
  const assetSet = new Set(assets);
  // Los helpers ledger todavía aislados (no forman parte del grafo de la app)
  // se cargan solo en sus pruebas dedicadas; no deben forzar su inclusión
  // prematura en ASSETS antes de activar el modo ledger.
  for (const source of jsSources.filter(source => !['ledger-commit.js', 'ledger-coordinator.js', 'ledger-auth-lifecycle.js', 'demo.js', 'design.js', 'interactions.js', 'navigation.js', 'overview.js', 'profile.js', 'search.js', 'symbols.js'].includes(source.name))) {
    const specifiers = [
      ...source.text.matchAll(/(?:from\s+|import\s*\(\s*)['"](\.[^'"]+)['"]/g),
    ].map(m => m[1]);
    for (const spec of specifiers) {
      const resolved = normalize(join(dirname(source.path), spec));
      // types.js solo se importa en JSDoc (sin código runtime): no se
      // precarga ni se cachea (v168).
      if (resolved === 'types.js') continue;
      assert.ok(assetSet.has(resolved),
        `${source.path} importa ${spec} (${resolved}) y no está en ASSETS de sw.js`);
    }
  }
  // Entradas que index.html carga directamente: también deben cachearse.
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https?:|data:|#)/.test(m[1])) continue;
    assert.ok(assetSet.has(m[1]), `index.html carga ${m[1]} y no está en ASSETS de sw.js`);
  }
  for (const asset of assets)
    assert.ok(projectFileExists(asset), `ASSETS incluye ${asset} pero no existe en disco`);
});

test('[texto] pie de hoja en el flujo: no tapa el contenido al abrir', () => {
  // Regresión captura Adri: el pie sticky se pegaba sobre el selector
  // de método en Bote/Cerrar el día. Ahora el cuerpo desplaza en
  // .sheet-scroll y el pie reserva su alto fuera del scroll.
  assert.match(app, /scrollEl\.className = 'sheet-scroll'/);
  assert.match(app, /insertBefore\(scrollEl, footEl\)/);
  assert.match(css, /\.sheet:not\(\.context\)\{display:flex;flex-direction:column;overflow:hidden/);
  assert.match(css, /\.sheet-scroll\{[^}]*overflow-y:auto/);
  assert.match(css, /\.sheet-foot\{[^}]*position:relative;flex:none/);
  assert.doesNotMatch(css, /\.sheet-foot\{position:sticky/);
  // Sin degradado sobre el pie: oscurecía el selector Estado.
  assert.doesNotMatch(css, /\.sheet-foot::before/);
  // Botón centrado: el pie sangra simétrico sin que max-width:100%
  // de .sheet>* lo cape y lo desplace a la izquierda.
  assert.match(css, /\.sheet-foot\{[^}]*width:calc\(100% \+ \(2 \* var\(--sheet-pad\)\)\);max-width:none;/);
  assert.match(css, /\.sheet-foot \.btn\{margin-left:auto;margin-right:auto;text-align:center\}/);
  assert.match(css, /body\.sheet-open #toast-root\{[^}]*top:/);
});

test('[texto] módulos reales: ningún helper usado sin importar (la concatenación lo enmascaraba)', () => {
  // Regresión v50: $ sin importar en sheets-*/view-calendario y syncClient
  // sin desestructurar en view-hoy rompían Hoy y las hojas en la PWA real.
  const helpers = ['$', 'esc', 'icon', 'announce', 'fmtDate', 'capFirst', 'monthName',
    'reducedMotion', 'currentTranslate', 'scrollTopSmooth'];
  for (const { name, text } of jsSources) {
    if (name === 'util.js') continue;
    const imports = (text.match(/^import.*$/gm) || []).join(' ');
    for (const h of helpers) {
      const used = new RegExp(`(?<![\\w$.])${h.replace('$', '\\$')}\\s*\\(`).test(text);
      if (!used) continue;
      const declared = imports.includes(h) ||
        new RegExp(`(const|let|function)\\s+${h.replace('$', '\\$')}\\b`).test(text);
      assert.ok(declared, `${name} usa ${h} sin importarlo`);
    }
  }
  const hoy = jsSources.find(s => s.name === 'view-hoy.js').text;
  assert.match(app, /openDaySheet, syncClient, swipeRow, syncAlertState \} = ctx/);
});

test('[texto] smooth iOS v51: todas las animaciones con muelles/curvas nativas, sin rebote ni cola muerta', () => {
  // Curvas: nada de overshoot fuerte en todo el CSS.
  assert.doesNotMatch(css, /cubic-bezier\([^)]*1\.(1[5-9]|[2-9]\d)/);
  assert.match(css, /--ease-ios:cubic-bezier\(\.32,\.72,0,1\)/);
  assert.match(css, /--spring:cubic-bezier\(\.25,1\.08,\.35,1\)/);
  assert.match(css, /--spring-soft:cubic-bezier\(\.28,1\.03,\.36,1\)/);
  // Inventario: cada animación efectiva sale del bloque final smooth.
  const smooth = css.slice(css.indexOf('Sistema smooth iOS (v51)'));
  for (const sel of ['button{', '.day,.row', '.pressing{', '.chip{', '.quick-amounts button{',
    '#compact-bar{', '#tabbar .tab .ico',
    '.sheet{', '.sheet.chained{', // v224: fuera entrada de página/tarjetas
    '.sheet.context{', '.sheet.closing{', '.sheet.context.closing{', '.scrim{', '.scrim.closing{',
    '.segmented button{',
    '.cal-track,#week-track{', 'details.fold summary .chev', // v224: .swipe .content fusionada en su base
    '.search-input{', '.toast{', '.toast.leaving{',
    '.bar-col{']) { // v224: barras/sobres instantáneos, fuera del inventario
    assert.ok(smooth.includes(sel), `falta ${sel} en el sistema smooth`);
  }
  assert.match(css, /#tabbar \.pill-bg\{[^}]*transition:transform 250ms var\(--spring\)/); // consolidada antes del bloque smooth, mismo valor efectivo
  assert.match(css, /\.keypad button\{[^}]*transition:transform .16s var\(--spring-soft\)/); // v197: fusionada en su primera regla
  assert.match(css, /\.seg-thumb\{[^}]*transition:transform 250ms var\(--spring-soft\)/); // v197: idem
  // switch/setup-dots/fold-body: transición consolidada en su regla base, mismo valor efectivo
  assert.match(css, /\.switch::after\{[^}]*transition:transform 250ms var\(--spring-soft\)/);
  assert.match(css, /\.setup-dots i\{[^}]*transition:background-color \.22s ease-out/);
  assert.match(css, /details\.fold \.fold-body\{[^}]*animation:/);
  assert.doesNotMatch(smooth, /transition:(width|height|top|left|margin|padding)/);
  assert.match(smooth, /@media \(prefers-reduced-motion:reduce\)/);
  // Cierre de hojas rápido: 190/160 ms, timer exacto, encadenado a 80 ms.
  assert.match(css, /\.sheet\.closing\{animation:sheet-out \.19s/);
  assert.match(css, /\.sheet\.context\.closing\{animation:context-out \.16s/);
  assert.match(app, /const dur = context \? 160 : \(y > 24 \? 200 : 280\)/); // v225: cierre sin cola de 350ms
  assert.match(app, /sheetClosing = setTimeout\(finish, dur\)/);
  assert.match(app, /reducedMotion\(\) \? 0 : 80/);
  // Continuidad al interrumpir: posición visual actual en cápsula,
  // segmentados, hojas y toast; gestos 1:1 con goma y velocidad suavizada.
  assert.match(app, /dataset\.built/ /* v231: la barra no se recrea */);
  assert.match(app, /prevSegX/);
  assert.match(app, /const y = Math\.max\(0, currentTranslate\(sheet\)\.y\)/);
  assert.match(app, /clampPillX\(x \+ grabOffset - g\.pw \/ 2, g\.bw, g\.pw/); // v184: burbuja dentro de la barra, sin goma que la saque
  assert.match(app, /rubber\(baseDx \+ mx, -width, 0, 26\)/);
  assert.match(app, /rubber\(baseX \+ mx, -page, page, 28\)/); // 1:1 hasta el panel vecino
  assert.match(app, /track\.vel\(\) \* 110/); // momento de la cápsula al soltar
  assert.match(app, /cubic-bezier\(\.28,1\.03,\.36,1\)/); // latido del importe
});

test('[texto] swipe calendario paginado: panel entero recortado, sin desalineación (v52)', () => {
  // Regresión captura Adri (junio 2027): la rejilla se desplazaba sin las
  // letras de la semana, se cortaba y asomaba fuera de la tarjeta.
  // Ahora letras + rejilla viajan en el mismo panel, con el vecino al
  // lado, dentro de un viewport que recorta.
  assert.match(app, /class="cal-viewport"><div class="cal-track" id="cal-track"/);
  assert.match(app, /monthPanel\(shiftPeriod\(getCalMonth\(\), -1\), 'prev'\)/);
  assert.match(app, /monthPanel\(shiftPeriod\(getCalMonth\(\), 1\), 'next'\)/);
  // Paneles vecinos inertes y sin acciones: ni foco, ni click, ni long-press.
  assert.match(app, /aria-hidden="true" inert/);
  assert.match(app, /replaceAll\('data-action="day"', 'tabindex="-1" aria-hidden="true" data-side-day'\)/);
  assert.match(css, /\.cal-viewport\{overflow:hidden;touch-action:pan-y\}/);
  assert.match(css, /\.cal-card\{[^}]*overflow:hidden/);
  assert.match(css, /\.cal-panel\.side\.prev\{transform:translateX\(calc\(-100% - 16px\)\)\}/);
  assert.match(css, /\.cal-panel\.side\.next\{transform:translateX\(calc\(100% \+ 16px\)\)\}/);
  assert.match(css, /\.weekdays\{[^}]*gap:4px/); // mismo hueco que .cal
  // v224: entrada con flechas/Hoy instantánea, sin slide de bloque.
  assert.doesNotMatch(css, /\.page\.month-in-(right|left)/);
  // Gesto: 1:1, paginación completa y repintado ya en su sitio (paged),
  // cancelación con vuelta exacta a 0 y limpieza de estilos en línea.
  assert.match(app, /const commit = dir =>/);
  assert.match(app, /onSwipe\(dir, \{ paged: true \}\)/);
  assert.match(app, /monthSlide: opts\?\.paged \? 0 : dir/);
  assert.match(app, /settleTo\(0, dur, clearInline\)/);
  assert.match(app, /e\.type !== 'touchcancel'/);
  assert.match(app, /e\.preventDefault\(\); \/\/ blindado: nunca dispara «volver atrás» de iOS/);
  assert.match(sw, /aine-v[0-9]+/);
});

test('[texto] media de bote, gráfico de sobres y punto de vencido (v53)', () => {
  // Hoy (Fase 2): bote del mes con su media diaria en la fila compacta
  // «Este mes»; sin bote no se inventa media.
  assert.match(app, /media \$\{M\.fmtEUR\(Math\.round\(ms\.bote\.totalCents/);
  assert.match(app, /home-month/);
  // Finanzas (Fase 2): el sobre vive integrado en la fila de categoría,
  // con escala honesta (mayor de techo y gastado) y marca del techo.
  assert.match(app, /Sobre de \$\{esc\(r\.category\)\}/);
  assert.match(app, /const scale = b \? Math\.max\(1, b\.limitCents, b\.spentCents\) : 1/);
  assert.match(app, /envelope-limit" data-left="\$\{Math\.round\(b\.limitCents \/ scale/);
  assert.doesNotMatch(app, /Sobres del mes/);
  assert.doesNotMatch(css, /\.envelope-track i\{[^}]*animation:bar-x/); // v224: sobre instantáneo
  assert.match(css, /\.envelope-limit\{position:absolute/);
  // Calendario: punto discreto + etiqueta accesible en mes y semana,
  // leyenda, y vencidos calculados una vez con firma (no por celda).
  assert.match(app, /overduePaymentsByDate\(st, t\)/);
  assert.match(app, /class="overdue-dot" aria-hidden="true"/);
  assert.match(app, /pago vencido: \$\{overdue\.map/);
  assert.match(app, /overdue-legend-dot"><\/i>Vencido/); // v230
  assert.match(app, /pago vencido: \$\{overdue\.map/);
  assert.match(css, /\.day \.overdue-dot\{position:absolute;top:5px;right:5px/);
  assert.match(sw, /aine-v[0-9]+/);
});
