// v97 · La marca del tipo de día cuelga del borde de arriba (no se solapa con el dato corto, crezca
// lo que crezca la letra) y se retira CSS muerto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('ios.css');
const regla = (src, sel) => { const m = src.match(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\{([^}]*)\\}`)); return m ? m[1] : ''; };

test('v97 · la pestañita es más baja que el relleno superior de la casilla: no puede tocar el contenido', () => {
  const marca = regla(ios, 'html:not([data-cal="relleno"]) #app .day::after');
  const top = Number(marca.match(/(?:^|[;{\s])top:(\d+)(?:px)?/)?.[1] ?? NaN);
  const alto = Number(marca.match(/height:(\d+)px/)?.[1]);
  assert.equal(top, 0, 'anclada al borde de arriba');
  assert.doesNotMatch(marca, /bottom:/, 'sin anclaje abajo: crecer la letra empuja el contenido hacia abajo, no hacia ella');
  for (const sel of ['.day', '.week-strip .day']) {
    const pad = Number((regla(css, sel).match(/padding:(\d+)px/) || [])[1]);
    if (Number.isNaN(pad)) continue;
    assert.ok(top + alto <= pad, `${sel}: la marca llega a ${top + alto}px y el contenido empieza en ${pad}px`);
  }
  const pad = Number(regla(css, '.day').match(/padding:(\d+)px/)[1]);
  assert.ok(pad >= 4, `relleno superior de la casilla: ${pad}px`);
});

test('[texto] v97 · la pestañita sigue siendo solo del modo «Puntos» y mide lo mismo en la tira semanal', () => {
  assert.match(ios, /^html:not\(\[data-cal="relleno"\]\) #app \.day::after\{/m);
  assert.doesNotMatch(ios, /\.week-strip \.day::after/);
});

test('[texto] v97 · ya no queda CSS de .day-chip (ningún JS lo usaba) ni sus colores sueltos', () => {
  assert.doesNotMatch(css, /\.day-chip/);
  for (const f of ['view-hoy.js', 'view-calendario.js', 'view-finanzas.js', 'sheets-dia.js', 'app.js'])
    assert.doesNotMatch(read(f), /day-chip/, f);
});
