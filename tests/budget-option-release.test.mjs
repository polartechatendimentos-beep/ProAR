import test from "node:test";
import assert from "node:assert/strict";
import {optionReleaseId,optionReleaseStatus,readOptionRelease,transitionOptionRelease} from "../lib/budget-option-release.ts";
const version="multi-v1-"+"1".repeat(64),updated="multi-v1-"+"2".repeat(64);
const input={companyId:"EMP-F",budgetId:"ORC-F",plan:{version,ready:true},prior:null,actor:"gestor.ficticio",now:"2027-01-01T12:00:00Z",action:"release",expectedRevision:0,expectedVersion:version,confirmed:true};
test("liberação interna explícita, vinculada à empresa, orçamento e versão, não registra aceite nem abre OS",()=>{
 const result=transitionOptionRelease(input),record=readOptionRelease(result.record,input.companyId,input.budgetId);
 assert.equal(result.changed,true);assert.equal(record.revision,1);assert.equal(record.actor,input.actor);
 assert.equal(optionReleaseStatus(record,input.plan),"released");
 assert.equal(optionReleaseStatus(record,{version:updated,ready:true}),"stale");
 assert.equal(optionReleaseStatus(record,{version,ready:false}),"stale");
 for(const key of ["token","decision","selectedTier","total","purchaseItems","openWorkOrder"])assert.equal(Object.hasOwn(record,key),false);
 assert.notEqual(optionReleaseId("a-b","c"),optionReleaseId("a","b-c"));assert.throws(()=>readOptionRelease(record,"outra",input.budgetId));
 for(const patch of [{confirmed:false},{expectedRevision:1},{expectedVersion:updated},{plan:{version,ready:false}},{actor:""}])assert.throws(()=>transitionOptionRelease({...input,...patch}));
});
test("CAS impede atualização com revisão antiga, revogação e nova versão exigem confirmação distinta",()=>{
 const prior=transitionOptionRelease(input).record;
 assert.throws(()=>transitionOptionRelease({...input,prior}),/mudaram/);
 assert.equal(transitionOptionRelease({...input,prior,expectedRevision:1}).changed,false);
 const revoked=transitionOptionRelease({...input,prior,expectedRevision:1,expectedVersion:updated,plan:{version:updated,ready:false},action:"revoke",actor:"gestor.2"}).record;
 assert.equal(revoked.revision,2);assert.equal(revoked.history.length,2);assert.equal(revoked.version,version);assert.equal(optionReleaseStatus(revoked,input.plan),"revoked");
 assert.throws(()=>transitionOptionRelease({...input,prior:revoked,expectedRevision:1}),/mudaram/);
 const newer=transitionOptionRelease({...input,plan:{version:updated,ready:true},expectedVersion:updated,prior:revoked,expectedRevision:2}).record;
 assert.equal(newer.revision,3);assert.equal(newer.history[0].actor,input.actor);assert.equal(newer.version,updated);assert.equal(optionReleaseStatus(newer,{version:updated,ready:true}),"released");
 assert.throws(()=>readOptionRelease({...newer,history:newer.history.slice(1)},input.companyId,input.budgetId));
});
