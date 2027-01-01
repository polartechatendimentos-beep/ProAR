import test from "node:test";
import assert from "node:assert/strict";
import {crmFollowUp,crmStaffQuoteReview48h} from "../lib/proar-crm-evidence.ts";
import {prepareQuoteReviewTask,cancelObsoleteQuoteReview,quoteReviewAlreadyRecorded} from "../lib/proar-crm-review-task.ts";
import {grantMarketingConsent} from "../lib/chatdesk-marketing-consent.ts";
const origin={channel:"principal",instance:"fixture",accountNumber:"551721222806"},base=Date.parse("2026-12-21T13:00:00Z"),time=h=>new Date(base+h*3600000);
const key="a".repeat(64),quote={id:"ORC-1",status:"Enviado",endDate:"2027-01-01",crmLeadKey:key,crmSourceEventId:"request",crmOriginChannel:origin.channel,crmOriginAccount:origin.accountNumber,crmOriginInstance:origin.instance};
const req={id:"request",direction:"in",text:"Quero um orçamento",origin,at:time(-1).toISOString()},grant={id:"grant",direction:"in",text:"Aceito receber ofertas e promoções pelo WhatsApp",origin,at:time(-1).toISOString()};
const proposal={id:"proposal",direction:"out",text:"Segue orçamento ORC-1",origin,at:time(0).toISOString(),providerMessageId:"p1",status:"accepted",deliveryStatus:"delivered"};
const seed={companyId:"T",phone:"5517999999999",sector:"Comercial",stage:"Orçamento",assignee:"",botPaused:false,optOut:false,messages:[req,grant],revision:1,requests:[],updatedAt:time(-1).toISOString()};
const grantChat=grantMarketingConsent(seed,"grant","operator",time(-1).toISOString());
const c={...grantChat,messages:[...grantChat.messages,proposal]};
test("phase follows elapsed time from a delivered proposal, never acceptance alone",()=>{
 assert.equal(crmFollowUp(c,quote,time(1.9)),null);
 for(const [elapsed,phase] of [[2,2],[24,24],[72,72]]){
  const got=crmFollowUp(c,quote,time(elapsed));
  assert.equal(got.hours,phase);assert.equal(got.anchorId,proposal.id);assert.equal(got.dueAt,time(phase).toISOString());
 }
 for(const deliveryStatus of [undefined,"failed","sent"]){assert.equal(crmFollowUp({...c,messages:[req,grant,{...proposal,deliveryStatus}]},quote,time(3)),null);}
 for(const patch of [{botPaused:true},{assignee:"A"},{optOut:true},{stage:"Concluído"},{assistantHandoffAt:time(1).toISOString()}])assert.equal(crmFollowUp({...c,...patch},quote,time(3)),null);
 assert.equal(crmFollowUp(c,{...quote,endDate:"2026-12-20"},time(3)),null);
 assert.equal(crmFollowUp(c,{...quote,clientApproval:{decision:"Aprovado"}},time(3)),null);
});
test("a duplicate or unrelated outbound is not proof of a prior return; verified first reminder permits 24h review only",()=>{
 const prior={...proposal,id:"notice",providerMessageId:"p2",at:time(3).toISOString(),actor:"local-assistant",assistantReplyKey:"proar-ia:relationship:quote",text:"Conseguiu conferir o orçamento ORC-1?"};
 assert.equal(crmFollowUp({...c,messages:[...c.messages,prior]},quote,time(6)),null);
 assert.equal(crmFollowUp({...c,messages:[...c.messages,prior]},quote,time(24)).hours,24);
 assert.equal(crmFollowUp({...c,messages:[...c.messages,{...prior,providerMessageId:"p1"}]},quote,time(24)),null);
 assert.equal(crmFollowUp({...c,messages:[...c.messages,{...prior,actor:"atendente"}]},quote,time(24)),null);
 assert.equal(crmFollowUp({...c,messages:[...c.messages,{...req,id:"new",at:time(4).toISOString(),text:"Obrigado"}]},quote,time(24)),null);
});
test("task creation is per milestone and does not truncate historical inbound, no duplicate phase or overwrite pending",()=>{
 const long={...c,messages:[...Array.from({length:450},(_,i)=>({id:"old"+i,direction:"event",text:"Registro",at:time(-2).toISOString()})),...c.messages]};
 const candidate=crmFollowUp(long,quote,time(2)),created=prepareQuoteReviewTask(long,key,quote.id,candidate,time(2));
 assert.equal(created.messages.length,long.messages.length+1);
 assert.deepEqual(created.messages.slice(0,-1),long.messages);
 assert.equal(created.followUpTask.sourceRule,"crm-quote-review-2h");assert.equal(created.followUpTask.dueAt,time(2).toISOString());
 assert.ok(quoteReviewAlreadyRecorded(created,key,2));assert.equal(prepareQuoteReviewTask(created,key,quote.id,candidate,time(2)),null);
 const completed={...created,followUpTask:{...created.followUpTask,status:"Concluída"}};
 const next=prepareQuoteReviewTask(completed,key,quote.id,crmFollowUp(completed,quote,time(24)),time(24));
 assert.equal(next.followUpTask.sourceRule,"crm-quote-review-24h");assert.ok(quoteReviewAlreadyRecorded(next,key,2));
 assert.deepEqual(next.messages.slice(0,-1),completed.messages);
});
test("customer reply, consent revocation or human takeover cancels only generated task and preserves the history",()=>{
 const task=prepareQuoteReviewTask(c,key,quote.id,crmFollowUp(c,quote,time(2)),time(2));
 const message={...req,id:"r",text:"Vou ver agora",at:time(2.1).toISOString()};
 const inbound={...task,messages:[...task.messages,message]},cancelled=cancelObsoleteQuoteReview(inbound,time(2.1));
 assert.equal(cancelled.followUpTask.status,"Cancelada");assert.equal(cancelled.followUpTask.cancelReason,"Cliente respondeu");
 assert.deepEqual(cancelled.messages.slice(0,-1),inbound.messages);
 assert.equal(cancelObsoleteQuoteReview(cancelled,time(3)),cancelled);
 for(const patch of [{optOut:true},{assignee:"Operador"},{botPaused:true},{marketingConsent:undefined}]){
  assert.equal(cancelObsoleteQuoteReview({...task,...patch},time(3)).followUpTask.status,"Cancelada");
 }
 const manual={...inbound,followUpTask:{...inbound.followUpTask,sourceRule:undefined,quoteReview:undefined}};
 assert.equal(cancelObsoleteQuoteReview(manual,time(3)),manual);
 assert.equal(cancelObsoleteQuoteReview(task,time(3)),task);
});

