import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyPlan} from '../lib/chatdesk-journey-plan.ts';
const a={phone:'5517990000000'},b={phone:'5517990000001'};
const groups={recovery:[a,a],postSale:[a,b],maintenance:[],reactivation:[],loyalty:[]};
test('plans distinct contacts in priority order across month and year boundaries',()=>{
 assert.deepEqual(journeyPlan(groups,'all','2026-12-30',3),[{phone:a.phone,kind:'recovery',due:'2027-01-02'},{phone:b.phone,kind:'postSale',due:'2027-01-02'}]);
 assert.equal(journeyPlan(groups,'postSale','2026-12-30',0).length,2);
});
test('rejects invalid dates and unsupported intervals',()=>{
 assert.deepEqual(journeyPlan(groups,'all','2026-02-30',3),[]);
 assert.deepEqual(journeyPlan(groups,'all','2026-12-30',-1),[]);
});

test('moves weekend dates to Monday only when enabled',()=>{
 assert.equal(journeyPlan(groups,'all','2026-12-11',1,true)[0].due,'2026-12-14');
 assert.equal(journeyPlan(groups,'all','2026-12-12',1,true)[0].due,'2026-12-14');
 assert.equal(journeyPlan(groups,'all','2026-12-11',1,false)[0].due,'2026-12-12');
});

test('skips excluded dates and weekends together',()=>{
 assert.equal(journeyPlan(groups,'all','2026-12-24',1,true,['2026-12-25','2026-12-28'])[0].due,'2026-12-29');
 assert.equal(journeyPlan(groups,'all','2026-12-24',1,false,['2026-12-25'])[0].due,'2026-12-26');
});

test('daily planning limit respects blocked dates',()=>{
 const many={...groups,recovery:Array.from({length:6},(_,i)=>({phone:'551799000001'+i})),postSale:[]};
 const plan=journeyPlan(many,'all','2026-12-24',0,true,['2026-12-25'],5);
 assert.equal(plan.length,6);assert.equal(plan[4].due,'2026-12-24');assert.equal(plan[5].due,'2026-12-28');
});
