// v178: recuperación sin espejo local desde IndexedDB.
// v196 (fase 4): comportamiento con almacenamientos falsos (mismo
// patrón que v196.test.mjs), sin regex sobre store.js/app.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createStore } from '../store.js';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function fakeLocal(){
  const map=new Map();
  return {map,get length(){return map.size;},key:i=>[...map.keys()][i]??null,
    getItem:k=>map.has(k)?map.get(k):null,
    setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
}
function fakeIDB(){
  const data=new Map();
  const idb={data,open(){
    const db={objectStoreNames:{contains:n=>n==='auto'},createObjectStore:()=>({}),
      transaction:(_n,mode)=>{
        const writes=new Map(),deletes=new Set();
        const req=v=>{const r={result:v,error:null,onsuccess:null,onerror:null};
          queueMicrotask(()=>r.onsuccess?.());return r;};
        const store={get:k=>req(deletes.has(k)?undefined:writes.has(k)?writes.get(k):data.get(k)),
          put:(v,k)=>{writes.set(k,v);deletes.delete(k);return req(k);},
          delete:k=>{writes.delete(k);deletes.add(k);return req(undefined);}};
        const tx={objectStore:()=>store,oncomplete:null,onerror:null,onabort:null};
        queueMicrotask(()=>{if(mode==='readwrite'){
          for(const k of deletes)data.delete(k);
          for(const [k,v] of writes)data.set(k,v);}tx.oncomplete?.();});
        return tx;},close(){}};
    const r={result:db,error:null,onsuccess:null,onerror:null,onupgradeneeded:null};
    queueMicrotask(()=>{r.onupgradeneeded?.();r.onsuccess?.();});
    return r;}};
  return idb;
}
function savedText(cents){
  const st=M.emptyState(); st.onboarded=true;
  st.accounts[0].openingCents=cents; st.accounts[0].confirmed=true;
  return JSON.stringify(st);
}
async function makeStore({local,idbText}){
  globalThis.localStorage=fakeLocal();
  globalThis.indexedDB=fakeIDB();
  if(local) localStorage.setItem('aine-data-v1',local);
  if(idbText) indexedDB.data.set('aine-data-v1',idbText);
  const store=createStore({onLocalChange:()=>{},notify:()=>{},getTab:()=>'hoy'});
  return store;
}
test('v178: sin espejo local, IndexedDB recupera y no se pisa',async()=>{
  const text=savedText(424242);
  const store=await makeStore({local:null,idbText:text});
  assert.notEqual(store.getState().accounts[0].openingCents,424242);
  await store.initAutoBackups(); await sleep(30);
  assert.equal(store.getState().accounts[0].openingCents,424242);
  assert.equal(store.consumePrimaryRecovery(),true,'recuperación señalada una vez');
  assert.equal(store.consumePrimaryRecovery(),false,'y solo una vez');
  assert.equal(indexedDB.data.get('aine-data-v1'),text,'IndexedDB no se pisó');
  assert.equal(localStorage.getItem('aine-data-v1'),text,'el espejo se rellena');
});
test('v178: con espejo válido no hay recuperación que señalar',async()=>{
  const text=savedText(111111);
  const store=await makeStore({local:text,idbText:text});
  await store.initAutoBackups(); await sleep(30);
  assert.equal(store.getState().accounts[0].openingCents,111111);
  assert.equal(store.consumePrimaryRecovery(),false);
});
