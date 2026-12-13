import test from 'node:test';
import assert from 'node:assert/strict';
import {loyaltyReview} from '../lib/chatdesk-loyalty-review.ts';
const order=(id,status='Concluída')=>({id,status,date:'2026-12-01'});
const item=(extra={})=>({customerId:'C1',phone:'5517990000000',postSaleReviewAllowed:true,history:[order('1'),order('2')],...extra});
test('counts distinct completed orders only',()=>{
 assert.equal(loyaltyReview([item(),item({history:[order('1'),order('3','Cancelada')]})])[0].completed,2);
 assert.deepEqual(loyaltyReview([item({history:[order('1'),order('1')]})]),[]);
});
test('excludes ineligible or ambiguous contacts',()=>{
 assert.deepEqual(loyaltyReview([item(),item({postSaleReviewAllowed:false})]),[]);
 assert.deepEqual(loyaltyReview([item(),item({phone:'other'})]),[]);
});
