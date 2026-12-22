// v209 · Fase 2 del prompt v207 (interfaz sobre capturas): con el texto
// grande de Adri (raíz 125 % en Chromium) «Venció hace 14 días» en una
// línea se metía bajo el botón Apuntar, la etiqueta «Cierre previsto»
// salía con elipsis, «Diciembre de 2026» se partía en dos líneas a 390
// grande y a 320, el título de la hoja de día ocupaba 2-3 líneas entre
// Anterior/Siguiente, «Calendario» salía «Calendar…» a 320 y la
// cabecera «Lo que viene» se partía. Todo acotado por ancho (vw), sin
// tocar cifras ni acciones: la cifra de Hoy sigue mandando y el «+»
// sigue siendo el único sitio de alta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ios = src('ios.css');

test('v209: el detalle vencido envuelve en su columna, nunca bajo Apuntar', () => {
  // Sin nowrap: a texto grande la columna se estrecha (importe y botón
  // crecen en rem) y el detalle parte en dos líneas dentro de su celda.
  assert.doesNotMatch(ios,
    /\.home-coming-row \.detail-overdue[^{]*\{[^}]*white-space:nowrap/);
  assert.match(ios,
    /\.pay-unified \.detail\{[^}]*min-width:0[^}]*overflow-wrap:anywhere[^}]*font-size:max\(12px,min\(\.9375rem,3\.1vw\)\)/);
});

test('v209: etiqueta de tile entera con texto grande (acotada por vw)', () => {
  assert.match(ios,
    /\.patrimonio-account-name\{[^}]*font-size:max\(var\(--fs-row\),min\(1rem,4\.4vw\)\)/); // v222: rol fila 15px
});

test('v209: título de mes en una línea, acotado por ancho', () => {
  assert.match(ios,
    /\.month-nav \.title\{[^}]*font-size:max\(12px,min\(1\.0625rem,4\.4vw\)\)[^}]*white-space:nowrap/);
});

test('v209: hoja de día, título corto entero entre Anterior y Siguiente', () => {
  const dia = src('sheets-dia.js');
  // «Martes 1 dic» en el H2; la fecha completa queda en el aria-label
  // de la hoja (opts.label), no se pierde información.
  assert.match(dia,
    /<h2>\$\{capFirst\(fmtDate\(date, \{ weekday: 'long', day: 'numeric', month: 'short' \}\)\)\}<\/h2>/);
  assert.match(dia,
    /\{ nav: 'day', detent: 'day', slide: slideDir, label: capFirst\(fmtDate\(date, \{ weekday: 'long', day: 'numeric', month: 'long' \}\)\) \}/);
  assert.match(ios,
    /\.day-nav-head\{display:grid;grid-template-columns:1fr auto 1fr/);
  assert.match(ios,
    /\.day-nav-head h2\{[^}]*font-size:max\(12px,min\(1\.0625rem,4\.3vw\)\)[^}]*white-space:nowrap/);
});

test('v209: «Calendario» en la barra a 320 (v211: sin nombre visible)', () => {
  // v211 (Adri) quita los nombres: ya no hay etiqueta que elipsar ni
  // regla de etiqueta que pueda caer sobre el icono.
  assert.doesNotMatch(ios, /#tabbar \.tab>span:last-child/);
  assert.match(src('gestures.js'), /aria-label="\$\{esc\(t\.label\)\}"/);
});

test('v209: cabecera «Lo que viene» en una línea con texto grande', () => {
  assert.match(ios,
    /\.pending-head h2\{white-space:nowrap;font-size:max\(12px,min\(1\.25rem,5\.2vw\)\)\}/);
  assert.match(ios,
    /\.pending-head \.overdue-summary\{margin:0;white-space:nowrap;font-size:max\(12px,min\(\.9375rem,3\.9vw\)\)\}/);
});

test('v209: barra (V3 v218) y cifra sin barrita se conservan; versión', () => {
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar\{background:linear-gradient/ /* v231 cristal */);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:linear-gradient\(180deg,rgba\(255,255,255,\.24\)/);
  assert.doesNotMatch(src('view-hoy.js'), /spend-bar|barrita/);
  assert.match(src('constants.js'), /VERSION = 'aine-v232'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v232'/);
});
