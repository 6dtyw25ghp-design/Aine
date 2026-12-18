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
  assert.match(ios, /\.spend-hero details\.calc\{margin-top:10px\}/);
});

test('[texto] referencia iOS: triskel exacto tintable en Añadir', () => {
  assert.match(util, /M15\.01 10\.29C14\.72 10\.41/);
  assert.match(util, /M12\.94 17\.79C12\.99 17\.47/);
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:25px;height:25px;stroke-width:1\.4\}/);
  assert.doesNotMatch(ios, /#tabbar \.tab\.add \.ico\{[^}]*background:/);
});

test('[texto] referencia iOS: captions de Calendario y Finanzas y orden de pagos', () => {
  assert.match(calendario, /header\('Calendario', \{ dateLine: capFirst\(monthName\(getCalMonth\(\)\)\) \}\)/);
  assert.match(finanzas, /header\('Finanzas', \{ dateLine: capFirst\(monthName\(getFinMonth\(\)\)\) \}\)/);
  assert.ok(finanzas.indexOf('${mes}${pagos}') >= 0);
});

test('[texto] referencia iOS: Ajustes empieza Dinero, Turnos y bote, Apariencia, Datos', () => {
  const ret = ajustes.slice(ajustes.lastIndexOf('return `'));
  assert.ok(ret.indexOf('${dineroRef}') < ret.indexOf('${turnosRef}'));
  assert.ok(ret.indexOf('${turnosRef}') < ret.indexOf('${apariencia}'));
  assert.ok(ret.indexOf('${apariencia}') < ret.indexOf('${datosRef}'));
  assert.match(ajustes, /Presupuestos/);
  assert.match(ajustes, /Áine guarda tus datos solo en este dispositivo\./);
});

test('[texto] referencia iOS: Añadir fijo y Nuevo gasto con Mover', () => {
  assert.match(misc, /const order = \['gasto', 'ingreso', 'transfer', 'bote', 'shift', 'hora'\]/);
  assert.match(misc, /Lo frecuente/);
  assert.doesNotMatch(misc, /Lo frecuente en Finanzas/);
  assert.match(dinero, /data-kind="mover"/);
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
  const navigation = read('navigation.js');
  const gestures = read('gestures.js');
  assert.match(ajustes, /data-push="1"/);
  assert.match(navigation, /pushFrom/);
  assert.match(gestures, /push-out/);
  assert.match(gestures, /translateX\(-30%\)/);
  assert.match(gestures, /bindEdgeBack/);
  assert.match(ios, /\.page\.push-in\{[^}]*box-shadow:-12px 0 32px/);
});
