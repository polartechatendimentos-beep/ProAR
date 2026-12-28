import test from "node:test";
import assert from "node:assert/strict";
import {prepareOperationalState} from "../lib/operational-ledger.ts";
import {planAutonomousReply,confirmedOffer,prepareConfirmedAutonomousBooking,autonomousConfirmationKind,sameAutonomousOffer,persistedAutonomousBooking} from "../lib/proar-autonomous-plan.ts";
const account="551721222806",phone="5517999990000",companyId="simulation-only",address="Rua Simulação, 123, Cidade Fictícia";
const origin={channel:"principal",instance:"simulation-only",accountNumber:account},start=Date.parse("2026-12-26T20:00:00Z");
const now=(offset=0)=>new Date(start+offset*1000);
const service={id:"S1",name:"HIGIENIZAÇÃO 12.000 BTUS",value:180,status:"Ativo",estimatedMinutes:60};
const fixture=()=>({state:{customers:[{id:"C1",name:"CLIENTE FICTÍCIO",phone,address,status:"Ativo"}],serviceOrders:[],moduleRecords:{Serviços:[{...service}],Funcionários:[{id:"T1",name:"TÉCNICO FICTÍCIO",employeeRole:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"16:00",serviceCompetencies:["Higienização"]}]}},settings:{companyId,revision:1,companyName:"Simulação",greeting:"",botEnabled:true,botActivatedAt:now().toISOString(),autonomous:{enabled:true,bookingEnabled:true,table:"Padrão",serviceIds:["S1"],serviceQualifications:[{serviceId:"S1",serviceType:"Higienização"}]},businessHours:[1,2,3,4,5].map(day=>({day,opens:"08:00",closes:"16:00"}))},chat:{companyId,phone,name:"CLIENTE FICTÍCIO",sector:"Comercial",stage:"Novo contato",assignee:"",revision:1,botPaused:false,optOut:false,messages:[],requests:[],updatedAt:now().toISOString()}});
function inbound(f,id,text,seconds,extra={}){
 f.chat.messages.push({id,direction:"in",text,at:now(seconds).toISOString(),origin,...extra});
 return planAutonomousReply(f.state,f.settings,f.chat,id,account,now(seconds));
}
function accepted(f,id,plan,seconds,extra={}){
 assert.ok(plan);
 f.chat.messages.push({id:"local:"+id,direction:"out",text:plan.reply,actor:"local-assistant",assistantReplyKey:plan.key,status:"accepted",providerMessageId:"synthetic-"+id,at:now(seconds).toISOString(),origin,...(plan.alternatives?{autonomousAlternatives:plan.alternatives}:{}),...extra});
 if(plan.offer)f.chat.autonomousOffer=plan.offer;
}
test("price then date then address creates an offer only; confirmation still required",()=>{
 const f=fixture();
 const p=inbound(f,"a","Qual o valor de higienização 12.000 BTUs?",0);
 assert.equal(p.key,"proar-ia:price");accepted(f,"a",p,1);
 const d=inbound(f,"b","Dia 28/12 às 08h",2);
 assert.equal(d.key,"proar-ia:schedule-info");assert.match(d.reply,/endereço/);assert.doesNotMatch(d.reply,/Qual dia/);accepted(f,"b",d,3);
 const o=inbound(f,"c",address,4);
 assert.equal(o.key,"proar-ia:offer");assert.equal(o.offer.date,"2026-12-28");assert.equal(o.offer.time,"08:00");assert.equal(o.offer.price,180);assert.deepEqual(f.state.serviceOrders,[]);accepted(f,"c",o,5);
 inbound(f,"d","CONFIRMAR AGENDAMENTO "+o.offer.id,6);
 const valid=confirmedOffer(f.chat,"d",account,now(6));assert.ok(valid);
 const prepared=prepareConfirmedAutonomousBooking(f.state,f.settings,f.chat,valid,now(6));assert.equal(prepared.record.status,"Cliente confirmado");
 assert.deepEqual(f.state.serviceOrders,[]);
});
test("address first then date works; exact date supersedes old occupied date without inheriting old time",()=>{
 const f=fixture();f.state.serviceOrders.push({id:"BLOCK",customerId:"OTHER",tech:"TÉCNICO FICTÍCIO",techId:"T1",date:"2026-12-28",time:"08:00",status:"Agendada",estimatedDurationMinutes:480});
 const p=inbound(f,"a","Agendar higienização 12.000 BTUs",0);accepted(f,"a",p,1);
 const a=inbound(f,"b",address,2);assert.equal(a.key,"proar-ia:agenda-date");accepted(f,"b",a,3);
 const d=inbound(f,"c","28/12 às 08h",4);assert.equal(d.key,"proar-ia:no-slot");accepted(f,"c",d,5);
 const o=inbound(f,"d","29/12",6);assert.equal(o.key,"proar-ia:offer");assert.equal(o.offer.date,"2026-12-29");
});
test("never reuse context from failed, hidden, edited, different-account, stale or human turns",()=>{
 for(const extra of [{status:"unknown"},{hiddenLocally:{at:now().toISOString(),by:"test"}},{editedAt:now().toISOString()},{origin:{...origin,accountNumber:"5517999998888"}},{actor:"Operador"}]){
  const f=fixture(),p=inbound(f,"a","Qual o valor de higienização 12.000 BTUs?",0);accepted(f,"a",p,1,extra);
  assert.equal(inbound(f,"b","28/12",2),null);
 }
 const f=fixture(),p=inbound(f,"a","Qual o valor de higienização 12.000 BTUs?",0);accepted(f,"a",p,1);
 assert.equal(inbound(f,"b","28/12",1300),null);
});
test("unrelated or negative message is not a booking; latest catalog and duplicate OS are checked",()=>{
 for(const t of ["não quero agendar","quanto custa um capacitor?","28/12 ou 29/12","meu telefone é 17 99999-0000"]){
  const f=fixture(),p=inbound(f,"a","Qual o valor de higienização 12.000 BTUs?",0);accepted(f,"a",p,1);
  assert.ok(!inbound(f,"b",t,2)?.offer);
 }
 const f=fixture(),p=inbound(f,"a","Qual o valor de higienização 12.000 BTUs?",0);accepted(f,"a",p,1);
 const a=inbound(f,"b",address,2);accepted(f,"b",a,3);f.state.moduleRecords.Serviços[0].value=200;
 const o=inbound(f,"c","28/12",4);assert.equal(o.offer.price,200);assert.match(o.reply,/200,00/);
 f.state.serviceOrders.push({id:"EXIST",customerId:"C1",status:"Agendada"});
 const g=fixture();g.state.serviceOrders=f.state.serviceOrders;
 const q=inbound(g,"a","Qual o valor de higienização 12.000 BTUs?",0);accepted(g,"a",q,1);
 assert.equal(inbound(g,"b","28/12",2).key,"proar-ia:existing");
});

