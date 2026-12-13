import test from 'node:test';
import assert from 'node:assert/strict';
import {reactivationCandidates} from '../lib/chatdesk-reactivation.ts';
const order={id:'1',date:'2025-12-01',status:'Concluída',service:'Higienização'};
const item=(extra={})=>({phone:'5517990000000',customerId:'C1',stage:'converted',postSaleReviewAllowed:true,history:[order],...extra});
test('old completed services are selected once per customer',()=>{
 const rows=[item(),item()];
 assert.equal(reactivationCandidates(rows,'2026-12-12').length,1);
 assert.equal(reactivationCandidates(rows,'2026-12-12',730).length,0);
});
test('exclude open opportunities, blocked contacts, recent and unfinished services',()=>{
 for(const extra of [{stage:'sent'},{postSaleReviewAllowed:false},{phone:'other'},{history:[{...order,date:'2026-12-01'}]},{history:[{...order,status:'Agendada'}]}]){
 assert.equal(reactivationCandidates([item(),item(extra)],'2026-12-12').length,0);
 }
 assert.equal(reactivationCandidates([item({history:[]})],'2026-12-12').length,0);
});
