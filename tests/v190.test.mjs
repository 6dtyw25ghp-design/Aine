// v190: «Calendario» entero a 320 y altos de línea.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGestures } from '../gestures.js';
test('v190: «Calendario» accesible en la barra (v211: sin texto visible)',()=>{
  const pill={style:{},classList:{add(){},remove(){},contains:()=>false},
    getBoundingClientRect:()=>({width:60,height:56,left:0,right:60,top:0}),isConnected:true};
  const bar={innerHTML:'',clientWidth:320,
    classList:{add(){},remove(){},contains:()=>false},
    removeAttribute(){},setAttribute(){},
    querySelector:s=>s==='.pill-bg'?pill:null,querySelectorAll:()=>[],
    getBoundingClientRect:()=>({left:0,right:320,width:320})};
  globalThis.document={querySelector:s=>s==='#tabbar'?bar:null,addEventListener(){}};
  globalThis.matchMedia=()=>({matches:true});
  globalThis.getComputedStyle=()=>({opacity:'1',transform:'none',translate:'none'});
  createGestures({getTab:()=>'hoy',setTab:()=>{},savePrefs:()=>{},render:()=>{},
    openAddMenu:()=>{},vibrate:()=>{},onRetap:()=>false,armGhostClickShield:()=>{},
    bumpChainToken:()=>{},onSwipeMonth:()=>{}}).renderTabbar();
  assert.ok(!bar.innerHTML.includes('<span>Calendario</span>')); // v211
  assert.ok(bar.innerHTML.includes('aria-label="Calendario"'));
});
