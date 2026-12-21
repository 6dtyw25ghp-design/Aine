import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPillX, PILL_LENS_SCALE_X, createGestures } from '../gestures.js';

// Vídeo de Adri en v191: la burbuja sigue saliendo por Ajustes en su
// iPhone aunque en Chromium quedaba dentro. La composición de la
// propiedad individual `translate` con `scale` no es fiable en Safari
// (la traslación puede salir multiplicada por la lente, como en v190),
// y `overflow-x:clip` tampoco garantiza el recorte allí. La lente debe
// crecer por ancho/alto reales y moverse con un único transform:
// nada que un motor pueda componer en otro orden.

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

// v196 (fase 4): comportamiento con DOM falso en vez de regex de
// fuente; el arrastre mantenido en Chromium vive en el E2E.
test('v192/v231 · un solo transform: scale dentro del translate3d, sin propiedades individuales',()=>{
  const {bar,pill}=fakeBar('hoy');
  bar.onpointerdown(ev(40));
  bar.onpointermove(ev(200));
  assert.match(pill.style.transform,/^translate3d\([\d.-]+px,0,0\) scale\([\d.]+\)$/);
  assert.equal(pill.style.translate,undefined);
  assert.equal(pill.style.scale,undefined);
  const pw=(370-8)/5-2;
  assert.ok(Math.abs(parseFloat(pill.style.width)-pw)<0.01,
    'ancho fijo, la lente es scale: '+pill.style.width);
});
test('v192 · con la lente a tamaño real, el borde queda dentro de la barra', () => {
  const barW = 370, pw = 70.4, lensW = pw * PILL_LENS_SCALE_X;
  // Arrastrando al extremo derecho: x limitado contando el ancho real.
  const growth = (lensW - pw) / 2;
  const lensLeft = clampPillX(9999, barW, pw) - growth;
  assert.ok(lensLeft + lensW <= barW - 2 + 1e-9, `borde derecho ${lensLeft + lensW} > ${barW - 2}`);
  const lensLeftL = clampPillX(-9999, barW, pw) - growth;
  assert.ok(lensLeftL >= 2, `borde izquierdo ${lensLeftL} < 2`);
});
