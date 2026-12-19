import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ios = readFileSync(new URL('../ios.css', import.meta.url), 'utf8');
const hoy = readFileSync(new URL('../view-hoy.js', import.meta.url), 'utf8');
test('[texto] v181 euros no cortados iPhone', () => {
  assert.match(ios, /\.day \.meta\.amt\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\)/); // v194: suelo 12px, acotado por ancho por arriba
  assert.match(hoy, /replace\(\/\\s€\$\/,'€'\)/);
  assert.match(ios, /\.home-tile strong\{font-size:min\(1\.0625rem,4\.2vw\)/);
  // v195: «Ir a un mes» sin selector nativo ni chips de año; año ‹ › centrado.
  assert.match(ios, /\.mj-year\{[^}]*justify-content:center/);
  assert.doesNotMatch(ios, /month-years|#mj-month/);
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.today\{box-shadow:none\}/);
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.today \.num\{background:var\(--ios-fill\);color:var\(--white\)/);
});
