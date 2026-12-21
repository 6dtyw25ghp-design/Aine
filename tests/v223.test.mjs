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
// Adri (2026-12-21): «animaciones Tu semana abrir/cerrar cambiar día
// mal, revisa corrige todas». Tu semana era <details> nativo: salto
// brusco de altura sin animación. Cambiar de día encadenaba cierre
// + apertura con parpadeo de scrim. Todo plegable anima altura
// interrumpible y el día cambia en sitio deslizando.
test('v223 plegables animados (Tu semana y todos) interrumpibles', () => {
  const util = read('util.js');
  assert.match(util, /export function animateFolds/);
  assert.match(util, /\.animate\(/);
  assert.match(util, /reducedMotion\(\)/);
  assert.match(read('app.js'), /animateFolds\(app\)/);
  assert.match(read('sheets.js'), /animateFolds\(sheetEl\)/);
  const css = read('styles.css') + read('ios.css');
  assert.match(css, /details\.fold-animating\{overflow:hidden\}/);
  assert.match(css, /\.close-details summary \.chev\{transition:transform/);
});
test('v223 cambiar de día en la hoja sin cerrar/reabrir', () => {
  const dia = read('sheets-dia.js');
  assert.match(dia, /openDaySheet\(M\.addDays\(date, -1\), -1\)/);
  assert.match(dia, /openDaySheet\(M\.addDays\(date, 1\), 1\)/);
  assert.doesNotMatch(dia, /data-sheet-prev'\)\.onclick = go/);
  const sheets = read('sheets.js');
  assert.match(sheets, /day-slide-next|slide/);
  const css = read('styles.css');
  assert.match(css, /@keyframes day-in-next/);
  assert.match(css, /@keyframes day-in-prev/);
  assert.match(css, /\.scrim\.static\{animation:none\}/);
});
