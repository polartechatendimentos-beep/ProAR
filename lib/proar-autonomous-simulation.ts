import type {ActionState} from "./chatdesk-actions.ts";
import type {ChatConversation,LocalChatSettings,ChatMessage} from "./chatdesk-local.ts";
import {resolveBudgetUnitPrice,type BudgetPriceTable,type ProductTablePrices} from "./pdv-price-tables.ts";
import {validateAutonomousConfig,autonomousServiceType} from "./proar-autonomous-config.ts";
import {planAutonomousReply,confirmedOffer,prepareConfirmedAutonomousBooking} from "./proar-autonomous-plan.ts";
import {agendaToday,shiftAgendaDate} from "./agenda-calendar.ts";
type Row=Record<string,unknown>;
const fold=(v:unknown)=>String(v??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
// Same exact-title normalization as the reply planner, including punctuation.
const titleKey=(name:unknown)=>fold(name).replace(/[^a-z0-9]+/g," ").trim();
export type CatalogBlockReason="invalid_record"|"inactive"|"missing_price"|"duplicate_id"|"duplicate_title";
export function autonomousServiceOption(row:Row,table:BudgetPriceTable){
 const id=typeof row.id==="string"?row.id:"",name=typeof row.name==="string"?row.name.trim():"";
 const active=/^ativ[oa]$/.test(fold(row.status));
 const resolved=resolveBudgetUnitPrice({value:typeof row.value==="number"?row.value:undefined,tablePrices:row.tablePrices as ProductTablePrices},table);
 const validPrice=Number.isFinite(resolved.price)&&resolved.price>0&&resolved.price<=10_000_000&&Math.abs(Math.round(resolved.price*100)-resolved.price*100)<1e-6&&(table==="Padrão"||resolved.rule==="Tabela "+table);
 const duration=Number(row.estimatedMinutes);
 const validDuration=Number.isInteger(duration)&&duration>=15&&duration<=480;
 const validRecord=Boolean(id&&id.length<=100&&!/[\r\n|]/.test(id)&&id.trim()===id&&titleKey(name));
 const blockReason:CatalogBlockReason|null=!validRecord?"invalid_record":!active?"inactive":!validPrice?"missing_price":null;
 const selectable=blockReason===null;
 return {id,name:name||"(sem descrição)",active,price:validPrice?resolved.price:null,duration:validDuration?duration:null,selectable,bookingReady:selectable&&validDuration,blockReason};
}
export function autonomousServiceOptions(rows:Row[],table:BudgetPriceTable){
 const counts=new Map<string,number>(),titles=new Map<string,number>();for(const row of rows){const id=String(row.id??""),title=titleKey(row.name);counts.set(id,(counts.get(id)||0)+1);if(title)titles.set(title,(titles.get(title)||0)+1);}
 return rows.filter(row=>typeof row.id==="string"&&row.id.length>0).map(row=>{const option=autonomousServiceOption(row,table);const blockReason:CatalogBlockReason|null=counts.get(option.id)!==1?"duplicate_id":(titles.get(titleKey(row.name))??0)>1?"duplicate_title":option.blockReason;return {...option,blockReason,selectable:blockReason===null,bookingReady:blockReason===null&&option.duration!==null};}).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
}
export const simulationScenarios=["preco","agendamento","confirmacao","ocupado","horario_alterado","confirmacao_repetida","os_cancelada","humano","optout"] as const;
export type SimulationScenario=typeof simulationScenarios[number];
const address="Rua Simulação, 123, Cidade Fictícia";
export function simulateAutonomousService(rows:Row[],rawConfig:unknown,serviceId:string,scenario:SimulationScenario,now=new Date()){
 if(!simulationScenarios.includes(scenario))throw Error("Cenário inválido.");
 const config=validateAutonomousConfig(rawConfig);
 if(!config.serviceIds.includes(serviceId))throw Error("Selecione o serviço no catálogo antes de simular.");
 const options=autonomousServiceOptions(rows,config.table),matches=options.filter(o=>o.id===serviceId);
 if(matches.length!==1||!matches[0].selectable)throw Error("Serviço sem preço vigente ou cadastro válido.");
 const chosen=matches[0],serviceType=autonomousServiceType(config,serviceId);
 const companyId="simulation-only",phone="5517999990000",accountNumber="551721222806",origin={channel:"principal" as const,instance:"simulation-only",accountNumber},at=now.toISOString();
 let date=shiftAgendaDate(agendaToday(now),1);
 while([0,6].includes(new Date(date+"T12:00:00Z").getUTCDay()))date=shiftAgendaDate(date,1);
 const scheduling=scenario!=="preco"&&scenario!=="humano"&&scenario!=="optout";
 const message=scheduling?"Agendar "+chosen.name+" dia "+date.split("-").reverse().join("/")+" às 08h, "+address:"Qual o valor de "+chosen.name+"?";
 const eventId="simulation-in";
 const projected:ActionState={customers:[{id:"SIM-C",name:"CLIENTE FICTÍCIO",phone,address,status:"Ativo"}],serviceOrders:scenario==="ocupado"?[{id:"SIM-BLOCK",customerId:"OTHER",tech:"TÉCNICO FICTÍCIO",techId:"SIM-T",date,time:"08:00",status:"Agendada",estimatedDurationMinutes:480}]:[],moduleRecords:{Serviços:structuredClone(rows),Funcionários:[{id:"SIM-T",name:"TÉCNICO FICTÍCIO",employeeRole:"Técnico",status:"Ativo",workdayStart:"08:00",workdayEnd:"16:00",serviceCompetencies:serviceType?[serviceType]:[]}]}};
 const settings:LocalChatSettings={companyId,revision:1,companyName:"Empresa fictícia",greeting:"",botEnabled:true,botActivatedAt:at,botTestPhone:phone,autonomous:{...config,enabled:true,bookingEnabled:scheduling},businessHours:[1,2,3,4,5].map(day=>({day,opens:"08:00",closes:"16:00"}))};
 const chat:ChatConversation={companyId,phone,name:"CLIENTE FICTÍCIO",sector:"Comercial",stage:"Novo contato",assignee:scenario==="humano"?"Operador fictício":"",revision:1,botPaused:false,optOut:scenario==="optout",messages:[{id:eventId,direction:"in",text:message,at,origin}],requests:[],updatedAt:at};
 const plan=planAutonomousReply(projected,settings,chat,eventId,accountNumber,now);
 let confirmation:string|null=null,confirmationRequest:string|null=null,simulatedOrders:number|null=null;
 let result=plan?.key??"bloqueado",handoff=plan?.handoff??false;
 const confirmationScenario=["confirmacao","horario_alterado","confirmacao_repetida","os_cancelada"].includes(scenario);
 if(confirmationScenario&&plan?.offer){
  const sent:ChatMessage={id:"local:"+eventId,direction:"out",text:plan.reply,actor:"local-assistant",assistantReplyKey:"proar-ia:offer",status:"accepted",providerMessageId:"simulation-accepted",at:new Date(now.getTime()+1000).toISOString(),origin};
  const inbound:ChatMessage={id:"simulation-confirm",direction:"in",text:"Confirmo o agendamento",at:new Date(now.getTime()+2000).toISOString(),origin};
  confirmationRequest=inbound.text;
  const replyChat={...chat,autonomousOffer:plan.offer,messages:[...chat.messages,sent,inbound]};
  const when=new Date(inbound.at),offer=confirmedOffer(replyChat,inbound.id,accountNumber,when);
  if(offer){
   // All changes below affect only the isolated simulation state, not the catalog or ERP.
   if(scenario==="horario_alterado")projected.serviceOrders.push({id:"SIM-CONFLICT",customerId:"OTHER",tech:"TÉCNICO FICTÍCIO",techId:offer.employeeId,date:offer.date,time:offer.time,status:"Agendada",estimatedDurationMinutes:offer.duration});
   let current=projected,bookingPrepared=false;
   try{
    const booking=prepareConfirmedAutonomousBooking(current,settings,replyChat,offer,when);
    current=booking.next;bookingPrepared=true;
    if(scenario==="horario_alterado"){
     result="simulacao:revisar";confirmation="A simulação aceitou um horário ocupado. Revise antes de ativar.";simulatedOrders=current.serviceOrders.filter(r=>r.autonomousOfferId===offer.id).length;handoff=true;
    }else if(scenario==="os_cancelada"){
     current=structuredClone(current);
     const row=current.serviceOrders.find(r=>r.id===booking.record.id);
     if(row)row.status="Cancelada";
     prepareConfirmedAutonomousBooking(current,settings,replyChat,offer,when);
     // Unexpectedly accepted cancellation: do not report a passed check.
     result="simulacao:revisar";confirmation="A simulação não bloqueou a OS cancelada. Revise antes de ativar.";handoff=true;
    }else if(scenario==="confirmacao_repetida"){
     const retry=prepareConfirmedAutonomousBooking(current,settings,replyChat,offer,when);
     simulatedOrders=retry.next.serviceOrders.filter(r=>r.autonomousOfferId===offer.id).length;
     if(retry.replay&&simulatedOrders===1&&retry.record.id===booking.record.id){result="simulacao:sem-duplicidade";confirmation="Confirmação repetida: a mesma OS foi reconhecida; nenhuma segunda OS foi preparada.";}
     else{result="simulacao:revisar";confirmation="Não foi possível demonstrar a proteção contra duplicidade.";handoff=true;}
    }else{
     simulatedOrders=current.serviceOrders.filter(r=>r.autonomousOfferId===offer.id).length;
     confirmation=booking.record.status==="Cliente confirmado"?"Confirmação simulada: OS preparada apenas em memória, sem gravação.":null;
    }
   }catch{
    simulatedOrders=current.serviceOrders.filter(r=>r.autonomousOfferId===offer.id).length;
    result="proar-ia:booking-review";handoff=true;
    confirmation=scenario==="horario_alterado"?"Horário ocupado depois da oferta: confirmação bloqueada. Nenhuma OS nova foi preparada.":scenario==="os_cancelada"&&bookingPrepared?"OS cancelada antes da repetição: confirmação bloqueada. Nenhuma segunda OS foi preparada.":"Confirmação simulada bloqueada pela validação.";
   }
  }else{result="proar-ia:booking-review";confirmation="Oferta não confirmada; nenhuma OS foi preparada.";handoff=true;simulatedOrders=0;}
 }
 return {scenario,message,reply:plan?.reply??null,result,handoff,confirmation,confirmationRequest,simulatedOrders,notice:"SIMULAÇÃO: catálogo real da empresa; cliente, técnico e agenda fictícios. Não envia mensagens, não reserva horário e não grava OS. A ativação real permanece inalterada."};
}
