import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const runtime=['app.js','gestures.js','sheets.js','util.js','toast.js','motion.js','ios.css','styles.css'].map(read).join('\n');
test('v298 movimiento iOS sin Pixel/Material',()=>{
 assert.doesNotMatch(runtime,/emphasized|sharedAxis|fadeThrough|predictiveBack|containerTransform|installRipple|ripple-ink|Material shared|fade-through/);
 assert.match(read('gestures.js'),/NAV_MS = 350/);
 assert.match(read('gestures.js'),/NAV_PARALLAX = 0\.30/);
 assert.match(read('gestures.js'),/NAV_DIM = 0\.25/);
 assert.match(read('gestures.js'),/NAV_EASE = 'cubic-bezier\(0\.32, 0\.72, 0, 1\)'/);
});
test('v298 pestañas iOS sin escala/fade Material',()=>{
 assert.doesNotMatch(read('app.js'),/scale\(\.92\).*delay:90|tab-switching/);
});
test('v298 versión',()=>{assert.match(read('constants.js'),/aine-v302/);assert.match(read('sw.js'),/aine-v302/);});
import * as M from '../model.js'; import * as I from '../import-csv.js';
test('v298 import bote gasto no se convierte en ingreso ni pisa bote',()=>{
 const st=M.emptyState();
 const item={include:true,status:'new',date:'2026-12-20',kind:'gasto',amountCents:5000,accountId:'efectivo',category:'Bote',note:'',csvType:'bote'};
 assert.throws(()=>I.applyImport(st,[item],'efectivo'),/bote/i);
 assert.equal(st.bote.length,0); assert.equal(st.movements.length,0);
 M.upsertBote(st,{date:'2026-12-20',amountCents:4000,status:'cobrado'});
 const ok={...item,kind:'ingreso',status:'dup'};
 assert.throws(()=>I.applyImport(st,[ok],'efectivo'),/bote/i);
 assert.equal(st.bote[0].amountCents,4000);
});
test('v298 parsers rechazan doble divisa/signo contradictorio',()=>{
 assert.equal(M.parseEUR('€12€'),null); assert.equal(I.parseAmountCents('€12€'),null);
 assert.equal(I.parseAmountCents('+12-'),null); assert.equal(I.parseAmountCents('12 €'),1200);
});
test('v298 recurringStatus fuera de vigencia no es vencido',()=>{
 const st=M.emptyState();
 const rec={id:'r',day:5,amountCents:100,accountId:'banco',anchorPeriod:'2026-06',endDate:'2026-08-31',paidPeriods:{}};
 assert.equal(M.recurringStatus(st,rec,'2026-05','2026-12-27'),'no-toca');
 assert.equal(M.recurringStatus(st,rec,'2026-09','2026-12-27'),'no-toca');
 assert.equal(M.recurringStatus(st,rec,'2026-07','2026-12-27'),'vencido');
});
