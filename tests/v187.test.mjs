import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const ios=readFileSync(new URL('../ios.css',import.meta.url),'utf8');
test('[texto] v187 texto grande: etiquetas de barra y gráfico sin solapar ni cortar',()=>{
 // Sonda 320px/raíz 20px: «Calendario» y «Añadir» se solapaban en la
 // barra (clamp con mínimo en rem crecía con Dynamic Type y el span
 // llevaba overflow:visible) y «Mar»/«May»/«Ago»/«Nov» se cortaban en
 // el gráfico anual (.625rem en columna de ~20px).
 assert.doesNotMatch(ios,/#tabbar \.tab\{[^}]*font-size:clamp\(\.625rem/);
 assert.match(ios,/#tabbar \.tab\{[^}]*font-size:min\(\.75rem,3\.4vw\)/);
 assert.match(ios,/#tabbar \.tab>span:last-child\{[^}]*max-width:100%;overflow:hidden;text-overflow:ellipsis/);
 assert.match(ios,/\.bars:not\(\.weeks\) \.bar-col \.lab\{font-size:max\(12px,min\(\.75rem,3\.4vw\)\)/); // v194: suelo 12px
});
