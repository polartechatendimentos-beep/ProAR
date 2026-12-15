import test from "node:test";
import assert from "node:assert/strict";
import {receiptConfirmed,receiptConnectionStatus} from "../lib/chatdesk-receipt-diagnostics.ts";
test("diagnóstico confirma apenas webhook habilitado, da empresa certa, autenticado e com ambos os eventos",()=>{
 const url="https://example.test/api/events/empresa-a",token="fixture";
 const webhook={enabled:true,url,headers:{"x-proar-webhook-secret":token},events:["MESSAGES_UPSERT","MESSAGES_UPDATE"]};
 assert.equal(receiptConfirmed({webhook},url,token),true);
 assert.equal(receiptConfirmed(webhook,url,token),true);
 for(const bad of [null,{}, {...webhook,enabled:false},{...webhook,url:"https://example.test/empresa-b"},{...webhook,headers:{}},{...webhook,events:["MESSAGES_UPSERT"]}])assert.equal(receiptConfirmed(bad,url,token),false);
});
test("diagnóstico não confunde resposta incompleta com desconexão",()=>{
 assert.equal(receiptConnectionStatus({instance:{state:"open"}}),"connected");
 assert.equal(receiptConnectionStatus({instance:{state:"close"}}),"disconnected");
 assert.equal(receiptConnectionStatus(null),"unknown");
 assert.equal(receiptConnectionStatus({instance:{}}),"unknown");
});