test("natural explicit confirmation remains bound to the exact last accepted offer",()=>{
 const f=fixture(),p=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);
 assert.equal(p.key,"proar-ia:offer");assert.match(p.reply,/CONFIRMO O AGENDAMENTO/);assert.match(p.reply,/Rua Simulação, 123/);assert.ok(!p.reply.includes(p.offer.id));
 accepted(f,"a",p,1);
 const before=structuredClone(f.chat);
 for(const phrase of ["Confirmo","Sim, confirmo","Confirmo o agendamento","Pode agendar","Pode marcar"]){
  f.chat=structuredClone(before);inbound(f,"b",phrase,2);
  assert.equal(confirmedOffer(f.chat,"b",account,now(2))?.id,p.offer.id);
 }
 for(const phrase of ["sim","ok","confirmo?","confirmo mas outro dia","não confirmo","confirmo ❌","amanhã","👍"]){
  f.chat=structuredClone(before);inbound(f,"b",phrase,2);
  assert.equal(autonomousConfirmationKind(phrase),null);assert.equal(confirmedOffer(f.chat,"b",account,now(2)),null);
 }
 for(const extra of [{deliveryStatus:"failed"},{status:"unknown"},{origin:{...origin,instance:"different"}},{hiddenLocally:{at:now().toISOString(),by:"test"}},{text:"Oferta antiga. Digite CONFIRMAR AGENDAMENTO "+p.offer.id}]){
  f.chat=structuredClone(before);Object.assign(f.chat.messages.at(-1),extra);inbound(f,"b","Confirmo",2);
  assert.equal(confirmedOffer(f.chat,"b",account,now(2)),null);
 }
 f.chat=structuredClone(before);inbound(f,"b","Confirmo",2,{replyToId:"different-message"});assert.equal(confirmedOffer(f.chat,"b",account,now(2)),null);
 f.chat=structuredClone(before);inbound(f,"b","Confirmo",1201);assert.equal(confirmedOffer(f.chat,"b",account,now(1201)),null);
 f.chat=structuredClone(before);inbound(f,"b","CONFIRMAR AGENDAMENTO "+p.offer.id,2);assert.ok(confirmedOffer(f.chat,"b",account,now(2)));
});

