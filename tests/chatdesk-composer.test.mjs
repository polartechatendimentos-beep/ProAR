import assert from "node:assert/strict";
import { test } from "node:test";
import { latestTeamReplyDuringDraft, mentionsMissingAttachment } from "../lib/chatdesk-composer.ts";
import { chatCustomerContext, confirmedVisitMessage } from "../lib/chatdesk-actions.ts";

test("the draft warning uses an evidenced reply from another sender since writing began", () => {
  const at = "2026-12-07T14:00:00Z", start = Date.parse(at);
  const reply = { id: "reply", direction: "out", actor: "outra-pessoa", status: "accepted", at };
  const messages = [
    reply, { ...reply, id: "own", actor: "eu" }, { ...reply, id: "assistant", actor: "local-assistant" },
    { ...reply, id: "failed", deliveryStatus: "failed" }, { ...reply, id: "processing", status: "processing" },
    { ...reply, id: "note", direction: "note" },
  ];
  assert.equal(latestTeamReplyDuringDraft(messages, "eu", start)?.id, "reply");
  assert.equal(latestTeamReplyDuringDraft(messages, "eu", start + 1), undefined);
  assert.equal(latestTeamReplyDuringDraft([{ ...reply, actor: "WhatsApp Web", status: "observed" }], "eu", start)?.id, "reply");
});

test("attachment notice recognises claims that files were included and skips requests", () => {
  for (const text of ["Segue o PDF", "Seguem as fotos", "Veja em anéxo", "Já anexei o laudo"]) assert.equal(mentionsMissingAttachment(text), true, text);
  for (const text of ["Pode enviar a foto?", "Assim que emitirmos, enviaremos o PDF", "Segue o orçamento por escrito"]) assert.equal(mentionsMissingAttachment(text), false, text);
});

test("visit draft comes from the selected customer's future confirmed appointment", () => {
  const now = new Date("2026-12-07T13:00:00Z");
  const appointment = { id: "OS-1", customerId: "CLI-1", date: "2026-12-07", time: "11:00", status: "Agendada", appointmentConfirmation: "Confirmado", unit: "Centro" };
  assert.equal(confirmedVisitMessage(appointment, now), "Sua visita está confirmada para 07/12/2026 às 11:00 (horário de Brasília).");
  for (const patch of [{ status: "Cancelada" }, { appointmentConfirmation: "Pendente" }, { checkInAt: "checked" }, { time: "08:00" }]) {
    assert.equal(confirmedVisitMessage({ ...appointment, ...patch }, now), undefined);
  }
  const state = { customers: [{ id: "CLI-1", phone: "17999990000" }], moduleRecords: {}, serviceOrders: [appointment, { ...appointment, id: "OS-2", customerId: "CLI-2" }] };
  assert.deepEqual(chatCustomerContext(state,"5517999990000",{unit:"Centro"},now).upcoming.map(item => item.id),["OS-1"]);
  assert.equal(chatCustomerContext(state,"5517999990000",{unit:"Outra"},now).upcoming.length,0);
});

test("visita de amanhã usa a data de Brasília e distingue resposta do WhatsApp de alteração manual", () => {
  const now = new Date("2027-01-01T01:30:00Z"); // 31/12 às 22h30 em Brasília
  const order = {id:"OS-1", customerId:"C1", date:"2027-01-01", time:"09:00", status:"Agendada"};
  const state = {customers:[{id:"C1",phone:"17999990000"}],moduleRecords:{}};
  const view = patch => chatCustomerContext({...state,serviceOrders:[{...order,...patch}]},
    "5517999990000",{},now).upcoming[0];
  assert.equal(view({}).needsConfirmationTomorrow,true);
  for (const patch of [{date:"2027-01-02"},{status:"Cliente confirmado"},{appointmentConfirmation:"Reagendamento solicitado"}])
    assert.equal(view(patch).needsConfirmationTomorrow,false);
  const confirmation = {appointmentConfirmation:"Confirmado",appointmentConfirmedAt:now.toISOString()};
  assert.equal(view(confirmation).whatsappConfirmedAt,undefined);
  assert.equal(view({...confirmation,appointmentReplyMessageId:"fixture-in"}).whatsappConfirmedAt,now.toISOString());
  assert.equal(view({...confirmation,appointmentReplyMessageId:"fixture-in",appointmentConfirmedAt:"inválido"}).whatsappConfirmedAt,undefined);
});

