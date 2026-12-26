import test from "node:test";
import assert from "node:assert/strict";
import {emptyWorkMaterialPlanning} from "../lib/work-material-estimate.ts";
import {workCountOptions,mutateWorkCount} from "../lib/work-inventory-count.ts";
const plan={...emptyWorkMaterialPlanning(),inventoryLocationId:"w1",materialCoverage:{exhaustPipe:{reserved:0,incoming:0,catalogProductId:"P1"}}};
const products=[{id:"P1",name:"Tubo",kind:"Produto",unitOfMeasure:"m",status:"Ativo"}],works=[{id:"w1",name:"Obra"}],ledger=[{id:"m1",productId:"P1",kind:"Entrada",quantity:10,destinationType:"Obra",destinationId:"w1"}];
const opts=workCountOptions(plan,products,works,ledger),now="2026-12-26T17:34:00Z";
const create={action:"count_create",countId:"c1",material:"exhaustPipe",counted:8,note:"Contagem física"};
const mutate=(records,body,options=opts,allow=false)=>mutateWorkCount(records,options,body,"operador",now,allow);
test("only exact linked ERP location and compatible unique catalog produces options",()=>{
 assert.equal(opts[0].balance,10);assert.equal(opts[0].locationId,"w1");
 assert.equal(workCountOptions(plan,products,[{id:"w2",name:"Obra"}],ledger).length,0);
 assert.equal(workCountOptions(plan,[...products,...products],works,ledger).length,0);
 assert.equal(workCountOptions({...plan,materialCoverage:{...plan.materialCoverage,pp:{reserved:0,incoming:0,catalogProductId:"P1"}}},products,works,ledger).length,0);
});
test("count is stored with server evidence, actor, zero allowed and calculated signed difference",()=>{
 const result=mutate([], {...create,counted:0,balance:0,difference:0,createdBy:"forged",status:"Conferida"});
 assert.equal(result.ok,true);assert.equal(result.records[0].difference,-10);assert.equal(result.records[0].status,"Pendente");assert.equal(result.records[0].createdBy,"operador");assert.equal(result.records[0].evidence.balance,10);
 assert.equal(mutate([],{...create,counted:-1}).ok,false);
 assert.equal(mutate([],{...create,counted:0.0001}).ok,false);
});
test("missing ledger evidence is not zero and cannot release an adjustment",()=>{
 const unknown=workCountOptions(plan,products,works,[]),a=mutate([],create,unknown);
 assert.equal(a.records[0].difference,null);assert.equal(a.records[0].evidence.status,"noEvidence");
 assert.equal(mutate(a.records,{action:"count_review",countId:"c1",reason:"Conferido"},unknown,true).ok,false);
});
test("duplicate count and second pending count for same product/location are blocked",()=>{
 const a=mutate([],create);
 assert.equal(mutate(a.records,create).status,409);assert.equal(mutate(a.records,{...create,countId:"c2"}).status,409);
});
test("review is permission gated, rejects stale balances, and only releases analysis",()=>{
 const a=mutate([],create),decision={action:"count_review",countId:"c1",reason:"Conferido"};
 assert.equal(mutate(a.records,decision).status,403);
 assert.equal(mutate(a.records,decision,[{...opts[0],balance:9}],true).status,409);
 assert.equal(mutate(a.records,decision,opts,true).records[0].status,"Liberada para análise de ajuste");
 assert.equal(ledger[0].quantity,10);
 const same=mutate([],{...create,counted:10});assert.equal(mutate(same.records,decision,opts,true).records[0].status,"Conferida");
});
test("rejected counts retain history and allow a new count",()=>{
 const a=mutate([],create),rejected=mutate(a.records,{action:"count_reject",countId:"c1",reason:"Recontar"},opts,true);
 assert.equal(rejected.records[0].status,"Rejeitada");
 const next=mutate(rejected.records,{...create,countId:"c2"});assert.equal(next.ok,true);assert.equal(next.records.length,2);
});
