import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const ios=readFileSync(new URL('../ios.css',import.meta.url),'utf8');
const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
test('[texto] v188 320px texto grande: hoja de día, resumen de Calendario y Finanzas sin desbordes',()=>{
 // Sonda 402/320px raíz 20/23 en hoja de día, Añadir turno, resumen de
 // Calendario, Finanzas completa y Ajustes>Cuentas/Presupuestos/Categorías
 // (barra y gráfico anual ya en v187). A 320/raíz 23:
 // - título de la hoja de día a 29px, letra a letra entre Anterior/Siguiente.
 assert.match(ios,/@media \(max-width:360px\)\{\.day-nav-head \.sheet-nav-btn\{font-size:min\(\.9375rem,4\.4vw\)\}\.day-nav-head h2\{font-size:min\(\.9375rem,5vw\)\}\}/);
 // - «Vacaciones por rango» fuera de pantalla (body 344px) en la fila de botones.
 assert.match(ios,/\.btn-row\{flex-wrap:wrap\}\.btn-row>\*\{flex:1 1 140px;min-width:0\}/);
 // - importe semanal del gráfico recortado («58,6 €» 48>46px).
 assert.match(ios,/\.bars\.weeks \.bar-value\{font-size:min\(var\(--fs-xs\),4\.6vw\)\}/);
 // - botón de búsqueda de Calendario fuera (right 336 a 320/raíz23).
 assert.match(ios,/header\.top h1,header\.top h1\.hoy-title\{font-size:min\(2\.125rem,11vw\)/);
 // - etiqueta de barra a ≤340px: elipsis de v187 pero a 16,5px a raíz 23;
 //   acotada a 12px exactos a 320 sin bajar del suelo.
 assert.match(ios,/@media \(max-width:340px\)\{#tabbar \.tab>span:last-child\{font-size:min\(calc\(var\(--fs-xs\)\*\.94\),3\.4vw\)\}\}/); // 3.75vw en v188; v190 baja a 3.4vw para que «Calendario» quepa entero a 320
 // - tabla visually-hidden de Finanzas ensanchando el body (nowrap heredado).
 assert.match(css,/table\.visually-hidden\{[^}]*white-space:normal\}/);
});
