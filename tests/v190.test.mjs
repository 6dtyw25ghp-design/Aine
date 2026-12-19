import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const ios=readFileSync(new URL('../ios.css',import.meta.url),'utf8');
test('[texto] v190 texto grande: altos de línea restantes y «Calendario» entero a 320',()=>{
 // Sonda de superficies no cubiertas (844x390 raíz 23 oscuro, 844x390
 // raíz 16 claro, 402/320 raíz 23 claro; 33 superficies: pestañas,
 // Buscar, detalle, Cerrar día, Añadir y sus 6 hojas, mes/día/bolsa/
 // vacaciones, pagos/cuenta/categoría/filtros/movimiento y Ajustes con
 // subvistas, Entrar, Crear cuenta e importar): sin salidas ni
 // desbordes. Quedaban los altos de línea fijos que v189 no tocó:
 // - etiqueta de barra con line-height:1 heredado: a raíz 23 en
 //   horizontal 17,25px de fuente en línea de 17,25 (scrollHeight 20,
 //   overflow hidden: descendentes de «Hoy»/«Ajustes» recortados).
 assert.match(ios,/#tabbar \.tab>span:last-child\{[^}]*line-height:1\.18\}/);
 // - a 320/raíz 23 «Calendario» se elipsaba (61px en columna de 56 a
 //   12px): acotada a 3.4vw = 10,88px a 320, cabe entera.
 assert.match(ios,/@media \(max-width:340px\)\{#tabbar \.tab>span:last-child\{font-size:min\(calc\(var\(--fs-xs\)\*\.94\),3\.4vw\)\}\}/);
 // - meta del calendario: «Fes.»/«Lib.» a 17,25px (0.75rem a raíz 23)
 //   en línea de 12px; palabra acotada por ancho como el importe y
 //   línea que crece con la fuente.
 assert.match(ios,/\.day \.meta\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\);font-weight:600;line-height:max\(12px,1\.15em\)\}/); // v194: suelo 12px
 assert.match(ios,/\.day \.meta\.word\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\)\}/); // v194: suelo 12px
 // - filas de Hoy y título de la hoja de día: título 21,6px en línea
 //   de 20 y detalle 21,6 en línea de 18 a raíz 23 (líneas pegadas al
 //   envolver). max() deja el valor por defecto intacto.
 assert.match(ios,/\.home-coming-row \.title\{line-height:max\(20px,1\.18em\)\}\.home-coming-row \.detail\{line-height:max\(18px,1\.2em\)\}/);
 assert.match(ios,/\.day-nav-head h2\{white-space:normal;overflow:visible;text-overflow:clip;line-height:max\(20px,1\.18em\)/);
});