test("legacy UUID and natural confirmation both require accepted reply and source from the verified channel",()=>{
 for(const phrase of ["Confirmo","code"]){
  for(const changed of ["source","response"]){
   const f=fixture(),p=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);accepted(f,"a",p,1);
   f.chat.messages[changed==="source"?0:1].origin={...origin,accountNumber:"5517999998888"};
   inbound(f,"b",phrase==="code"?"CONFIRMAR AGENDAMENTO "+p.offer.id:phrase,2);
   assert.equal(confirmedOffer(f.chat,"b",account,now(2)),null);
  }
 }
});
test("same id with altered terms is not the offer that the customer confirmed",()=>{
 const f=fixture(),p=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);
 assert.ok(sameAutonomousOffer(structuredClone(p.offer),p.offer));
 for(const [key,value] of Object.entries({price:181,address:"Outro local",duration:120,date:"2026-12-29",time:"09:00",employeeId:"T2",serviceId:"S2",service:"Outro Serviço",table:"Empresas",serviceType:"Manutenção corretiva",sourceEventId:"another",instance:"another",accountNumber:"5517999998888",customerId:"C2",expiresAt:p.offer.expiresAt+1000})){
  assert.equal(sameAutonomousOffer({...p.offer,[key]:value},p.offer),false,key);
 }
});
test("retry only acknowledges the unique still-confirmed OS, never creates a duplicate or confirms cancelled/changed records",()=>{
 const f=fixture(),p=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);accepted(f,"a",p,1);inbound(f,"b","Confirmo",2);
 const offer=confirmedOffer(f.chat,"b",account,now(2));
 const first=prepareConfirmedAutonomousBooking(f.state,f.settings,f.chat,offer,now(2));
 assert.equal(first.replay,false);assert.equal(first.next.serviceOrders.length,1);
 const saved=structuredClone(first.next);
 const replay=prepareConfirmedAutonomousBooking(saved,f.settings,f.chat,offer,now(3));
 assert.equal(replay.replay,true);assert.equal(replay.next.serviceOrders.length,1);
 assert.equal(persistedAutonomousBooking(saved.serviceOrders,offer).id,first.record.id);
 for(const change of [{status:"Cancelada"},{status:"Concluída"},{appointmentConfirmation:"Reagendamento solicitado"},{total:181},{address:"Outro local"},{estimatedDurationMinutes:120},{time:"09:00"},{techId:"T2"},{autonomousOfferId:"wrong"},{source:"Central de atendimento"}]){
  const changed=structuredClone(saved);Object.assign(changed.serviceOrders[0],change);
  assert.equal(persistedAutonomousBooking(changed.serviceOrders,offer),null);
  assert.throws(()=>prepareConfirmedAutonomousBooking(changed,f.settings,f.chat,offer,now(3)),/OS existente/);
 }
 const duplicate=structuredClone(saved);duplicate.serviceOrders.push(structuredClone(saved.serviceOrders[0]));
 assert.equal(persistedAutonomousBooking(duplicate.serviceOrders,offer),null);
 assert.throws(()=>prepareConfirmedAutonomousBooking(duplicate,f.settings,f.chat,offer,now(3)),/OS existente/);
});
test("failed provider delivery cannot seed a follow-up price or schedule",()=>{
 const f=fixture(),p=inbound(f,"a","Qual o valor de higienização 12.000 BTUs?",0);accepted(f,"a",p,1,{deliveryStatus:"failed"});
 assert.equal(inbound(f,"b","28/12",2),null);
});

test("native ERP transaction preserves the exact confirmed OS and does not create billing or stock movements",()=>{
 const f=fixture();
 const actor={username:"proar-ia",displayName:"ProAR IA",can:permission=>permission==="os.editar"};
 // Materialize the native ledger baseline: default accounts generate zero-value
 // opening rows even when no operating transaction has taken place.
 f.state=prepareOperationalState(f.state,f.state,actor,now().toISOString());
 const p=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);accepted(f,"a",p,1);inbound(f,"b","Confirmo",2);
 const offer=confirmedOffer(f.chat,"b",account,now(2));
 const before=structuredClone(f.state);
 const first=prepareConfirmedAutonomousBooking(f.state,f.settings,f.chat,offer,now(2));
 const prepared=prepareOperationalState(f.state,first.next,actor,now(2).toISOString());
 assert.deepEqual(f.state,before);
 assert.equal(prepared.serviceOrders.length,1);
 assert.equal(persistedAutonomousBooking(prepared.serviceOrders,offer)?.id,first.record.id);
 assert.equal(prepared.serviceOrders[0].whatsappAppointmentReminderEnabled,false);
 assert.equal(prepared.serviceOrders[0].whatsappStatusUpdatesEnabled,false);
 assert.equal(prepared.serviceOrders[0].npsEnabled,false);
 assert.deepEqual(prepared.moduleRecords["Razão financeiro"],before.moduleRecords["Razão financeiro"]);
 assert.deepEqual(prepared.moduleRecords.Financeiro,before.moduleRecords.Financeiro);
 assert.deepEqual(prepared.moduleRecords["Livro de estoque"],before.moduleRecords["Livro de estoque"]);
});

