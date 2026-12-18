import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ios = readFileSync(new URL('../ios.css', import.meta.url), 'utf8');

test('[texto] v180 · el importe del calendario se lee: 12px, sin tracking negativo y con aire', () => {
  const amt = ios.match(/\.day \.meta\.amt\{([^}]*)\}/)?.[1] || '';
  const size = Number(amt.match(/font-size:([\d.]+)rem/)?.[1] || 0);
  assert.ok(size >= 0.75, `importe a ${size}rem: el € se ve mal bajo 12px`);
  assert.match(amt, /letter-spacing:0(?:;|$)/, 'sin tracking negativo que aplaste el €');
  assert.match(ios, /\.cal-card\{padding:8px\}/, 'la tarjeta cede aire a las celdas');
  assert.match(ios, /\.day\{padding-left:0;padding-right:0\}/, 'la celda no recorta el importe');
});

test('[texto] v180 · Ir a un mes: años centrados y recuadro del mes sin corte a la derecha', async () => {
  const view = readFileSync(new URL('../view-calendario.js', import.meta.url), 'utf8');
  assert.match(view, /class="chips month-years/, 'los años llevan su clase para centrarlos');
  assert.match(ios, /\.month-years\{justify-content:center\}/);
  const mj = ios.match(/#mj-month\{([^}]*)\}/)?.[1] || '';
  assert.match(mj, /width:100%/);
  assert.match(mj, /min-width:0/);
  assert.match(mj, /box-sizing:border-box/);
  assert.match(mj, /border-radius:14px/, 'redondeado igual a izquierda y derecha');
});

test('[texto] v180 · relleno: hoy sin doble anillo ni círculo azul sobre el pastel', () => {
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.today\{box-shadow:inset 0 0 0 2px var\(--ios-fill\)\}/);
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.today \.num\{background:transparent;color:inherit;box-shadow:none\}/);
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day \.meta\.amt\{opacity:1;color:inherit\}/);
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.previsto\{background:var\(--p-prev\);color:var\(--p-prev-t\)/);
});
