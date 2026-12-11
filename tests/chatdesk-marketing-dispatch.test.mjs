import assert from "node:assert/strict";
import {test} from "node:test";
import {initializeMarketingLedger,reserveMarketingAttempt,transitionMarketingAttempt} from "../lib/chatdesk-marketing-ledger.ts";
import {dispatchReservedMarketing,reconcileCloudReceipt} from "../lib/chatdesk-marketing-dispatch.ts";
const at="2026-12-10T12:00:00Z",candidate={companyId:"a",contactKey:"c",consent:true,optOut:false},campaign={id:"a",status:"approved",check:{status:"checked",eligible:1,checkedAt:at}};
function fixture(){
 let state=reserveMarketingAttempt(initializeMarketingLedger("a","c",{verifiedAt:at,reference:"fixture",actor:"test"}),campaign,candidate,"job",at),calls=0;
 const deps={read:async()=>structuredClone(state),commit:async(p,n)=>{if(state.revision!==p.revision)return false;state=n;return true;},authorize:async()=>true,submit:async authorize=>{if(!await authorize())return {status:"blocked"};calls++;return {status:"accepted",providerMessageId:"wamid.fixture=="};},now:()=>at};
 return {deps,state:()=>state,calls:()=>calls};
}
test("durable claim precedes provider call and competing workers cannot duplicate",async()=>{
 const f=fixture();const results=await Promise.all([dispatchReservedMarketing("job",f.deps),dispatchReservedMarketing("job",f.deps)]);
 assert.equal(f.calls(),1);assert.ok(results.includes("accepted"));assert.equal(f.state().attempts[0].status,"accepted");
 assert.equal(await dispatchReservedMarketing("job",f.deps),"not_available");
 const receipt={id:"wamid.fixture==",phone:"5517999990000",status:"read",at};
 assert.equal(reconcileCloudReceipt(f.state(),{...receipt,at:"2026-12-10T11:59:59Z"},at),null);
 assert.equal(reconcileCloudReceipt(f.state(),{...receipt,at:"2026-12-10T12:02:00Z"},at),null);
 const read=reconcileCloudReceipt(f.state(),receipt,at);assert.equal(read.attempts[0].status,"read");
 assert.equal(reconcileCloudReceipt(read,{...receipt,status:"delivered"},at),null);
 assert.equal(reconcileCloudReceipt(read,{...receipt,id:"wrong"},at),null);
});
test("revocation blocks before provider and ambiguous calls are never retried",async()=>{
 const f=fixture();f.deps.authorize=async()=>false;assert.equal(await dispatchReservedMarketing("job",f.deps),"blocked");assert.equal(f.calls(),0);assert.equal(f.state().attempts[0].status,"cancelled");
 const g=fixture();g.deps.submit=async()=>{throw Error("timeout");};assert.equal(await dispatchReservedMarketing("job",g.deps),"unknown");assert.equal(await dispatchReservedMarketing("job",g.deps),"not_available");
});