test("automatic offer and confirmed booking both reject legacy OS identified by the real phone or customer alias",()=>{
 const blockers=[
  {id:"LEGACY1",client:"Nome antigo",whatsappPhone:"(17) 99999-0000",status:"Agendada"},
  {id:"LEGACY2",client:"RAZÃO SOCIAL FICTÍCIA",status:"Aguardando peça"},
  {id:"LEGACY3",client:"NOME FANTASIA FICTÍCIO",customerId:"ID-OBSOLETO",status:"Rascunho"},
  {id:"LEGACY4",customerId:"C2",whatsappPhone:"5517999990000",status:"Agendada"},
  {id:"LEGACY5",customerId:"C1",status:"Não concluída"},
  {id:"LEGACY6",customerId:"C1",status:"Aguardando OS cancelada"},
  {id:"LEGACY7",customerId:"C1",status:""},
  {id:"",customerId:"C1",status:"Concluída"}
 ];
 const setup=()=>{const f=fixture();Object.assign(f.state.customers[0],{legalName:"RAZÃO SOCIAL FICTÍCIA",tradeName:"NOME FANTASIA FICTÍCIO"});f.state.customers.push({id:"C2",name:"Outra pessoa",phone:"5517999991111",status:"Ativo"});return f;};
 const request="Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address;
 for(const blocker of blockers){
  const f=setup();f.state.serviceOrders.push(blocker);
  const plan=inbound(f,"a",request,0);assert.equal(plan.key,"proar-ia:existing",blocker.id);assert.equal(plan.offer,undefined);assert.equal(plan.handoff,true);assert.doesNotMatch(plan.reply,/LEGACY|FICTÍCI/);
  const g=setup(),offer=inbound(g,"a",request,0);assert.ok(offer.offer);accepted(g,"a",offer,1);inbound(g,"b","Confirmo",2);
  g.state.serviceOrders.push(blocker);
  const before=structuredClone(g.state);
  assert.throws(()=>prepareConfirmedAutonomousBooking(g.state,g.settings,g.chat,offer.offer,now(2)),/Já existe uma OS/);
  assert.deepEqual(g.state,before);
 }
 const f=setup();f.state.serviceOrders.push({id:"A",customerId:"C1",status:"Concluída"},{id:"B",customerId:"C2",client:"CLIENTE FICTÍCIO",status:"Agendada"},{id:"C",whatsappPhone:"(17) 9999-0000",status:"Agendada"});
 assert.equal(inbound(f,"a",request,0).key,"proar-ia:offer");
});
test("duplicate OS identifier does not permit an automatic booking even when marked concluded",()=>{
 const f=fixture();f.state.serviceOrders.push({id:"DUP",customerId:"C1",status:"Concluída"},{id:"DUP",customerId:"OTHER",status:"Concluída"});
 const p=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);
 assert.equal(p.key,"proar-ia:existing");assert.equal(p.offer,undefined);
});

test("occupied time offers only available alternative dates without creating an actionable offer",()=>{
 const f=fixture();f.state.serviceOrders.push({id:"BUSY",customerId:"OTHER",tech:"TÉCNICO FICTÍCIO",techId:"T1",date:"2026-12-28",time:"08:00",status:"Agendada",estimatedDurationMinutes:480});
 const before=structuredClone(f.state);
 const p=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);
 assert.equal(p.key,"proar-ia:no-slot");assert.match(p.reply,/29\/12\/2026 às 08:00/);assert.match(p.reply,/30\/12\/2026 às 08:00/);assert.match(p.reply,/Nenhuma opção está reservada/);
 assert.equal(p.offer,undefined);assert.deepEqual(f.state,before);
 accepted(f,"a",p,1);
 assert.equal(confirmedOffer(f.chat,"a",account,now(1)),null);
 const selected=inbound(f,"b","29/12 às 08h",2);
 assert.equal(selected.key,"proar-ia:offer");assert.equal(selected.offer.date,"2026-12-29");
 assert.deepEqual(f.state,before);
});
test("alternative finder respects active staff, business windows and later schedule changes",()=>{
 const f=fixture(),request="Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address;
 f.state.moduleRecords["Funcionários"][0].status="Em férias";
 let p=inbound(f,"a",request,0);
 assert.equal(p.key,"proar-ia:no-slot");assert.doesNotMatch(p.reply,/às \d{2}:\d{2}/);
 const g=fixture();g.state.serviceOrders.push({id:"BUSY",customerId:"OTHER",tech:"TÉCNICO FICTÍCIO",techId:"T1",date:"2026-12-28",time:"08:00",status:"Agendada",estimatedDurationMinutes:480});
 p=inbound(g,"a",request,0);accepted(g,"a",p,1);
 g.state.serviceOrders.push({id:"NEW",customerId:"OTHER2",tech:"TÉCNICO FICTÍCIO",techId:"T1",date:"2026-12-29",time:"08:00",status:"Agendada",estimatedDurationMinutes:480});
 const result=inbound(g,"b","29/12 às 08h",2);
 assert.equal(result.key,"proar-ia:no-slot");assert.equal(result.offer,undefined);assert.doesNotMatch(result.reply,/29\/12\/2026 às 08:00/);assert.match(result.reply,/30\/12\/2026/);
});

