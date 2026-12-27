import test from "node:test";
import assert from "node:assert/strict";
import {validateAutonomousConfig} from "../lib/proar-autonomous-config.ts";
import {autonomousAllowed,planAutonomousReply,confirmedOffer,prepareConfirmedAutonomousBooking} from "../lib/proar-autonomous-plan.ts";
const company="a",phone="5517999990000",account="551721222806",eventId="event-one",time="2026-12-26T20:00:00Z",now=new Date(time);
const origin={channel:"principal",instance:"principal",accountNumber:account};
const settings={companyId:company,botEnabled:true,botActivatedAt:"2026-12-26T19:00:00Z",botTestPhone:phone,autonomous:{enabled:true,bookingEnabled:true,table:"Padrão",serviceIds:["S1"],serviceQualifications:[{serviceId:"S1",serviceType:"Higienização"}]},businessHours:[{day:1,opens:"08:00",closes:"18:00"}]};
const state={customers:[{id:"C1",name:"MARIA",phone,status:"Ativo",address:"Rua São Pedro, 123, Mirassol"}],serviceOrders:[],moduleRecords:{Serviços:[{id:"S1",name:"HIGIENIZAÇÃO 12.000 BTUS",value:180,status:"Ativo",estimatedMinutes:60}],Funcionários:[{id:"T1",name:"KAIO",employeeRole:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"18:00",serviceCompetencies:["Higienização"]}]}};
const chat=text=>({companyId:company,phone,sector:"Comercial",stage:"Novo contato",botPaused:false,optOut:false,assignee:"",messages:[{id:eventId,direction:"in",text,at:time,origin}]});
test("settings disabled by default and require service allowlist",()=>{
 assert.equal(validateAutonomousConfig(undefined).enabled,false);
 assert.throws(()=>validateAutonomousConfig({table:"Padrão",enabled:true,serviceIds:[]}),/serviços/);
 assert.equal(validateAutonomousConfig({table:"Padrão",enabled:true,bookingEnabled:true,serviceIds:["S1"]}).bookingEnabled,true);
});
test("automatic price only for authorized unambiguous service with current valid table",()=>{
 const c=chat("Qual o valor da higienização 12.000 BTUs?");
 const p=planAutonomousReply(state,settings,c,eventId,account,now);
 assert.equal(p.key,"proar-ia:price");assert.match(p.reply,/180,00/);
 assert.equal(planAutonomousReply(state,{...settings,botTestPhone:"5517999998888"},c,eventId,account,now),null);
 assert.equal(planAutonomousReply(state,settings,{...c,assignee:"Bruna"},eventId,account,now),null);
 assert.equal(planAutonomousReply(state,settings,{...c,optOut:true},eventId,account,now),null);
 const other={...settings,autonomous:{...settings.autonomous,table:"Empresas"}};
 assert.equal(planAutonomousReply(state,other,c,eventId,account,now).key,"proar-ia:review");
 const ambiguous={...state,moduleRecords:{...state.moduleRecords,Serviços:[...state.moduleRecords.Serviços,{...state.moduleRecords.Serviços[0],id:"S2"}]}};
 assert.equal(planAutonomousReply(ambiguous,settings,c,eventId,account,now).key,"proar-ia:review");
});
test("offer requires exact registered address, active technician and known date, never writes the state",()=>{
 const incomplete=chat("Agendar higienização 12.000 BTUs segunda-feira");
 assert.equal(planAutonomousReply(state,settings,incomplete,eventId,account,now).key,"proar-ia:schedule-info");
 const c=chat("Agendar higienização 12.000 BTUs segunda-feira às 08h, Rua São Pedro, 123, Mirassol");
 const result=planAutonomousReply(state,settings,c,eventId,account,now);
 assert.equal(result.key,"proar-ia:offer");assert.match(result.reply,/Ainda não está reservado/);assert.equal(result.offer.date,"2026-12-28");assert.equal(result.offer.time,"08:00");assert.equal(state.serviceOrders.length,0);
 const blocked={...state,moduleRecords:{...state.moduleRecords,Funcionários:[{...state.moduleRecords.Funcionários[0],status:"Em férias"}]}};
 assert.equal(planAutonomousReply(blocked,settings,c,eventId,account,now).key,"proar-ia:no-slot");
});
test("only exact confirmed accepted offer creates one OS; stale or conflicting reservation is blocked",()=>{
 const c=chat("Agendar higienização 12.000 BTUs segunda-feira às 08h, Rua São Pedro, 123, Mirassol");
 const {offer}=planAutonomousReply(state,settings,c,eventId,account,now);
 const sent={id:"local:"+eventId,direction:"out",actor:"local-assistant",assistantReplyKey:"proar-ia:offer",status:"accepted",providerMessageId:"sent",at:"2026-12-26T20:00:01Z",origin};
 const reply={id:"confirm",direction:"in",text:"CONFIRMAR AGENDAMENTO "+offer.id,at:"2026-12-26T20:01:00Z",origin};
 const confirmed={...c,autonomousOffer:offer,messages:[...c.messages,sent,reply]};
 assert.equal(confirmedOffer(confirmed,"confirm",account,new Date(reply.at)).id,offer.id);
 assert.equal(confirmedOffer({...confirmed,messages:[...c.messages,{...sent,status:"unknown",providerMessageId:undefined},reply]},"confirm",account,new Date(reply.at)),null);
 const p=prepareConfirmedAutonomousBooking(state,settings,confirmed,offer,new Date(reply.at));assert.equal(p.record.status,"Cliente confirmado");assert.equal(p.next.serviceOrders.length,1);assert.equal(state.serviceOrders.length,0);
 assert.equal(prepareConfirmedAutonomousBooking(p.next,settings,confirmed,offer,new Date(reply.at)).replay,true);
 const occupied={...state,serviceOrders:[{id:"OTHER",customerId:"someone",tech:"KAIO",techId:"T1",date:offer.date,time:offer.time,status:"Agendada",estimatedDurationMinutes:60}]};
 assert.throws(()=>prepareConfirmedAutonomousBooking(occupied,settings,confirmed,offer,new Date(reply.at)),/Horário/);
 assert.equal(confirmedOffer(confirmed,"confirm",account,new Date(now.getTime()+21*60000)),null);
});

