import test from "node:test";
import assert from "node:assert/strict";
import {authorizedFinancialArtifact,validOriginalPdf} from "../lib/proar-financial-artifact.ts";
const companyId="fixture",phone="5517999990001",origin={channel:"2",instance:"fixture",accountNumber:"5517999990002"},now=new Date("2026-12-27T15:00:00Z"),eventId="req",chat={companyId,phone,channelId:"2",stage:"Em atendimento",optOut:false,messages:[{id:eventId,direction:"in",origin,at:now.toISOString(),text:"Segunda via"}]};
const order={id:"OS-1",customerId:"C1",nfseStatus:"Autorizada",nfseNumber:"10",nfseVerificationCode:"private",nfseValue:180,nfseIssuedAt:"2026-12-26T15:00:00Z"};
const title={id:"FIN-1",transactionType:"Receber",customerId:"C1",value:180,settledValue:0,status:"Em aberto",dueDate:"2026-12-29",paymentMethod:"Boleto",settlementHistory:[],reversalHistory:[]};
const state={customers:[{id:"C1",phone,status:"Ativo"}],serviceOrders:[order],moduleRecords:{Financeiro:[title]}};
const get=(kind,id,s=state,c=chat,o=origin)=>authorizedFinancialArtifact(s,companyId,c,o,eventId,kind,id,now);
test("issued invoice and original open payment record require exact customer and method; no synthetic fiscal content",()=>{
 const nf=get("nfse","OS-1"),boleto=get("boleto","FIN-1");
 assert.ok(nf);assert.ok(boleto);assert.doesNotMatch(JSON.stringify(nf),/private/);
 assert.equal(get("pix","FIN-1"),null);
 assert.equal(get("nfse","OS-1",{...state,serviceOrders:[{...order,nfseStatus:"Processando"}]}),null);
 assert.equal(get("nfse","OS-1",{...state,serviceOrders:[{...order,customerId:"OTHER"}]}),null);
 assert.equal(get("boleto","FIN-1",{...state,moduleRecords:{Financeiro:[{...title,status:"Cancelada"}]}}),null);
 const revised=get("boleto","FIN-1",{...state,moduleRecords:{Financeiro:[{...title,dueDate:"2027-01-01"}]}});
 assert.notEqual(revised.fingerprint,boleto.fingerprint);
 assert.equal(get("boleto","FIN-1",state,{...chat,optOut:true}),null);
 assert.equal(get("boleto","FIN-1",state,chat,{...origin,instance:"other"}),null);
});
test("PDF transport validates bounded PDF markers; it is not evidence of issuance",()=>{
 assert.equal(validOriginalPdf(Buffer.from("%PDF-1.7 test copy\n%%EOF\n")),true);
 assert.equal(validOriginalPdf(Buffer.from("not a PDF")),false);
 assert.equal(validOriginalPdf(Buffer.from("%PDF-1.7 missing EOF marker")),false);
});
