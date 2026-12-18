import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const ios=readFileSync(new URL('../ios.css',import.meta.url),'utf8');
test('[texto] v186 texto grande: título de hoja envuelve, no se elipsa',()=>{
 // Sonda raíz 23px/402: «Nuevo gasto»/«Nuevo ingreso» salían «Nuevo …»
 // entre Cancelar y Guardar (nowrap + ellipsis en .sheet-nav h2).
 assert.doesNotMatch(ios,/\.sheet-nav h2\{white-space:nowrap;overflow:hidden;text-overflow:ellipsis\}/);
 assert.match(ios,/\.sheet-nav h2\{[^}]*overflow-wrap:anywhere/);
 assert.match(ios,/\.sheet-nav\{[^}]*grid-template-columns:auto minmax\(0,1fr\) auto/);
});