test("numbered alternative choice selects a fresh offer, not a confirmed booking",()=>{
 const f=fixture();f.state.serviceOrders.push({id:"BUSY",customerId:"OTHER",tech:"TÉCNICO FICTÍCIO",techId:"T1",date:"2026-12-28",time:"08:00",status:"Agendada",estimatedDurationMinutes:480});
 const p=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);
 assert.equal(p.key,"proar-ia:no-slot");assert.equal(p.alternatives.length,2);assert.equal(p.offer,undefined);
 accepted(f,"a",p,1);const before=structuredClone(f.chat);
 for(const [choice,date] of [["1","2026-12-29"],["primeira opção","2026-12-29"],["2","2026-12-30"],["segunda opção","2026-12-30"]]){
  f.chat=structuredClone(before);
  const selected=inbound(f,"b",choice,2);assert.equal(selected.key,"proar-ia:offer");assert.equal(selected.offer.date,date);
  assert.equal(confirmedOffer(f.chat,"b",account,now(2)),null);
  assert.equal(f.state.serviceOrders.length,1);
 }
 for(const extra of [{status:"unknown"},{deliveryStatus:"failed"},{origin:{...origin,accountNumber:"5517999995555"}},{autonomousAlternatives:undefined},{providerMessageId:undefined}]){
  f.chat=structuredClone(before);Object.assign(f.chat.messages.at(-1),extra);
  assert.equal(inbound(f,"b","1",2),null);
 }
 f.chat=structuredClone(before);
 assert.equal(inbound(f,"b","1",1202),null);
});

test("automated scheduling requires explicit service mapping and a qualified available employee",()=>{
 const request="Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address;
 const unmapped=fixture();delete unmapped.settings.autonomous.serviceQualifications;
 const pending=inbound(unmapped,"a",request,0);assert.equal(pending.key,"proar-ia:competency-review");assert.equal(pending.handoff,true);assert.equal(pending.offer,undefined);
 const quote=fixture();delete quote.settings.autonomous.serviceQualifications;
 assert.equal(inbound(quote,"a","Qual o valor de higienização 12.000 BTUs?",0).key,"proar-ia:price");
 const f=fixture();
 f.state.moduleRecords["Funcionários"].push({id:"T2",name:"AAA NÃO QUALIFICADO",employeeRole:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"16:00",serviceCompetencies:["Instalação / infraestrutura"]});
 const p=inbound(f,"a",request,0);assert.equal(p.offer.employeeId,"T1");assert.equal(p.offer.serviceType,"Higienização");
 accepted(f,"a",p,1);inbound(f,"b","Confirmo",2);
 f.state.moduleRecords["Funcionários"][0].serviceCompetencies=[];
 assert.throws(()=>prepareConfirmedAutonomousBooking(f.state,f.settings,f.chat,p.offer,now(2)),/Competência do técnico/);
 assert.equal(f.state.serviceOrders.length,0);
 const g=fixture();const q=inbound(g,"a",request,0);accepted(g,"a",q,1);inbound(g,"b","Confirmo",2);
 g.settings.autonomous.serviceQualifications=[{serviceId:"S1",serviceType:"Instalação / infraestrutura"}];
 assert.throws(()=>prepareConfirmedAutonomousBooking(g.state,g.settings,g.chat,q.offer,now(2)),/Competência exigida/);
 assert.equal(g.state.serviceOrders.length,0);
});
test("missing capability and duplicate employee identity do not silently assign technicians",()=>{
 const request="Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address;
 for(const change of ["empty","wrong","duplicate"]){const f=fixture(),staff=f.state.moduleRecords["Funcionários"];
  if(change==="empty")staff[0].serviceCompetencies=[];
  if(change==="wrong")staff[0].serviceCompetencies=["Manutenção corretiva"];
  if(change==="duplicate")staff.push({...staff[0],id:"DUPLICATE"});
  const result=inbound(f,"a",request,0);assert.equal(result.offer,undefined);assert.equal(result.key,"proar-ia:no-slot");
 }
});

