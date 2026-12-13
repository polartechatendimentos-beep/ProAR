import test from "node:test";
import assert from "node:assert/strict";
import {assetMeasurementHistory} from "../lib/automation-asset-measurement-history.ts";
import {routeSequence} from "../lib/automation-workforce-planning.ts";
const asset={id:"A",customerId:"C"},o={id:"O",customerId:"C",equipmentIds:["A"],status:"Concluída",checkOutAt:"2026-12-12T12:00:00.000Z",fieldMeasurements:{temperature:"23",pressure:"100"}};
test("medições apenas de ativo exclusivo e mesmo cliente, sem previsão",()=>{
 const r=assetMeasurementHistory([asset],[o,{...o,id:"P",checkOutAt:"2026-12-11T12:00:00.000Z",fieldMeasurements:{temperature:"22"}},{...o,id:"X",equipmentIds:["A","B"]},{...o,id:"Y",customerId:"OUTRO"},{...o,id:"Z",fieldMeasurements:{temperature:"inválido"}}],"A","2026-12-13T12:00:00.000Z");
 assert.equal(r.rows.find(x=>x.key==="temperature").total,2);assert.equal(r.rows.find(x=>x.key==="temperature").lastDifference,1);assert.equal(r.excluded,3);assert.equal(r.predictionValidated,false);
});
test("itinerário usa endereços existentes em ordem de agenda, nunca afirma otimização",()=>{
 const e={id:"E",status:"Ativo"},a={id:"A",employeeId:"E",date:"2026-12-14",time:"09:00",estimatedDurationMinutes:60,status:"Agendada",address:"Rua A, 10, Mirassol, SP"};
 const r=routeSequence([e],[{...a,id:"B",time:"11:00",address:"Rua B, 20, Mirassol, SP"},a],"E","2026-12-14");
 const u=new URL(r.navigationUrl);assert.equal(u.hostname,"www.google.com");assert.equal(u.searchParams.get("origin"),a.address);assert.equal(u.searchParams.get("destination"),"Rua B, 20, Mirassol, SP");assert.equal(r.routeOptimized,false);
 assert.equal(routeSequence([e],[a,{...a,id:"B",time:"09:30"}],"E","2026-12-14").navigationUrl,null);
 assert.equal(routeSequence([e],[{...a,address:""}],"E","2026-12-14").navigationUrl,null);
});
