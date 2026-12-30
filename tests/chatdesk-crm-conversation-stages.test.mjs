import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chatStages,applyChatCommand} from "../lib/chatdesk-local.ts";
const source=await readFile(new URL("../app/atendimento/ChatCrmConversationStages.tsx",import.meta.url),"utf8");
const pipeline=await readFile(new URL("../app/atendimento/ChatCrmPipeline.tsx",import.meta.url),"utf8");
const css=await readFile(new URL("../app/atendimento/ChatCrmConversationStages.module.css",import.meta.url),"utf8");

test("drag and keyboard use the same authorized stage move, no phone or customer data placed in the drag payload",()=>{
 assert.match(source,/canReadChat\(actor,chat\)&&\(actor\.admin\|\|actor\.writeSectors\.includes\(chat\.sector\)\)/);
 assert.match(source,/current\.revision===move\.revision&&current\.stage===move\.stage/);
 assert.match(source,/chatStages\.includes\(to\)&&canMove\(actor,current\)/);
 assert.match(source,/setData\(dragType,"move"\)/);
 assert.match(source,/onDrop=\{[\s\S]*?void submit\(move,stage\)/);
 assert.match(source,/<select aria-label=\{"Mover para/);
 assert.match(source,/void submit\(activeDraft,activeDraft\.to\)/);
 assert.match(source,/await onMove\(move\.phone,to\)/);
 assert.doesNotMatch(source,/fetch\(|dispatchEvolutionJob|setData\("text\/plain"/);
 assert.match(css,/overflow-x:auto/);
 const triage=pipeline.indexOf("{!denied&&children}");
 const indicators=pipeline.indexOf('aria-label={confirmedSummary?"Indicadores filtrados do canal CRM":"Indicadores desta página do funil"}');
 assert.ok(triage>=0&&indicators>triage,"Carteira e triagem continuam antes dos indicadores, inclusive quando a consulta geral falha.");
 assert.match(pipeline,/effectiveSummaryState==="unavailable"\?"Indicadores gerais indisponíveis/);

});

test("channel badge requires a WhatsApp message, not lead origin, notes, or draft",()=>{
 assert.match(source,/queueActivity\?\.incoming\?\.direction==="in"/);
 assert.match(source,/message\.direction==="out"&&message\.providerMessageId/);
 assert.match(source,/"Canal não identificado"/);
 const badge=source.slice(source.indexOf("const whatsapp="),source.indexOf("const priority="));
 assert.doesNotMatch(badge,/item\.source|direction==="note"/);
});

test("stage command retains existing server validation and does not change linked OS or write chat messages",()=>{
 const chat={companyId:"empresa-ficticia",phone:"5500000000001",name:"Teste",assignee:"",sector:"Comercial",stage:chatStages[0],botPaused:true,optOut:false,orderId:"OS-teste",messages:[],requests:[],revision:3};
 const actor={username:"atendente",displayName:"Atendente",role:"Atendente",sectors:["Comercial"],writeSectors:["Comercial"],canWrite:true,admin:false};
 const command={requestId:"c900d382-d35c-459d-baf4-83d1cb1e0aa3",action:"stage",stage:chatStages[2]};
 const at="2026-12-10T12:00:00.000Z";
 assert.throws(()=>applyChatCommand(chat,{...actor,writeSectors:[]},command,at),/Acesso negado/);
 assert.throws(()=>applyChatCommand(chat,actor,{...command,stage:"OS paga"},at),/Etapa inválida/);
 const result=applyChatCommand(chat,actor,command,at).chat;
 assert.equal(result.stage,chatStages[2]);
 assert.equal(result.orderId,chat.orderId);
 assert.deepEqual(result.messages.map(message=>message.direction),["event"]);
});
