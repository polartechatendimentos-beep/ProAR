import test from "node:test";
import assert from "node:assert/strict";
import {assetMaintenanceHistory} from "../lib/automation-asset-maintenance-history.ts";
const a={id:"A",customerId:"C",name:"Equipamento",historicalServiceOrderIds:["H","MISSING"],nextMaintenanceDate:"2027-01-10"};
const o={id:"O",customerId:"C",status:"Concluída",equipmentIds:["A"],date:"2026-12-01",checkOutAt:"2026-12-02T13:00:00Z",serviceType:"Higienização"};
test("histórico por ativo distingue execução registrada e agendamento",()=>{
 const orders=[o,{...o,id:"H",equipmentIds:[],checkOutAt:undefined},{...o,id:"P",status:"Agendada"},{...o,id:"X",customerId:"OUTRO"}];
 const before=structuredClone(orders),r=assetMaintenanceHistory([a],orders,"A","2026-12-13T12:00:00Z",1);
 assert.equal(r.total,2);assert.equal(r.withoutCompletion,1);assert.equal(r.excluded,2);assert.equal(r.invalidHistoryReferences,1);assert.equal(r.latestRecordedCompletion,"2026-12-02T13:00:00.000Z");assert.equal(r.rows[1].source,"historical");assert.equal(r.rows[1].completedAt,null);assert.equal(r.persisted,false);assert.deepEqual(orders,before);
});
test("não aceita referência histórica contraditória nem duplicidade de OS",()=>{
 const r=assetMaintenanceHistory([a],[o,o,{...o,id:"H",equipmentIds:["B"]}],"A","2026-12-13T12:00:00Z",1);
 assert.equal(r.total,0);assert.equal(r.excluded,3);
 assert.throws(()=>assetMaintenanceHistory([a,a],[],"A","2026-12-13T12:00:00Z",1));
});
test("check-out futuro ou impossível não é usado como execução",()=>{
 const r=assetMaintenanceHistory([a],[{...o,checkOutAt:"2026-12-30T10:00:00Z"},{...o,id:"Q",checkOutAt:"2026-02-30T10:00:00Z"}],"A","2026-12-13T12:00:00Z",1);
 assert.equal(r.total,2);assert.equal(r.withoutCompletion,2);assert.equal(r.latestRecordedCompletion,null);
});
