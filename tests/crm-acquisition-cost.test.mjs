import test from "node:test";
import assert from "node:assert/strict";
import {ACQUISITION_COST_MODULE,acquisitionCostReport,acquisitionCostHistory} from "../lib/crm-acquisition-cost.ts";
import {applyOperationalCommand,prepareOperationalState} from "../lib/operational-ledger.ts";
import {projectOperationalState,mergeOperationalView} from "../lib/state-access.ts";
const now="2027-01-01T16:00:00Z",actor={username:"gestor",can:()=>true};
const base=()=>({_companyId:"fixture",_revision:1,customers:[],serviceOrders:[],moduleRecords:{Financeiro:[{id:"FIN-1",value:20,status:"Em aberto"}],"Razão financeiro":[],Vendas:[]}});
const cmd=(s,extra={},key="cost-review-1")=>({action:"crm-acquisition-cost",idempotencyKey:key,data:{companyId:"fixture",stateRevision:s._revision,period:"2026-12",source:"Instagram",amountCents:12500,evidence:"Extrato de campanha conferido",reference:"CAMP-2026-12",reason:"Conferência do extrato mensal.",expectedPreviousId:null,confirmed:true,...extra}});
test("missing is unknown; confirmed zero and explicit cents are distinct; no financial writes",()=>{
 const old=base(),before=acquisitionCostReport([],"2026-12");assert.equal(before.find(r=>r.source==="Instagram").amountCents,null);
 const first=applyOperationalCommand(old,cmd(old),actor,now).state,rows=first.moduleRecords[ACQUISITION_COST_MODULE];
 assert.equal(rows.length,1);assert.equal(rows[0].recordedBy,"gestor");assert.equal(rows[0].amountCents,12500);assert.equal(rows[0].version,1);assert.equal(first.moduleRecords["Auditoria operacional"].length,1);
 for(const key of ["Financeiro","Razão financeiro","Vendas"])assert.deepEqual(first.moduleRecords[key],old.moduleRecords[key]);
 assert.equal(acquisitionCostReport(rows,"2026-12").find(r=>r.source==="Instagram").cacCents,null);
 assert.equal(applyOperationalCommand(first,cmd(old),actor,now).replay,true);
 const zero=applyOperationalCommand(first,cmd(first,{source:"Site",amountCents:0},"cost-review-2"),actor,now).state;
 assert.equal(acquisitionCostReport(zero.moduleRecords[ACQUISITION_COST_MODULE],"2026-12").find(r=>r.source==="Site").amountCents,0);
 assert.equal(acquisitionCostReport(zero.moduleRecords[ACQUISITION_COST_MODULE],"2026-11").find(r=>r.source==="Site").amountCents,null);
});
test("correction appends total instead of sum and rejects stale previous and duplicate revision",()=>{
 const old=base(),first=applyOperationalCommand(old,cmd(old),actor,now).state;first._revision=2;
 const previous=first.moduleRecords[ACQUISITION_COST_MODULE][0].id;
 const next=applyOperationalCommand(first,cmd(first,{expectedPreviousId:previous,amountCents:13000},"cost-review-2"),actor,now).state;
 const rows=next.moduleRecords[ACQUISITION_COST_MODULE];assert.equal(rows.length,2);assert.equal(rows[1].supersedes,previous);assert.equal(rows[1].version,2);assert.equal(acquisitionCostReport(rows,"2026-12").find(r=>r.source==="Instagram").amountCents,13000);
 assert.throws(()=>applyOperationalCommand(first,cmd(first,{amountCents:14000},"cost-review-3"),actor,now),/Histórico ou valor anterior/);
 assert.throws(()=>applyOperationalCommand(first,cmd(first,{expectedPreviousId:previous},"cost-review-4"),actor,now),/já foram registrados/);
 assert.equal(acquisitionCostHistory([...rows,{...rows[1],id:"bad"}],"2026-12","Instagram").status,"review");
});
test("reject forged, future, missing approval, other tenant and non-manager permission",()=>{
 const old=base();for(const data of [{companyId:"outra"},{stateRevision:0},{period:"2027-02"},{period:"2026-13"},{amountCents:-1},{amountCents:1.1},{amountCents:null},{evidence:"fake"},{source:"Não informada"},{confirmed:false},{reference:""},{reason:"x"}])assert.throws(()=>applyOperationalCommand(old,cmd(old,data),actor,now));
 assert.throws(()=>applyOperationalCommand(old,cmd(old),{username:"vendedor",can:p=>p==="comercial.editar"},now),/não autorizada/);
});
test("module is confidential and never editable through generic state",()=>{
 const old=base(),first=applyOperationalCommand(old,cmd(old),actor,now).state;
 const admin={username:"gestor",role:"Administrador",permissions:["*"]},staff={username:"financeiro",role:"Financeiro",permissions:["financeiro.visualizar"]};
 assert.equal(projectOperationalState(first,staff,()=>true).moduleRecords[ACQUISITION_COST_MODULE],undefined);
 assert.equal(projectOperationalState(first,admin,()=>true).moduleRecords[ACQUISITION_COST_MODULE].length,1);
 const fake=structuredClone(first);fake.moduleRecords[ACQUISITION_COST_MODULE][0].amountCents=999;
 assert.throws(()=>prepareOperationalState(first,fake,actor,now),/exclusivamente/);
 assert.deepEqual(mergeOperationalView(first,fake,admin,()=>true).moduleRecords[ACQUISITION_COST_MODULE],first.moduleRecords[ACQUISITION_COST_MODULE]);
 const omitted=structuredClone(first);delete omitted.moduleRecords[ACQUISITION_COST_MODULE];assert.deepEqual(prepareOperationalState(first,omitted,actor,now).moduleRecords[ACQUISITION_COST_MODULE],first.moduleRecords[ACQUISITION_COST_MODULE]);
});
