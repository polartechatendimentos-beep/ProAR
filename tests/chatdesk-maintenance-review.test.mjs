import test from 'node:test';
import assert from 'node:assert/strict';
import {maintenanceReview} from '../lib/chatdesk-maintenance-review.ts';
const today='2026-12-12';
const order=(id,extra={})=>({id,date:'2026-06-01',service:'Higienização',status:'Concluída',unit:'',equipment:'',pmocDue:'',...extra});
const item=(history,extra={})=>({phone:'5517990000000',customerId:'C1',customerName:'Cliente',postSaleReviewAllowed:true,history,...extra});
test('registered PMOC dates take precedence; hygiene dates remain review suggestions',()=>{
 const rows=[item([order('H1'),order('P1',{pmocDue:'2026-12-20'}),order('P2',{pmocDue:'2026-12-12'}),order('P3',{service:'PMOC',pmocDue:'2027-03-01'})])];
 const snapshot=structuredClone(rows);
 const result=maintenanceReview(rows,today);
 assert.deepEqual(result.map(r=>[r.order.id,r.kind,r.status]),[['H1','hygiene','overdue'],['P2','pmoc','today'],['P1','pmoc','upcoming']]);
 assert.deepEqual(rows,snapshot);
});
test('exclude noneligible contacts, invalid dates and canceled services; deduplicate and reject ambiguous ownership',()=>{
 const shared=order('A',{pmocDue:'2026-12-20'});
 const rows=[item([shared,shared,order('B',{status:'Cancelada'}),order('C',{date:'2026-02-30'}),order('D',{service:'Instalação'})]),item([shared],{customerId:'C2',phone:'5517990000001'}),item([order('E')],{postSaleReviewAllowed:false})];
 assert.deepEqual(maintenanceReview(rows,today),[]);
 assert.deepEqual(maintenanceReview([item([order('F')])],today,365),[]);
 assert.deepEqual(maintenanceReview([item([order('F')])],today,0),[]);
 assert.deepEqual(maintenanceReview([item([order('F')])],'2026-02-30'),[]);
});
