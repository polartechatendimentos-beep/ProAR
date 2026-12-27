import test from "node:test";
import assert from "node:assert/strict";
import {executionDraft,executionStatus} from "../lib/proar-attendance-execution.ts";
import {appointmentOriginAllowed,appointmentRecipientFingerprint} from "../lib/proar-appointment-origin.ts";
const now=Date.parse("2026-12-27T15:00:00Z"),origin={channel:"principal",instance:"fake",accountNumber:"5517999991111"},phone="5517999992222";
const order={id:"OS-1",service:"Teste",status:"Técnico a caminho",date:"2026-12-26",time:"10:00",late:true,unit:"Teste"};
const context={status:"found",orders:[order],checkedAt:new Date(now).toISOString()};
test("execution draft is fresh, identity-reviewed, explicit status only; no invented arrival, cause or payment",()=>{
 assert.match(executionDraft(context,order.id,true,now),/técnico a caminho.*Não há previsão.*data programada já passou/i);
 assert.equal(executionDraft(context,order.id,false,now),null);
 assert.equal(executionDraft(context,order.id,true,now+300001),null);
 assert.equal(executionDraft({...context,orders:[order,order]},order.id,true,now),null);
 assert.equal(executionStatus({...order,status:"Não concluída"},new Date(now)),null);
 assert.equal(executionStatus({...order,status:"Aguardando material"},new Date(now)).late,false);
 assert.match(executionStatus({...order,status:"Serviço concluído"},new Date(now)).detail,/encerramento administrativo/);
});
test("appointment answer requires accepted provider receipt and exact original physical number, instance and recipient",()=>{
 const job={status:"accepted",providerMessageId:"synthetic",appointmentOrigin:origin,appointmentRecipientFingerprint:appointmentRecipientFingerprint(phone)};
 assert.equal(appointmentOriginAllowed(job,origin,phone),true);
 for(const changed of [{...origin,accountNumber:"5517999993333"},{...origin,instance:"other"},{...origin,channel:"2"},{...origin,accountNumber:undefined}])assert.equal(appointmentOriginAllowed(job,changed,phone),false);
 assert.equal(appointmentOriginAllowed(job,origin,"5517999993333"),false);
 assert.equal(appointmentOriginAllowed({...job,appointmentOrigin:undefined},origin,phone),false);
 assert.equal(appointmentOriginAllowed({...job,status:"unknown"},origin,phone),false);
});
