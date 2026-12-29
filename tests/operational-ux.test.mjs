import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {allowedFavorites,toggleFavorite,quickCustomerTimeline,mobileOrderFilterTone} from '../lib/operational-ux.ts';
const all=['Agenda','Clientes','Financeiro','Ordens de serviço','Compras','Estoque','Obras','Fiscal'];
const allowed=name=>name!=='Financeiro';
test('favorites respect current permissions, exact module names, cap and deduplication',()=>{
 assert.deepEqual(allowedFavorites(['Agenda','Financeiro','Agenda','Nope','Clientes',null],all,allowed),['Agenda','Clientes']);
 assert.deepEqual(allowedFavorites(null,all,allowed),[]);
 assert.equal(allowedFavorites(all,all,allowed).length,6);
 assert.deepEqual(toggleFavorite(['Agenda'],'Financeiro',all,allowed),['Agenda']);
 assert.deepEqual(toggleFavorite(['Agenda'],'Clientes',all,allowed),['Agenda','Clientes']);
 assert.deepEqual(toggleFavorite(['Agenda','Clientes'],'Agenda',all,allowed),['Clientes']);
 assert.equal(toggleFavorite(all.slice(0,7),'Fiscal',all,allowed).length,6);
});
test('timeline only shows explicitly linked dated records in supplied permission scope',()=>{
 const groups=[{label:'OS',tone:'cyan',rows:[{id:'1',customerId:'A',date:'2026-12-01',service:'Limpeza'},{id:'2',customerId:'A',createdAt:'2026-12-20T15:00:00Z',name:'Instalação'},{id:'3',customerId:'B',date:'2026-12-28'},{id:'4',name:'A',date:'2026-12-29'},{id:'5',customerId:'A'}]},{label:'Equipamentos',tone:'violet',rows:undefined}];
 const events=quickCustomerTimeline(groups,'A');
 assert.deepEqual(events.map(item=>item.key),['OS:2','OS:1']);
 assert.equal(events[0].date,'2026-12-20');
 assert.deepEqual(quickCustomerTimeline(groups,''),[]);
});
test('timeline is capped to eight, keeps the actual supplied date and distinct labels',()=>{
 const rows=Array.from({length:10},(_,i)=>({id:String(i),customerId:'A',date:'2026-12-'+String(i+1).padStart(2,'0')}));
 const result=quickCustomerTimeline([{label:'OS',tone:'cyan',rows},{label:'Equipamento',tone:'violet',rows:[{...rows[9],date:'2026-12-25'}]}],'A');
 assert.equal(result.length,8);
 assert.equal(result[0].key,'Equipamento:9');
 assert.equal(result[1].key,'OS:9');
});
test('new UI controls stay bound to existing scoped preferences, filter and save handlers',()=>{
 const page=readFileSync('app/page.tsx','utf8'),layout=readFileSync('components/OperationalLayout.tsx','utf8'),mobile=readFileSync('components/ProARFieldMobile.tsx','utf8'),css=readFileSync('app/operational-layout-standard.css','utf8');
 assert.match(page,/preferenceScope=\{localScope\}/);
 assert.match(page,/storedFavorites.scope===favoritesKey/);
 assert.match(page,/toggleFavorite\(favoriteNames,current,allNavNames,allowed\)/);
 assert.match(page,/OperationalFilterChips count=\{visibleOrders.length\}/);
 assert.match(page,/clear:\(\)=>setTechFilter\(""\)/);
 assert.match(page,/data-proar-order-focus=\{orderFocus\}/);
 assert.match(page,/proar-form-disclosure/);
 assert.match(css,/\.proar-sticky-form>\.modal-actions\{position:sticky/);
 assert.match(layout,/quickCustomerTimeline\(groups,customerId\)/);
 assert.match(mobile,/filterFieldOrders\(orders,query,key,todayISO\(\)\)\.length/);
 assert.equal(mobileOrderFilterTone.overdue,'rose');
});
