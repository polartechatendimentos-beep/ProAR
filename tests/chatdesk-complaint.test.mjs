import assert from "node:assert/strict";
import test from "node:test";
import { applyChatCommand, chatQueueSummary, complaintReminder, complaintCategories, validateComplaintRecord } from "../lib/chatdesk-local.ts";
const actor={username:"ana",displayName:"Ana",sectors:["Geral"],writeSectors:["Geral"]};
const chat={companyId:"demo",phone:"5511990000000",sector:"Geral",requests:[],messages:[],revision:0};
const command={action:"complaint",requestId:"00000000-0000-4000-8000-000000000001",
  complaint:{category:"Execução",report:"Retorno de visita",previousFault:"Sem energia",currentSymptom:"Ruído",solution:"Revisão técnica",acceptance:"Aguardando resposta"}};
test("grava categoria, sintomas separados e situação do aceite na nota da equipe",()=>{
  const result=applyChatCommand(chat,actor,command,"2026-12-18T03:00:00Z");
  const [note]=result.chat.messages;
  assert.equal(note.direction,"note");
  assert.deepEqual(note.complaint,command.complaint);
  assert.match(note.text,/Defeito anterior: Sem energia\nSintoma atual: Ruído/);
  assert.equal(note.actor,"ana");
  assert.equal(applyChatCommand(result.chat,actor,command,"2026-12-18T04:00:00Z").replay,true);
  assert.throws(()=>applyChatCommand(chat,{...actor,writeSectors:[]},command,""),/Acesso negado/);
});
test("valida as quatro categorias e exige solução expressa antes de registrar aceite",()=>{
  for(const category of complaintCategories) assert.deepEqual(validateComplaintRecord({category,report:"Relato"}),{category,report:"Relato"});
  for(const acceptance of ["Aceita pelo cliente","Recusada pelo cliente"]) {
    assert.equal(validateComplaintRecord({...command.complaint,acceptance}).acceptance,acceptance);
    assert.throws(()=>validateComplaintRecord({...command.complaint,solution:" ",acceptance}),/solução/);
  }
  assert.throws(()=>validateComplaintRecord({...command.complaint,category:"Outro"}),/categoria/);
  assert.throws(()=>validateComplaintRecord({...command.complaint,report:""}),/ocorrido/);
});

test("salva o compromisso de atualização e o protocolo mesmo antes da solução", () => {
  for (const dependency of ["Peça", "Fabricante", "Cliente"]) {
    const complaint = {category:"Atraso",report:"Retorno pendente",dependency,manufacturerProtocol:"001-Ab/2",updateDate:"2028-02-29"};
    const result = applyChatCommand(chat, actor, {...command, complaint}, "2026-12-18T04:30:00Z");
    const note = result.chat.messages[0];
    assert.equal(note.direction, "note");
    assert.deepEqual(note.complaint, complaint);
    assert.match(note.text, /001-Ab\/2/);
    assert.match(note.text, /29\/02\/2028/);
    assert.equal(note.complaint.solution, undefined);
  }
});

test("rejeita datas inexistentes, protocolos inválidos e dependências desconhecidas", () => {
  for (const fields of [{updateDate:"2027-02-29"}, {updateDate:"2026-04-31"}, {updateDate:"amanhã"},
    {dependency:"Desconhecido"}, {manufacturerProtocol:123}, {manufacturerProtocol:"x".repeat(81)}]) {
    assert.throws(() => validateComplaintRecord({...command.complaint,...fields}));
  }
});

test("lembrete usa o dia de São Paulo e preserva as demais reclamações", () => {
  const now = Date.parse("2026-12-19T01:30:00Z");
  assert.equal(complaintReminder("2026-12-17", now), "Atualização atrasada");
  assert.equal(complaintReminder("2026-12-18", now), "Atualização prometida para hoje");
  assert.equal(complaintReminder("2026-12-19", now), "Atualização prometida para amanhã");
  assert.equal(complaintReminder("2026-12-20", now), "");
  const first=applyChatCommand(chat,actor,{...command,complaint:{...command.complaint,updateDate:"2026-12-19"}},"2026-12-18T10:00:00Z").chat;
  const second=applyChatCommand(first,actor,{...command,requestId:"00000000-0000-4000-8000-000000000002",complaint:{...command.complaint,updateDate:"2026-12-20"}},"2026-12-18T11:00:00Z").chat;
  assert.equal(chatQueueSummary(second).queueActivity.complaintUpdateDate,"2026-12-19");
  const complete={action:"completeComplaintUpdate",sourceNoteId:command.requestId,requestId:"00000000-0000-4000-8000-000000000003"};
  assert.throws(()=>applyChatCommand(second,{...actor,writeSectors:[]},complete,""),/Acesso negado/);
  const updated=applyChatCommand(second,actor,complete,"2026-12-18T12:00:00Z").chat;
  assert.equal(chatQueueSummary(updated).queueActivity.complaintUpdateDate,"2026-12-20");
  assert.equal(updated.messages.at(-1).direction,"note");
  assert.equal(applyChatCommand(updated,actor,complete,"").replay,true);
  assert.throws(()=>applyChatCommand(updated,actor,{...complete,requestId:"00000000-0000-4000-8000-000000000004"},""),/já foi concluído/);
});