function rescheduleFixture(){
 const f=fixture();
 const old=inbound(f,"first","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);accepted(f,"first",old,1);inbound(f,"first-confirm","Confirmo",2);
 const prepared=prepareConfirmedAutonomousBooking(f.state,f.settings,f.chat,old.offer,now(2));
 f.state=prepared.next;f.chat.orderId=prepared.record.id;
 f.chat.messages.push({id:"local:first-confirm",direction:"out",actor:"local-assistant",assistantReplyKey:"proar-ia:booked",status:"accepted",text:"Agendamento confirmado.",at:now(3).toISOString(),origin});
 delete f.chat.autonomousOffer;
 f.settings.autonomous.rescheduleEnabled=true;
 return {f,orderId:prepared.record.id,request:"REAGENDAR "+prepared.record.id+" | 29/12/2026 | 10:00 | "+address};
}
test("reschedule pilot offers a new slot only for exact existing booking and confirms the same OS once",()=>{
 const {f,orderId,request}=rescheduleFixture(),before=structuredClone(f.state);
 const plan=inbound(f,"move",request,4);
 assert.equal(plan.key,"proar-ia:offer");assert.equal(plan.offer.kind,"reschedule");assert.equal(plan.offer.orderId,orderId);assert.match(plan.reply,/CONFIRMO O REAGENDAMENTO/);assert.deepEqual(f.state,before);
 accepted(f,"move",plan,5);inbound(f,"move-confirm","Confirmo o reagendamento",6);
 const offer=confirmedOffer(f.chat,"move-confirm",account,now(6));
 assert.ok(offer);assert.equal(offer.kind,"reschedule");
 const changed=prepareConfirmedAutonomousBooking(f.state,f.settings,f.chat,offer,now(6));
 assert.equal(changed.next.serviceOrders.length,1);assert.equal(changed.record.id,orderId);assert.equal(changed.record.date,"2026-12-29");assert.equal(changed.record.time,"10:00");assert.equal(changed.record.total,before.serviceOrders[0].total);assert.equal(changed.record.customerId,before.serviceOrders[0].customerId);assert.deepEqual(f.state,before);
 assert.equal(prepareConfirmedAutonomousBooking(changed.next,f.settings,f.chat,offer,now(7)).replay,true);
 assert.equal(persistedAutonomousBooking(changed.next.serviceOrders,offer).id,orderId);
 const native=prepareOperationalState(f.state,changed.next,{username:"proar-ia",displayName:"ProAR IA",can:permission=>permission==="os.editar"},now(6).toISOString());
 assert.equal(native.serviceOrders.length,1);assert.equal(persistedAutonomousBooking(native.serviceOrders,offer)?.id,orderId);
});
test("rescheduling is off by default and blocks wrong address, changed original OS or disabled pilot",()=>{
 const disabled=rescheduleFixture();delete disabled.f.settings.autonomous.rescheduleEnabled;assert.equal(inbound(disabled.f,"move",disabled.request,4),null);
 const wrong=rescheduleFixture();assert.equal(inbound(wrong.f,"move",wrong.request.replace(address,"Outro endereço 555"),4).handoff,true);
 const stale=rescheduleFixture(),p=inbound(stale.f,"move",stale.request,4);accepted(stale.f,"move",p,5);inbound(stale.f,"move-confirm","Confirmo o reagendamento",6);
 stale.f.state.serviceOrders[0].time="09:00";
 assert.throws(()=>prepareConfirmedAutonomousBooking(stale.f.state,stale.f.settings,stale.f.chat,p.offer,now(6)),/OS original mudou/);
 assert.equal(stale.f.state.serviceOrders.length,1);
});

test("waitlist requires an explicit response to accepted same-account offer; no OS or duplicate task",()=>{
 const make=()=>{
  const f=fixture();f.settings.autonomous.waitlistEnabled=true;
  f.state.serviceOrders.push({id:"BLOCK",customerId:"OTHER",tech:"TÉCNICO FICTÍCIO",techId:"T1",date:"2026-12-28",time:"08:00",status:"Agendada",estimatedDurationMinutes:480});
  const p=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);
  assert.equal(p.key,"proar-ia:no-slot");assert.match(p.reply,/QUERO ENTRAR NA LISTA DE ESPERA/);accepted(f,"a",p,1);return f;
 };
 const f=make(),p=inbound(f,"b","QUERO ENTRAR NA LISTA DE ESPERA",2);
 assert.equal(p.key,"proar-ia:waitlist");assert.equal(p.waitlistTask.sourceRule,"agenda-waitlist");assert.match(p.waitlistTask.note,/28\/12\/2026 às 08:00/);assert.equal(f.state.serviceOrders.length,1);assert.equal(p.offer,undefined);
 for(const invalid of ["sim","QUERO ENTRAR NA LISTA DE ESPERA"]){
  const g=make();if(invalid.startsWith("QUERO"))g.chat.messages.at(-1).origin={...origin,accountNumber:"5517999998888"};
  assert.ok(!inbound(g,"b",invalid,2)?.waitlistTask);
 }
 const h=make();h.settings.autonomous.waitlistEnabled=false;assert.ok(!inbound(h,"b","QUERO ENTRAR NA LISTA DE ESPERA",2)?.waitlistTask);
 const i=make();i.chat.followUpTask=p.waitlistTask;assert.equal(inbound(i,"b","QUERO ENTRAR NA LISTA DE ESPERA",2).key,"proar-ia:waitlist-review");
 const j=make();j.state.serviceOrders=[];const offer=inbound(j,"b","QUERO ENTRAR NA LISTA DE ESPERA",2);assert.equal(offer.key,"proar-ia:offer");assert.equal(offer.waitlistTask,undefined);
});

