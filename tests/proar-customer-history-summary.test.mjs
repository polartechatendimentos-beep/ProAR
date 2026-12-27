import test from "node:test";
import assert from "node:assert/strict";
import {customerHistorySummary} from "../lib/proar-customer-history-summary.ts";
const phone="5517999990100",now=new Date("2026-12-26T21:00:00Z"),customer={id:"C1",name:"Fictício",phone,status:"Ativo"},state={customers:[customer],serviceOrders:[
 {id:"OS1",customerId:"C1",status:"Concluída",completedAt:"2026-12-20T12:00:00-03:00",date:"2026-12-19"},
 {id:"OS2",customerId:"C1",status:"Faturada",date:"2026-12-25"},
 {id:"OS3",customerId:"C1",status:"Cancelada"},
 {id:"other",customerId:"C2",client:"Fictício",status:"Concluída",completedAt:"2026-12-25T12:00:00Z"},
 {id:"legacy",client:"Fictício",status:"Concluída",completedAt:"2026-12-26T12:00:00Z"}
],moduleRecords:{Equipamentos:[
 {id:"E1",customerId:"C1",serialNumber:"PRIVATE-SERIAL",warrantyMonths:12,installationDate:"2026-12-01"},
 {id:"E2",customerId:"C1",warrantyMonths:12,installationDate:"2024-12-01"},
 {id:"E3",customerId:"C1",warrantyMonths:12},
 {id:"E4",customerId:"OTHER",client:"Fictício",warrantyMonths:12},
 {id:"E5",client:"Fictício"}
]}};
test("recognizes recurring client only after exact linked completed services; scheduled date never represents completion",()=>{
 const before=structuredClone(state),summary=customerHistorySummary(state,phone,true,now);
 assert.equal(summary.service.returning,true);assert.equal(summary.service.completedCount,2);assert.equal(summary.service.lastCompletedAt,"2026-12-20T15:00:00.000Z");assert.equal(summary.service.missingCompletionDate,true);assert.equal(summary.service.legacyUnlinked,true);
 assert.deepEqual(state,before);assert.doesNotMatch(JSON.stringify(summary),/PRIVATE-SERIAL|Fictício|C1|\bOS1\b/);
});
test("equipment permission is independent; only exact linked unique equipment and estimated warranty dates",()=>{
 const summary=customerHistorySummary(state,phone,true,now);
 assert.deepEqual(summary.equipment,{status:"verified",count:3,estimatedWarrantyWithin:1,expired:1,unconfirmed:1,legacyUnlinked:true});
 assert.equal(customerHistorySummary(state,phone,false,now).equipment,undefined);
 assert.equal(customerHistorySummary({...state,moduleRecords:{}},phone,true,now).equipment.status,"needs_review");
});
test("ambiguity, inactive customers and duplicate row ids fail closed, no legacy associations",()=>{
 assert.equal(customerHistorySummary({...state,customers:[customer,{...customer,id:"C2"}]},phone,true,now),null);
 assert.equal(customerHistorySummary({...state,customers:[{...customer,status:"Inativo"}]},phone,true,now),null);
 const dup=customerHistorySummary({...state,serviceOrders:[...state.serviceOrders,{id:"OS1",customerId:"C2",status:"Concluída"}],moduleRecords:{Equipamentos:[...state.moduleRecords.Equipamentos,{id:"E1",customerId:"OTHER"}]}},phone,true,now);
 assert.equal(dup.service.status,"needs_review");assert.equal(dup.equipment.status,"needs_review");
 const noHistory=customerHistorySummary({...state,serviceOrders:[{id:"legacy",client:customer.name,status:"Concluída"}]},phone,false,now);
 assert.equal(noHistory.service.returning,false);assert.equal(noHistory.service.legacyUnlinked,true);
});
