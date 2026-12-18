import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const ios=readFileSync(new URL('../ios.css',import.meta.url),'utf8');
const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
test('[texto] v185 texto grande: importe de «Este mes» sin cortar y tabla oculta contenida',()=>{
 // Sonda raíz 23px/402: «+1.508,60 €» de Ingresos se cortaba (rem + nowrap en columna estrecha).
 assert.match(ios,/\.home-month-stats strong\{font-size:min\(1rem,4vw\)\}/);
 // La tabla visually-hidden ignoraba width:1px y ensanchaba el body (482px a raíz 23).
 assert.match(css,/table\.visually-hidden\{[^}]*table-layout:fixed/);
 assert.match(css,/table\.visually-hidden\{[^}]*max-width:1px/);
});
