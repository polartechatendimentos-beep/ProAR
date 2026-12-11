import test from "node:test";
import assert from "node:assert/strict";
import {assistantPolicy,canQuickReleaseAssistant,latestMessageOutcome} from "../lib/chatdesk-assistant-status.ts";
import {applyChatCommand} from "../lib/chatdesk-local.ts";
import {welcomeMenuReply} from "../lib/chatdesk-company-profile.ts";

const day="2026-12-09T01:40:";
const inbound={id:"first",direction:"in",at:day+"00Z",text:"Oi"};
const prior={id:"prior",direction:"out",at:"2026-12-09T01:39:00Z",status:"accepted"};
const chat={id:"x",companyId:"fixture",phone:"5517999990000",name:"Contato",stage:"Novo contato",sector:"Geral",revision:1,
 assignee:"",optOut:false,botPaused:true,messages:[prior,inbound],requests:[],updatedAt:inbound.at};
const actor={username:"operador",displayName:"Teste",role:"Atendente",sectors:["Geral"],writeSectors:["Geral"],canWrite:true,admin:false};
const command={action:"releaseAssistant",expectedRevision:chat.revision,requestId:"11111111-1111-4111-8111-111111111111"};

test("quick release checks authority and protects an intervening human claim or handoff",()=>{
 assert.equal(canQuickReleaseAssistant(chat,actor),true);
 assert.equal(canQuickReleaseAssistant(chat,{...actor,writeSectors:[]}),false);
 assert.throws(()=>applyChatCommand(chat,actor,{...command,expectedRevision:undefined},day+"02Z"),/conversa mudou/);
 const result=applyChatCommand(chat,actor,command,day+"02Z").chat;
 assert.equal(result.botPaused,false);
 assert.equal(result.messages.filter(row=>row.direction==="out").length,1);
 assert.equal(applyChatCommand(result,actor,command,day+"03Z").replay,true);
 assert.throws(()=>applyChatCommand({...chat,revision:2},actor,command,day+"02Z"),/conversa mudou/);
 for(const change of [{assignee:"operador"},{optOut:true},{assistantHandoffAt:inbound.at},{stage:"Concluído"}]){
   assert.equal(canQuickReleaseAssistant({...chat,...change},{...actor,admin:true}),false);
   assert.throws(()=>applyChatCommand({...chat,...change},{...actor,admin:true},command,day+"03Z"),/conversa mudou/);
 }
});

test("current automation policy and actual delivery outcome are not conflated",()=>{
 assert.match(assistantPolicy({...chat,assignee:"alguém"},{botEnabled:true}).label,/Com a equipe/);
 assert.equal(assistantPolicy({...chat,botPaused:false},{botEnabled:true,botTestPhone:"5517888880000"}).label,"Fora do número de teste");
 assert.equal(latestMessageOutcome(chat),"Última mensagem recebida · sem resposta posterior registrada");
 const out={...prior,at:day+"02Z"};
 for(const [change,expected] of [[{},"Envio aceito · entrega não confirmada"],[{deliveryStatus:"failed"},"Falha de entrega informada pelo WhatsApp"],[{deliveryStatus:"delivered"},"Resposta entregue no WhatsApp"],[{status:"unknown"},"Envio sem confirmação"]]){
  assert.equal(latestMessageOutcome({...chat,messages:[inbound,out],queueActivity:{incoming:inbound,lastOutbound:{...out,...change}}}),expected);
 }
});

test("existing conversations can explicitly ask for the menu without interrupting free text",()=>{
 const event={id:"next",direction:"in",at:day+"03Z"};
 const messages=[prior,inbound,event];
 assert.match(welcomeMenuReply("PolarTech",messages,{id:event.id,text:"Menu!"}).reply,/5️⃣ Outros assuntos/);
 assert.equal(welcomeMenuReply("PolarTech",messages,{id:event.id,text:"Oi, meu ar está pingando"}),null);
});
