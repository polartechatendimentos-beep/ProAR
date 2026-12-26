import test from "node:test";
import assert from "node:assert/strict";
import {planAutonomousReply,confirmedOffer,prepareConfirmedAutonomousBooking,autonomousConfirmationKind} from "../lib/proar-autonomous-plan.ts";
const account="551721222806",phone="5517999990000",companyId="simulation-only",address="Rua Simulação, 123, Cidade Fictícia";
const origin={channel:"principal",instance:"simulation-only",accountNumber:account},start=Date.parse("2026-12-26T20:00:00Z");
const now=(offset=0)=>new Date(start+offset*1000);
const service={id:"S1",name:"HIGIENIZAÇÃO 12.000 BTUS",value:180,status:"Ativo",estimatedMinutes:60};
const fixture=()=>({state:{customers:[{id:"C1",name:"CLIENTE FICTÍCIO",phone,address,status:"Ativo"}],serviceOrders:[],moduleRecords:{Serviços:[{...service}],Funcionários:[{id:"T1",name:"TÉCNICO FICTÍCIO",employeeRole:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"16:00"}]}},settings:{companyId,revision:1,companyName:"Simulação",greeting:"",botEnabled:true,botActivatedAt:now().toISOString(),autonomous:{enabled:true,bookingEnabled:true,table:"Padrão",serviceIds:["S1"]},businessHours:[1,2,3,4,5].map(day=>({day,opens:"08:00",closes:"16:00"}))},chat:{companyId,phone,name:"CLIENTE FICTÍCIO",sector:"Comercial",stage:"Novo contato",assignee:"",revision:1,botPaused:false,optOut:false,messages:[],requests:[],updatedAt:now().toISOString()}});
function inbound(f,id,text,seconds,extra={}){
 f.chat.messages.push({id,direction:"in",text,at:now(seconds).toISOString(),origin,...extra});
 return planAutonomousReply(f.state,f.settings,f.chat,id,account,now(seconds));
}
function accepted(f,id,plan,seconds,extra={}){
 assert.ok(plan);
 f.chat.messages.push({id:"local:"+id,direction:"out",text:plan.reply,actor:"local-assistant",assistantReplyKey:plan.key,status:"accepted",providerMessageId:"synthetic-"+id,at:now(seconds).toISOString(),origin,...extra});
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
