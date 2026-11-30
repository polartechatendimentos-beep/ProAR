import test from "node:test";
import assert from "node:assert/strict";
import {latestChatEvidence,outgoingEvidence} from "../lib/chatdesk-message-evidence.ts";

test("aceitação e processamento nunca são mostrados como entrega",()=>{
  assert.equal(outgoingEvidence({status:"processing"}).label,"Processamento registrado");
  assert.equal(outgoingEvidence({status:"accepted"}).tone,"pending");
  assert.match(outgoingEvidence({status:"accepted"}).detail,/Não há confirmação de entrega/);
  assert.equal(outgoingEvidence({status:"unknown"}).tone,"pending");
  assert.equal(outgoingEvidence({}).label,"Envio sem confirmação");
  assert.equal(outgoingEvidence({status:"delivered"}).label,"Envio sem confirmação");
});

test("confirmação depende do recibo; falha prevalece sobre aceitação",()=>{
  assert.equal(outgoingEvidence({status:"accepted",deliveryStatus:"failed"}).tone,"failed");
  assert.equal(outgoingEvidence({status:"processing",deliveryStatus:"delivered"}).tone,"confirmed");
  assert.equal(outgoingEvidence({status:"unknown",deliveryStatus:"read"}).label,"Leitura informada");
});

test("última entrada e saída vêm do histórico e notas não são respostas",()=>{
  const rows=[
    {id:"i",direction:"in",at:"2026-11-30T00:14:00Z"},
    {id:"n",direction:"note",at:"2026-11-30T00:15:00Z"},
    {id:"o",direction:"out",at:"2026-11-30T00:09:00Z",status:"accepted"},
    {id:"bad",direction:"out",at:"?"},
  ];
  const info=latestChatEvidence(rows);
  assert.equal(info.incoming.id,"i");
  assert.equal(info.outgoing.id,"o");
  assert.equal(info.outboundPrecedesInbound,true);
  assert.equal(latestChatEvidence([]).incoming,undefined);
  assert.equal(latestChatEvidence(rows.slice(0,2)).outbound,undefined);
});
