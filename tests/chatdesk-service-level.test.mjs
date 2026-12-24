import test from "node:test";
import assert from "node:assert/strict";
import { businessMinutesBetween, chatServiceLevel, planQueueDistribution, serviceLevelLabel, validateServiceLevel, defaultServiceLevel } from "../lib/chatdesk-service-level.ts";
import { applyChatCommand } from "../lib/chatdesk-local.ts";

// Segunda a sexta, 08:00–18:00 (horário de São Paulo).
const hours = [1,2,3,4,5].map(day => ({ day, opens:"08:00", closes:"18:00" }));
const at = iso => Date.parse(iso);
const chat = (extra={}) => ({ companyId:"c", phone:"5517999990000", name:"Cliente", sector:"Geral", stage:"Novo contato", assignee:"", revision:0, botPaused:true, optOut:false, requests:[], updatedAt:"2026-12-14T12:00:00Z",
  messages:[{ id:"m1", direction:"in", text:"Bom dia, preciso de um orçamento", at:"2026-12-14T12:00:00Z" }], ...extra });

test("conta só o horário de atendimento", () => {
  // Sexta 17:30 (20:30Z) até segunda 08:30 (11:30Z): 30 min na sexta + 30 min na segunda.
  assert.equal(businessMinutesBetween(at("2026-12-11T20:30:00Z"), at("2026-12-14T11:30:00Z"), hours), 60);
  assert.equal(businessMinutesBetween(at("2026-12-14T12:00:00Z"), at("2026-12-14T12:45:00Z"), []), 45);
});

test("SLA fica no prazo, em risco e estourado conforme a meta do setor", () => {
  const settings = validateServiceLevel({ targets:{ Geral:40 } });
  assert.equal(chatServiceLevel(chat(), at("2026-12-14T12:10:00Z"), settings, hours).state, "no prazo");
  assert.equal(chatServiceLevel(chat(), at("2026-12-14T12:31:00Z"), settings, hours).state, "em risco");
  const late = chatServiceLevel(chat(), at("2026-12-14T13:05:00Z"), settings, hours);
  assert.equal(late.state, "estourado");
  assert.equal(serviceLevelLabel(late), "SLA estourado há 25 min");
});

test("conversa respondida não conta SLA", () => {
  const answered = chat({ messages:[...chat().messages, { id:"m2", direction:"out", text:"Olá!", at:"2026-12-14T12:05:00Z", actor:"ana" }] });
  assert.equal(chatServiceLevel(answered, at("2026-12-14T15:00:00Z"), defaultServiceLevel, hours).state, "sem pendência");
});

test("distribui para o atendente do setor com menor fila, começando pela mais atrasada", () => {
  const settings = validateServiceLevel({ agents:[ { username:"Ana", displayName:"Ana", sectors:["Geral","Comercial"] }, { username:"bruno", displayName:"Bruno", sectors:["Geral"] }, { username:"carla", displayName:"Carla", sectors:["Financeiro"] } ] });
  const chats = [
    chat({ phone:"1", messages:[{ id:"a", direction:"in", text:"oi", at:"2026-12-14T12:00:00Z" }] }),
    chat({ phone:"2", messages:[{ id:"b", direction:"in", text:"oi", at:"2026-12-14T11:00:00Z" }] }),
    chat({ phone:"3", sector:"Financeiro" }),
    chat({ phone:"4", assignee:"ana", stage:"Em atendimento" }),
    chat({ phone:"5", sector:"PMOC" }),
  ];
  const plan = planQueueDistribution(chats, at("2026-12-14T13:00:00Z"), settings, hours);
  assert.deepEqual(plan.map(row => [row.phone, row.username]), [["2","bruno"],["1","ana"],["3","carla"]]);
});

test("valida metas e atendentes", () => {
  assert.throws(() => validateServiceLevel({ targets:{ Geral:1 } }), /5 a 2880/);
  assert.throws(() => validateServiceLevel({ agents:[{ username:"a b", sectors:["Geral"] }] }), /usuário de login/);
  assert.throws(() => validateServiceLevel({ agents:[{ username:"ana", sectors:["Vendas"] }] }), /setor válido/);
  assert.equal(validateServiceLevel(undefined).targets.Técnico, 15);
});

test("somente a supervisão distribui e não toma conversa de outro atendente", () => {
  const admin = { username:"sup", displayName:"Supervisão", role:"Administrador", sectors:["Geral"], writeSectors:["Geral"], canWrite:true, admin:true };
  const agent = { ...admin, username:"ana", admin:false };
  const cmd = text => ({ requestId:crypto.randomUUID(), action:"assign", text });
  const result = applyChatCommand(chat(), admin, cmd("Bruno"), "2026-12-14T13:00:00Z");
  assert.equal(result.chat.assignee, "bruno");
  assert.equal(result.chat.stage, "Em atendimento");
  assert.throws(() => applyChatCommand(chat(), agent, cmd("bruno"), "2026-12-14T13:00:00Z"), /supervisão/);
  assert.throws(() => applyChatCommand(chat({ assignee:"carla" }), admin, cmd("bruno"), "2026-12-14T13:00:00Z"), /já foi assumido/);
});

test("long SLA values fit the badge without treating 24 useful hours as one working day",()=>{
 assert.equal(serviceLevelLabel({state:"estourado",remainingMinutes:-(348*60+57)}),"SLA estourado há 348h57");
});
