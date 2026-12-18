import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ios = readFileSync(new URL('../ios.css', import.meta.url), 'utf8');
const hoy = readFileSync(new URL('../view-hoy.js', import.meta.url), 'utf8');
test('[texto] v181 euros no cortados iPhone', () => {
  assert.match(ios, /\.day \.meta\.amt\{font-size:min\(\.72rem,2\.9vw\)/);
  assert.match(hoy, /replace\(\/\\s€\$\/,'€'\)/);
  assert.match(ios, /\.home-tile strong\{font-size:clamp\(\.94rem,4\.2vw,1\.0625rem\)/);
  assert.match(ios, /\.month-years\{[^}]*width:100%[^}]*justify-content:center/);
  assert.match(ios, /\.month-years \.chip\{padding:0 18px;text-align:center\}/);
  assert.match(ios, /#mj-month\{[^}]*-webkit-appearance:none;appearance:none/);
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.today\{box-shadow:none\}/);
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.today \.num\{background:var\(--ios-fill\);color:var\(--white\)/);
});
