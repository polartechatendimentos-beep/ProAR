import test from "node:test";
import assert from "node:assert/strict";
import { applyChatCommand, canMarkChatAnswered, chatQueuePriority, chatQueueSummary } from "../lib/chatdesk-local.ts";
import { isClosingThanks, nextUnansweredChat } from "../lib/chatdesk-next-action.ts";
import { dailyActionableDigest } from "../lib/daily-actionable-digest.ts";
const before = "2026-12-01T12:00:00.000Z", now = "2026-12-01T13:00:00.000Z", clock = Date.parse(now);
const actor = { username:"operator", displayName:"Operador", role:"Atendimento", sectors:["Geral"], writeSectors:["Geral"], canWrite:true, admin:false };
const inbound = (id, text="Preciso de visita técnica", at=before) => ({direction:"in",id,text,at});
const chat = { companyId:"company-fixture", phone:"5517999990001", name:"Cliente fictício", stage:"Em atendimento",
  sector:"Geral", assignee:"operator", botPaused:true, optOut:false, messages:[inbound("old"),inbound("selected")], requests:[], updatedAt:before, revision:1 };
const mark = {requestId:"99191263-baf2-4cc9-93ba-4858d9e9b21d",action:"markAnswered",inboundId:"selected"};
test("baixa interna altera somente pendência, não envia, preserva estado e é idempotente",()=>{
  assert.equal(canMarkChatAnswered(actor,chat,clock),true);
  const answered=applyChatCommand(chat,actor,mark,now).chat;
  assert.deepEqual(answered.markedAsAnswered,{at:now,inboundId:"selected"});
  assert.equal(answered.messages.at(-1).direction,"event");
  assert.equal(answered.messages.at(-1).actor,"operator");
  assert.equal(answered.messages.some(m=>m.direction==="out"),false);
  for(const key of ["stage","assignee","botPaused","optOut"])assert.equal(answered[key],chat[key]);
  assert.equal(chat.markedAsAnswered,undefined);
  assert.equal(applyChatCommand(answered,actor,mark,now).replay,true);
  assert.equal(chatQueuePriority(chatQueueSummary(answered),clock).waiting,false);
  const next={...chat, phone:"5517999990002"};
  assert.equal(nextUnansweredChat([chatQueueSummary(answered),chatQueueSummary(next)],clock).chat.phone,next.phone);
  assert.equal(dailyActionableDigest({chats:[answered],quotes:[],orders:[],complete:true},new Date(now)).bottlenecks.customers.unanswered,0);
});
test("nova mensagem reabre a pendência e baixa concorrente não silencia mensagem nova",()=>{
  assert.throws(()=>applyChatCommand({...chat,messages:[...chat.messages,inbound("new")]},actor,mark,now),/pendência mudou/);
  const answered=applyChatCommand(chat,actor,mark,now).chat;
  for(const at of [before,"2026-12-01T11:59:00.000Z",now]){
    const reopened={...answered,messages:[...answered.messages,inbound("new","Ainda preciso de ajuda",at)]};
    const summary=chatQueueSummary(reopened);
    assert.equal(chatQueuePriority(summary,clock).waiting,true);
    assert.equal(nextUnansweredChat([summary],clock).since,at);
    assert.equal(dailyActionableDigest({chats:[reopened],quotes:[],orders:[],complete:true},new Date(now)).bottlenecks.customers.unanswered,1);
  }
});
test("protege setores, responsáveis, opt-out e conversas já atendidas",()=>{
  assert.throws(()=>applyChatCommand(chat,{...actor,writeSectors:[]},mark,now),/Acesso negado/);
  assert.throws(()=>applyChatCommand({...chat,assignee:"other"},actor,mark,now),/outro atendente/);
  assert.throws(()=>applyChatCommand({...chat,optOut:true},actor,mark,now),/pendência mudou/);
  assert.throws(()=>applyChatCommand({...chat,messages:[...chat.messages,{id:"out",direction:"out",text:"Atendido",at:now,status:"accepted"}]},actor,mark,now),/pendência mudou/);
});
test("agradecimentos têm atalho manual; confirmações e pedidos curtos não são ocultados",()=>{
  for(const value of ["Eu que agradeço 😊","Obrigada!","Valeu mesmo 🙏"])assert.equal(isClosingThanks(inbound("msg",value)),true,value);
  for(const value of ["ok","sim","👍","Obrigado, pode vir?","Valeu, e o orçamento?"])assert.equal(isClosingThanks(inbound("msg",value)),false,value);
  assert.equal(isClosingThanks({...inbound("media","Obrigado"),mediaKind:"foto"}),false);
  const thanks={...chat,messages:[inbound("thanks","Eu que agradeço 😊")]};
  assert.equal(chatQueuePriority(thanks,clock).waiting,true);
});
