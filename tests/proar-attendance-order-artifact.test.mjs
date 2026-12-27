import test from "node:test";
import assert from "node:assert/strict";
import {authorizedOrderReceipt} from "../lib/proar-attendance-order-artifact.ts";
import {artifactHash,signAttendanceArtifact,verifyAttendanceArtifact} from "../lib/proar-attendance-artifact-proof.ts";
import {renderAttendanceOrderReceipt} from "../lib/proar-attendance-order-artifact-store.ts";
const now=Date.parse("2026-12-27T12:00:00Z"),companyId="fixture",phone="5517999990001",origin={channel:"2",instance:"fixture-only",accountNumber:"5517999990002"},at=new Date(now-1000).toISOString(),eventId="source",orderId="#OS-12345";
const order={id:orderId,customerId:"C1",client:"Cliente Fictício",service:"Higienização",status:"Concluída",checkOutAt:at,diagnosis:"Diagnóstico fictício",executedService:"Serviço fictício"};
const state={customers:[{id:"C1",name:"Cliente Fictício",phone,status:"Ativo"}],serviceOrders:[order],moduleRecords:{},_revision:7};
const chat={companyId,phone,channelId:"2",botPaused:true,optOut:false,stage:"Em atendimento",messages:[{id:eventId,direction:"in",origin,at,text:"Envie o relatório"}],revision:3};
test("only exact completed customer order and proven account yields a receipt",()=>{
 const get=(s=state,c=chat,o=origin)=>authorizedOrderReceipt(s,companyId,c,o,eventId,orderId,{name:"Empresa de teste"},now);
 assert.equal(get().id,orderId);
 for(const change of [{customerId:"OTHER"},{status:"Agendada"},{status:"Não concluída"},{checkOutAt:""},{checkOutAt:"2027-01-01T00:00:00Z"}])assert.equal(get({...state,serviceOrders:[{...order,...change}]}),null);
 assert.equal(get({...state,serviceOrders:[order,order]}),null);assert.equal(get(state,{...chat,optOut:true}),null);assert.equal(get(state,chat,{...origin,accountNumber:"5517999999999"}),null);
});
test("native PDF and signed exact recipient and bytes; tampered or expired proof fails",async()=>{
 const receipt=authorizedOrderReceipt(state,companyId,chat,origin,eventId,orderId,{name:"Empresa de teste"},now);
 const pdf=await renderAttendanceOrderReceipt(receipt,companyId,false,async()=>{throw Error("must not fetch any photo")});
 assert.match(Buffer.from(pdf).subarray(0,5).toString(),/%PDF-/);
 const proof={companyId,actor:"reviewer",phone,origin,kind:"os-report",recordId:orderId,eventId,stateRevision:7,chatRevision:3,requestId:"12345678-1234-1234-1234-123456789abc",sha256:artifactHash(pdf),expiresAt:now+300000};
 const sealed=signAttendanceArtifact(proof,"fixture");
 assert.deepEqual(verifyAttendanceArtifact(sealed,"fixture",now),proof);assert.equal(verifyAttendanceArtifact(sealed,"wrong",now),null);assert.equal(verifyAttendanceArtifact(sealed,"fixture",now+300000),null);
 const forged=sealed.replace(/.$/,sealed.endsWith("0")?"1":"0");assert.equal(verifyAttendanceArtifact(forged,"fixture",now),null);
 assert.notEqual(artifactHash(new Uint8Array([1,2])),proof.sha256);
});
test("full report refuses an unavailable photo rather than silently omit",async()=>{
 const receipt=authorizedOrderReceipt(state,companyId,chat,origin,eventId,orderId,undefined,now);
 receipt.photos=[{id:"test",src:"/api/os-media/"+"a".repeat(64)+".jpg",label:"Antes"}];
 await assert.rejects(renderAttendanceOrderReceipt(receipt,companyId,true,async()=>null),/foto indisponível/);
});
