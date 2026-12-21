import test from 'node:test';
import assert from 'node:assert/strict';
import {filterJourneyCandidates} from '../lib/chatdesk-journey-conditions.ts';
const a={phone:'5517990000000'},b={phone:'5517990000001'};
const groups={recovery:[a,b],postSale:[a],maintenance:[],reactivation:[],loyalty:[]};
const row=(candidate,extra={})=>({...candidate,customerId:'C1',source:'WhatsApp',postSaleReviewAllowed:true,...extra});
test('combines origin and customer eligibility',()=>{
 const result=filterJourneyCandidates(groups,[row(a),row(b,{source:'Site'})],{source:'WhatsApp',requireCustomer:true});
 assert.deepEqual(result.recovery,[a]);
 assert.deepEqual(result.postSale,[a]);
});
test('blocks missing, conflicting or ineligible rows',()=>{
 const result=filterJourneyCandidates(groups,[row(a),row(a,{postSaleReviewAllowed:false})],{source:'',requireCustomer:true});
 assert.deepEqual(result.recovery,[]);
 assert.deepEqual(result.postSale,[]);
 assert.deepEqual(filterJourneyCandidates(groups,[row(a,{customerId:null})],{source:'',requireCustomer:true}).recovery,[]);
});

test('V99: uma restrição em outro formato do mesmo número ainda bloqueia o candidato',()=>{
 const number='5517990000003';
 const candidates={recovery:[{phone:number}],postSale:[],maintenance:[],reactivation:[],loyalty:[]};
 const allowed={phone:'+55 (17) 99000-0003',customerId:'fixture',source:'WhatsApp',postSaleReviewAllowed:true};
 const conditions={source:'WhatsApp',requireCustomer:true};
 assert.deepEqual(filterJourneyCandidates(candidates,[allowed],conditions).recovery,candidates.recovery);
 for(const change of [{postSaleReviewAllowed:false},{customerId:null},{source:'Site'}]){
  assert.deepEqual(filterJourneyCandidates(candidates,[allowed,{...allowed,phone:'(17) 99000-0003',...change}],conditions).recovery,[]);
 }
});
