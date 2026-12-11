import {pmocVisitAssessment,type PmocVisitPlan,type PmocVisitOrder} from "./pmoc-visit-monitor.ts";
import {validAgendaDate} from "./agenda-calendar.ts";
type Row=Record<string,unknown>;
const obj=(v:unknown):v is Row=>!!v&&typeof v==="object"&&!Array.isArray(v);
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const arr=(v:unknown)=>Array.isArray(v)?v.filter(obj):[];
const norm=(v:unknown)=>str(v).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const unique=(rows:Row[])=>{const counts=new Map<string,number>();for(const r of rows){const id=str(r.id);if(id)counts.set(id,(counts.get(id)??0)+1);}return counts;};
const periods=["Mensal","Bimestral","Trimestral","Semestral","Anual","Personalizada"] as const;
export const pmocBands=["overdue","rescheduled","today","upcoming","in_order","renewal","expired","review","inactive"] as const;
export type PmocBand=typeof pmocBands[number];
export type PmocReview={id:string;band:PmocBand;due?:string;expires?:string;linkedOrder?:string;lastConfirmed?:string;reason:string};
export function pmocAutomationReview(payload:unknown,today:string){
 if(!obj(payload)||!validAgendaDate(today)||!obj(payload.moduleRecords)||!Array.isArray(payload.moduleRecords.PMOC)||!Array.isArray(payload.serviceOrders))throw Error("Fonte PMOC indisponível.");
 const plans=arr(payload.moduleRecords.PMOC),orders=arr(payload.serviceOrders),customers=arr(payload.customers),pc=unique(plans),oc=unique(orders),cc=unique(customers);
 const rows:PmocReview[]=[];const seen=new Set<string>();
 for(const p of plans){
  const id=str(p.id);if(!id||id.length>200||seen.has(id))continue;seen.add(id);
  const add=(band:PmocBand,reason:string,extras:Partial<PmocReview>={})=>rows.push({id,band,reason,...extras});
  if(pc.get(id)!==1){add("review","Plano duplicado");continue;}
  if(/suspens|inativ|cancel|arquivad|encerrad/.test(norm(p.status))){add("inactive","Plano inativo ou suspenso");continue;}
  if(!["ativo","vigente","em andamento"].includes(norm(p.status))){add("review","Situação ativa não confirmada");continue;}
  const customerId=str(p.customerId),periodicity=periods.find(x=>x===p.periodicity);
  if(!customerId||cc.get(customerId)!==1){add("review","Cliente sem vínculo único");continue;}
  if(!periodicity){add("review","Periodicidade não reconhecida");continue;}
  const startsAt=str(p.startsAt),expiresAt=str(p.expiresAt),lastServiceAt=str(p.lastServiceAt);
  if((startsAt&&!validAgendaDate(startsAt))||(expiresAt&&!validAgendaDate(expiresAt))||(lastServiceAt&&!validAgendaDate(lastServiceAt))||(startsAt&&expiresAt&&expiresAt<startsAt)||(lastServiceAt&&lastServiceAt>today)){add("review","Datas do plano exigem conferência");continue;}
  if(expiresAt&&expiresAt<today){add("expired","Vigência encerrada; revisar renovação",{expires:expiresAt});continue;}
  const plannedVisitOrderId=str(p.plannedVisitOrderId);
  if(plannedVisitOrderId&&oc.get(plannedVisitOrderId)!==1){add("review","OS vinculada ausente ou duplicada");continue;}
  const plan:PmocVisitPlan={id,client:str(p.client),customerId,periodicity,customDays:typeof p.customDays==="number"?p.customDays:undefined,startsAt:startsAt||undefined,expiresAt:expiresAt||undefined,lastServiceAt:lastServiceAt||undefined,plannedVisitOrderId:plannedVisitOrderId||undefined,status:str(p.status),unit:str(p.unit),unitId:str(p.unitId),sector:str(p.sector),sectorId:str(p.sectorId),room:str(p.room),roomId:str(p.roomId),equipmentIds:Array.isArray(p.equipmentIds)?p.equipmentIds.filter((x):x is string=>typeof x==="string"):[]};
  const linked:PmocVisitOrder[]=orders.filter(o=>str(o.id)===plannedVisitOrderId).map(o=>({id:str(o.id),client:str(o.client),customerId:str(o.customerId),unit:str(o.unit),unitId:str(o.unitId),sector:str(o.sector),sectorId:str(o.sectorId),room:str(o.room),roomId:str(o.roomId),date:str(o.date),status:str(o.status),pmocExecutions:arr(o.pmocExecutions).map(e=>({createdAt:str(e.createdAt),equipment:str(e.equipment),services:Array.isArray(e.services)?e.services.filter((x):x is string=>typeof x==="string"):[]}))}));
  const assessment=pmocVisitAssessment(plan,linked,today);
  if(plannedVisitOrderId&&assessment&&!assessment.linked){add("review","OS não corresponde ao plano");continue;}
  const days=(date:string)=>(Date.parse(date)-Date.parse(today))/86400000;
  if(!assessment){add(expiresAt&&days(expiresAt)<=30?"renewal":"review","Conferir vigência e próximo ciclo",{expires:expiresAt||undefined});continue;}
  const extras={due:assessment.due,expires:expiresAt||undefined,linkedOrder:assessment.linked?.id,lastConfirmed:assessment.lastConfirmed};
  if(!assessment.due||!assessment.lastConfirmed){add("review","Sem histórico confirmável; revisar antes de agendar",extras);continue;}
  if(assessment.status==="Remarcada"){add("rescheduled","Visita futura vinculada, execução ainda não confirmada",extras);continue;}
  if(assessment.due<today){add("overdue","Visita prevista vencida",extras);continue;}
  if(assessment.due===today){add("today","Visita prevista hoje",extras);continue;}
  if(expiresAt&&days(expiresAt)<=30){add("renewal","Vigência termina em até 30 dias",extras);continue;}
  add(days(assessment.due)<=30?"upcoming":"in_order","Data prevista calculada pelo plano existente",extras);
 }
 const totals=Object.fromEntries(pmocBands.map(b=>[b,rows.filter(r=>r.band===b).length])) as Record<PmocBand,number>;
 const rank:Record<PmocBand,number>={overdue:0,today:1,expired:2,review:3,rescheduled:4,renewal:5,upcoming:6,in_order:7,inactive:8};
 return {totals,rows:rows.sort((a,b)=>rank[a.band]-rank[b.band]||(a.due||a.expires||"9999").localeCompare(b.due||b.expires||"9999")||a.id.localeCompare(b.id)),invalidRows:payload.moduleRecords.PMOC.length-plans.length+plans.filter(p=>!str(p.id)||str(p.id).length>200).length};
}
