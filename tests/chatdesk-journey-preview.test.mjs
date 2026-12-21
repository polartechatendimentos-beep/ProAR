import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyPreview} from '../lib/chatdesk-journey-preview.ts';
const a={phone:'5517990000000'},b={phone:'5517990000001'};
const groups={recovery:[a,a],postSale:[a,b],maintenance:[b],reactivation:[],loyalty:[{phone:'invalid'}]};
test('deduplicates contacts within and across journeys in priority order',()=>{
 const snapshot=structuredClone(groups);
 const result=journeyPreview(groups,'all');
 assert.equal(result.total,2);
 assert.equal(result.overlap,2);
 assert.deepEqual(result.counts.map(x=>x.unique),[1,1,0,0,0]);
 assert.deepEqual(groups,snapshot);
});
test('selected journey is simulated independently',()=>{
 const result=journeyPreview(groups,'postSale');
 assert.equal(result.total,2);
 assert.equal(result.overlap,0);
});

test('V99: a prévia deduplica formatos brasileiros e ignora números malformados',()=>{
 const result=journeyPreview({recovery:[a,{phone:'(17) 99000-0000'},{phone:'ramal 5517990000002'}],postSale:[{phone:'+55 (17) 99000-0000'},b],maintenance:[],reactivation:[],loyalty:[]},'all');
 assert.equal(result.total,2);
 assert.equal(result.overlap,1);
 assert.deepEqual(result.counts.map(x=>x.candidates),[1,2,0,0,0]);
});
