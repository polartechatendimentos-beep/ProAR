import assert from "node:assert/strict";
import {test} from "node:test";
import {marketingContactDecision,campaignOperationalSummary,campaignReadiness} from "../lib/chatdesk-marketing-preflight.ts";
const now=Date.parse("2026-12-10T12:00:00Z"),candidate={companyId:"a",contactKey:"c",consent:true,optOut:false};
const entry=(days,campaignId="old",status="accepted",extra={})=>({companyId:"a",contactKey:"c",campaignId,status,at:new Date(now-days*86400000).toISOString(),...extra});
const decide=(history=[],complete=true,c=candidate)=>marketingContactDecision("a","new",c,history,complete,now);
test("preflight enforces explicit consent, complete history and tenant boundaries",()=>{
 assert.equal(decide(),"eligible");assert.equal(decide([],false),"history_unavailable");
 assert.equal(decide([],true,{...candidate,optOut:true}),"consent");assert.equal(decide([],true,{...candidate,consent:false}),"consent");assert.equal(decide([],true,{...candidate,companyId:"b"}),"consent");
 assert.equal(decide([entry(1,"new","accepted",{companyId:"b"})]),"eligible");
 assert.equal(decide([entry(-1)]),"history_unavailable");
});
test("attempts count conservatively, including ambiguous delivery; duplicate and frequency limits",()=>{
 assert.equal(decide([entry(90,"new","unknown")]),"duplicate");
 assert.equal(decide([entry(2,"old","failed")]),"frequency");assert.equal(decide([entry(7)]),"eligible");
 assert.equal(decide([entry(8,"a"),entry(15,"b","unknown"),entry(22,"c","reserved")]),"frequency");
 assert.equal(decide([entry(8,"a"),entry(15,"b"),entry(30,"c")]),"eligible");
 assert.equal(decide([entry(1,"new","cancelled")]),"eligible");
});
test("operational summary distinguishes actual counts from provider readiness",()=>{
 const check={status:"checked",eligible:4,scheduledAt:new Date(now-120000).toISOString(),checkedAt:new Date(now-60000).toISOString()};
 const c={id:"a",status:"approved",check,history:[{action:"check_audience",check,actor:"system-campaign-check"}]};
 const stale={...c,id:"b",check:{...check,checkedAt:new Date(now-1800000).toISOString()},history:[]};
 const blocked={...c,id:"c",check:{status:"blocked"},history:[{action:"check_audience",check:{status:"blocked"},actor:"admin"}]};
 const pending={...c,id:"d",check:{status:"scheduled",scheduledAt:new Date(now-1000).toISOString()},history:[]};
 const s=campaignOperationalSummary([c,stale,blocked,pending],now);
 assert.equal(s.fresh,1);assert.equal(s.stale,1);assert.equal(s.overdue,1);assert.equal(s.blocked,1);assert.equal(s.historicalChecks,2);assert.equal(s.historicalBlocked,1);assert.equal(s.automaticChecks,1);
 assert.equal(campaignReadiness(c,now),"provider_pending");assert.equal(campaignReadiness({...c,check:{...check,eligible:0}},now),"empty");
});
