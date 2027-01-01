import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {applyChatCommand,chatQueueSummary} from "../lib/chatdesk-local.ts";
import {followUpDueAt,followUpStatus,followUpOverview,canFinishFollowUp,mayCreateFollowUp} from "../lib/chatdesk-followup-operational.ts";
const now="2027-01-01T01:00:00Z",at=Date.parse(now),id="00000000-0000-4000-a000-000000000001",nextId="00000000-0000-4000-a000-000000000002";
const actor={username:"fixture",displayName:"Operador fictício",role:"Administrador",admin:true,sectors:["Geral"],writeSectors:["Geral"],canWrite:true};
const chat={companyId:"fixture",channelId:"2",phone:"5517999990000",name:"Cliente fictício",sector:"Geral",stage:"Em atendimento",assignee:"fixture",revision:1,botPaused:true,optOut:false,messages:[{id:"in1",direction:"in",text:"Olá",at:now}],requests:[],updatedAt:now};
test("data de retorno sempre em Brasília, sem normalizar datas impossíveis",()=>{
 assert.equal(followUpDueAt("2027-01-05","09:00"),"2027-01-05T12:00:00.000Z");
 for(const [date,time] of [["2027-02-30","09:00"],["2027-01-05","24:00"],["","09:00"],["2027-01-05",""]])assert.equal(followUpDueAt(date,time),null);
});
test("retorno no número extra cria somente evento interno e mantém a conta",()=>{
 const dueAt=followUpDueAt("2027-01-05","09:00");
 const saved=applyChatCommand(chat,actor,{requestId:id,action:"followUp",text:"Conferir retorno do técnico",dueAt},now).chat;
 assert.equal(saved.channelId,"2");assert.equal(saved.followUpTask.id,id);assert.equal(saved.followUpTask.ownerUsername,"fixture");
 assert.equal(saved.messages.at(-1).direction,"event");assert.equal(saved.messages.filter(m=>m.direction==="out").length,0);
 assert.equal(applyChatCommand(saved,actor,{requestId:id,action:"followUp",text:"Conferir retorno do técnico",dueAt},now).replay,true);
 assert.throws(()=>applyChatCommand(saved,actor,{requestId:nextId,action:"completeFollowUp",taskId:nextId},now),/tarefa de retorno mudou/);
 const finished=applyChatCommand(saved,actor,{requestId:nextId,action:"completeFollowUp",taskId:id},now).chat;
 assert.equal(finished.followUpTask.status,"Concluída");assert.equal(finished.messages.filter(m=>m.direction==="out").length,0);
});
test("criação bloqueia opt-out e conclusão exige responsável, gestão ou equipe",()=>{
 assert.equal(mayCreateFollowUp({...chat,optOut:true}),false);
 assert.throws(()=>applyChatCommand({...chat,optOut:true},actor,{requestId:id,action:"followUp",text:"Conferir",dueAt:"2027-01-05T12:00:00Z"},now),/bloqueado/);
 assert.throws(()=>applyChatCommand({...chat,stage:"Concluído"},actor,{requestId:id,action:"followUp",text:"Conferir",dueAt:"2027-01-05T12:00:00Z"},now),/concluído/);
 const saved=applyChatCommand(chat,actor,{requestId:id,action:"followUp",text:"Conferir",dueAt:"2027-01-05T12:00:00Z"},now).chat;
 const other={...actor,username:"outro",admin:false};assert.equal(canFinishFollowUp(saved,other),false);
 assert.throws(()=>applyChatCommand(saved,other,{requestId:nextId,action:"completeFollowUp",taskId:id},now),/Somente o responsável/);
 assert.equal(canFinishFollowUp({...saved,followUpTask:{...saved.followUpTask,ownerUsername:"team:Geral"}},other),true);
});
test("painel mantém retornos vencidos e pendentes inclusive de conversas já atendidas",()=>{
 const saved=applyChatCommand(chat,actor,{requestId:id,action:"followUp",text:"Conferir",dueAt:"2027-01-05T12:00:00Z"},now).chat;
 const due={...chat,queueAttended:{inboundId:"in1",at:now,by:"fixture"},followUpTask:{...saved.followUpTask,dueAt:now}};
 assert.equal(followUpStatus(due,at),"overdue");assert.equal(followUpStatus(chatQueueSummary(saved),at),"pending");
 assert.deepEqual(followUpOverview([saved,due,{...chat,assistantHandoffAt:"2026-12-31T23:00:00Z"}],at),{pending:2,overdue:1,technicalPending:1,technicalClaimed:0});
});
test("rotas internas encaminham ID da tarefa e dados ao mesmo número e empresa",()=>{
 const route=readFileSync(new URL("../app/api/whatsapp/channels/[channel]/route.ts",import.meta.url),"utf8");
 assert.match(route,/"followUp","completeFollowUp"\]\.includes\(body.action\)/);
 assert.match(route,/taskId:typeof body.taskId==="string"/);
 assert.match(route,/changeChat\(access.companyId,body.phone/);assert.match(route,/\},channel\);/);
 const extra=readFileSync(new URL("../app/atendimento/AdditionalWhatsAppInbox.tsx",import.meta.url),"utf8");
 assert.match(extra,/task.id!==requestId/);assert.match(extra,/task.id!==extra.taskId/);assert.match(extra,/Nenhuma mensagem enviada/);
 const queue=readFileSync(new URL("../app/atendimento/UnifiedWhatsAppQueue.tsx",import.meta.url),"utf8");
 assert.match(queue,/returnView==="overdue"\?overdue:returnView==="pending"\?returns/);
});
