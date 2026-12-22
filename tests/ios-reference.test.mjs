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
const ios = read('ios.css');
const app = read('app.js');

test('[texto] referencia iOS: Hoy sin barrita ni gráfico bajo el importe', () => {
  assert.doesNotMatch(hoy, /\$\{stateLine\}\$\{evolutionHtml\(hm\)\}/);
  assert.doesNotMatch(ios, /details\.calc/); // v220: fuera «Cómo se calcula»
});

test('[texto] referencia iOS: triskel exacto tintable en Añadir', () => {
  assert.match(util, /M15\.01 10\.29C14\.72 10\.41/);
  assert.match(util, /M12\.94 17\.79C12\.99 17\.47/);
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:26px;height:26px;stroke-width:1\.4\}/); // v218 S1: trisquel en círculo
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:44px;height:44px;border-radius:50%;background:var\(--ios-fill\)/); // v218 S1 (Adri)
});

test('[texto] referencia iOS: captions de Calendario y Finanzas y orden de pagos', () => {
  // v219 C: Calendario sin línea de mes duplicada (la da monthNav).
  assert.match(calendario, /header\('Calendario'\)/);
  assert.match(finanzas, /header\('Finanzas', \{ dateLine: capFirst\(monthName\(getFinMonth\(\)\)\) \}\)/);
  assert.ok(finanzas.indexOf('${acciones}${cuentas}${mes}${pagos}') >= 0); // v219: Puedes gastar arriba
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
  assert.match(misc, /const dinero = \['gasto', 'ingreso', 'transfer'\]/); // v217 S2
  assert.match(misc, /const trabajo = \['bote', 'shift', 'hora'\]/);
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
  assert.match(gestures, /translateX\(-30%\)/);
  assert.match(gestures, /bindEdgeBack/);
  assert.match(ios, /\.page\.push-in\{[^}]*box-shadow:-12px 0 32px/);
});

test('[texto] barra inferior: cápsula completa sin sombras y arrastre con el dedo', () => {
  const gestures = read('gestures.js');
  // La cápsula cubre icono+etiqueta (58px), sin sombra ni borde que la despegue.
  assert.match(ios, /#tabbar \.pill-bg\{top:4px;height:56px;[^}]*border-radius:28px;[^}]*border:0;[^}]*filter:none[^}]*\}/);
  // Ningún icono lleva sombra/filtro y el activo no engorda el trazo.
  assert.match(ios, /#tabbar \.tab \.ico,#tabbar \.tab \.svg-ico\{box-shadow:none;filter:none;text-shadow:none\}/);
  assert.match(ios, /#tabbar \.tab\.active \.svg-ico,#tabbar \.tab\.focused \.svg-ico\{stroke-width:1\.7\}/);
  assert.match(ios, /#tabbar,#tabbar \.tab\{touch-action:none\}/);
  // Mantener y deslizar: captura en la barra, seguimiento 1:1 y selección al soltar.
  assert.match(gestures, /setPointerCapture/);
  assert.match(gestures, /bar\.onpointermove/);
  assert.match(gestures, /const next = indexAt\(dragX\)/);
  assert.match(gestures, /bar\.onpointerup = finish/);
  // Perder la captura implícita no cancela un arrastre ya en curso.
  assert.doesNotMatch(gestures, /onlostpointercapture[\s\S]{0,200}onpointercancel/);
});

test('[texto] barra inferior: Liquid Glass como la nativa (64pt, reposo plano, lente al mantener)', () => {
  const gestures = read('gestures.js');
  // Cápsula flotante de 64pt, inset 16, radio = mitad de la altura, sin borde lateral:
  // solo hairlines especulares arriba/abajo, como la barra de iOS 26 medida en dispositivo.
  assert.match(ios, /#tabbar\{left:16px;right:16px;[^}]*min-height:64px;border-radius:34px/ /* v231 */);
  assert.match(ios, /#tabbar\{[^}]*border:0;overflow:visible/); // v199: sin clip (Safari cortaba iconos con texto grande); la lente queda dentro por clampPillX
  assert.match(ios, /--material-blur:blur\(24px\) saturate\(1\.8\)/);
  assert.match(ios, /#tabbar\{[^}]*box-shadow:inset 0 \.5px 0 rgba\(255,255,255,\.28\),inset 0 -\.5px 0 rgba\(255,255,255,\.18\)/);
  // En reposo el indicador NO es cristal: inset oscuro y plano de 56pt, sin gradiente ni brillo.
  assert.match(ios, /#tabbar \.pill-bg\{top:4px;height:56px;background:linear-gradient\(180deg,rgb\(84,84,94\)/ /* v234: cápsula sólida, antes cristal v231 */);
  // Al mantener el dedo se forma la lente: 73pt (56 x 1.30) sobresaliendo 4,5pt por arriba/abajo
  // y un tab + 16pt de ancho, con borde especular arriba/abajo y laterales oscuros.
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{height:56px;top:4px/ /* v231: lente por scale, sin layout */);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{[^}]*inset 0 1px 0 rgba\(255,255,255,\.62\),inset 0 -1px 0 rgba\(255,255,255,\.30\)/);
  // La lente se forma al tocar (no solo al arrastrar) y la geometría es un tab casi entero.
  assert.match(gestures, /bar\.classList\.add\('dragging'\)/); // v234: sin .moving, material único opaco
  assert.match(gestures, /tw = \(bw - 8\) \/ TABS\.length/);
  assert.match(gestures, /pw: Math\.max\(0, tw - 2\)/);
});
