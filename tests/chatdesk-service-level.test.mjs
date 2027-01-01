import test from "node:test";
import assert from "node:assert/strict";
import { businessMinutesBetween, chatServiceLevel, planQueueDistribution, serviceLevelLabel, validateServiceLevel, defaultServiceLevel } from "../lib/chatdesk-service-level.ts";
import { applyChatCommand, chatQueueSummary } from "../lib/chatdesk-local.ts";

// Segunda a sexta, 08:00–18:00 (horário de São Paulo).
const hours = [1,2,3,4,5].map(day => ({ day, opens:"08:00", closes:"18:00" }));
const at = iso => Date.parse(iso);
const chat = (extra={}) => ({ companyId:"c", phone:"5517999990000", name:"Cliente", sector:"Geral", stage:"Novo contato", assignee:"", revision:0, botPaused:true, optOut:false, requests:[], updatedAt:"2026-12-14T12:00:00Z",
  messages:[{ id:"m1", direction:"in", text:"Bom dia, preciso de um orçamento", at:"2026-12-14T12:00:00Z" }], ...extra });

test("conta só o horário de atendimento", () => {
  // Sexta 17:30 (20:30Z) até segunda 08:30 (11:30Z): 30 min na sexta + 30 min na segunda.
  assert.equal(businessMinutesBetween(at("2026-12-11T20:30:00Z"), at("2026-12-14T11:30:00Z"), hours), 60);
  assert.equal(businessMinutesBetween(at("2026-12-14T12:00:00Z"), at("2026-12-14T12:45:00Z"), []), null);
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

test("SLA não inventa expediente e mantém urgência e espera corrida",()=>{
 const level=chatServiceLevel(chat({intake:{urgent:true}}),at("2026-12-14T13:00:00Z"),defaultServiceLevel,[]);
 assert.equal(level.state,"não calculado"); assert.equal(level.elapsedMinutes,null); assert.equal(level.remainingMinutes,null); assert.equal(level.elapsedWallMinutes,60); assert.equal(level.urgent,true);
 assert.equal(serviceLevelLabel(level),"SLA não calculado");
});
test("SLA desconta feriado cadastrado, fim de semana e pausa",()=>{
 const calendar=validateServiceLevel({calendar:{closedDates:["2026-12-14"],breaks:[{day:2,opens:"12:00",closes:"13:00"}]}}).calendar;
 assert.equal(businessMinutesBetween(at("2026-12-11T20:55:00Z"),at("2026-12-15T11:10:00Z"),hours,calendar),15);
 assert.equal(businessMinutesBetween(at("2026-12-15T14:50:00Z"),at("2026-12-15T16:10:00Z"),hours,calendar),20);
 assert.throws(()=>validateServiceLevel({calendar:{closedDates:["2026-02-30"]}}),/datas válidas/);
 assert.throws(()=>validateServiceLevel({calendar:{breaks:[{day:2,opens:"13:00",closes:"12:00"}]}}),/Horário inválido/);
});
test("novas mensagens e resposta automática não reiniciam primeira espera humana",()=>{
 const initial=chat();
 const messages=[...initial.messages,{id:"m2",direction:"out",actor:"local-assistant",assistantReplyKey:"m1",text:"Olá",status:"accepted",at:"2026-12-14T12:05:00Z"},{id:"m3",direction:"in",text:"Também preciso de instalação",at:"2026-12-14T12:29:00Z"}];
 const pending=chat({messages});
 assert.equal(chatServiceLevel(pending,at("2026-12-14T12:31:00Z"),defaultServiceLevel,hours).elapsedMinutes,31);
 assert.equal(chatServiceLevel(chatQueueSummary(pending),at("2026-12-14T12:31:00Z"),defaultServiceLevel,hours).elapsedMinutes,31);
 const answered=chat({messages:[...messages,{id:"m4",direction:"out",actor:"ana",text:"Vamos verificar",status:"delivered",at:"2026-12-14T12:32:00Z"}]});
 assert.equal(chatServiceLevel(answered,at("2026-12-14T12:40:00Z"),defaultServiceLevel,hours).state,"sem pendência");
 assert.equal(chatServiceLevel({...pending,optOut:true},at("2026-12-14T12:31:00Z"),defaultServiceLevel,hours).state,"sem pendência");
});

import {businessHoursNotice} from "../lib/chatdesk-local.ts";
test("aviso respeita feriado e intervalo; callback continua aguardando resposta humana no canal principal e adicional",()=>{
 const day="2027-01-01",start=day+"T12:00:00Z",end=day+"T16:00:00Z";
 const settings=validateServiceLevel({calendar:{closedDates:[day],breaks:[{day:1,opens:"12:00",closes:"13:00"}]}});
 const notice=businessHoursNotice(hours,new Date(start),settings.calendar);
 assert.match(notice.text,/segunda-feira às 08:00/);assert.equal(notice.key,"2027-01-04T08:00");
 assert.match(businessHoursNotice(hours,new Date("2027-01-04T15:30:00Z"),settings.calendar).text,/hoje às 13:00/);
 for(const origin of [{channel:"principal",instance:"f1",accountNumber:"5511999999901"},{channel:"2",instance:"f2",accountNumber:"5511999999902"}]){
  const c=chat({channelId:origin.channel,assistantHandoffAt:start,messages:[{id:"callback",origin,direction:"in",at:start,text:"Pode me ligar?"},{id:"notice",origin,direction:"out",actor:"local-assistant",assistantDisposition:"handoff",assistantReplyKey:"handoff",hoursNoticeFor:notice.key,text:notice.text,status:"accepted",at:day+"T12:01:00Z"}]});
  assert.equal(chatServiceLevel(c,at(end),settings,hours).elapsedMinutes,0);assert.equal(chatQueueSummary(c).queueActivity.humanUnansweredSince,start);
  assert.equal(chatServiceLevel(c,at("2027-01-04T11:10:00Z"),settings,hours).elapsedMinutes,10);
 }
});
