import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning} from "../lib/work-material-estimate.ts";
import {mutateWorkRequisition,requisitionCommitted} from "../lib/work-material-requisition.ts";
const now="2026-12-26T12:00:00Z",plan={...emptyWorkMaterialPlanning(),remainingExhaustPipeHouses:2,exhaustPipeMetersPerHouse:6,exhaustPipePriceMeter:7,quantitiesConfirmed:true,materialCoverage:{exhaustPipe:{reserved:5,incoming:4,catalogProductId:"P1"}}};
const work={id:"w1",blocks:[{block:"A",houses:2}],materialPlanning:plan},request={action:"requisition_create",requisitionId:"r1",scope:"casa",reference:"A-01",note:"Reposição",items:[{material:"exhaustPipe",quantity:2,unit:"kg"}]};
const mutate=(p,b,user="operador",allowed=false)=>mutateWorkRequisition(p,b,user,now,allowed);
test("request snapshots validated material and unit and ignores forged author/status",()=>{
 const r=mutate(work,{...request,status:"Aprovada",createdBy:"fraude"});
 assert.equal(r.ok,true);const entry=r.records[0];assert.equal(entry.status,"Pendente");assert.equal(entry.createdBy,"operador");assert.equal(entry.items[0].unit,"m");assert.equal(entry.items[0].catalogProductId,"P1");
});
test("remaining purchase requirement limits combined pending or approved requests",()=>{
 const a=mutate(work,request),p={...work,materialRequisitions:a.records};
 assert.equal(requisitionCommitted(a.records,"exhaustPipe"),2);
 assert.equal(mutate(p,{...request,requisitionId:"r2"}).ok,false);
 assert.equal(mutate(p,request).status,409);
 const b=mutate(p,{...request,requisitionId:"r2",items:[{material:"exhaustPipe",quantity:1}]});
 assert.equal(b.ok,true);assert.equal(requisitionCommitted(b.records,"exhaustPipe"),3);
});
test("approval is permission gated and revalidates updated plan",()=>{
 const a=mutate(work,request),p={...work,materialRequisitions:a.records},decision={action:"requisition_approve",requisitionId:"r1",reason:"Conferido"};
 assert.equal(mutate(p,decision).status,403);
 const approved=mutate(p,decision,"gestor",true);
 assert.equal(approved.records[0].status,"Aprovada para cotação");assert.equal(approved.records[0].review.by,"gestor");
 assert.equal(mutate({...p,materialPlanning:{...plan,materialCoverage:{exhaustPipe:{reserved:8,incoming:4,catalogProductId:"P1"}}}},decision,"gestor",true).status,409);
});
test("rejection or own cancellation frees pending quantity without deleting history",()=>{
 const a=mutate(work,request),p={...work,materialRequisitions:a.records};
 assert.equal(mutate(p,{action:"requisition_cancel",requisitionId:"r1",reason:"Teste"},"terceiro").status,403);
 const c=mutate(p,{action:"requisition_cancel",requisitionId:"r1",reason:"Desistiu"});
 assert.equal(c.records[0].status,"Cancelada");assert.equal(requisitionCommitted(c.records,"exhaustPipe"),0);
 const b=mutate(p,{action:"requisition_reject",requisitionId:"r1",reason:"Revisar"},"gestor",true);assert.equal(b.records[0].status,"Rejeitada");
});
test("invalid house, stage or incomplete plan cannot generate a request",()=>{
 for(const b of [{...request,reference:"A-03"},{...request,scope:"etapa",reference:"SERVIÇO CONCLUÍDO"},{...request,items:[{material:"exhaustPipe",quantity:4}]}])assert.equal(mutate(work,b).ok,false);
 assert.equal(mutate({...work,materialPlanning:{...plan,quantitiesConfirmed:false}},request).ok,false);
});
