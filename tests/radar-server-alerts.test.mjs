import test from "node:test";
import assert from "node:assert/strict";
import {serverTenderAlerts,tenderAlertRecipient,tenderAlertText} from "../lib/procurement/server-tender-alerts.ts";
const now=Date.parse("2026-12-12T14:00:00Z");
const tender={numeroControlePNCP:"53221701000117-1-000095/2026",objetoCompra:"Manutenção HVAC",dataEncerramentoProposta:"2026-12-13T10:00:00-03:00",officialCheckedAt:new Date(now-60000).toISOString()};
const records=[{id:"1",name:"Edital",tracking:{tenderKey:tender.numeroControlePNCP,tender,stage:"ANALISE",favorite:false,checks:{},pmocRequired:null}}];
test("server deadline alerts require recent confirmation and tracked official record",()=>{
 const result=serverTenderAlerts([tender],records,now);
 assert.equal(result.length,1);assert.equal(result[0].hours,24);
 assert.match(tenderAlertText(result[0]),/pncp.gov.br\/app\/editais\/53221701000117\/2026\/95/);
 assert.equal(serverTenderAlerts([],records,now).length,0);
 assert.equal(serverTenderAlerts([{...tender,officialCheckedAt:new Date(now-5*3600000).toISOString()}],records,now).length,0);
 assert.equal(serverTenderAlerts([{...tender,situacaoCompraNome:"Suspensa"}],records,now).length,0);
});
test("recipient requires explicit matching authorization",()=>{
 assert.equal(tenderAlertRecipient("(17) 99999-0000","5517999990000"),"5517999990000");
 assert.equal(tenderAlertRecipient("5517999990000",""),null);
 assert.equal(tenderAlertRecipient("5517999990000","5517999990001"),null);
});