test("additional account price, exact offer and ERP proof remain isolated; default planner cannot reply on extra channel",()=>{
 const f=fixture(),extraOrigin={...origin,channel:"2",instance:"fixture-extra"},text="Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address;
 f.chat.channelId="2";f.settings.botTestPhone=phone;
 f.chat.messages.push({id:"a",direction:"in",text,at:now(1).toISOString(),origin:extraOrigin});
 assert.equal(planAutonomousReply(f.state,f.settings,f.chat,"a",account,now(1)),null);
 const p=planAutonomousReply(f.state,f.settings,f.chat,"a",account,now(1),"2");
 assert.equal(p.key,"proar-ia:offer");assert.equal(p.offer.channel,"2");
 accepted(f,"a",p,2,{origin:extraOrigin});
 f.chat.messages.push({id:"b",direction:"in",text:"Confirmo o agendamento",at:now(3).toISOString(),origin:extraOrigin});
 const valid=confirmedOffer(f.chat,"b",account,now(3));assert.equal(valid.id,p.offer.id);
 const prepared=prepareConfirmedAutonomousBooking(f.state,f.settings,f.chat,valid,now(3));
 assert.equal(prepared.record.autonomousOriginChannel,"2");assert.equal(prepared.record.autonomousOriginAccount,account);assert.equal(prepared.record.autonomousOriginInstance,"fixture-extra");
 assert.ok(persistedAutonomousBooking(prepared.next.serviceOrders,valid));assert.equal(persistedAutonomousBooking(prepared.next.serviceOrders,{...valid,channel:"3"}),null);
 assert.equal(sameAutonomousOffer(valid,{...valid,channel:"3"}),false);
 const wrong=structuredClone(f.chat);wrong.channelId="3";wrong.messages=wrong.messages.map(m=>({...m,origin:{...extraOrigin,channel:"3"}}));
 assert.equal(confirmedOffer(wrong,"b",account,now(3)),null);
 assert.throws(()=>prepareConfirmedAutonomousBooking(f.state,f.settings,wrong,valid,now(3)),/Configuração/);
 assert.deepEqual(f.state.serviceOrders,[]);
});

import {checkAgendaWaitlist,recordAgendaWaitlistCheck,planWaitlistOffer,reserveWaitlistOffer,waitlistOfferStillAllowed,finishWaitlistOffer} from "../lib/proar-agenda-waitlist.ts";
test("periodic waitlist observes freed exact slot and creates one internal alert, without reservation",()=>{
 const f=fixture();f.settings.autonomous.waitlistEnabled=true;f.settings.botTestPhone=phone;
 f.state.serviceOrders.push({id:"BLOCK",customerId:"OTHER",tech:"TÉCNICO FICTÍCIO",techId:"T1",date:"2026-12-28",time:"08:00",status:"Agendada",estimatedDurationMinutes:480});
 const a=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);accepted(f,"a",a,1);
 const b=inbound(f,"b","QUERO ENTRAR NA LISTA DE ESPERA",2);accepted(f,"b",b,3,{deliveryStatus:"delivered"});f.chat.followUpTask=b.waitlistTask;
 assert.equal(checkAgendaWaitlist(f.state,f.settings,f.chat,origin,now(4)).status,"waiting");
 f.state.serviceOrders=[];
 const slot=checkAgendaWaitlist(f.state,f.settings,f.chat,origin,now(5));
 assert.equal(slot.status,"available");assert.equal(slot.date,"2026-12-28");assert.equal(slot.time,"08:00");assert.equal(f.state.serviceOrders.length,0);
 const updated=recordAgendaWaitlistCheck(f.chat,slot);
 assert.equal(updated.messages.at(-1).direction,"event");assert.equal(updated.followUpTask.waitlistCheck.status,"available");assert.equal(recordAgendaWaitlistCheck(updated,slot),null);
 assert.equal(checkAgendaWaitlist(f.state,f.settings,{...f.chat,optOut:true},origin,now(6)),null);
 assert.equal(checkAgendaWaitlist(f.state,f.settings,f.chat,{...origin,instance:"other"},now(6)),null);
 const changed=structuredClone(f.chat);changed.messages.push({id:"later",direction:"in",text:"Não quero esse dia",origin,at:now(6).toISOString()});
 assert.equal(checkAgendaWaitlist(f.state,f.settings,changed,origin,now(7)).status,"review");
 f.state.moduleRecords.Serviços[0].value=200;
 assert.equal(checkAgendaWaitlist(f.state,f.settings,f.chat,origin,now(8)).status,"review");
});

