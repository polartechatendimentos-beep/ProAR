import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import { humanWaitingChats,loadedChatdeskQueue } from "../lib/chatdesk-summary.ts";
import { chatQueueSummary } from "../lib/chatdesk-local.ts";
import { followUpOverview } from "../lib/chatdesk-followup-operational.ts";
import { chatServiceLevel,defaultServiceLevel } from "../lib/chatdesk-service-level.ts";
import { matchesWorkFilter } from "../lib/chatdesk-work-filter.ts";
import { inboxReceptionSignal, receptionHealth } from "../lib/chatdesk-reception-health.ts";
import {resolveWhatsAppDefault} from "../lib/whatsapp-default-inbox.ts";
import {confirmedInboxAccounts} from "../lib/whatsapp-inbox-navigation.ts";
import { dailyActionableDigest,digestDayStart } from "../lib/daily-actionable-digest.ts";

const now=Date.parse("2026-12-23T23:00:00Z"),at="2026-12-15T20:00:00Z";
const inbound={id:"input",direction:"in",text:"Solicitação fictícia",at};
const row=(phone,extra={})=>({companyId:"a",phone,name:"Cliente fictício",stage:"Novo contato",sector:"Geral",assignee:"",revision:1,botPaused:false,optOut:false,messages:[inbound],requests:[],updatedAt:at,...extra});
const phone=n=>"55179999900"+String(n).padStart(2,"0");
test("queue indicators, waiting shortcut and oldest pending use the same human-response definition across days",()=>{
 const chats=[
   row(phone(1)),
   row(phone(2),{optOut:true}),
   row(phone(3),{stage:"Concluído"}),
   row(phone(4),{markedAsAnswered:{at,inboundId:"input"}}),
   row(phone(5),{messages:[inbound,{id:"auto",direction:"out",actor:"local-assistant",text:"Estamos atendendo.",at:"2026-12-15T21:00:00Z",status:"accepted"}]}),
   row(phone(6),{messages:[inbound,{id:"staff",direction:"out",actor:"staff",text:"Atendido",at:"2026-12-15T21:00:00Z",status:"accepted"}]}),
 ].map(chatQueueSummary);
 const queue=loadedChatdeskQueue(chats,now,true),waiting=humanWaitingChats(chats,now);
 assert.equal(queue.waiting,2);assert.equal(queue.total,6);assert.equal(queue.complete,false);
 assert.deepEqual(waiting.map(value=>value.chat.phone),[phone(1),phone(5)]);
 assert.equal(dailyActionableDigest({chats,quotes:[],orders:[],complete:true},new Date(now)).conversations.total,0);
});
test("SLA filter reflects sector working-time deadline and does not confuse waiting time threshold with breach",()=>{
 const chat=row(phone(1),{messages:[{...inbound,at:"2026-12-23T22:30:00Z"}]});
 const hours=[{day:3,opens:"08:00",closes:"18:00"}]; // Wednesday, local time
 const level=chatServiceLevel(chat,now,defaultServiceLevel,hours);
 assert.equal(level.state,"no prazo");
 assert.equal(matchesWorkFilter(chat,"sla",now,false,level.state==="estourado"),false);
 assert.equal(matchesWorkFilter(chat,"sla",now,false,chatServiceLevel(chat,now+60*60_000,defaultServiceLevel).state==="estourado"),false);
});
test("reception diagnosis warns on stale/unknown/partial evidence instead of asserting delivery or outages",()=>{
 const base={connection:"open",webhook:"configured",queueChecked:true,partial:true,checkedAt:new Date(now).toISOString(),lastInbound:at};
 assert.equal(receptionHealth(base).tone,"warning");
 assert.match(receptionHealth(base).title,/8 dias/);
 assert.match(receptionHealth({...base,lastInbound:null}).title,/Nenhuma entrada/);
 assert.match(receptionHealth({...base,queueChecked:false}).title,/não confirmado/);
 assert.equal(receptionHealth({...base,connection:"unknown"}).tone,"warning");
 assert.equal(receptionHealth({...base,webhook:"needs_setup"}).tone,"error");
 assert.equal(receptionHealth({...base,lastInbound:new Date(now-20_000).toISOString()}).tone,"info");
 assert.equal(receptionHealth({...base,lastInbound:new Date(now+20_000).toISOString()}).tone,"warning");
});
test("daily endpoint keeps current-day backlog independent of loaded general queue, tenant scoped and without message bodies",async()=>{
 const source=stripTypeScriptTypes(await readFile(new URL("../app/api/atendimento/pendencias/route.ts",import.meta.url),"utf8")).replace(/^import .*;$/gm,"").replace(/^export /gm,"");
 const access={companyId:"a",actor:{admin:true},session:{companyId:"a"}};
 let calls=0,extraCalls=0,queueFail=false,accountMode="principal";
 const handle=runInNewContext(source+"\nGET",{
  NextResponse:{json:(body,opts)=>({body,status:opts?.status})},URLSearchParams,Date,
  chatAccess:()=>access,
  getWhatsAppAccounts:async()=>({ok:true,json:async()=>({accounts:accountMode==="unavailable"?[]:[{channel:"principal",accountNumber:"5511912345678",label:"Comercial"},{channel:"2",accountNumber:"5511912345679",label:"Geral"}],defaultAccountNumber:accountMode==="principal"?"5511912345678":"5511912345679"})}),
  resolveWhatsAppDefault,confirmedInboxAccounts,chatQueueSummary,
  channelChatPrefix:(id,channel)=>"extra:"+id+":"+channel+":",
  getOperationalState:async()=>({ok:true,json:async()=>({state:{}})}),
  chatSettings:async id=>{assert.equal(id,"a");return {};},
  chatDb:async id=>{assert.equal(id,"a");return {url:"https://db.fixture",key:"fixture"};},
  chatPrefix:id=>"prefix:"+id+":",tenantHeaders:()=>({}),databaseFetch:async()=>({ok:true,json:async()=>[]}),
  digestDayStart,dailyActionableDigest,loadedChatdeskQueue,followUpOverview,
  listFullVisibleChats:async(id,actor,offset,limit,channel)=>{extraCalls++;assert.equal(id,"a");assert.equal(actor,access.actor);assert.equal(offset,0);assert.equal(limit,50);assert.equal(channel,"2");return {items:[row(phone(1),{channelId:"2"})],hasMore:false};},
  listChats:async(id,actor,offset,limit)=>{calls++;assert.equal(id,"a");assert.equal(actor,access.actor);assert.equal(offset,0);assert.equal(limit,100);if(queueFail)throw Error("indisponível");return {items:[chatQueueSummary(row(phone(1)))],hasMore:true};}
 });
 const valid=await handle({});
 assert.equal(valid.status,200);assert.equal(valid.body.queue.waiting,1);assert.equal(valid.body.queue.complete,false);assert.equal(valid.body.conversations.total,0);assert.equal(valid.body.returnSummary.pending,0);assert.equal(valid.body.returnSummary.technicalPending,0);
 assert.doesNotMatch(JSON.stringify(valid),/Solicitação fictícia|5517999990001/);
 queueFail=true;
 assert.equal((await handle({})).body.queue,null);
 accountMode="additional";const extra=await handle({});assert.equal(extra.body.queue.waiting,1);assert.equal(extra.body.queue.complete,true);assert.equal(extra.body.queueScope.channel,"2");assert.equal(extra.body.recentConfirmed,true);assert.equal(extraCalls,1);
 accountMode="unavailable";const missing=await handle({});assert.equal(missing.body.queue,null);assert.equal(missing.body.queueScope,null);assert.equal(missing.body.recentConfirmed,false);assert.equal(missing.body.complete,false);
 access.actor.admin=false;
 assert.equal((await handle({})).status,403);
 assert.equal(calls,2);
});
test("workbench routes context without sending, and explicit scope and mailbox storage feedback are visible",async()=>{
 const page=await readFile(new URL("../app/atendimento/page.tsx",import.meta.url),"utf8");
 const mail=await readFile(new URL("../app/atendimento/Webmail.tsx",import.meta.url),"utf8");
 assert.match(page,/waitingOnly \? humanWaitingChats/);assert.match(page,/showOverviewQueue\("unassigned"\)/);
 assert.match(page,/workFilter==="sla"&&chatServiceLevel/);assert.match(page,/Modo de teste: novos clientes ainda não recebem respostas automáticas/);
 assert.match(page,/mailInbox.state==="unavailable"\|\|mailInbox.state==="loading"/);
 assert.match(mail,/result.persistence==="saved"\?"Conta de e-mail conectada e salva com sucesso/);
 assert.match(mail,/if\(await openAccount\(result.accountId\)\)/);
 assert.match(mail,/if\(!active&&current.accounts.length&&!draft.trim\(\)&&!compose\)/);
 assert.match(mail,/if\(!draft.trim\(\)&&!compose\)/);
 assert.match(mail,/compose&&composeOrigin&&<WebmailComposer/);
});

test("principal inbox reception signal ignores outgoing activity and future inbound dates",()=>{
 const old=row(phone(1),{messages:[inbound,{id:"out",direction:"out",at:new Date(now).toISOString(),text:"x"}]});
 const future=row(phone(2),{messages:[{...inbound,at:new Date(now+1000).toISOString()}]});
 const warning=inboxReceptionSignal([old,future],now,true);
 assert.equal(warning.tone,"warning");assert.match(warning.title,/8 dias/);assert.match(warning.detail,/parcial/);
 assert.equal(warning.lastInbound,new Date(at).toISOString());
 assert.match(inboxReceptionSignal([] ,now,false).title,/Nenhuma entrada/);
 assert.match(inboxReceptionSignal([old],now,false,true).title,/indisponível/);
 const recent=row(phone(3),{messages:[{...inbound,at:new Date(now-1000).toISOString()}]});
 assert.equal(inboxReceptionSignal([old,recent],now,false).tone,"info");
});
