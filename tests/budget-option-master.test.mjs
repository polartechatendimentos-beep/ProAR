import test from "node:test";
import assert from "node:assert/strict";
import {commitOptionMaster,nextOptionMaster,readOptionMaster} from "../lib/budget-option-master.ts";
import {transitionOptionRelease,optionReleaseId} from "../lib/budget-option-release.ts";
import {issueOptionPublicLink,decideOptionPublicLink,publicOptionView} from "../lib/budget-option-public-link.ts";
const companyId="EMP-F",budgetId="ORC-F",now="2027-01-01T12:00:00Z",version="multi-v1-"+"1".repeat(64);
const plan={version,ready:true,common:{client:"CLIENTE FICTÍCIO"},tiers:[{visible:{tier:"bom",label:"Bom",total:100}},{visible:{tier:"melhor",label:"Melhor",total:150}}]};
const releaseCommand={companyId,budgetId,plan,actor:"gestor.fixture",now,action:"release",expectedVersion:version,expectedRevision:0,confirmed:true};
const release=transitionOptionRelease({...releaseCommand,prior:null}).record;
const issue={companyId,budgetId,plan,release,prior:null,version,releaseRevision:1,confirmed:true,token:"a".repeat(32)};
const link=issueOptionPublicLink(issue).record, id=optionReleaseId(companyId,budgetId);
const answer={version,releaseRevision:1,confirmed:true,decision:"Aprovado",selectedTier:"melhor",name:"Cliente fictício"};
const accepted=decideOptionPublicLink(link,plan,release,answer,now).record;
const revoked=transitionOptionRelease({...releaseCommand,action:"revoke",expectedRevision:1,prior:release}).record;
function database(initial){
 let stored=structuredClone(initial),writes=0;
 // Faithfully emulate the one-row revision filter and duplicate insertion.
 const fetcher=async(input,init)=>{
  const u=new URL(input),data=JSON.parse(init.body);
  if(init.method==="PATCH"){
   assert.equal(u.searchParams.get("id"),"eq."+id);
   if(u.searchParams.get("payload->>revision")!=="eq."+stored?.revision)return Response.json([]);
  }else if(init.method==="POST"){
   assert.equal(data.id,id);if(stored)return Response.json([]);
  }else throw Error("Unexpected method");
  writes++;stored=structuredClone(data.payload);
  return Response.json([{payload:stored}]);
 };
 return {commit:(prior,next)=>commitOptionMaster(fetcher,"https://fixture.invalid",{},id,prior,next),read:()=>readOptionMaster(stored,companyId,budgetId),writes:()=>writes};
}
test("preserva liberação schema 1 em produção e migra sob CAS sem mudar revisão comercial",async()=>{
 const db=database(release), prior=db.read();
 assert.equal(prior.record.revision,1);assert.equal(prior.record.link,null);
 const saved=await db.commit(prior,nextOptionMaster(prior,release,link));
 assert.equal(saved.record.revision,2);assert.equal(saved.record.release.revision,1);assert.equal(saved.record.token,link.token);
 assert.deepEqual(saved.record.release.history,release.history);
 assert.throws(()=>readOptionMaster({...saved.record,token:"x".repeat(32)},companyId,budgetId));
 assert.throws(()=>readOptionMaster(saved.record,"EMP-OUTRA",budgetId));
});
test("aceitação contra revogação: apenas o primeiro CAS grava, decisão nunca fica com liberação revogada",async()=>{
 const linked=nextOptionMaster(readOptionMaster(release,companyId,budgetId),release,link);
 for(const approveFirst of [true,false]){
  const db=database(linked),prior=db.read();
  const accept=nextOptionMaster(prior,release,accepted),revoke=nextOptionMaster(prior,revoked,link);
  const results=await Promise.allSettled(approveFirst?[db.commit(prior,accept),db.commit(prior,revoke)]:[db.commit(prior,revoke),db.commit(prior,accept)]);
  assert.equal(results[0].status,"fulfilled");assert.equal(results[1].status,"rejected");assert.equal(db.writes(),1);
  const saved=db.read();assert.equal(saved.record.link.decision?.decision,approveFirst?"Aprovado":undefined);
  if(approveFirst){
   assert.throws(()=>nextOptionMaster(saved,revoked,link),/já recebeu resposta/);
   assert.throws(()=>nextOptionMaster(saved,release,{...accepted,token:"b".repeat(32)}),/já recebeu resposta/);
   const retry=decideOptionPublicLink(saved.record.link,plan,saved.record.release,answer,now);
   assert.equal(retry.changed,false);assert.equal(db.writes(),1);
  }else assert.throws(()=>publicOptionView(saved.record.link,plan,saved.record.release));
 }
});
test("link contra revogação, respostas rivais e recusa ficam serializadas pela mesma revisão",async()=>{
 const priorLegacy=readOptionMaster(release,companyId,budgetId),db=database(release);
 const results=await Promise.allSettled([db.commit(priorLegacy,nextOptionMaster(priorLegacy,revoked,null)),db.commit(priorLegacy,nextOptionMaster(priorLegacy,release,link))]);
 assert.equal(results[0].status,"fulfilled");assert.equal(results[1].status,"rejected");assert.equal(db.read().record.link,null);
 const db2=database(nextOptionMaster(priorLegacy,release,link)),prior=db2.read();
 const refused=decideOptionPublicLink(link,plan,release,{...answer,decision:"Recusado",selectedTier:null},now).record;
 const decisions=await Promise.allSettled([db2.commit(prior,nextOptionMaster(prior,release,refused)),db2.commit(prior,nextOptionMaster(prior,release,accepted))]);
 assert.equal(decisions[0].status,"fulfilled");assert.equal(decisions[1].status,"rejected");
 assert.equal(db2.read().record.link.decision.decision,"Recusado");assert.throws(()=>nextOptionMaster(db2.read(),revoked,link));
});
test("importação usa resposta imutável mesmo se tentativas simultâneas de revogar ou alterar token",async()=>{
 const prior=readOptionMaster(release,companyId,budgetId),linked=nextOptionMaster(prior,release,link),before=readOptionMaster(linked,companyId,budgetId);
 const db=database(nextOptionMaster(before,release,accepted)),claimed=db.read();
 await assert.rejects(db.commit(before,nextOptionMaster(before,revoked,link)));
 assert.throws(()=>nextOptionMaster(claimed,revoked,accepted));
 assert.throws(()=>nextOptionMaster(claimed,release,{...accepted,decision:{...accepted.decision,total:1}}));
 assert.deepEqual(db.read(),claimed);assert.equal(db.writes(),0);
});
