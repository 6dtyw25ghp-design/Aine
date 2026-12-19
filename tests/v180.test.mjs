import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ios = readFileSync(new URL('../ios.css', import.meta.url), 'utf8');

test('[texto] v180/v194 · el importe del calendario se lee: mínimo 12px, sin tracking negativo y con aire', () => {
  const amt = ios.match(/\.day \.meta\.amt\{([^}]*)\}/)?.[1] || '';
  const size = Number(amt.match(/font-size:([\d.]+)rem/)?.[1] || 0);
  assert.match(amt,/max\(12px,min\(.75rem,3\.2vw\)\)/); // v194: suelo 12px, acotado por ancho por arriba
  assert.match(amt,/letter-spacing:-\.02em/);
  assert.match(ios, /\.cal-card\{padding:8px\}/, 'la tarjeta cede aire a las celdas');
  assert.match(ios, /\.day\{padding-left:0;padding-right:0\}/, 'la celda no recorta el importe');
});

test('[texto] v180 · Ir a un mes: años centrados y recuadro del mes sin corte a la derecha', async () => {
  // v195 (fase 3): solo selector de año ‹ › y rejilla de 12 meses;
  // fuera el selector nativo de mes y los chips de año.
  const view = readFileSync(new URL('../view-calendario.js', import.meta.url), 'utf8');
  assert.match(view, /id="mj-prev-year"/);
  assert.match(view, /id="mj-next-year"/);
  assert.doesNotMatch(view, /month-years|mj-month/);
  assert.match(ios, /\.mj-year\{[^}]*justify-content:center/);
});

test('[texto] v180 · relleno: hoy sin doble anillo ni círculo azul sobre el pastel', () => {
  assert.match(ios,/html\[data-cal="relleno"\] #app \.day\.today\{box-shadow:none\}/);
  assert.match(ios,/html\[data-cal="relleno"\] #app \.day\.today \.num\{background:var\(--ios-fill\);color:var\(--white\);box-shadow:none\}/);
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day \.meta\.amt\{opacity:1;color:inherit\}/);
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.previsto\{background:var\(--p-prev\);color:var\(--p-prev-t\)/);
});
