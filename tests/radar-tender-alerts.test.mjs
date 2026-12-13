import test from "node:test";
import assert from "node:assert/strict";
import {buildTenderAlerts} from "../lib/procurement/tender-alerts.ts";
const now=Date.parse("2026-12-12T14:00:00Z");
const tender={numeroControlePNCP:"53221701000117-1-000095/2026",objetoCompra:"Manutenção HVAC",dataEncerramentoProposta:"2026-12-13T10:00:00-03:00"};
const record={id:"1",name:"Edital",tracking:{tenderKey:tender.numeroControlePNCP,tender,stage:"ANALISE",favorite:false,checks:{},pmocRequired:null}};
test("only tracked active opportunities receive a single current deadline band",()=>{
 const alerts=buildTenderAlerts([tender],[record,record],now);
 assert.equal(alerts.length,1);assert.equal(alerts[0].hours,24);
 assert.equal(buildTenderAlerts([tender],[{...record,tracking:{...record.tracking,stage:"RADAR"}}],now).length,0);
 assert.equal(buildTenderAlerts([{...tender,situacaoCompraNome:"Suspensa"}],[record],now).length,0);
 assert.equal(buildTenderAlerts([{...tender,dataEncerramentoProposta:new Date(now-1000).toISOString()}],[record],now).length,0);
 const urgent={...tender,dataEncerramentoProposta:new Date(now+1800000).toISOString()};
 assert.equal(buildTenderAlerts([urgent],[record],now)[0].hours,1);
});
test("missing fresh record is flagged without presuming cancellation",()=>{
 const alerts=buildTenderAlerts([],[record],now);
 assert.equal(alerts.length,2);assert.ok(alerts.some(a=>a.kind==="conferência"));
});
test("suspension and document changes remain visible for followed records",()=>{
 const changed={...tender,situacaoCompraNome:"Suspensa",validationStatus:"history",changeHistory:[{at:new Date(now-1000).toISOString(),summary:"Situação oficial: Suspensa"}],attachmentHistory:[{at:new Date(now-2000).toISOString(),id:1,title:"Comunicado",kind:"novo",detail:"Confira o documento"}]};
 const alerts=buildTenderAlerts([changed],[record],now);
 assert.equal(alerts.length,2);assert.ok(alerts.every(a=>a.kind!=="prazo"));
 assert.equal(buildTenderAlerts([changed],[{...record,tracking:{...record.tracking,stage:"ENCERRADO"}}],now).length,0);
});
