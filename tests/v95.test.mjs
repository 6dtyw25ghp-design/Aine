// v95 · Finanzas y hojas del día. Lo medible se mide; lo que solo lee fuentes lleva [texto].
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('ios.css');
const v95 = ios.slice(ios.indexOf('/* v95 ·'), ios.indexOf('/* v96 ·'));

const toks = b => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const after = css.split(':root{')[1];
const iosRoot = ios.split(':root{')[1].split('\n}')[0];
const iosLight = ios.split('html[data-theme="light"]{')[1].split('\n}')[0];
const baseDark = toks(after.split('html[data-theme="light"]{')[0]);
const baseLight = { ...baseDark, ...toks(after.split('html[data-theme="light"]{')[1].split('}')[0]) };
const resolve = T => Object.fromEntries(Object.entries(T).map(([k, v]) => {
  let x = v; for (let i = 0; i < 4; i++) x = x.replace(/var\((--[a-z0-9-]+)\)/g, (_, n) => T[n] ?? '');
  return [k, x];
}));
const THEMES = { oscuro: resolve({ ...baseDark, ...toks(iosRoot) }),
  claro: resolve({ ...baseLight, ...toks(iosRoot), ...toks(iosLight) }) };
const rgb = v => { let h = v.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

for (const [theme, T] of Object.entries(THEMES)) {
  test(`v95 · hoja del día en «Puntos»: título y detalle llegan a AA sobre la pastilla neutra y la barrita pasa 3:1 en ${theme}`, () => {
    assert.ok(ratio(T['--text'], T['--surface2']) >= 4.5, 'título (--text) sobre --surface2');
    assert.ok(ratio(T['--dim'], T['--surface2']) >= 4.5, 'detalle (--dim) sobre --surface2');
    const barras = [...v95.matchAll(/\.day-block\.([a-z]+)\{--day-bar:var\((--p-[a-z]+-d)\)\}/g)];
    assert.deepEqual(barras.map(m => m[1]), ['trabajado', 'libre', 'vacaciones', 'baja', 'festivo']);
    for (const [, tipo, token] of barras)
      assert.ok(ratio(T[token], T['--surface2']) >= 3, `${tipo} (${token}) sobre --surface2 en ${theme}`);
  });
  test(`v95 · los gastos van en texto normal y los ingresos en verde AA sobre la superficie en ${theme}`, () => {
    assert.ok(ratio(T['--text'], T['--surface']) >= 4.5);
    assert.ok(ratio(T['--ok'], T['--surface']) >= 4.5, '.pos sigue en --ok');
  });
}

test('[texto] v95 · gastos y «Sale» en --text; el rojo no se toca en vencidos, sobres ni avisos', () => {
  assert.match(v95, /^\.neg\{color:var\(--text\)\}$/m);
  assert.match(v95, /^\.fin-flow\.sale \.fvalue\{color:var\(--text\)\}$/m);
  assert.doesNotMatch(v95, /\.pill\.bad|\.envelope-track|\.critical-alert|\.overdue/);
  // La vista sigue marcando el gasto con .neg y el ingreso con .pos (el color es solo CSS).
  assert.match(read('view-finanzas.js'), /m\.kind === 'gasto' \? 'neg' : 'pos'/);
});

test('[texto] v95 · las tarjetas con radios de la paleta antigua (30 y 24 px) usan --radius', () => {
  assert.match(v95, /\.fin-summary,\.cal-card\{border-radius:var\(--radius\)\}/);
  assert.match(ios, /details\.fold summary\{border-radius:(var\(--radius\)|20px)\}/); // v197: fusionada; 20px = --radius en ios
  assert.match(ios, /details\.fold\[open\] summary\{border-radius:(var\(--radius\) var\(--radius\)|20px 20px) 0 0\}/);
  assert.match(ios, /details\.fold \.fold-body\{[^}]*border-radius:0 0 (var\(--radius\) var\(--radius\)|20px 20px)\}/);
});

test('[texto] v95 · la hoja del día solo cambia en «Puntos»; «Relleno» conserva el bloque de color', () => {
  const reglas = v95.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(r => r.trim()).filter(r => /\.day-block/.test(r));
  const dePuntos = reglas.filter(r => r.startsWith('html:not([data-cal="relleno"])'));
  assert.ok(dePuntos.length >= 8);
  // Lo común a los dos modos es el bloque base (v197: fusionado en su
  // última regla, fuera del corte v95; radio efectivo 20px).
  assert.deepEqual(reglas.filter(r => !r.startsWith('html:not(')), []);
  assert.match(ios, /\.day-block\{[^}]*border-radius:20px/);
});