test("revisão humana de 48h não depende da IA ativa, mas exige entrega, autorização e nenhuma resposta ou tarefa anterior",()=>{
 const human={...c,botPaused:true,assignee:"operador"};
 assert.equal(crmStaffQuoteReview48h(human,quote,time(47.99)),null);
 assert.deepEqual(crmStaffQuoteReview48h(human,quote,time(48)),{dueAt:time(48).toISOString(),review:"link-and-consent"});
 assert.equal(crmFollowUp(human,quote,time(48)),null,"Não habilita o piloto automático");
 for(const patch of [{optOut:true},{marketingConsent:undefined},{stage:"Concluído"},{followUpTask:{status:"Pendente"}},{followUpTask:{status:"Concluída",sourceKey:key}},{messages:[...human.messages,{...req,id:"customer-reply",at:time(47).toISOString()}]},{messages:[...human.messages.slice(0,-1),{...proposal,deliveryStatus:"sent"}]}])assert.equal(crmStaffQuoteReview48h({...human,...patch},quote,time(48)),null);
 assert.equal(crmStaffQuoteReview48h(human,{...quote,clientApproval:{decision:"Recusado"}},time(48)),null);
 assert.equal(crmStaffQuoteReview48h(human,{...quote,endDate:"2026-12-22"},time(48)),null);
 assert.equal(crmStaffQuoteReview48h(human,{...quote,crmOriginAccount:"5517999999999"},time(48)),null);
});
