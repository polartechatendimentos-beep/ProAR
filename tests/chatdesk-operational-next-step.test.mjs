import test from "node:test";
import assert from "node:assert/strict";
import {chatOperationalStep,operationalStepCounts,suggestsCustomerResolved,technicalHandoffReview} from "../lib/chatdesk-operational-next-step.ts";
import {chatUnread,chatQueueSummary,readByHumanReplyInboundId} from "../lib/chatdesk-local.ts";
import {exactContextCustomer} from "../lib/chatdesk-schedule-context.ts";
import {readFileSync} from "node:fs";
const now=Date.parse("2026-12-31T23:00:00Z"),at="2026-12-31T20:00:00Z",after="2026-12-31T21:00:00Z";
const base={companyId:"fixture",phone:"5517999990000",name:"Cliente fictício",sector:"Geral",stage:"Novo contato",assignee:"",revision:1,botPaused:true,optOut:false,messages:[],requests:[],updatedAt:at};
const incoming=(text,id="in1",extra={})=>({id,direction:"in",text,at,...extra});
const outgoing=(extra={})=>({id:"out1",direction:"out",text:"Entendido",actor:"fixture",status:"accepted",at:after,...extra});
const withText=text=>({...base,messages:[incoming(text)]});
test("sugere revisão apenas para resolução explícita, sem encerrar nem alterar a conversa",()=>{
 for(const text of ["Não preciso mais do serviço. Obrigada","Boa tarde\nJá consegui resolver\nObrigada 🙏🏻","Já resolvi o problema."]){
  const chat=withText(text),before=JSON.stringify(chat);
  assert.equal(suggestsCustomerResolved(chat),true);assert.equal(chatOperationalStep(chat,now),"resolution");
  assert.equal(chatOperationalStep(chatQueueSummary(chat),now),"resolution");assert.equal(JSON.stringify(chat),before);
 }
 for(const text of ["Ótimo!","Sim","Não consegui resolver","Já consegui resolver mas voltou a falhar","Obrigado","Não preciso mais de gás, preciso de instalação","Por favor"]){
  assert.equal(suggestsCustomerResolved(withText(text)),false,text);
  assert.equal(chatOperationalStep(withText(text),now),"reply",text);
 }
 assert.equal(chatOperationalStep({...withText("Já resolvi"),intake:{urgent:true}},now),"reply");
 assert.equal(suggestsCustomerResolved({...base,messages:[incoming("Já resolvi","in1",{mediaKind:"áudio"})]}),false);
});
test("distingue orçamento, cliente, OS, retorno, técnico e falha de envio por dados reais",()=>{
 const quote={...base,stage:"Orçamento"},customer={...base,stage:"Aguardando cliente"},
 os={...base,orderId:"OS-fixture"},task={...base,followUpTask:{status:"Pendente",dueAt:at}},
 tech={...base,sector:"Técnico",assistantHandoffAt:at,messages:[incoming("Preciso de atendimento")]},
 delivery={...base,messages:[incoming("Olá"),outgoing({status:"unknown"})]};
 const chats=[quote,customer,os,task,tech,delivery,withText("Olá"),withText("Não preciso mais do serviço")];
 assert.deepEqual(chats.map(chat=>chatOperationalStep(chat,now)),["quote","customer","scheduled","followUp","technical","delivery","reply","resolution"]);
 const counts=operationalStepCounts(chats,now);assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),chats.length);
 assert.equal(chatOperationalStep({...base,optOut:true},now),"review");
 assert.equal(chatOperationalStep({...base,stage:"Concluído"},now),"closed");
});
test("aceite de resposta humana elimina somente não lida implícita desta mensagem, também no resumo",()=>{
 const chat={...base,messages:[incoming("Qual o valor?"),outgoing()]};
 assert.equal(readByHumanReplyInboundId(chat.messages),"in1");assert.equal(chatUnread(chat),false);assert.equal(chatUnread(chatQueueSummary(chat)),false);
 const unread={...chat,reading:{unread:true,inboundId:"in1",at:after,by:"fixture"}};
 assert.equal(chatUnread(unread),true);assert.equal(chatUnread(chatQueueSummary(unread)),true);
 const newMessage={...chat,messages:[...chat.messages,incoming("Foto","in2",{mediaKind:"foto"})]};
 assert.equal(chatUnread(newMessage),true);assert.equal(chatUnread(chatQueueSummary(newMessage)),true);
});
test("envio incerto, falha, automação e mensagens fora de ordem não limpam pendência de leitura",()=>{
 for(const extra of [{status:"processing"},{deliveryStatus:"failed"},{actor:"local-assistant"},{assistantReplyKey:"bot"},{hoursNoticeFor:"in1"},{actor:undefined},{at:"2026-12-31T18:00:00Z"}]){
  const chat={...base,messages:[incoming("Olá"),outgoing(extra)]};
  assert.equal(chatUnread(chat),true,JSON.stringify(extra));assert.equal(chatUnread(chatQueueSummary(chat)),true);
 }
});
test("localiza cadastro por telefone completo ou WhatsApp, sem confundir múltiplos ou resultados limitados",()=>{
 const alice={id:"fixture-a",phone:"(17) 99999-0000",address:"Rua fictícia"};
 const bob={id:"fixture-b",phone:"(17) 99999-0001",whatsapp:"5517999990000"};
 assert.equal(exactContextCustomer("5517999990000",[alice]),alice);
 assert.equal(exactContextCustomer("5517999990000",[bob]),bob);
 assert.equal(exactContextCustomer("5517999990000",[alice,bob]),undefined);
 assert.equal(exactContextCustomer("999990000",[alice]),undefined);
 assert.equal(exactContextCustomer("5517999990001",[alice]),undefined);
 assert.equal(exactContextCustomer("5517999990000",Array.from({length:30},(_,i)=>i===0?alice:{id:"fixture-"+i,phone:""})),undefined);
});
test("ambas as caixas usam o mesmo filtro e o agendamento conserva revisão",()=>{
 for(const path of ["../app/atendimento/page.tsx","../app/atendimento/AdditionalWhatsAppInbox.tsx"]){
  const code=readFileSync(new URL(path,import.meta.url),"utf8");
  assert.match(code,/stepCounts=\{operationalStepCounts/);assert.match(code,/InboxOperationalBadge step=\{chatOperationalStep/);
 }
 const code=readFileSync(new URL("../components/ChatdeskSystemActions.tsx",import.meta.url),"utf8");
 assert.match(code,/exactContextCustomer\(phone,data\.customers\)/);
 assert.match(code,/Não cria uma OS até a revisão e confirmação/);
 assert.match(code,/Verificar horário sem reservar/);
});

test("aviso aceito não é aceite técnico; mostra responsável real e expiração sem enviar",()=>{
 const chat={...base,assistantHandoffAt:at,technicalTransferAlerts:{at,botId:"fixture",results:[{status:"accepted",recipient:"fixture",name:"Técnico fictício"}]}};
 assert.equal(technicalHandoffReview(chat,now).state,"waiting");
 const owner={reference:"fixture",ownerKey:"fixture",name:"Técnico fictício",botId:"fixture",handoffAt:at,claimedAt:now-10000,expiresAt:now+10000};
 assert.equal(technicalHandoffReview({...chat,technicalRelayOwner:owner},now).state,"claimed");
 assert.equal(technicalHandoffReview({...chat,technicalRelayOwner:{...owner,expiresAt:now-1}},now).state,"expired");
 assert.equal(technicalHandoffReview({...chat,stage:"Concluído"},now),null);
});
test("anexo cancelável mantém a origem, a possibilidade de download e feedback de reprodução",()=>{
 const source=readFileSync(new URL("../app/atendimento/WhatsAppAttachment.tsx",import.meta.url),"utf8");
 assert.match(source,/function cancelLoad\(\)/);assert.match(source,/request\.abort\(\)/);
 assert.match(source,/Cancelar carregamento/);assert.match(source,/Baixar áudio/);assert.match(source,/x-proar-company-id/);
});
