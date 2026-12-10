import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));

test('la barra recuerda la pestaña pulsada: la captura del puntero no se come el toque', () => {
  // setPointerCapture reasigna pointerup a #tabbar; el destino debe salir
  // de lo guardado en pointerdown, no de e.target al soltar.
  assert.match(app, /downTab = TABS\[downIdx\]/);
  assert.match(app, /const target = moved \? TABS\[curIdx\]\?\.id : \(downTab/);
  assert.match(app, /bar\.onclick =/); // respaldo teclado / sin Pointer Events
  assert.doesNotMatch(app, /e\.target\.closest\('\[data-tab\]'\)\?\.dataset\.tab;\n    if \(!target\)/);
});

test('sin onboarding no se pinta el panel en ceros', () => {
  const hoy = app.slice(app.indexOf('function renderHoy()'), app.indexOf('function onboardingCard()'));
  assert.match(hoy, /if \(!state\.onboarded\) \{[\s\S]*onboardingCard\(\)[\s\S]*return|if \(!state\.onboarded\) \{[\s\S]*return/);
  assert.ok(hoy.indexOf('onboardingCard()') < hoy.indexOf('Tienes en total'));
  assert.match(app, /Fija al menos tu banco o tu efectivo/);
});

test('la app se llama Áine en título, manifest y bienvenida', () => {
  assert.match(html, /<title>Áine<\/title>/);
  assert.equal(manifest.name, 'Áine');
  assert.equal(manifest.short_name, 'Áine');
  assert.match(app, /Bienvenido a Áine/);
});

test('iconos SVG de un solo grosor y sin glifos de texto en la barra', () => {
  assert.match(app, /const ICON_PATHS = \{/);
  assert.match(css, /\.svg-ico\{[^}]*stroke-width:1\.8/);
  assert.doesNotMatch(app, /ico: '[⌂▦▤⚙]'/);
});

test('sin cero con signo y sin mayúsculas en cada palabra', () => {
  assert.match(app, /fmtSignedEUR\(ms\.sale, '−'\)/);
  assert.doesNotMatch(css, /text-transform:capitalize/);
  assert.doesNotMatch(app, /text-transform:capitalize/);
});

test('barra flotante sin sombra cuadrada y cápsula solo tras el icono', () => {
  const bar = css.slice(css.indexOf('#tabbar{'), css.indexOf('/* ---------- Calendario'));
  assert.doesNotMatch(bar, /backdrop-filter|linear-gradient/);
  assert.match(bar, /#tabbar \.pill-bg\{[^}]*top:11px;height:32px/);
  assert.match(bar, /#tabbar \.tab \.svg-ico\{width:22px;height:22px/);
  assert.match(bar, /tab\.active \.ico[^{]*\{transform:scale\(1\.16\)\}/);
});

test('calendario: días normales oscuros con punto y palabra Libre en la celda', () => {
  assert.match(css, /\.day\{[^}]*background:color-mix\(in srgb,var\(--surface2\) 40%,transparent\)/);
  assert.match(css, /\.month-nav \.title\{[^}]*white-space:nowrap/);
  assert.match(app, /<span class="meta word">Libre<\/span>/);
  assert.match(app, /state-dot/);
  assert.doesNotMatch(css, /\.day\.today,\.week-row\.today\{box-shadow:inset 0 0 0 2px/);
});

test('animaciones: muelle de cápsula desde la posición anterior y transición de página con dirección', () => {
  assert.match(app, /let lastPillIdx = null/);
  assert.match(app, /place\(lastPillIdx \?\? activeIdx\)/);
  assert.match(app, /tab-in-right/);
  assert.match(app, /tab-in-left/);
  assert.match(css, /\.page\.tab-in-right\{animation:rise \.38s/);
  assert.match(css, /#tabbar \.pill-bg\{transition:transform \.56s cubic-bezier\(\.34,1\.25,\.4,1\)/);
});

test('animaciones: hojas y menús entran y salen, swipe de mes como Argent', () => {
  assert.match(app, /sheet\.classList\.add\('closing'\)/);
  assert.match(css, /\.sheet\.closing\{animation:sheet-out/);
  assert.match(css, /\.sheet\.context\{animation:sheet-in/);
  assert.match(app, /Math\.abs\(dx\) > 42/);
  assert.match(css, /\.toast\.leaving\{animation:toast-out/);
  assert.doesNotMatch(css, /transition:height/);
});

test('hojas ricas: método del bote, turno partido y categorías separadas', () => {
  assert.match(app, /data-method/);
  assert.match(app, /En efectivo \(€\)/);
  assert.match(app, /Nota \(opcional\)/);
  assert.match(app, /Seguido/);
  assert.match(app, /Partido/);
  assert.match(app, /Descanso/);
  assert.match(app, /Repetir esta semana/);
  assert.match(app, /normalizeCategories\(state\.categories\)\[catKind\]/);
  assert.match(app, /categoryOptions\(m\.category, kind\)/);
});

test('teclado de importe con rápidos aprendidos en Bote, Movimiento y Cerrar el día', () => {
  assert.match(app, /function amountKeypadHTML/);
  assert.match(app, /function bindAmountKeypad/);
  assert.match(app, /quickAmountsFor\(state, quickSource\)/);
  assert.match(app, /amountKeypadHTML\('b'\)/);
  assert.match(app, /amountKeypadHTML\('m', \{ compact: true \}\)/);
  assert.match(app, /amountKeypadHTML\('c', \{ label: 'Bote', compact: true \}\)/);
  assert.match(app, /amount\.setSource\(kind\)/); // rápidos por Gasto/Ingreso
  assert.doesNotMatch(app, /\[25, 40, 45, 50, 60, 75\]/); // ya no son fijos
  assert.doesNotMatch(app, /id="m-amount"|id="c-bote"/);
  assert.match(css, /\.keypad\.compact button\{min-height:46px/);
  assert.match(css, /\.quick-amounts button\.active\{background:var\(--silver\)/);
});

test('cuenta con tipo Tarjeta/Otra y borrado seguro desde su hoja', () => {
  assert.match(app, /data-ac-type/);
  assert.match(app, /\['tarjeta', 'Tarjeta'\], \['otra', 'Otra'\]/);
  assert.match(app, /accountDeleteBlocker\(state, a\.id\)/);
  assert.match(app, /deleteAccount\(state, a\.id\)/);
  assert.match(app, /Guardar nombre y tipo/);
  assert.match(app, /ACCOUNT_TYPES\[a\.type\]/);
});

test('ajuste de bolsa con atajos, puesta a cero y fecha', () => {
  assert.match(app, /data-hora-quick/);
  assert.match(app, /Dejar la bolsa a cero/);
  assert.match(app, /id="h-date"/);
  assert.match(app, /Saldo actual:/);
});

test('auditoría: método del bote en el listado y movimiento del bote redirige', () => {
  assert.doesNotMatch(app, /Cobrado · en Efectivo/);
  assert.match(app, /existing\?\.link\?\.type === 'bote'/);
  assert.match(app, /Con bote, el día queda como trabajado/);
});


test('auditoría app: corrupto con aviso, mover sin pisar y enlaces protegidos', () => {
  assert.match(app, /aine-corrupt-backup/);
  assert.match(app, /datos guardados están dañados/);
  assert.match(app, /Ese día ya tiene bote: edítalo o bórralo antes de mover este/);
  assert.match(app, /Ese día ya tiene una marca/);
  assert.match(app, /su marca de trabajado no se puede mover/);
  assert.match(app, /const historical = existing\?\.status !== 'pendiente' && !!existing\?\.historical/);
  assert.match(app, /Las dos patas siempre iguales/);
  assert.match(app, /no puede cambiar de gasto a ingreso/);
  assert.doesNotMatch(app, /saveWarned/);
  assert.match(app, /const recentFrom = M\.addDays\(t, -31\)/);
});

test('auditoría interfaz: pagos accesibles sin swipe y borrado de movimiento en su hoja', () => {
  assert.match(app, /data-action="edit-payment"/);
  assert.match(app, /'edit-payment': \(\) =>/);
  assert.match(app, />Apuntar<\/button>/);
  assert.match(app, /id="m-delete"/);
  assert.doesNotMatch(app, /Desliza una fila para apuntarla/);
});

test('auditoría interfaz: foco, historial y gestos cancelados', () => {
  assert.match(app, /sheetHistoryOpen/);
  assert.match(app, /function chainSheet/);
  assert.doesNotMatch(app, /setTimeout\(fn, 285\)/);
  assert.match(app, /!sheet\.contains\(ae\) \|\| ae\.tabIndex < 0/); // trampa si el foco escapó
  assert.match(app, /e\.type === 'pointercancel'\) dx = baseDx/); // swipe cancelado vuelve
  assert.match(app, /e\.type === 'touchcancel'/); // swipe de mes cancelado no cambia de mes
  assert.match(app, /addEventListener\('resize'/); // cápsula/pastillas al rotar
  assert.match(css, /\.sheet\.closing,\.scrim\.closing\{pointer-events:none\}/);
});

test('auditoría interfaz: estados accesibles y etiquetas completas', () => {
  assert.match(app, /role="switch" aria-checked/);
  assert.match(app, /const syncPressed/);
  assert.match(app, /bote pendiente de cobrar/); // en la etiqueta del día
  assert.match(app, /aria-pressed="\$\{mo\.period === sel\}"/); // gráfica
  assert.match(app, /aria-label="Repetir el \$\{n\}"/);
  assert.match(app, /id="q-status" role="status"/); // estado en vivo sin anunciar cada botón
  assert.match(app, /role="status" aria-live="off" aria-label="Importe:/);
  assert.match(app, /const dias = n =>/); // 1 día, no 1 días
  assert.doesNotMatch(app, /\$\{ms\.bote\.days\} días/);
});

test('auditoría interfaz: contraste, safe-areas y SW con núcleo obligatorio', () => {
  assert.match(css, /--dim:#9a9aa1/);
  assert.match(css, /env\(safe-area-inset-left\)/);
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /aine-v30/);
  assert.match(sw, /cache\.addAll/);
  assert.equal(manifest.lang, 'es-ES');
});

test('auditoría 2: deshacer en cadena y guardas de doble toque', () => {
  assert.match(app, /function pushUndo\(msg, before\)/);
  assert.match(app, /undoStack\.pop\(\)/);
  assert.match(app, /if \(already\) return;/);
  assert.match(app, /if \(!paid\) return;/);
  assert.match(app, /if \(!target\) return;/);
  assert.match(app, /Nada que copiar/);
});

test('auditoría 2: cerrar el día no pisa vacaciones ni duplica bote al cambiar fecha', () => {
  assert.match(app, /muévelo desde su hoja, no desde Cerrar el día/);
  assert.match(app, /\['vacaciones', 'baja', 'festivo', 'libre'\]\.includes\(targetShift\.type\)/);
  assert.match(app, /previousType: worked && targetShift/);
  assert.match(app, /histórico solo si nunca creó dinero/);
  assert.match(app, /no se ha guardado/);
  assert.match(app, /for \(let i = 0; i < span; i\+\+\)/);
});

test('auditoría 3: meses con límite, pendiente sin importe y repetir sin heredar', () => {
  assert.match(app, /const clampPeriod =/);
  assert.match(app, /calMonth = shiftPeriod\(calMonth/);
  assert.match(app, /finMonth = shiftPeriod\(finMonth/);
  assert.match(app, /Pendiente puede ir sin importe/);
  assert.match(app, /existing\?\.status !== 'pendiente' && !!existing\?\.historical/);
  assert.match(app, /previousType: null, convertedFromPrevisto: false, confirmedFromPrevisto: false/);
  assert.match(app, /Nada que marcar: esos días tienen bote/);
  assert.match(app, /demasiado grande para ser una copia/);
  assert.match(app, /warnCorrupt: false/);
  assert.match(app, /pendingBoteCents/);
});

test('auditoría interfaz 3: la captura tardía no se come el toque en filas ni en la ✕', () => {
  // setPointerCapture en pointerdown reasigna el click al contenedor:
  // capturar solo cuando el gesto ya es arrastre de verdad.
  assert.doesNotMatch(app, /content\.addEventListener\('pointerdown'[\s\S]{0,400}setPointerCapture/);
  assert.match(app, /if \(!horizontal && Math\.abs\(mx\) > 12[\s\S]{0,200}setPointerCapture/);
  assert.match(app, /captured = true;\n        sheetEl\.style\.transition = 'none'/);
  assert.match(app, /if \(!captured\) \{ \/\/ fue un toque/);
  assert.match(css, /\.sheet \.grab,\.sheet \.sheet-head\{touch-action:none\}/);
});

test('auditoría interfaz 3: multitáctil, pinch y re-agarrar animaciones sin salto', () => {
  assert.match(app, /e\.touches\.length > 1\) \{ active = false; resetGrid\(\); \} return;/); // pinch no es swipe
  assert.match(app, /const currentTranslate = el =>/);
  assert.match(app, /baseDx = currentTranslate\(content\)\.x/);
  assert.match(app, /baseDy = Math\.max\(0, currentTranslate\(sheetEl\)\.y\)/);
  assert.match(app, /grabOffset = currentTranslate\(pill\)\.x/);
  assert.match(app, /e\.pointerId !== pid/);
  assert.match(app, /lostpointercapture/);
  assert.match(app, /suppressClickUntil = Date\.now\(\) \+ 450;/);
});

test('auditoría interfaz 3: hojas encadenadas sin historial huérfano ni reapertura', () => {
  assert.match(app, /closeSheet\(false, true, true\); \/\/ reutiliza la entrada de historial/);
  assert.match(app, /let chainToken = 0/);
  assert.match(app, /if \(my !== chainToken\) return;/);
  assert.match(app, /if \(fromPop\) chainToken\+\+;/);
  assert.match(app, /el\.inert = true/);
  assert.match(app, /el\.inert = false/);
});

test('auditoría interfaz 3: foco y valores sobreviven al repintado', () => {
  assert.match(app, /const focusTab = ae\?\.closest\?\.\('#tabbar'\)/);
  assert.match(app, /const typed = \{\};/);
  assert.match(app, /input\[id\]:not\(\[type="file"\]\)/);
  assert.match(app, /document\.title = `\$\{TAB_TITLES\[tab\]\} · Áine`;/);
  assert.match(app, /thumb\.style\.width = `calc\(\(100% - 8px\) \/ \$\{btns\.length\}\)`/);
  assert.doesNotMatch(app, /seg\.clientWidth - 8/);
});

test('auditoría interfaz 3: teclado, signo, anuncio y medianoche', () => {
  assert.match(app, /Teclado físico: dígitos, coma y retroceso/);
  assert.match(app, /data-sign="\$\{id\}"/);
  assert.match(app, /id="q-status" role="status"/);
  assert.doesNotMatch(app, /id="q-results" aria-live/);
  assert.match(html, /id="announcer" class="sr-only" role="status"/);
  assert.match(app, /const refreshIfNewDay = \(\) =>/);
  assert.match(app, /navigator\.storage\?\.persist/);
  assert.match(app, /Bote pendiente<\/span>/);
});

test('auditoría interfaz 3: contraste, forced-colors y SW sin caché HTTP vieja', () => {
  assert.match(css, /--switch-on:#3d7a4c/);
  assert.match(css, /html\[data-theme="light"\]\{--ok:#276b3c/);
  assert.match(css, /@media \(forced-colors:active\)/);
  assert.match(css, /@media \(prefers-contrast:more\)/);
  assert.match(css, /#toast-root\{pointer-events:none/);
  assert.match(css, /\.day\{[^}]*height:56px;min-height:56px/);
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /new Request\(a, \{ cache: 'reload' \}\)/);
  assert.match(sw, /k\.startsWith\('aine-'\)/);
  assert.equal(manifest.orientation, undefined);
});

test('auditoría interfaz 3: importar no resucita ajustes tecleados', () => {
  assert.match(app, /let skipTypedOnce = false/);
  assert.equal((app.match(/skipTypedOnce = true; render\(\);/g) || []).length, 2);
});

test('residual v4: roles de pestaña, anuncios, previsión y festivos', () => {
  assert.match(app, /setAttribute\('role', 'tablist'\)/);
  assert.match(app, /role="tab" aria-selected=/);
  assert.match(app, /role="tabpanel" id="panel-\$\{tab\}"/);
  assert.match(app, /Coma decimal/);
  assert.match(app, /announce\('Copia de seguridad exportada\.'\)/);
  assert.match(app, /announce\('Copia importada; saldos actualizados\.'\)/);
  assert.match(app, /Saldo de \$\{a\.name\} ajustado/);
  assert.match(app, /Estimación: media de bote de este mes × turnos previstos que quedan; no es un dato contable\./);
  assert.match(app, /No hay calendario oficial de festivos cargado para/);
  assert.match(app, /pendientes del DOGV oficial/);
});

test('paridad Argent: cápsula solo-icono, iconos y calendario', () => {
  const css2 = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(css2, /#tabbar \.pill-bg\{[^}]*top:11px;height:32px/);
  assert.doesNotMatch(css2.match(/#tabbar \.pill-bg\{[^}]+\}/)[0], /box-shadow:(?!inset)/);
  assert.match(css2, /#tabbar\{[^}]*border-radius:34px/);
  assert.match(css2, /#tabbar\{[^}]*overflow:hidden/);
  // Sombra de barra/cápsula idéntica a Argent en oscuro y claro
  assert.match(css2, /#tabbar\{[^}]*box-shadow:0 18px 44px rgba\(0,0,0,\.52\),inset 0 1px 0 rgba\(255,255,255,\.06\)/);
  assert.doesNotMatch(css2, /html\[data-theme="light"\] #tabbar\{box-shadow/);
  assert.match(css2, /--accent-soft:rgba\(60,60,67,\.13\)/);
  assert.match(app, /M8 14\.5h\.01M12 14\.5h\.01/); // CalendarDays con puntitos
  assert.match(app, /M4 8h9M17\.5 8H20/); // deslizadores horizontales
  assert.match(css2, /\.day\{[^}]*height:56px;min-height:56px;border-radius:16px/);
  assert.match(css2, /\.day\.today\{box-shadow:inset 0 0 0 2px/);
});

test('calendario igual a Argent: navegación fuera, sin días vecinos, celdas altas', () => {
  // Solo días del mes actual con huecos vacíos, sin meses vecinos
  assert.match(app, /const cellsHtml = blanks\(startOffset\)/);
  assert.doesNotMatch(app, /Array\.from\(\{ length: 42 \}/);
  // Navegación fuera de la tarjeta y mes en minúscula
  assert.match(app, /main = `\$\{monthNav\('', calMonth, isCurrent\)\}\s*<section class="card cal-card">/);
  assert.match(app, /fin \? capFirst\(monthName\(period\)\) : monthName\(period\)/);
  // Orden en la celda: horas, importe, Libre; importe sin cero final
  assert.ok(app.indexOf('class="meta">${esc(mark)}') < app.indexOf('class="meta amt${amtCls}"'));
  assert.match(app, /replace\(\/,\(\[0-9\]\)0 €\$\//);
  // Celdas altas muy redondeadas, hoy doble anillo, previsto rayado discontinuo
  assert.match(css, /\.day\{[^}]*height:56px;min-height:56px;border-radius:16px/);
  assert.match(css, /\.day\.today\{box-shadow:inset 0 0 0 2px var\(--silver\),inset 0 0 0 4\.5px/);
  assert.match(css, /\.day\.previsto[^{]*\{[\s\S]*?border:1\.5px dashed #b8b4aa/);
  assert.match(css, /\.month-nav \.nav-btn\{width:44px;height:44px/);
});

test('calendario consolidado: una sola definición .day, meta legible, sin capas 66px', () => {
  assert.equal((css.match(/^\.day\{/gm) || []).length, 1);
  assert.doesNotMatch(css, /\.day\{height:66px\}/);
  assert.doesNotMatch(css, /#cal-grid \.day\{/);
  assert.match(css, /\.day \.meta\.amt\{font-size:12px/);
  assert.match(css, /\.month-nav \.title\{[^}]*font-size:17px/);
  assert.match(app, /'Día libre'/);
});

test('paridad barra+Finanzas: pista real, sin Hoy en Finanzas, tarjeta del mes sin barras', () => {
  // Barra: pista de 58, capsula a 11 del borde (6 padding + 5 de pista)
  assert.match(css, /#tabbar \.tabs\{[^}]*height:58px/);
  assert.match(css, /#tabbar\{[^}]*border-radius:34px;[^}]*padding:6px/);
  assert.match(css, /#tabbar \.tab\{[^}]*gap:4px;[^}]*font-size:11px;font-weight:500;line-height:1;/);
  assert.match(css, /#tabbar \.tab\{[^}]*min-height:52px;padding:4px 0/);
  assert.match(css, /#tabbar \.tab\.add \.ico\{width:35px;height:35px/);
  assert.match(css, /#tabbar \.tab\.add \.svg-ico\{width:21px;height:21px;stroke-width:2\.6\}/);
  // Calculo contra la pista real: clientWidth menos padding, origen en 6
  assert.match(app, /const tabW = \(\) => \(bar\.clientWidth - 12\) \/ TABS\.length/);
  assert.match(app, /const pillW = \(\) => Math\.min\(72, Math\.max\(0, tabW\(\) - 14\)\)/);
  assert.match(app, /translateX\(\$\{6 \+ idx \* w \+ \(w - pw\) \/ 2\}px\)/);
  assert.match(app, /scale\(1\.05\)/); // capsula crece arrastrando
  // Finanzas: sin boton Hoy (Calendario lo conserva), titulo capitalizado
  const nav = app.slice(app.indexOf('function monthNav'), app.indexOf('function renderCalendario'));
  assert.match(nav, /fin \? '' : `<button class="today-btn/);
  assert.match(css, /\.month-nav\.standalone \.title\{font-size:16px;font-weight:600\}/);
  assert.match(css, /\.month-nav \.nav-btn\{width:44px;height:44px/);
  // Tarjeta del mes sin barras Entra/Sale, con detalle y prevision de bote
  const fin = app.slice(app.indexOf('function renderFinanzas'), app.indexOf('function renderAjustes') > 0 ? app.indexOf('function renderAjustes') : undefined);
  assert.doesNotMatch(fin, /flow-bar/);
  assert.match(fin, /El mes de \$\{monthLabel\}, en claro/);
  assert.match(fin, /Ingresos apuntados \$\{M\.fmtEUR\(ingresosApuntados\)\} · bote cobrado/);
  assert.match(fin, /\(aparte de tu nómina\)/);
  assert.match(fin, /Previsión: a tu media por día trabajado, y si se cumplen los turnos previstos que quedan,/);
  assert.match(css, /\.fin-summary\{border-radius:30px;padding:20px\}/);
  assert.match(css, /\.fin-flow \.flabel\{color:var\(--dim\);font-size:16px\}/);
  assert.match(css, /\.fin-flow \.fvalue\{font-size:20px;font-weight:700/);
  assert.match(css, /\.fin-detail\{color:var\(--dim\);font-size:14px/);
  assert.match(css, /\.fin-summary \.queda-row\{[^}]*border-top:1px solid var\(--hairline\);margin-top:12px;padding-top:8px\}/);
  assert.match(css, /\.fin-summary \.queda-row \.flabel\{font-size:16px;font-weight:500\}/);
  assert.match(css, /\.fin-summary \.queda-row \.fvalue\{font-size:24px;font-weight:700/);
  // Cuentas y acciones
  assert.match(css, /\.big\.fin\{font-size:48px\}/);
  assert.match(css, /\.account-row\{[^}]*background:var\(--surface2\);border-radius:16px;min-height:56px/);
  assert.match(css, /\.add-account\{[^}]*justify-content:center;[^}]*color:var\(--accent\);font-weight:700;font-size:14px;min-height:48px/);
  assert.match(css, /\.quick-actions button\{min-height:64px;border-radius:24px/);
  assert.doesNotMatch(css, /\.quick-actions button\{border-radius:26px\}/);
});

test('animaciones premium iOS: muelles, continuidad y solo transform/opacity', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(css, /--ease-ios:cubic-bezier\(\.32,\.72,0,1\)/);
  assert.match(css, /--spring:cubic-bezier\(\.34,1\.25,\.4,1\)/);
  assert.match(css, /@keyframes sheet-in\{from\{transform:translateY\(72px\);opacity:0\}/);
  assert.match(css, /\.seg-thumb\{transition:transform \.45s var\(--spring-soft\)/);
  assert.match(css, /\.swipe \.content\{transition:transform \.45s var\(--spring-soft\)/);
  assert.match(css, /animation-delay:calc\(var\(--i,0\)\*35ms\)/);
  assert.doesNotMatch(css, /transition:(width|height|top|left|margin|padding)/);
  assert.match(app, /Math\.max\(170, Math\.min\(320, 300 - Math\.max\(0, vel\) \* 90\)\)/); // cierre de hoja según velocidad
  assert.match(app, /Math\.min\(10, Math\.max\(-\(width \+ 26\)/); // clamp de filas Argent
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\s+\*,\*::before,\*::after\{animation:none!important;transition:none!important\}/);
});

test('hojas fijas: anclaje sin desplazamiento horizontal', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(css, /\.sheet\{left:0;right:0;margin-inline:auto;width:min\(672px,100%\);max-width:100%;\s+overflow-x:hidden;overflow-y:auto/);
  assert.match(css, /\.sheet\.context\{left:0;right:0;margin-inline:auto/);
  assert.match(css, /html,body\{max-width:100%;overflow-x:clip\}/);
  assert.match(css, /body\.sheet-open\{overflow:hidden;overscroll-behavior:none\}/);
  assert.doesNotMatch(css, /translate\(-50%/);
  assert.doesNotMatch(app, /translate\(-50%/);
  assert.match(app, /translateY\(\$\{dy\}px\)/);
});

test('auditoría interfaz/animaciones/accesibilidad: gestos, foco, contraste y estrecho', () => {
  // Toque en la cabecera de la hoja: sin desplazamiento residual; menú
  // contextual arrastrable como el action sheet de iOS.
  assert.match(app, /if \(!captured\) return; \/\/ aún puede ser un toque/);
  assert.match(app, /opts\.context && !e\.target\.closest/);
  assert.doesNotMatch(app, /if \(grabZone && !opts\.context\)/);
  // Pie de hoja solo al final; foco de retorno por descriptor tras repintar.
  assert.match(app, /const trailing = \[\]/);
  assert.match(app, /const returnDesc = prevFocus/);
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
  // Celda con horas+bote sin recorte e importes largos que caben.
  assert.match(app, /mark && amount \? ' both'/);
  assert.match(css, /\.day\.both\{padding-top:4px/);
  assert.match(css, /\.day \.meta\.amt-long\{font-size:10\.5px/);
  // CSS válido: color-mix dentro de @supports, sin llave suelta.
  assert.match(css, /@supports \(background:color-mix/);
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);
  // Barra compacta: lupa a la derecha y salida deslizándose.
  assert.match(css, /#compact-bar \.icon-btn\{margin-left:auto\}/);
  assert.match(css, /visibility 0s linear \.36s/);
  assert.match(app, /syncScrolled\(\);/);
  // Estrecho/ancho: cifras y rejillas sin desborde, semana y Finanzas con dirección.
  assert.match(css, /\.mini-stats \.value\{font-size:min\(20px,4\.3vw\)/);
  assert.match(css, /\.grid2\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  assert.match(css, /\.page\.month-in-right #week-rows/);
  assert.match(css, /\.page\.month-in-left \.fin-summary/);
  assert.match(app, /monthSlide = el\.dataset\.v === 'semana'/);
  // Cifras es-ES en la puesta en marcha y festivo que no resucita.
  assert.match(app, /su-work[^>]*replace\('\.', ','\)/);
  assert.match(app, /\$\('#lh-name'\)\.value = ''/);
});

test('auditoría 4: la versión actual no es «datos dañados» y guardar sin sitio no finge', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const boot = readFileSync(new URL('../boot.js', import.meta.url), 'utf8');
  // schemaVersion 2 es la versión de hoy: marcarla futura bloqueaba el guardado.
  assert.match(app, /Number\(parsed\.version\) > M\.SCHEMA_VERSION/);
  assert.doesNotMatch(app, /Number\(parsed\.version\) > 1/);
  assert.match(app, /ensureStateShape/);
  // Deshacer y ajustes directos revierten en memoria si no se pudo guardar.
  assert.match(app, /sin sitio: memoria y disco deben decir lo mismo/);
  assert.match(app, /sin sitio: no se finge guardado/);
  // Otra pestaña manda: el deshacer viejo no pisa su guardado.
  assert.match(app, /undoStack = \[\];\s*\n\s*corruptDecisionPending = false/);
  // Pago fijo con meses apuntados no cambia de gasto a ingreso.
  assert.match(app, /desapúntalos antes de cambiarlo de gasto a ingreso/);
  // La lista de pagos del mes sale del modelo (mira el ancla).
  assert.match(app, /const allPaymentsForMonth = period => M\.allPaymentsForMonth/);
  // Efectivo/Banco son papeles únicos al cambiar el tipo de una cuenta.
  assert.match(app, /papeles únicos/);
  // SW: solo su caché, nunca una vieja del mismo origen.
  assert.match(sw, /aine-v30/);
  assert.match(sw, /caches\.open\(CACHE\)\.then\(c => c\.match/);
  assert.doesNotMatch(sw, /caches\.match\(e\.request/);
  // Watchdog sin bucle de recarga si sessionStorage no está.
  assert.match(boot, /aine-boot-retry-at/);
  // Legibilidad fina +1px y asomo fundido bajo la barra flotante.
  assert.match(css, /\.balance-row \.unfixed,[\s\S]*?font-size:13px/);
  assert.match(css, /\.week-strip \.day \.meta\{font-size:12px\}/);
  assert.match(css, /body::after\{[^}]*z-index:49;[^}]*pointer-events:none;[\s\S]*?linear-gradient\(to top,var\(--bg\)/);
});
