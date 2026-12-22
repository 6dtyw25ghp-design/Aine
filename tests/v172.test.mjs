import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as M from '../model.js';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('v172 tema local: aine-theme manda y settings.theme no se fusiona ni sella',()=>{
 const boot=read('theme-boot.js');
 const run=(store)=>{const html={dataset:{}};const meta={content:''};vm.runInNewContext(boot,{localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},document:{documentElement:html,querySelector:()=>meta},matchMedia:()=>({matches:false})});return {html,meta,store}};
 let r=run({'aine-theme':'light','aine-data-v1':JSON.stringify({settings:{theme:'dark'}})});
 assert.equal(r.html.dataset.theme,'light');
 r=run({'aine-data-v1':JSON.stringify({settings:{theme:'light'}})});
 assert.equal(r.html.dataset.theme,'light'); assert.equal(r.store['aine-theme'],'light');
 const local=M.emptyState(); local.settings.theme='dark'; local.settingsUpdatedAt={theme:1000};
 const cloud=M.emptyState(); cloud.settings.theme='light'; cloud.settingsUpdatedAt={theme:2000};
 const merged=M.mergeStates(local,cloud).state;
 assert.notEqual(merged.settings.theme,'light');
 const prev=M.emptyState(); const next=M.emptyState(); next.settings.theme='light';
 M.stampStateChanges(prev,next,3000); assert.equal(next.settingsUpdatedAt?.theme,undefined);
 assert.match(read('actions.js'),/prefs\.theme/); assert.match(read('store.js'),/aine-theme/);
});

test('v172 almacenamiento: límite estimado sin sonda (v251), estimate y avisos 60/80',()=>{
 const store=read('store.js'), app=read('app.js');
 // v251 (P3-26): fuera la búsqueda binaria que llenaba localStorage;
 // el límite se estima con navigator.storage.estimate (ver v251).
 assert.match(store,/estimateLocalStorageLimit/);
 assert.doesNotMatch(store,/aine-storage-probe-v1',|x'\.repeat/);
 assert.match(store,/navigator\.storage\?\.estimate/); assert.match(app,/pct >= 80/); assert.match(app,/pct >= 60/);
});

test('v172 guardado incremental: caché validada no oculta mutaciones',()=>{
 const prev=M.emptyState(); prev.movements=[{id:'1',date:'2026-12-01',amountCents:100,updatedAt:10}];
 const next=structuredClone(prev);
 assert.equal(M.stampStateChanges(prev,next,20),0);
 next.movements[0].amountCents=200;
 assert.equal(M.stampStateChanges(prev,next,30),1); assert.equal(next.movements[0].updatedAt,30);
 assert.match(read('model.js'),/WeakMap/); assert.doesNotMatch(read('store.js'),/stampStateChanges\(JSON\.parse\(lastSaved\)/);
});

test('v172 diagnóstico tombstones y comportamiento categorías por entrada (v248)',()=>{
 assert.match(read('view-ajustes.js'),/Tombstones/);
 const local=M.emptyState(); local.categories={gasto:['A'],ingreso:[]}; local.settingsUpdatedAt={categories:2000};
 const cloud=M.emptyState(); cloud.categories={gasto:['B'],ingreso:[]}; cloud.settingsUpdatedAt={categories:1000};
 // v248 (P0-5): categorías se fusionan por entrada, no como bloque:
 // añadir una en cada aparato une ambas (antes ganaba una clave).
 assert.deepEqual(M.mergeStates(local,cloud).state.categories.gasto,['A','B']);
 assert.ok(fs.existsSync(new URL('../docs/fase2-tombstones-presupuestos.md',import.meta.url)));
});
