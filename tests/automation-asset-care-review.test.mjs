import test from "node:test";
import assert from "node:assert/strict";
import {assetCareReview,portalReadiness} from "../lib/automation-asset-care-review.ts";
const today="2026-12-13",now=today+"T12:00:00Z",a={id:"A",name:"Ativo",customerId:"C",installationDate:"2025-01-01",manufactureDate:"2024-01-01",diagnosticHistory:[{id:"D",createdAt:"2026-12-01T12:00:00Z",result:{severity:"Alta"}}]};
const o={id:"O",status:"Concluída",customerId:"C",equipmentIds:["A"],serviceType:"Manutenção corretiva",checkOutAt:"2026-12-01T12:00:00Z"};
test("triagem por condição, recorrência e datas não presume falhas físicas",()=>{
 const orders=[o,{...o,id:"P",checkOutAt:"2026-12-05T12:00:00Z"},{...o,id:"Q",checkOutAt:"2026-12-09T12:00:00Z"},{...o,id:"X",customerId:"OUTRO"},{...o,id:"Y",checkOutAt:""}];
 const before=structuredClone(orders),r=assetCareReview([a],orders,[{id:"T",name:"Documento",expiresAt:"2026-12-14",fileName:"ref.pdf"}],today,now);
 assert.equal(r.rows[0].correctiveCompletions,3);assert.equal(r.rows[0].meanIntervalDays,4);assert.equal(r.conditionReview,1);assert.equal(r.flaggedAssets,1);assert.equal(r.invalidLinks,1);assert.equal(r.unmeasured,1);assert.equal(r.documents.review,1);assert.equal(r.conditionConfirmed,false);assert.deepEqual(orders,before);
});
test("ciclo de vida e ausência de histórico não inventam idade ou intervalo",()=>{
 const r=assetCareReview([{...a,installationDate:"2027-01-01"},{...a,id:"B",manufactureDate:"2026-01-01"}],[],[],today,now);
 assert.equal(r.missingInstallation,1);assert.equal(r.dateConflicts,1);assert.ok(r.rows.every(x=>x.meanIntervalDays===null));
});
test("conferência de portal não revela tokens e detecta duplicidade",()=>{
 const token="abc123456789012345678901",r=portalReadiness([{...o,trackingToken:token},{...o,id:"P",trackingToken:token},{...o,id:"Q",trackingToken:"abc"},{...o,id:"R"},{...o,id:"S",trackingToken:"unique1234567890123456789",timeline:[{customerVisible:true,internalNote:"privado"},{customerVisible:false}]}]);
 assert.equal(r.review,3);assert.equal(r.missing,1);assert.equal(r.configured,1);assert.equal(r.rows.find(x=>x.id==="S").visibleEvents,1);assert.equal(r.publishedConfirmed,false);assert.ok(!JSON.stringify(r).includes(token));assert.ok(!JSON.stringify(r).includes("privado"));
});
