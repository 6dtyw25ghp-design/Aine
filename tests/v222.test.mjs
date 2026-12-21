import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('v222 timers inyectables sin unref en producción',async()=>{
 assert.doesNotMatch(read('storage-adapter.js'),/\.unref/); assert.doesNotMatch(read('toast.js'),/\.unref/);
 const {createStorageAdapter}=await import('../storage-adapter.js'); let cb; const timers={setTimeout:(fn)=>{cb=fn;return 1},clearTimeout:()=>{}};
 const local={m:new Map(),getItem(k){return this.m.get(k)||null},setItem(k,v){this.m.set(k,v)}}; const vals=new Map();
 const a=createStorageAdapter({local,idb:{put:async(k,v)=>vals.set(k,v),get:async k=>vals.get(k)},debounceMs:10,timers});
 await a.write('a'); const p=a.write('b'); cb(); assert.equal(await p,'indexedDB'); assert.equal(vals.get('aine-data-v1'),'b');
});
test('v222 pastilla vencidos en Mi dinero',()=>{const s=read('view-hoy.js'); assert.match(s,/overdue-pill/); assert.match(s,/hm\.coming\.overdueCount/); assert.match(s,/aria-label=.*vencidos/);});
test('v222 roles tipográficos y presupuesto/barra estrechos',()=>{const s=read('ios.css'); for(const x of ['--fs-note:12px','--fs-row:15px','--fs-list-amount:16px','--fs-hero-amount:20px','.home-budget{flex-direction:column','#tabbar{left:8px;right:8px']) assert.ok(s.includes(x),x);});
test('v222 importe hoja protagonista',()=>{const s=read('ios.css'); assert.match(s,/movement-sheet \.amount-display\.compact \.amt[^{]*\{font-size:max\(var\(--fs-hero-amount\),clamp\(2\.5rem/); assert.match(s,/@media \(min-height:741px\)[\s\S]*font-size:max\(var\(--fs-hero-amount\),clamp\(3\.5rem/);});
test('v222 baseline incremental y parse perezoso',async()=>{const M=await import('../model.js'); assert.equal(typeof M.updateStampBaseline,'function'); assert.doesNotMatch(read('store.js'),/lastSavedState = JSON\.parse\(serialized\)/);});
test('v222/v228 CI preparada y Pages fallan con cancelados',()=>{assert.match(read('docs/ci-workflow.yml'),/cancelled/); assert.match(read('.github/workflows/pages.yml'),/cancelled/);});
