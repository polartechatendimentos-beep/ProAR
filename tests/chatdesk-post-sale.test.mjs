import test from 'node:test';
import assert from 'node:assert/strict';
import {postSaleCandidates} from '../lib/chatdesk-post-sale.ts';
const order=(id,status='Concluída')=>({id,date:'2026-12-01',service:'Higienização',status});
const item=(extra={})=>({key:'a',phone:'5517990000000',customerId:'C1',customerName:'Cliente',postSaleReviewAllowed:true,history:[order('OS-1')],...extra});
test('only explicitly eligible completed services are selected and repeated CRM rows do not duplicate orders',()=>{
 const rows=[item(),item({key:'b'}),item({history:[order('OS-2','Agendada'),order('OS-3','Cancelada'),order('OS-4','Finalizada')]}),item({postSaleReviewAllowed:false,history:[order('OS-5')]}),item({customerId:null,history:[order('OS-6')]})];
 const snapshot=structuredClone(rows);
 assert.deepEqual(postSaleCandidates(rows).map(x=>x.order.id),['OS-1','OS-4']);
 assert.deepEqual(rows,snapshot);
});
test('ambiguous cross-contact order linkage is not recommended',()=>{
 assert.deepEqual(postSaleCandidates([item(),item({phone:'5517990000001',customerId:'C2'})]),[]);
});