test("one-time waitlist offer is opt-in, exact and never reserves before new confirmation",()=>{
 const f=fixture();f.settings.autonomous.waitlistEnabled=true;f.settings.autonomous.waitlistNotifyEnabled=true;f.settings.botTestPhone=phone;
 f.state.serviceOrders.push({id:"BLOCK",customerId:"OTHER",tech:"TÉCNICO FICTÍCIO",techId:"T1",date:"2026-12-28",time:"08:00",status:"Agendada",estimatedDurationMinutes:480});
 const a=inbound(f,"a","Agendar higienização 12.000 BTUs dia 28/12 às 08h, "+address,0);accepted(f,"a",a,1);
 const b=inbound(f,"b","QUERO ENTRAR NA LISTA DE ESPERA E RECEBER UM AVISO",2);accepted(f,"b",b,3,{deliveryStatus:"delivered"});f.chat.followUpTask=b.waitlistTask;delete f.chat.autonomousOffer;
 assert.equal(b.waitlistTask.agendaWaitlist.notifyOnce,true);f.state.serviceOrders=[];
 const p=planWaitlistOffer(f.state,f.settings,f.chat,origin,now(5));assert.ok(p);assert.match(p.text,/Ainda não está reservado/);assert.equal(f.state.serviceOrders.length,0);
 const legacy=structuredClone(f.chat);delete legacy.followUpTask.agendaWaitlist.notifyOnce;assert.equal(planWaitlistOffer(f.state,f.settings,legacy,origin,now(5)),null);
 const reserved=reserveWaitlistOffer(f.chat,p,origin,now(5));assert.ok(reserved);assert.equal(planWaitlistOffer(f.state,f.settings,reserved,origin,now(6)),null);
 assert.equal(waitlistOfferStillAllowed(f.state,f.settings,reserved,p,origin,now(6)),true);
 assert.equal(waitlistOfferStillAllowed(f.state,f.settings,{...reserved,optOut:true},p,origin,now(6)),false);
 const limited=finishWaitlistOffer(reserved,p,origin,"unknown",undefined,now(7));assert.equal(limited.followUpTask.waitlistOfferOutcome,"unknown");assert.equal(planWaitlistOffer(f.state,f.settings,limited,origin,now(8)),null);
 const delivered=finishWaitlistOffer(reserved,p,origin,"accepted","provider-offer",now(7));assert.equal(delivered.followUpTask.status,"Concluída");
 f.chat=delivered;inbound(f,"c","Confirmo o agendamento",8);assert.equal(confirmedOffer(f.chat,"c",account,now(8))?.id,p.offer.id);
 const result=prepareConfirmedAutonomousBooking(f.state,f.settings,f.chat,p.offer,now(8));assert.equal(result.next.serviceOrders.length,1);assert.equal(f.state.serviceOrders.length,0);
});

test("parcelamento parte da cotação entregue e condição autorizada, sem cobrança ou OS",()=>{
 const setup=()=>{
  const f=fixture();f.settings.botTestPhone=phone;f.settings.autonomous.selfServiceEnabled=true;
  f.settings.profile={commercialPaymentPolicies:[{table:"Padrão",method:"Cartão de crédito",installments:10,adjustmentBps:1000,enabled:true}]};
  const p=inbound(f,"price","Qual o valor de higienização 12.000 BTUs?",0);assert.equal(p.key,"proar-ia:price");accepted(f,"price",p,1,{deliveryStatus:"delivered"});
  return f;
 };
 const f=setup(),p=inbound(f,"payment","E esse valor você parcela?",2);
 assert.equal(p.key,"proar-ia:self-installments");assert.match(p.reply,/198,00/);assert.match(p.reply,/10× R\$\s*19,80/);assert.equal(f.state.serviceOrders.length,0);
 for(const mutate of [g=>{g.state.moduleRecords.Serviços[0].value=190},g=>{g.chat.messages.at(-1).deliveryStatus="failed"},g=>{g.chat.messages.at(-1).actor="WhatsApp Web"},g=>{g.settings.profile.commercialPaymentPolicies[0].enabled=false}]){
  const g=setup();mutate(g);const plan=inbound(g,"payment","Parcela em 10x?",2);assert.equal(plan.key,"proar-ia:self-installments-review");assert.doesNotMatch(plan.reply,/198,00|19,80/);
 }
 const g=setup();assert.equal(inbound(g,"payment","Parcela em 5x?",2).key,"proar-ia:self-installments-review");
});
