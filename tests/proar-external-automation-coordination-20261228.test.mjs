import test from "node:test";
import assert from "node:assert/strict";
import {holdForExternalOutbound,reconcileVerifiedExternalEcho,authorizeAutomaticDelivery} from "../lib/chatdesk-automatic-hold.ts";
import {completeChatSend} from "../lib/chatdesk-delivery.ts";
import {readFileSync} from "node:fs";
const now=Date.parse("2026-12-28T12:00:00Z"),at=new Date(now).toISOString(),origin={channel:"principal",accountNumber:"5517999990000",instance:"synthetic"};
const pending={id:"local:in",actor:"local-assistant",direction:"out",status:"processing",text:"Resposta de teste",at,origin};
const echo={id:"external",actor:"WhatsApp Web",direction:"out",providerMessageId:"external",text:"Resposta de outro canal",at,origin};
const chat=(messages=[pending,echo],extra={})=>({companyId:"test",phone:"5517999999999",stage:"Em atendimento",assignee:"",optOut:false,botPaused:false,revision:2,messages,...extra});
test("resposta externa atual bloqueia envio automático ainda não autorizado",()=>{
 const c=chat(),next=holdForExternalOutbound(c,"external",now);
 assert.equal(next.botPaused,true);assert.equal(next.messages[0].direction,"event");assert.equal(next.messages[0].status,"blocked-human");
 assert.equal(authorizeAutomaticDelivery(next,pending.id),null);
 assert.equal(c.botPaused,false);assert.equal(c.messages[0].status,"processing");
 const h=holdForExternalOutbound(chat([pending,echo],{botPaused:true,assistantHandoffAt:at}),"external",now);assert.equal(h.assistantHandoffAt,undefined);
});
test("histórico sincronizado antigo e origem desconhecida não alteram propriedade",()=>{
 for(const e of [{...echo,at:new Date(now-86400000).toISOString()},{...echo,origin:undefined}]){
  const c=chat([pending,e]);assert.equal(holdForExternalOutbound(c,"external",now),c);
 }
});
test("eco do próprio envio é reconciliado por ID, conta, conteúdo e revisão, sem reativar tomada humana",()=>{
 const flight={...pending,status:"dispatching"},ownEcho={...echo,text:pending.text,deliveryStatus:"read"};
 const paused=holdForExternalOutbound(chat([flight,ownEcho]),"external",now);
 assert.equal(paused.botPaused,true);assert.equal(paused.assistantEchoHold.botId,flight.id);
 const c={...paused,revision:paused.revision+1},accepted=completeChatSend(c,flight.id,"accepted","external",now);
 const next=reconcileVerifiedExternalEcho(c,accepted,flight.id,"external",now);
 assert.equal(next.botPaused,false);assert.equal(next.messages.length,1);assert.equal(next.messages[0].deliveryStatus,"read");
 const human={...c,assignee:"operador",revision:c.revision+1},result=reconcileVerifiedExternalEcho(human,completeChatSend(human,flight.id,"accepted","external",now),flight.id,"external",now);
 assert.equal(result.botPaused,true);
 const different=holdForExternalOutbound(chat([flight,echo]),"external",now);
 assert.equal(different.assistantEchoHold,undefined);
 assert.equal(reconcileVerifiedExternalEcho(different,completeChatSend(different,flight.id,"accepted","external",now),flight.id,"external",now).botPaused,true);
});
test("webhook da caixa principal aplica guarda e reconciliação",()=>{
 const text=readFileSync(new URL("../app/api/whatsapp/web/events/[companyId]/route.ts",import.meta.url),"utf8");
 assert.match(text,/holdForExternalOutbound\(next,event.id\)/);
 assert.match(text,/reconcileVerifiedExternalEcho\(current,delivered,botId,providerMessageId\)/);
});