test("encerramento interno vincula causa e custo à reclamação e mede o tempo desde a abertura", () => {
  const start = "2026-12-17T21:30:00Z", end = "2026-12-18T00:45:00Z";
  const opened = applyChatCommand(chat, actor, command, start).chat;
  const close = {action:"closeComplaint", sourceNoteId:command.requestId, requestId:"00000000-0000-4000-8000-000000000003", complaint:{cause:"Falha no dreno",costCents:12550}};
  const closed = applyChatCommand(opened,actor,close,end).chat;
  const last = closed.messages.at(-1);
  assert.equal(last.direction,"note");
  assert.deepEqual(last.complaintClosure,{sourceId:command.requestId,cause:"Falha no dreno",costCents:12550,elapsedMinutes:195});
  assert.equal(applyChatCommand(closed,actor,close,end).replay,true);
  assert.throws(()=>applyChatCommand(closed,actor,{...close,requestId:"00000000-0000-4000-8000-000000000004"},end),/já encerrada/);
  assert.throws(()=>applyChatCommand(opened,{...actor,writeSectors:[]},close,end),/Acesso negado/);
  for (const costCents of [-1,0.5,"100",1000000000]) assert.throws(()=>applyChatCommand(opened,actor,{...close,complaint:{cause:"Teste",costCents}},end),/Custo/);
  const unknown=applyChatCommand(opened,actor,{...close,complaint:{cause:"Teste"}},end).chat.messages.at(-1);
  assert.equal(Object.hasOwn(unknown.complaintClosure,"costCents"),false);
});

test("chegada de peça avisa na fila e a ciência baixa apenas aquela ocorrência", () => {
  const at="2026-12-18T12:00:00Z";
  const apply=(state, action, n, sourceNoteId, actorOverride=actor) => applyChatCommand(state, actorOverride, {
    action, requestId:"00000000-0000-4000-8000-"+String(n).padStart(12,"0"), sourceNoteId,
    complaint:{...command.complaint,dependency:"Peça"}
  }, at);
  const one=apply(chat,"complaint",1).chat;
  const two=apply(one,"complaint",2).chat;
  const [a,b]=two.messages.map(m=>m.id);
  assert.throws(()=>apply(two,"partArrivalSeen",3,a),/situação/);
  assert.throws(()=>apply(two,"partArrived",3,a,{...actor,writeSectors:[]}),/Acesso negado/);
  const arrived=apply(two,"partArrived",3,a).chat;
  assert.equal(apply(arrived,"partArrived",3,a).replay,true);
  assert.throws(()=>apply(arrived,"partArrived",4,a),/situação/);
  const both=apply(arrived,"partArrived",4,b).chat;
  assert.equal(chatQueueSummary(both).queueActivity.arrivedParts,2);
  const seen=apply(both,"partArrivalSeen",5,a).chat;
  assert.equal(chatQueueSummary(seen).queueActivity.arrivedParts,1);
  assert.equal(seen.messages.at(-1).internalReplyTo,a);
  assert.equal(seen.messages.every(m=>m.direction==="note"),true);
  assert.throws(()=>apply(chat,"partArrived",6,b),/situação/);
});

test("apura retornos por promessa no dia local inclusive, mantendo os registros de outras conversas separados", () => {
  const promise = {...command, complaint:{...command.complaint,updateDate:"2026-12-18"}};
  const opened = applyChatCommand(chat, actor, promise, "2026-12-18T10:00:00Z").chat;
  const close = {action:"completeComplaintUpdate",sourceNoteId:command.requestId,requestId:"00000000-0000-4000-8000-000000000002"};
  const counts = state => chatQueueSummary(state).queueActivity.complaintReturns;
  const early = applyChatCommand(opened, actor, close, "2026-12-19T02:59:59Z").chat;
  const late = applyChatCommand(opened, actor, close, "2026-12-19T03:00:00Z").chat;
  assert.deepEqual(counts(early), {onTime:1,late:0,pending:0});
  assert.deepEqual(counts({...early,messages:[...early.messages,early.messages.at(-1)]}), counts(early));
  assert.deepEqual(counts(late), {onTime:0,late:1,pending:0});
  assert.deepEqual(counts(opened), {onTime:0,late:0,pending:1});
  assert.deepEqual(counts(chat), {onTime:0,late:0,pending:0});
});
