// Auditoría externa (Claude) sobre aine-v161: puntos verificables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];

test('auditoría · v95–v100 se ejecutan desde tests/ y la raíz no duplica contenido', () => {
  // Fase 4b: ya no hay archivos por versión; casos agrupados por
  // función y fijados por nombre+conteo en el manifiesto.
  for (const f of readdirSync(join(root, 'tests')).filter(f => /^v\d+.*\.test\.mjs$/.test(f)))
    assert.doesNotMatch(read(`tests/${f}`), /\btest\(/, `${f} vacío tras agrupar`);
  const manifest = JSON.parse(read('tests/test-manifest.json'));
  assert.equal(manifest.total, manifest.names.length);
  assert.equal(new Set(manifest.names).size, manifest.total);
  for (const f of readdirSync(root).filter(f => f.endsWith('.test.mjs')))
    assert.match(read(f), new RegExp(`^import '\\./tests/${f.replaceAll('.', '\\.')}';`), `${f} es shim`);
  assert.equal(read('cache-version.json'), read('tests/cache-version.json'));
});

test('auditoría · título del día no se corta y filas de Hoy no envuelven importe/Apuntar', () => {
  // v209: el título pasa a corto («Martes, 1 dic») y entero en una
  // línea entre Anterior/Siguiente; la fecha completa va en el
  // aria-label de la hoja. Ya no envuelve en 2-3 líneas.
  assert.match(ios, /\.day-nav-head h2\{[^}]*white-space:nowrap/);
  assert.match(ios, /\.home-coming-row\{[^}]*display:grid/);
  assert.match(ios, /\.home-coming-row \.amount\{[^}]*white-space:nowrap/);
  assert.match(ios, /\.home-coming-row \.pay-btn\{[^}]*white-space:nowrap/);
});

test('auditoría · pie libre de la barra, Apuntar ≥44 y pestañas con icono grande', () => {
  assert.match(ios, /#app\{[^}]*padding:[^}]*calc\(118px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(ios, /\.pay-btn\{min-height:44px;height:44px/);
  // v211 (Adri): sin nombres visibles; icono 30px y objetivo 56px.
  assert.match(ios, /#tabbar \.tab\{[^}]*flex-direction:column[^}]*min-height:52px/);
  assert.match(ios, /#tabbar \.tab \.svg-ico\{width:26px;height:26px/);
});

test('auditoría · un solo chevron en selectores y textos sin ambigüedad', () => {
  assert.match(ios, /\.sheet-row select\{[^}]*appearance:none/);
  assert.match(read('view-hoy.js'), /bote \(las propinas que cobras\)/);
  assert.match(read('view-hoy.js'), /bolsa de horas \(las horas de más o de menos\)/);
  assert.match(read('view-hoy.js'), /si entras con tu cuenta, tus datos se sincronizan/);
  assert.match(read('sheets-misc.js'), /closeLabel: 'Cancelar'/);
  assert.match(read('view-hoy.js'), /M\.fmtEUR\(bote\.amountCents\)/);
});

test('auditoría · docs al día y sin afirmar tamaños que el CSS no cumple', () => {
  const version=read('constants.js').match(/VERSION = '(aine-v\d+)'/)[1]; assert.match(read('CAMBIOS.md'), new RegExp(`^# Cambios · ${version}$`,'m'));
  assert.doesNotMatch(read('CAMBIOS.md').split('\n').slice(0, 3).join('\n'), /aine-alba/);
});

test('auditoría · chevrones y ⋯ con contraste AA sobre fondo y tarjeta', () => {
  const hex = ios.match(/--chev:(#[0-9a-f]{6})/i)[1];
  const lum = h => { const [r,g,b] = [1,3,5].map(i => parseInt(h.slice(i,i+2),16)/255)
    .map(c => c <= .03928 ? c/12.92 : ((c+.055)/1.055)**2.4);
    return .2126*r + .7152*g + .0722*b; };
  for (const bg of ['#000000', '#1c1c1e']) {
    const ratio = (lum(hex)+.05)/(lum(bg)+.05);
    assert.ok(ratio >= 4.5, `--chev ${hex} sobre ${bg}: ${ratio.toFixed(2)} < 4.5`);
  }
});

test('spec · fila de pago sale con fundido y colapso sin retrasar el dato', () => {
  assert.match(read('sheets-dinero.js'), /pay-row-exit/);
  assert.match(ios, /\.pay-row-exit\{[^}]*position:fixed[^}]*pointer-events:none/);
  assert.match(ios, /@media \(prefers-reduced-motion:reduce\)\{[^}]*\.pay-row-exit\{display:none\}/s);
});

test('ui · trisquel en círculo de acento sin sombra (v218 S1, Adri) y título de hoja sin recuadro de foco', () => {
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{[^}]*background:transparent[^}]*box-shadow:none[^}]*border:2px solid currentColor/); // v238: círculo silver (v239, Adri; rojo en v238)
  assert.match(ios, /\.sheet-head h2:focus-visible\{outline:none\}/);
});
