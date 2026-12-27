import test from "node:test";
import assert from "node:assert/strict";
import {customerCoverageSummary} from "../lib/proar-customer-coverage-summary.ts";
const phone="5517999990140",now=new Date("2026-12-26T21:00:00Z"),client={id:"C1",phone,name:"Fictício",status:"Ativo"};
const allowed={locations:true,pmoc:true,publicContracts:true};
const basePlan={id:"P1",customerId:"C1",client:"Fictício",status:"Ativo",startsAt:"2026-01-01",expiresAt:"2027-01-01",periodicity:"Mensal",technicalResponsible:"Profissional fictício",equipmentIds:["E1"],unitId:"U1"};
const baseContract={id:"CT1",certameCustomerId:"C1",client:"Fictício",status:"Em vigência",date:"2026-01-01",endDate:"2027-01-01",value:100000};
const state={customers:[client],serviceOrders:[],moduleRecords:{"Unidades e setores":[{id:"U1",customerId:"C1",name:"Unidade fictícia",category:"Unidade",status:"Ativo"},{id:"S1",customerId:"C1",name:"Setor fictício",category:"Setor",status:"Ativo",parentId:"U1"},{id:"A1",customerId:"C1",name:"Sala fictícia",category:"Sala",status:"Ativo",parentId:"S1"},{id:"legacy",client:"Fictício",name:"Legado",category:"Unidade",status:"Ativo"},{id:"other",customerId:"C2",client:"Fictício",name:"Outro",category:"Unidade",status:"Ativo"}],Equipamentos:[{id:"E1",customerId:"C1",unitId:"U1",status:"Ativo"}],PMOC:[basePlan,{...basePlan,id:"P2",customerId:"C2"},{...basePlan,id:"L",customerId:undefined}],Certames:[baseContract,{...baseContract,id:"CT2",certameCustomerId:"C2"},{...baseContract,id:"CL",certameCustomerId:undefined}]}};
test("only explicit linked unit, sector, room, PMOC plan and public contract count; no client or commercial sensitive fields",()=>{
 const before=structuredClone(state),summary=customerCoverageSummary(state,phone,allowed,now);
 assert.deepEqual(summary.locations,{status:"verified",units:1,sectors:1,rooms:1,review:0,legacyUnlinked:true});
 assert.deepEqual(summary.pmoc,{status:"verified",active:1,review:0,legacyUnlinked:true});
 assert.deepEqual(summary.publicContracts,{status:"verified",active:1,review:0,legacyUnlinked:true});
 assert.doesNotMatch(JSON.stringify(summary),/Fictício|100000|CT1|P1|U1/);assert.deepEqual(state,before);
});
test("permissions omit independent modules; duplicate customer and missing base fail closed",()=>{
 assert.deepEqual(Object.keys(customerCoverageSummary(state,phone,{locations:true,pmoc:false,publicContracts:false},now)),["locations"]);
 assert.equal(customerCoverageSummary({...state,customers:[client,{...client,id:"C2"}]},phone,allowed,now),null);
 const missing=customerCoverageSummary({...state,moduleRecords:{}},phone,allowed,now);
 assert.equal(missing.locations.status,"needs_review");assert.equal(missing.pmoc.active,undefined);assert.equal(missing.publicContracts.active,undefined);
});
test("cross-client parents, invalid PMOC asset association and wrong/expired contracts are flagged, not claimed active",()=>{
 const rows=state.moduleRecords;
 const questionable={...state,moduleRecords:{...rows,"Unidades e setores":[...rows["Unidades e setores"],{id:"S2",customerId:"C1",category:"Setor",name:"Invalid",parentId:"other",status:"Ativo"}],PMOC:[{...basePlan,equipmentIds:["OTHER"]}],Certames:[{...baseContract,customerId:"C2"},{...baseContract,id:"CT3",endDate:"2025-01-01"}]}};
 const summary=customerCoverageSummary(questionable,phone,allowed,now);assert.equal(summary.locations.status,"needs_review");assert.equal(summary.locations.sectors,1);assert.equal(summary.pmoc.active,0);assert.equal(summary.pmoc.review,1);assert.equal(summary.publicContracts.active,0);assert.equal(summary.publicContracts.review,2);
});
