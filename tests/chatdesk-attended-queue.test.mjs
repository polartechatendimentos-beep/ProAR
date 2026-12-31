import test from "node:test";
import assert from "node:assert/strict";
import {applyChatCommand,chatQueueSummary,chatQueuePriority,chatUnread} from "../lib/chatdesk-local.ts";
import {isChatAttended,unansweredChats} from "../lib/chatdesk-next-action.ts";
import {matchesWorkFilter} from "../lib/chatdesk-work-filter.ts";
const id="00000000-0000-4000-a000-000000000001",id2="00000000-0000-4000-a000-000000000002", now="2026-12-30T21:00:00Z";
const actor={username:"fixture",displayName:"Operador fictício",role:"Administrador",admin:true,sectors:["Geral"],writeSectors:["Geral"],canWrite:true};
const chat={companyId:"fixture",phone:"5511999990000",name:"Cliente fictício",sector:"Geral",stage:"Orçamento",assignee:"fixture",revision:1,botPaused:false,optOut:false,messages:[{id:"in1",direction:"in",text:"Olá",at:"2026-12-30T20:00:00Z"}],requests:[],updatedAt:"2026-12-30T20:00:00Z"};
test("marca atendido sem enviar, preservar CRM, histórico e filtros",()=>{
 const next=applyChatCommand(chat,actor,{requestId:id,action:"markAttended",inboundId:"in1"},now).chat;
 assert.equal(next.stage,"Orçamento");assert.equal(next.messages[0].text,"Olá");assert.equal(next.messages.at(-1).direction,"event");
 assert.equal(next.messages.filter(m=>m.direction==="out").length,0);
 assert.equal(isChatAttended(next),true);assert.equal(isChatAttended(chatQueueSummary(next)),true);
 assert.equal(chatUnread(next),false);assert.equal(chatQueuePriority(next,Date.parse(now)).waiting,false);
 assert.deepEqual(unansweredChats([next],Date.parse(now)),[]);
 assert.equal(matchesWorkFilter(next,"all",Date.parse(now),false),false);
 assert.equal(matchesWorkFilter(next,"attended",Date.parse(now),false),true);
 assert.equal(applyChatCommand(next,actor,{requestId:id,action:"markAttended",inboundId:"in1"},now).replay,true);
 const reopened=applyChatCommand(next,actor,{requestId:id2,action:"reopenAttended",inboundId:"in1"},now).chat;
 assert.equal(isChatAttended(reopened),false);assert.equal(chatUnread(reopened),true);assert.equal(chatQueuePriority(reopened,Date.parse(now)).waiting,true);
});
test("nova mensagem ou mídia recoloca o cliente na fila sem depender do horário",()=>{
 const next=applyChatCommand(chat,actor,{requestId:id,action:"markAttended",inboundId:"in1"},now).chat;
 next.messages.push({id:"in2",direction:"in",text:"Áudio",mediaKind:"áudio",at:chat.messages[0].at});
 assert.equal(isChatAttended(next),false);assert.equal(isChatAttended(chatQueueSummary(next)),false);assert.equal(chatUnread(next),true);
 assert.equal(matchesWorkFilter(next,"all",Date.parse(now),false),true);
 assert.throws(()=>applyChatCommand(next,actor,{requestId:id2,action:"markAttended",inboundId:"in1"},now),/nova mensagem/);
});
test("somente colaborador responsável com escrita ou administrador conclui",()=>{
 assert.throws(()=>applyChatCommand({...chat,assignee:"outro"},{...actor,admin:false},{requestId:id,action:"markAttended",inboundId:"in1"},now),/outro colaborador/);
 assert.throws(()=>applyChatCommand(chat,{...actor,admin:false,writeSectors:[]},{requestId:id,action:"markAttended",inboundId:"in1"},now),/Acesso negado/);
});
