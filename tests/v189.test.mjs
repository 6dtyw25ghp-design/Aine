import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const ios=readFileSync(new URL('../ios.css',import.meta.url),'utf8');
test('[texto] v189 horizontal 844x390 y texto grande: hoja de día dentro y altos de línea que crecen',()=>{
 // Sonda 844x390 (raíz 16 y 23) + claro 402/320 raíz 23: pestañas,
 // hoja de día, Añadir y Nuevo gasto. En horizontal la hoja de día
 // salía por arriba (top -30, asa a -12): min-height 420px > 390px.
 assert.match(ios,/\.sheet\.detent-day\{height:calc\(100dvh - 230px\);max-height:calc\(100dvh - 230px\);min-height:min\(420px,calc\(100dvh - 12px\)\)\}/);
 // Altos de línea fijos en px con fuente en rem: a raíz 23 el importe
 // de Hoy (63px) quedaba en una línea de 50px y el de la hoja de
 // importe (80px) en una de 64px; título y Bienvenida igual. El
 // max() deja el valor por defecto intacto y crece con el texto.
 assert.match(ios,/header\.top h1,header\.top h1\.hoy-title\{font-size:min\(2\.125rem,11vw\);line-height:max\(41px,1\.2em\)/);
 assert.match(ios,/\.spend-hero \.spend-amount\{font-size:min\(2\.75rem,11\.5vw\);line-height:max\(50px,1\.14em\)/);
 assert.match(ios,/\.amount-display \.amt\{font-size:min\(3\.5rem,15vw\);line-height:max\(64px,1\.14em\)/);
 assert.match(ios,/\.welcome h1\{font-size:2rem;line-height:max\(38px,1\.18em\)/);
});
