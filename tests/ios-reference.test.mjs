import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const hoy = read('view-hoy.js');
const calendario = read('view-calendario.js');
const finanzas = read('view-finanzas.js');
const ajustes = read('view-ajustes.js');
const misc = read('sheets-misc.js');
const dinero = read('sheets-dinero.js');
const dia = read('sheets-dia.js');
const util = read('util.js');
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const app = read('app.js');

test('[texto] referencia iOS: Hoy sin barrita ni gráfico bajo el importe', () => {
  assert.doesNotMatch(hoy, /\$\{stateLine\}\$\{evolutionHtml\(hm\)\}/);
  assert.doesNotMatch(ios, /details\.calc/); // v220: fuera «Cómo se calcula»
});

test('[texto] referencia iOS: triskel exacto tintable en Añadir', () => {
  assert.match(util, /M15\.01 10\.29C14\.72 10\.41/);
  assert.match(util, /M12\.94 17\.79C12\.99 17\.47/);
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:18px;height:18px;stroke-width:1\.6\}/); // v235: trisquel como icono Material 24px
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent/); // v238: círculo silver (v239, Adri; rojo en v238), antes v235 sin círculo
});

test('[texto] referencia iOS: captions de Calendario y Finanzas y orden de pagos', () => {
  // v260: cabecera propia con Hoy y buscador; el mes lo da monthNav.
  assert.match(calendario, /cal-top[\s\S]*?<h1>Calendario<\/h1>/);
  assert.match(finanzas, /header\('Finanzas'\)/); // v250 P2-17: sin mes duplicado, lo da monthNav
  assert.ok(finanzas.indexOf('${p.mes}${p.cuentas}${p.acciones}${p.movimientos}${p.pagos}') >= 0); // v258 hero→acciones→cuentas→resumen→pagos
});

test('[texto] referencia iOS: Ajustes empieza Cuenta, Datos, Dinero, Turnos, Apariencia', () => {
  // v217 S5: tarjeta de estado y Cuenta/Datos justo debajo.
  const ret = ajustes.slice(ajustes.indexOf('settings-status'));
  assert.ok(ret.indexOf("'cuenta'") < ret.indexOf("'datos'"));
  assert.ok(ret.indexOf("'datos'") < ret.indexOf("'dinero'"));
  assert.ok(ret.indexOf("'dinero'") < ret.indexOf("'turnos'"));
  assert.ok(ret.indexOf("'turnos'") < ret.indexOf("'apariencia'"));
  assert.match(ajustes, /Presupuestos/);
  assert.match(ajustes, /Solo en este aparato/);
});

test('[texto] referencia iOS: Añadir fijo y Nuevo gasto con Transferencia', () => {
  assert.match(misc, /tile\('gasto'/); // v261 rejilla
  assert.match(misc, /small\('hora'/); // v261 ajuste de bolsa fila pequeña
  assert.match(misc, />Dinero</); assert.match(misc, />Trabajo</);
  assert.match(dinero, /data-kind="mover">Transferencia</); // v193: visible «Transferencia», kind interno intacto
  assert.match(dinero, /Nuevo gasto/);
  assert.match(dinero, /Guardar gasto/);
});

test('[texto] referencia iOS: Bienvenida completa sin barra y día con navegación en cabecera', () => {
  assert.match(app, /document\.body\.classList\.toggle\('welcome-open', !state\.onboarded\)/);
  assert.match(hoy, /icon-512\.png/);
  assert.match(hoy, /Empieza fijando tu dinero real\./);
  assert.match(dia, /nav: 'day'/);
  assert.doesNotMatch(dia, /class="day-nav"/);
});

test('[texto] referencia iOS: push desde Ajustes con paralaje y swipe de borde', () => {
  const actions = read('actions.js'); // v198: navigation.js huérfano borrado; pushFrom vive aquí
  const gestures = read('gestures.js');
  assert.match(ajustes, /data-push="1"/);
  assert.match(actions, /pushFrom/);
  assert.match(gestures, /push-out/);
  assert.match(gestures, /NAV_PARALLAX = 0\.30/); // v298: paralaje iOS 30 % del ancho
  assert.match(gestures, /bindEdgeBack/);
  assert.match(ios, /\.page\.push-in,\.page\.edge-drag\{[^}]*box-shadow:-16px 0 40px/); // v276 opaca
});

test('[texto] barra inferior: cápsula completa sin sombras y arrastre con el dedo', () => {
  const gestures = read('gestures.js');
  // La cápsula cubre icono+etiqueta (58px), sin sombra ni borde que la despegue.
  assert.match(ios, /#tabbar \.pill-bg\{top:6px;height:40px;[^}]*border-radius:20px;[^}]*border:0;[^}]*filter:none[^}]*\}/); // v235 indicador 64×32
  // Ningún icono lleva sombra/filtro y el activo no engorda el trazo.
  assert.match(ios, /#tabbar \.tab \.ico,#tabbar \.tab \.svg-ico\{box-shadow:none;filter:none;text-shadow:none\}/);
  assert.match(ios, /#tabbar \.tab\.active \.svg-ico,#tabbar \.tab\.focused \.svg-ico\{stroke-width:1\.8\}/); // v237: mismo trazo que en reposo, icono fijo
  assert.match(ios, /#tabbar,#tabbar \.tab\{touch-action:none\}/);
  // Mantener y deslizar: captura en la barra, seguimiento 1:1 y selección al soltar.
  assert.match(gestures, /setPointerCapture/);
  assert.match(gestures, /bar\.onpointermove/);
  assert.match(gestures, /const next = indexAt\(dragX\)/);
  assert.match(gestures, /bar\.onpointerup = finish/);
  // Perder la captura implícita no cancela un arrastre ya en curso.
  assert.doesNotMatch(gestures, /onlostpointercapture[\s\S]{0,200}onpointercancel/);
});

test('[texto] barra inferior: Material 3 como Android nativo (v235)', () => {
  const gestures = read('gestures.js');
  // v235 (Adri: «igual que android nativo»): Navigation Bar a todo
  // ancho pegada abajo, 80px + safe-area, sin radio ni sombra.
  assert.match(ios, /#tabbar\{left:max\(20px,env\(safe-area-inset-left\)\);right:max\(20px,env\(safe-area-inset-right\)\);[^}]*min-height:52px;border-radius:26px/);
  assert.match(ios, /#tabbar\{[^}]*border:0;overflow:hidden;box-shadow:inset 0 0 0 1px rgba\(255,255,255,\.16\),0 10px 30px/);
  // Indicador pastilla 64×32 tras el icono, opaco, sin cristal.
  assert.match(ios, /#tabbar \.pill-bg\{top:6px;height:40px;background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{height:40px;top:6px/);
  assert.match(gestures, /bar\.classList\.add\('dragging'\)/);
  assert.match(gestures, /centers: rects\.map/); // v240: centros reales, no bw/5 (padding .tabs)
  assert.match(gestures, /pw: bw \/ TABS\.length \+ 4/);
  // v242 YouTube sin nombres ni ripple; nombre en aria-label.
  assert.doesNotMatch(gestures, /class="tab-label"/);
  assert.doesNotMatch(ios, /#tabbar \.ripple\{/);
});
