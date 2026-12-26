// v182: barra como WhatsApp (colores y óvalo se miden en el E2E de
// geometría). v196: comportamiento del pintado de la barra.
import test from 'node:test';
import assert from 'node:assert/strict';

import { createGestures } from '../gestures.js';
function renderTabbar(active='hoy'){
  const pill={style:{},classList:{add(){},remove(){},contains:()=>false},
    getBoundingClientRect:()=>({width:60,height:56,left:0,right:60,top:0}),
    isConnected:true};
  const bar={innerHTML:'',clientWidth:390,
    classList:{add(){},remove(){},contains:()=>false},
    removeAttribute(){},setAttribute(){},
    querySelector:s=>s==='.pill-bg'?pill:null,
    querySelectorAll:()=>[],
    getBoundingClientRect:()=>({left:0,right:390,width:390})};
  globalThis.document={querySelector:s=>s==='#tabbar'?bar:null,addEventListener(){}};
  globalThis.matchMedia=()=>({matches:true});
  globalThis.getComputedStyle=()=>({opacity:'1',transform:'none',translate:'none'});
  const g=createGestures({getTab:()=>active,setTab:()=>{},savePrefs:()=>{},
    render:()=>{},openAddMenu:()=>{},vibrate:()=>{},onRetap:()=>false,
    armGhostClickShield:()=>{},bumpChainToken:()=>{},onSwipeMonth:()=>{}});
  g.renderTabbar();
  return {html:bar.innerHTML,pill};
}

test('v182: la barra pinta 5 pestañas con la activa marcada',()=>{
  const {html}=renderTabbar('calendario');
  assert.equal((html.match(/data-tab=/g)||[]).length,5);
  assert.match(html,/class="pill-bg" aria-hidden="true"/);
  assert.match(html,/data-tab="calendario"[^>]*aria-current="page"/);
  assert.match(html,/data-tab="anadir"[^>]*aria-haspopup="dialog"/);
  // v211 (Adri): sin nombres visibles; el nombre queda en aria-label.
  for(const label of ['Hoy','Calendario','Añadir','Finanzas','Ajustes']) {
    assert.ok(html.includes(label === 'Añadir' ? 'aria-label="Añadir. Pulsación larga: bote de hoy"' : `aria-label="${label}"`),label+' accesible');
    assert.ok(!html.includes(`<span>${label}</span>`),label+' sin texto visible');
  }
});
test('v182: la cápsula se coloca con un solo transform',()=>{
  const {pill}=renderTabbar('ajustes');
  assert.match(pill.style.transform,/^translate3d\([\d.]+px,0,0\)$/);
  assert.equal(pill.style.translate,undefined,'sin propiedad translate');
  assert.equal(pill.style.scale,undefined,'sin propiedad scale');
});
