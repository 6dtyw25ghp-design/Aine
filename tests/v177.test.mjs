// v177: barra de estado iOS según tema.
// v196 (fase 4): se ejecuta theme-boot.js en un DOM falso; el cambio
// en caliente se comprueba en el E2E de geometría v180-v195.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const boot=readFileSync(new URL('../theme-boot.js',import.meta.url),'utf8');
function runBoot(store,systemDark){
  const metas={'meta[name="theme-color"]':{content:''},
    'meta[name="apple-mobile-web-app-status-bar-style"]':{content:''}};
  const documentElement={dataset:{}};
  const sandbox={document:{documentElement,querySelector:s=>metas[s]||null},
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;}},
    matchMedia:()=>({matches:systemDark})};
  vm.createContext(sandbox); vm.runInContext(boot,sandbox);
  return {documentElement,metas,store};
}
test('v177: oscuro -> default (v285, sin degradado de borde iOS) y theme-color negro',()=>{
  const {documentElement,metas}=runBoot({'aine-theme':'dark'},false);
  assert.equal(documentElement.dataset.theme,'dark');
  assert.equal(metas['meta[name="apple-mobile-web-app-status-bar-style"]'].content,'default');
  assert.equal(metas['meta[name="theme-color"]'].content,'#000000');
});
test('v177: claro -> default y theme-color claro',()=>{
  const {documentElement,metas}=runBoot({'aine-theme':'light'},true);
  assert.equal(documentElement.dataset.theme,'light');
  assert.equal(metas['meta[name="apple-mobile-web-app-status-bar-style"]'].content,'default');
  assert.equal(metas['meta[name="theme-color"]'].content,'#f2f2f7');
});
test('v177: sistema sigue al sistema; sin clave, oscuro por defecto',()=>{
  assert.equal(runBoot({'aine-theme':'system'},true).documentElement.dataset.theme,'dark');
  assert.equal(runBoot({'aine-theme':'system'},false).documentElement.dataset.theme,'light');
  assert.equal(runBoot({},false).documentElement.dataset.theme,'dark');
});
test('v177: migra el tema guardado en los datos a la clave diminuta',()=>{
  const store={'aine-data-v1':JSON.stringify({settings:{theme:'light'}})};
  const {documentElement}=runBoot(store,true);
  assert.equal(documentElement.dataset.theme,'light');
  assert.equal(store['aine-theme'],'light');
});
