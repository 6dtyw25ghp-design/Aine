import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
// Adri (2026-12-21): «El número de dinero del bote en el horario está
// cortado, y cuando pones por ejemplo 100 euros también». La celda
// pintaba fmtEUR completo sin espacio («100,00€», 7 caracteres) a
// 12px en una celda de ~52px: se cortaba. Debe usar el compacto de
// celda fmtEURCell («100 €», «58,9 €», «127,55 €»), exacto bajo
// 1.000 €; el importe completo sigue en aria y hoja del día.
test('v223 bote en celda calendario/horario con formato compacto, no cortado', async () => {
  const hoy = read('view-hoy.js');
  assert.match(hoy, /M\.fmtEURCell\(bote\.amountCents\)/);
  assert.doesNotMatch(hoy, /fmtEUR\(bote\.amountCents\)\.replace/);
  const M = await import('../model.js');
  assert.equal(M.fmtEURCell(10000), '100\u00A0€');
  assert.equal(M.fmtEURCell(5890), '58,9\u00A0€');
  assert.equal(M.fmtEURCell(12755), '127,55\u00A0€');
  assert.equal(M.parseEUR(M.fmtEURCell(12755)), 12755);
});
test('v223 importe largo de celda escala por ancho de pantalla', () => {
  const ios = read('ios.css');
  // 3 cifras con decimales («127,55 €»): la letra cede por vw para
  // que entre entera en la celda en vez de cortarse el €.
  assert.match(ios, /\.day \.meta\.amt\.amt-long\{font-size:min\(12px,2\.85vw\)/);
});
// v224 supersede: Adri dijo «siguen mal» y «simplifica no arregla
// animaciones»: plegables y cambio de día instantáneos (tests/v224).
test('v223->v224 plegables y día instantáneos, sin altura animada', () => {
  assert.doesNotMatch(read('util.js'), /animateFolds/);
  const sheets = read('sheets.js');
  assert.match(sheets, /day-swap/);
  assert.match(read('styles.css'), /\.sheet\.day-swap\{animation:none\}/);
  assert.match(read('styles.css'), /\.scrim\.static\{animation:none\}/);
  const dia = read('sheets-dia.js');
  assert.match(dia, /openDaySheet\(M\.addDays\(date, -1\), -1\)/);
  assert.match(dia, /openDaySheet\(M\.addDays\(date, 1\), 1\)/);
});
