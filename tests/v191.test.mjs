import test from 'node:test';
import assert from 'node:assert/strict';
import { settlePillX, createGestures } from '../gestures.js';

// Captura de Adri (v190): al soltar en Ajustes la burbuja se salía por
// la derecha. El arrastre ya limitaba (v184), pero al asentarse place()
// iba directo a la posición de reposo (borde a 5px de la barra) mientras
// la lente aún estaba crecida (scale 1,24 → +8,5px por lado): asomaba.
test('v191 · al asentarse en un extremo, la burbuja no se sale mientras la lente se encoge', () => {
  const barW = 370, pw = 70.4, scaleX = 1.24;
  const growth = pw * (scaleX - 1) / 2;
  const restingRight = barW - 5 - pw; // reposo: borde derecho a 5px
  const xRight = settlePillX(restingRight, barW, pw, scaleX);
  assert.ok(xRight + pw + growth <= barW - 2,
    `borde derecho ${xRight + pw + growth} > ${barW - 2}`);
  const restingLeft = 5;
  const xLeft = settlePillX(restingLeft, barW, pw, scaleX);
  assert.ok(xLeft - growth >= 2, `borde izquierdo ${xLeft - growth} < 2`);
  // Sin lente (scale 1) la posición de reposo no se toca: alineada al tab.
  assert.equal(settlePillX(restingRight, barW, pw, 1), restingRight);
  assert.equal(settlePillX(restingLeft, barW, pw, 1), restingLeft);
  // En el centro tampoco se recorta con lente.
  assert.equal(settlePillX(150, barW, pw, scaleX), 150);
});


function fakeBar(active='hoy'){
  const pill={style:{},classList:{add(){},remove(){},contains:()=>false},
    getBoundingClientRect:()=>({width:70.4,height:56,left:0,right:70.4,top:0}),
    isConnected:true};
  const bar={innerHTML:'',clientWidth:370,
    classList:{add(){},remove(){},contains:()=>false},
    removeAttribute(){},setAttribute(){},
    querySelector:s=>s==='.pill-bg'?pill:null,querySelectorAll:()=>[],
    getBoundingClientRect:()=>({left:0,right:370,width:370}),
    setPointerCapture(){}};
  globalThis.document={querySelector:s=>s==='#tabbar'?bar:null,addEventListener(){}};
  globalThis.matchMedia=()=>({matches:false});
  globalThis.getComputedStyle=()=>({opacity:'1',transform:'none',translate:'none'});
  globalThis.requestAnimationFrame=fn=>fn();
  const g=createGestures({getTab:()=>active,setTab:()=>{},savePrefs:()=>{},
    render:()=>{},openAddMenu:()=>{},vibrate:()=>{},onRetap:()=>false,
    armGhostClickShield:()=>{},bumpChainToken:()=>{},onSwipeMonth:()=>{}});
  g.renderTabbar();
  return {bar,pill};
}
const ev=x=>({isPrimary:true,pointerType:'touch',pointerId:1,clientX:x,clientY:10,
  target:{closest:()=>null},preventDefault(){}});

// v196 (fase 4): el arrastre real con DOM falso sustituye las regex
// sobre gestures.js/ios.css; la geometría en navegador vive en el E2E.
test('v191/v231 · al arrastrar a Ajustes la lente crece (scale en el transform) y no se sale',()=>{
  const {bar,pill}=fakeBar('hoy');
  bar.onpointerdown(ev(40));
  bar.onpointermove(ev(360));
  const w=parseFloat(pill.style.width);
  const x=parseFloat(pill.style.transform.match(/translate3d\(([\d.-]+)px/)[1]);
  const scale=parseFloat(pill.style.transform.match(/scale\(([\d.]+)\)/)[1]);
  assert.ok(scale>1,'la lente crece con scale en el mismo transform: '+scale);
  assert.ok(x+w+(w*(scale-1))/2<=370-2+0.01,`borde derecho dentro: ${x+w}`);
  assert.equal(pill.style.translate,undefined,'sin translate individual');
  assert.equal(pill.style.scale,undefined,'sin scale individual');
});
test('v191 · al arrastrar a Hoy la lente tampoco se sale por la izquierda',()=>{
  const {bar,pill}=fakeBar('ajustes');
  bar.onpointerdown(ev(330));
  bar.onpointermove(ev(5));
  const x=parseFloat(pill.style.transform.match(/translate3d\(([\d.-]+)px/)[1]);
  const w=parseFloat(pill.style.width);
  const scale=parseFloat(pill.style.transform.match(/scale\(([\d.]+)\)/)[1]);
  assert.ok(x-(w*(scale-1))/2>=2-0.01,`borde izquierdo dentro: ${x}`);
});