test("rascunho de acesso usa endereço da OS selecionada ou solicita o endereço da visita",()=>{
 const now=new Date("2026-12-07T12:00Z");
 const customer={id:"C",phone:"17999990000",address:"Endereço de cobrança"};
 const order={id:"OS",customerId:"C",date:"2026-12-08",time:"12:00",status:"Agendada"};
 const get=patch=>chatCustomerContext({customers:[customer],serviceOrders:[{...order,...patch}],moduleRecords:{}},customer.phone,{},now).upcoming[0]?.accessRequest;
 assert.match(get({address:"Unidade fictícia"}),/08\/12\/2026 às 12:00.*Unidade fictícia/);
 assert.match(get({}),/endereço completo/);
 assert.doesNotMatch(get({}),/cobrança/);
 assert.equal(get({status:"Concluída"}),undefined);
 assert.equal(get({checkInAt:"2026-12-07T12:00Z"}),undefined);
});

test("deslocamento exige status da OS e horário vencido exige conferência humana",()=>{
 const now=new Date("2026-12-08T02:30:00Z");
 const order={date:"2026-12-07",time:"23:00",customerId:"C",status:"Agendada"};
 const rows=[{id:"previsto"},{id:"rota",status:"Técnico a caminho",time:"23:45"},
  {id:"amanha",date:"2026-12-08"},{id:"outro",customerId:"B"},
  {id:"iniciada",checkInAt:"sim"},{id:"cancelada",status:"Cancelada"},{id:"sem-hora",time:""}];
 const state={customers:[{id:"C",phone:"17999990000"}],moduleRecords:{},serviceOrders:rows.map(row=>({...order,...row}))};
 assert.deepEqual(chatCustomerContext(state,"17999990000",{},now).visitUpdates.map(row=>[row.id,row.onWay]),[["previsto",false],["rota",true]]);
 assert.deepEqual(chatCustomerContext(state,"17999990000",{unit:"Outra"},now).visitUpdates,[]);
});

test("triagem agrupa visitas futuras só no endereço e unidade selecionados e mostra as OS aguardando material",()=>{
 const now=new Date("2026-12-11T12:00:00Z");
 const customer={id:"C",name:"Clínica fictícia",phone:"17999990000"};
 const base={customerId:"C",date:"2026-12-12",time:"09:00",status:"Agendada",address:"Rua A, 20",unit:"UBS"};
 const rows=[{id:"A"},{id:"B",time:"10:00",address:" rua A,   20 "},{id:"C",address:"Rua A, 20-B"},
  {id:"D",unit:"Anexo"},{id:"E",date:"2026-12-10"},{id:"F",customerId:"Outro"},
  {id:"G",status:"Aguardando peça"},{id:"H",status:"Concluída"},{id:"I",address:""},
  {id:"J",status:"Aguardando material",unit:"Escola"}];
 const state={customers:[customer],moduleRecords:{},serviceOrders:rows.map(row=>({...base,...row}))};
 const context=chatCustomerContext(state,customer.phone,{unit:"UBS"},now);
 assert.deepEqual(context.sharedAddresses.map(g=>g.visits.map(v=>v.id)),[["A","B"]]);
 assert.deepEqual(context.materialPending.map(v=>v.id),["G"]);
 assert.equal(chatCustomerContext(state,customer.phone,{unit:"Escola"},now).materialPending[0].id,"J");
 state.customers.push({...customer,id:"outro"});
 assert.deepEqual(chatCustomerContext(state,customer.phone,{},now).sharedAddresses,[]);
});
