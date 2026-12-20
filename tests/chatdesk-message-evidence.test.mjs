import test from "node:test";
import assert from "node:assert/strict";
import {documentDispatchHistory,latestChatEvidence,outgoingEvidence} from "../lib/chatdesk-message-evidence.ts";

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

test("194 separa tentativas de documentos de acordo com o recibo de cada saída",()=>{
  const base={direction:"out",mediaKind:"documento",mediaFileName:"Laudo.pdf",at:"2026-12-01T12:00:00Z"};
  const docs=documentDispatchHistory([
    {...base,id:"1",deliveryStatus:"failed"}, {...base,id:"2",status:"observed"},
    {...base,id:"3",deliveryStatus:"read"}, {...base,id:"4",direction:"in"},
    {...base,id:"5",direction:"note"}, {...base,id:"6",mediaKind:"foto"},
    {...base,id:"7",mediaKind:undefined,mediaFileName:"",budgetDocument:{id:"O-9"},status:"accepted"}
  ]);
  assert.deepEqual(docs.map(row=>[row.id,row.name,row.evidence.tone]),[
    ["7","Orçamento O-9","pending"],["3","Laudo.pdf","confirmed"],["2","Laudo.pdf","pending"],["1","Laudo.pdf","failed"]
  ]);
});

test("194 ordena documentos pelo horário mesmo após chegada tardia e preserva a versão de cada tentativa",()=>{
  const base={direction:"out",mediaKind:"documento",mediaFileName:"Orçamento.pdf"};
  const rows=documentDispatchHistory([
    {...base,id:"nova",at:"2026-12-18T15:00:00Z",budgetDocument:{id:"OR-1",version:"rev2"}},
    {...base,id:"antiga",at:"2026-12-17T15:00:00Z",budgetDocument:{id:"OR-1",version:"rev1"}},
    {...base,id:"legado",at:""}
  ]);
  assert.deepEqual(rows.map(row=>[row.id,row.budgetVersion]),[["nova","rev2"],["antiga","rev1"],["legado",undefined]]);
});

test("194/232 distinguem falha anterior à transmissão e formato registrado",()=>{
  const docs=documentDispatchHistory([
    {id:"1",at:"",direction:"out",budgetDocument:{id:"A",version:"v1"},status:"archive-failed"},
    {id:"2",at:"",direction:"out",mediaKind:"documento",mediaFileName:"laudo.assinado.DocX ",status:"blocked-context"},
    {id:"3",at:"",direction:"out",mediaKind:"documento",mediaFileName:"registro"}
  ]);
  const byId=new Map(docs.map(row=>[row.id,row]));
  assert.equal(byId.get("1").fileType,"PDF");
  assert.equal(byId.get("1").evidence.label,"Falha ao arquivar");
  assert.equal(byId.get("2").fileType,"DOCX");
  assert.equal(byId.get("2").evidence.label,"Envio interrompido");
  assert.equal(byId.get("3").fileType,undefined);
});
