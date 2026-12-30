import test from "node:test";
import assert from "node:assert/strict";
import {equipmentPurchaseRequest,productPurchasePlan,customerNeedsPromptAttention,isGreetingOnly} from "../lib/chatdesk-conversation-quality.ts";
import {pilotReplyPlan,handoffSupplementPlan,chatQueuePriority} from "../lib/chatdesk-local.ts";
import {planAutonomousReply} from "../lib/proar-autonomous-plan.ts";
const now=Date.parse("2026-12-30T12:00:00Z"),at=new Date(now-1000).toISOString(),activation=new Date(now-600000).toISOString(),origin={channel:"principal",instance:"fixture",accountNumber:"5517000000000"};
const inbound=(text,id="recent")=>({id,direction:"in",text,at,origin});
const chat=(text)=>({companyId:"fixture",phone:"5517999999999",name:"Cliente fictício",sector:"Geral",stage:"Novo contato",assignee:"",revision:1,botPaused:false,optOut:false,messages:[inbound(text)],requests:[],updatedAt:at});
test("a sales inquiry preserves the stated type, voltage, capacity and immediate availability; never invents stock or substitutes a capacity",()=>{
 const text="Vocês têm ar-condicionado novo em 127 V ou bivolt que funcione em 127 V sem transformador para retirar hoje? Pode ser split, de janela ou portátil, de 12 mil BTUs. Qual o valor no Pix?";
 const d=equipmentPurchaseRequest(text);
 assert.deepEqual(d.capacities,[12000]); assert.deepEqual(d.voltage,["127"]);assert.deepEqual(d.form,["split","janela","portatil"]);assert.equal(d.requiresImmediate,true);assert.equal(d.withoutTransformer,true);
 const plan=pilotReplyPlan([inbound(text)],"recent",activation,now);
 assert.equal(plan.key,"compra:conferencia");assert.equal(plan.handoff,true);assert.match(plan.reply,/12\.000 BTUs/);assert.match(plan.reply,/127 V sem transformador/);assert.match(plan.reply,/retirada imediata/);assert.match(plan.reply,/Ainda não tenho essa confirmação/);assert.doesNotMatch(plan.reply,/R\$|18\.000/);
});
test("short requested capacity and window unit remain exact; service-only pricing stays in its existing flow",()=>{
 assert.deepEqual(equipmentPurchaseRequest("Qual valor do ar de 9 mil?").capacities,[9000]);
 assert.match(productPurchasePlan("Quero comprar um ar de janela",false).reply,/janela/);
 assert.equal(equipmentPurchaseRequest("Qual o valor da higienização 12.000 BTUs?"),null);
 assert.equal(equipmentPurchaseRequest("Quanto custa a manutenção do ar?"),null);
});
test("autonomous service pricing must not intercept a product inquiry or urgent appointment",()=>{
 const settings={companyId:"fixture",botEnabled:true,botActivatedAt:activation,autonomous:{enabled:true,table:"Padrão",serviceIds:["service"]}};
 const state={customers:[],serviceOrders:[],moduleRecords:{Serviços:[{id:"service",name:"Instalação 12.000 BTUs",value:900,status:"Ativo"}]}};
 for(const text of ["Quero comprar um split 12 mil e instalação","Preciso instalar amanhã, me socorre","Tem ar de 12 mil para pronta entrega?"])assert.equal(planAutonomousReply(state,settings,chat(text),"recent",origin.accountNumber,new Date(now)),null);
});
test("customer distress and unanswered human transfer receive priority without being relabeled as an electrical emergency",()=>{
 const text="Sei que sou encaixe, mas me socorre, estamos há 3 noites sem dormir";
 assert.equal(customerNeedsPromptAttention(text),true);
 const c=chat(text);
 const p=pilotReplyPlan(c.messages,"recent",activation,now);
 assert.equal(p.key,"prioridade:equipe");assert.equal(p.handoff,true);assert.match(p.reply,/Ainda não tenho um horário confirmado/);
 assert.equal(chatQueuePriority(c,now).band,1);assert.equal(chatQueuePriority(c,now).urgent,false);
 const handoffAt=new Date(now-10000).toISOString(),waiting={...c,botPaused:true,assistantHandoffAt:handoffAt};
 assert.equal(handoffSupplementPlan(waiting,"recent",now).key,"suplemento:prioridade");
 assert.equal(handoffSupplementPlan({...waiting,assignee:"tecnico"},"recent",now),null);
 assert.equal(handoffSupplementPlan({...waiting,optOut:true},"recent",now),null);
 assert.equal(chatQueuePriority(chat("Estou aguardando a equipe técnica entrar em contato"),now).followUp,true);
});
test("greeting detection only identifies the bare greeting (not its requested action)",()=>{
 assert.equal(isGreetingOnly("Bom dia, tudo bem?"),true);assert.equal(isGreetingOnly("Bom dia, que horas abre?"),false);
});
test("opening hours are answered directly from the configured calendar, not invented or converted into a visit promise",async()=>{
 const {companyProfileFaq}=await import("../lib/chatdesk-company-profile.ts");
 const result=companyProfileFaq(undefined,"Que horas abre?",[{day:1,opens:"07:30",closes:"18:00"},{day:6,opens:"08:00",closes:"13:00"}]);
 assert.equal(result.key,"perfil:horarios");assert.match(result.reply,/Segunda: 07:30 às 18:00/);assert.match(result.reply,/Sábado: 08:00 às 13:00/);assert.doesNotMatch(result.reply,/agendad|reserva|visita técnica/);
 assert.equal(companyProfileFaq(undefined,"Que horas abre?",[]),null);
 assert.equal(companyProfileFaq(undefined,"Que horas abre?",[{day:1,opens:"xx",closes:"18:00"}]),null);
});
test("the exact short capacity answer reuses only a verified adjacent purchase request",()=>{
 const earlier={...inbound("Quero comprar um ar","ask"),at:new Date(now-3000).toISOString()};
 const reply={id:"local:ask",direction:"out",actor:"local-assistant",assistantReplyKey:"compra:capacidade",status:"accepted",providerMessageId:"proved",origin,at:new Date(now-2000).toISOString(),text:"Qual capacidade?"};
 const c=inbound("12 mil");
 const p=pilotReplyPlan([earlier,reply,c],"recent",activation,now);
 assert.equal(p.key,"compra:conferencia");assert.match(p.reply,/12\.000 BTUs/);
 const wrong=pilotReplyPlan([earlier,{...reply,origin:{...origin,accountNumber:"other"}},c],"recent",activation,now);
 assert.notEqual(wrong?.key,"compra:conferencia");
});
test("an unattributed external reply cannot close a priority case; authorized operator reply and explicit resolution can",async()=>{
 const {chatQueueSummary}=await import("../lib/chatdesk-local.ts");
 for(const actor of ["WhatsApp Web","WhatsApp"]){
  const c=chat("Me socorre, três noites sem dormir");
  const reply={id:"external",direction:"out",actor,text:"Vamos ver",at:new Date(now).toISOString(),providerMessageId:"external",status:"accepted",origin};
  c.messages.push(reply);assert.equal(chatQueuePriority(c,now).waiting,true);assert.equal(chatQueuePriority(chatQueueSummary(c),now).waiting,true);
  assert.equal(chatQueuePriority({...c,markedAsAnswered:{inboundId:"recent",at:new Date(now).toISOString()}},now).waiting,false);
  c.messages.push({...reply,id:"agent",actor:"operador-verificado"});assert.equal(chatQueuePriority(c,now).waiting,false);
 }
});
