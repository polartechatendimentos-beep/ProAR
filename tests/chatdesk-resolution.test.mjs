import test from "node:test";
import assert from "node:assert/strict";
import {applyChatCommand,chatQueueSummary} from "../lib/chatdesk-local.ts";
import {reopenChatForInbound} from "../lib/chatdesk-reopen.ts";
import {summarizeChatResolution} from "../lib/chatdesk-resolution.ts";

const at="2026-12-18T12:00:00Z";
const now="2026-12-19T00:00:00Z";
const actor={username:"ana",displayName:"Ana",role:"Atendente",sectors:["Geral"],writeSectors:["Geral"],canWrite:true,admin:false};
const chat=(extra={})=>({companyId:"empresa",phone:"5517999999999",name:"Cliente fictício",sector:"Geral",stage:"Em atendimento",assignee:"ana",revision:7,botPaused:true,optOut:false,messages:[],requests:[],updatedAt:at,...extra});
const command=(extra={})=>({requestId:crypto.randomUUID(),action:"stage",stage:"Concluído",resolutionOutcome:"resolved",expectedRevision:7,...extra});

test("encerramento com resultado registra autor e evidência interna sem enviar mensagem",()=>{
 const closure=command(),saved=applyChatCommand(chat(),actor,closure,at).chat;
 assert.equal(saved.stage,"Concluído");
 assert.deepEqual(saved.lastResolution,{by:"ana",at,outcome:"resolved"});
 assert.equal(saved.messages.length,1);
 assert.equal(saved.messages[0].direction,"event");
 assert.match(saved.messages[0].text,/Resolvido pela equipe/);
 assert.equal(applyChatCommand(saved,actor,closure,now).replay,true);
 assert.throws(()=>applyChatCommand(saved,actor,command(),now),/mudou/);
 const generic=applyChatCommand(saved,actor,command({resolutionOutcome:undefined}),now).chat;
 assert.equal(generic.lastClosedAt,at);assert.equal(generic.lastResolution.outcome,"resolved");
});

test("permissão, responsável e revisão atual são exigidos",()=>{
 assert.throws(()=>applyChatCommand(chat(),{...actor,writeSectors:[]},command(),at),/Acesso negado/);
 assert.throws(()=>applyChatCommand(chat({assignee:"bruna"}),actor,command(),at),/responsável/);
 assert.throws(()=>applyChatCommand(chat({revision:8}),actor,command(),at),/mudou/);
 assert.throws(()=>applyChatCommand(chat(),actor,command({resolutionOutcome:"sim"}),at),/inválido/);
 assert.throws(()=>applyChatCommand(chat(),actor,command({stage:"Em atendimento"}),at),/inválido/);
});

test("o resultado anterior não conta durante reabertura ou depois de novo encerramento sem resultado",()=>{
 const closed=applyChatCommand(chat(),actor,command(),at).chat;
 reopenChatForInbound(closed);
 assert.equal(summarizeChatResolution([closed],"empresa",Date.parse(now),false).closed,0);
 const reopenedThenClosed=applyChatCommand(closed,actor,command({resolutionOutcome:undefined}),now).chat;
 const result=summarizeChatResolution([chatQueueSummary(reopenedThenClosed)],"empresa",Date.parse(now),false);
 assert.equal(result.closed,1);assert.equal(result.resolved,0);assert.equal(result.unclassified,1);
});

test("amostra distingue ausências, ignora outras empresas/canais e não duplica registros",()=>{
 const end=(n,extra={})=>chat({phone:String(n),stage:"Concluído",lastClosedAt:at,...extra});
 const resolved=end(1,{lastResolution:{outcome:"resolved",at,by:"ana"}});
 const rows=[resolved,resolved,end(2,{lastResolution:{outcome:"unresolved",at,by:"ana"}}),end(3),
  end(4,{lastClosedAt:undefined}),end(5,{companyId:"outra"}),end(6,{channelId:"extra"}),
  end(7,{lastClosedAt:"2026-12-01T12:00:00Z"}),end(8,{lastResolution:{outcome:"resolved",at:"2026-12-17T12:00:00Z",by:"ana"}})];
 assert.deepEqual(summarizeChatResolution(rows,"empresa",Date.parse(now),true),{sampleSize:6,closed:4,resolved:1,unresolved:1,unclassified:2,withoutDate:1,partial:true});
});
