import { agendaToday, validAgendaDate } from "./agenda-calendar.ts";
import { nextPmocDate, type PmocPlan } from "./technical-compliance.ts";

export type PmocVisitPlan = PmocPlan & {
  status?:string; customerId?:string; unitId?:string; sectorId?:string; roomId?:string;
  room?:string; plannedVisitOrderId?:string;
};
export type PmocVisitOrder = {
  id:string; client:string; customerId?:string; unit?:string; unitId?:string; sector?:string; sectorId?:string;
  room?:string; roomId?:string; date?:string; status?:string;
  pmocExecutions?:ReadonlyArray<{createdAt?:string;equipment?:string;services?:readonly string[]}>;
};
export type PmocVisitStatus = "Vencida"|"Remarcada"|"Sem histórico confirmável"|"Em dia";
const norm=(value?:string)=>(value||"").trim().normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const closed=(status?:string)=>/cancel|inativ|excluid|rascunho/.test(norm(status));
const verifiedDate=(value?:string)=>value&&validAgendaDate(value)?value:undefined;
const executionDate=(value?:string)=>{
  if(!value)return undefined;
  if(validAgendaDate(value))return value;
  if(!/^\d{4}-\d{2}-\d{2}T/.test(value))return undefined;
  const date=new Date(value);
  return Number.isFinite(date.getTime())?agendaToday(date):undefined;
};
const fieldMatches=(leftId?:string,rightId?:string,leftName?:string,rightName?:string)=>
  Boolean(leftId?leftId===rightId:!norm(leftName)||norm(leftName)===norm(rightName));

/** An explicit link is mandatory: a nearby date or an unrelated OS is not proof of a planned visit. */
export function pmocOrderFitsPlan(plan:PmocVisitPlan,order:PmocVisitOrder){
  if(!norm(plan.client)&&!plan.customerId)return false;
  if(plan.customerId?plan.customerId!==order.customerId:norm(plan.client)!==norm(order.client))return false;
  return fieldMatches(plan.unitId,order.unitId,plan.unit,order.unit)&&
    fieldMatches(plan.sectorId,order.sectorId,plan.sector,order.sector)&&
    fieldMatches(plan.roomId,order.roomId,plan.room,order.room)&&!closed(order.status);
}

export function pmocVisitAssessment(plan:PmocVisitPlan,orders:readonly PmocVisitOrder[],today:string) {
  if(!validAgendaDate(today)||/suspens|inativ|cancel|arquivad/.test(norm(plan.status)))return null;
  const start=verifiedDate(plan.startsAt),expires=verifiedDate(plan.expiresAt);
  const manual=verifiedDate(plan.lastServiceAt);
  const manualDate=manual&&manual<=today&&(!start||manual>=start)?manual:undefined;
  const linked=plan.plannedVisitOrderId?orders.find(order=>order.id===plan.plannedVisitOrderId&&pmocOrderFitsPlan(plan,order)):undefined;
  const plannedOn=verifiedDate(linked?.date);
  // Only explicitly registered PMOC execution on a concluded, linked OS is evidence.
  // Do not use OS status, appointment date or check-out alone as proof.
  const osEvidence=linked&&/concluid|finalizad|faturad|encerrad/.test(norm(linked.status))?
    (linked.pmocExecutions||[]).filter(item=>item.equipment?.trim()&&item.services?.some(service=>service.trim())).map(item=>executionDate(item.createdAt)).filter((date): date is string=>Boolean(date&&date<=today&&(!start||date>=start))).sort().at(-1):undefined;
  const lastConfirmed=[manualDate,osEvidence].filter((date):date is string=>Boolean(date)).sort().at(-1);
  const due=nextPmocDate({...plan,startsAt:start,lastServiceAt:lastConfirmed});
  if(expires&&due&&due>expires)return null; // Do not invent a visit after the plan ends.
  const late=Boolean(due&&due<today);
  const rescheduled=Boolean(late&&plannedOn&&plannedOn>=today&&(!expires||plannedOn<=expires)&&!osEvidence&&linked&&/agendad|programad|remarcad|confirmad/.test(norm(linked.status)));
  const status:PmocVisitStatus=rescheduled?"Remarcada":late?"Vencida":!lastConfirmed||!due?"Sem histórico confirmável":"Em dia";
  return {plan,linked,due,plannedOn,lastConfirmed,status,
    evidence: lastConfirmed ? osEvidence&&osEvidence>=lastConfirmed?"Execução registrada na OS":"Data informada no plano" : "Sem histórico confirmável",
  };
}

export function pmocVisitQueue(plans:readonly PmocVisitPlan[],orders:readonly PmocVisitOrder[],today:string) {
  const rank:Record<PmocVisitStatus,number>={Vencida:0,Remarcada:1,"Sem histórico confirmável":2,"Em dia":3};
  return plans.map(plan=>pmocVisitAssessment(plan,orders,today)).filter((item):item is NonNullable<typeof item>=>!!item)
    .sort((a,b)=>rank[a.status]-rank[b.status]||(a.due||"9999").localeCompare(b.due||"9999")||(a.plan.client||a.plan.name||"").localeCompare(b.plan.client||b.plan.name||"","pt-BR"));
}

/**
 * Dados para abrir a OS da próxima visita preventiva do plano (rascunho revisado pela pessoa).
 * Visita vencida é proposta para hoje; futura, para a data prevista.
 */
export function pmocVisitOrderSeed(plan:PmocVisitPlan,due:string|undefined,today:string){
  if(!validAgendaDate(today)||(!plan.customerId&&!norm(plan.client)))return null;
  const date=due&&validAgendaDate(due)&&due>today?due:today;
  const place=[plan.unit,plan.sector,plan.room].filter(Boolean).join(" • ");
  const equipment=plan.equipmentIds?.length?` Equipamentos do plano: ${plan.equipmentIds.length}.`:"";
  const dueText=due?` Prevista para ${due.split("-").reverse().join("/")}.`:"";
  return {
    customerId:plan.customerId,
    customerName:plan.client,
    date,
    serviceType:"Manutenção preventiva",
    priority:(due&&due<today?"Urgente":"Normal") as "Normal"|"Urgente",
    description:`Visita PMOC — ${plan.name||"plano de manutenção"} (${plan.periodicity}).${dueText}${place?` Local: ${place}.`:""}${equipment} Registrar a execução no PMOC ao concluir e vincular esta OS ao plano.`,
  };
}

/** Item 79: visitas sem OS vinculada que vencem até o fim do mês (ou já venceram). */
export function pmocMonthlyBatch(plans:readonly PmocVisitPlan[],orders:readonly PmocVisitOrder[],today:string){
  if(!validAgendaDate(today))return [];
  const [year,month]=today.split("-").map(Number);
  const monthEnd=new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
  return pmocVisitQueue(plans,orders,today)
    // Uma OS vinculada ainda aberta já cobre a visita; a concluída fecha o ciclo anterior e libera o próximo.
    .filter(item=>(!item.linked||/conclu|finaliz|faturad|encerrad/.test(norm(item.linked.status)))&&(item.due?item.due<=monthEnd:item.status!=="Em dia"))
    .map(item=>({plan:item.plan,seed:pmocVisitOrderSeed(item.plan,item.due,today)}))
    .filter((item):item is {plan:PmocVisitPlan;seed:NonNullable<ReturnType<typeof pmocVisitOrderSeed>>}=>Boolean(item.seed));
}