test("explicit catalog title disambiguates overlapping services without guessing from an allowlist",()=>{
 const specific={...state.moduleRecords.Serviços[0],name:"HIGIENIZAÇÃO SPLIT 12.000 BTUS",value:200};
 const broader={...specific,id:"S2",name:"HIGIENIZAÇÃO SPLIT 9.000/12.000 BTUS",value:260};
 const modified={...state,moduleRecords:{...state.moduleRecords,Serviços:[specific,broader]}};
 const explicit=chat("Qual o valor de HIGIENIZAÇÃO SPLIT 12.000 BTUS?");
 const plan=planAutonomousReply(modified,settings,explicit,eventId,account,now);
 assert.equal(plan.key,"proar-ia:price");assert.match(plan.reply,/200,00/);
 assert.equal(planAutonomousReply(modified,settings,chat("Qual o valor da higienização 12.000 BTUs?"),eventId,account,now).key,"proar-ia:review");
 assert.equal(planAutonomousReply(modified,settings,chat("Qual o valor de HIGIENIZAÇÃO SPLIT 9.000/12.000 BTUS?"),eventId,account,now).key,"proar-ia:review");
 const duplicate={...modified,moduleRecords:{...modified.moduleRecords,Serviços:[specific,broader,{...specific,id:"S3",value:250}]}};
 assert.equal(planAutonomousReply(duplicate,settings,explicit,eventId,account,now).key,"proar-ia:review");
 const inactive={...modified,moduleRecords:{...modified.moduleRecords,Serviços:[{...specific,status:"Inativo"},broader]}};
 assert.equal(planAutonomousReply(inactive,settings,explicit,eventId,account,now).key,"proar-ia:review");
 const schedule=chat("Agendar HIGIENIZAÇÃO SPLIT 12.000 BTUS dia 28/12/2026 às 08h, Rua São Pedro, 123, Mirassol");
 assert.equal(planAutonomousReply(modified,settings,schedule,eventId,account,now).key,"proar-ia:offer");
});
