import assert from "node:assert/strict";
import test from "node:test";
import { applyChatCommand, complaintCategories, validateComplaintRecord } from "../lib/chatdesk-local.ts";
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
