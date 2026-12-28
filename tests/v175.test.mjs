import test from 'node:test'; import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../ios.css',import.meta.url),'utf8')+readFileSync(new URL('../styles.css',import.meta.url),'utf8');
test('Dynamic Type: sin font-size px literal salvo suelos (inputs 16, accesibilidad 12)',()=>{
 // v194: max(12px,…) es suelo de accesibilidad, no tamaño fijo: por
 // encima manda el rem/vw y Dynamic Type sigue escalando. v219 A5:
 // suelo único 12px (fuera la excepción 9,5/10px del calendario) y
 // clamp(12px,…) cuenta como el mismo suelo.
 const bad=[...css.matchAll(/font-size:([^;}]+)/g)].map(m=>m[1]).filter(v=>/\dpx/.test(v)&&!v.includes('max(16px')&&!v.includes('max(12px')&&!v.includes('clamp(12px')&&v!=='16px'&&!['min(12px,2.85vw)','min(12px,3.1vw)','min(10px,2vw)'].includes(v)); // v223/v230 celda y v235 etiqueta Material, acotada en v241 porque «Calendario» semibold se cortaba: entero antes que cortado
 assert.deepEqual(bad,[]);});
test('festivos en holidays.js y aviso diciembre',async()=>{
 const h=await import('../holidays.js'); const m=await import('../model.js');
 assert.equal(m.HOLIDAYS_OFFICIAL,h.HOLIDAYS_OFFICIAL);
 assert.equal(h.holidayTableWarning('2027-11-30'),null);
 assert.match(h.holidayTableWarning('2027-12-01'),/2028/);
 assert.equal(h.holidayTableWarning('2026-12-01'),null);});
test('vibración con ajuste visible (v303: tick iOS sin navigator.vibrate)',()=>{
 const v=readFileSync(new URL('../view-ajustes.js',import.meta.url),'utf8');
 assert.match(v,/switchRow\('vibrate'/);
 assert.doesNotMatch(v,/'vibrate' in navigator \? switchRow/);});
