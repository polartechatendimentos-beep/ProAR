import {financeDay,financeOverview,type FinanceTitle} from "./automation-finance-overview.ts";
type Order={id?:unknown;status?:unknown;date?:unknown;employeeId?:unknown;techId?:unknown;equipmentId?:unknown;equipmentIds?:unknown};
type Asset={id?:unknown;status?:unknown;nextMaintenanceDate?:unknown;permanentLabelCode?:unknown};
const idOk=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
const duplicates=<T extends {id?:unknown}>(rows:readonly T[])=>{const counts=new Map<string,number>();for(const r of rows)if(r&&idOk(r.id))counts.set(r.id,(counts.get(r.id)??0)+1);return counts;};
export function businessReview(titles:readonly FinanceTitle[],orders:readonly Order[],assets:readonly Asset[],today:string){
 if(!financeDay(today)||[titles,orders,assets].some(a=>!Array.isArray(a)||a.length>10000))throw Error("Fonte ou data inválida.");
 const f=financeOverview(titles,today),oc=duplicates(orders),ac=duplicates(assets);
 const eligibleAssets=new Set<string>();let assetExcluded=0,assetInactive=0,maintenanceOverdue=0,maintenanceToday=0,maintenanceUndated=0,withoutLabel=0;
 for(const a of assets){
  if(!a||!idOk(a.id)||ac.get(a.id)!==1){assetExcluded++;continue;}
  if(/^(inativ|baixad|desativ|descartad)/i.test(String(a.status??""))){assetInactive++;continue;}
  eligibleAssets.add(a.id);
  if(!financeDay(a.nextMaintenanceDate))maintenanceUndated++;else if(a.nextMaintenanceDate<today)maintenanceOverdue++;else if(a.nextMaintenanceDate===today)maintenanceToday++;
  if(typeof a.permanentLabelCode!=="string"||!a.permanentLabelCode.trim())withoutLabel++;
 }
 let activeOrders=0,lateScheduled=0,scheduledToday=0,unscheduled=0,unassigned=0,assetReview=0,orderExcluded=0,otherStatus=0;
 for(const o of orders){
  if(!o||!idOk(o.id)||oc.get(o.id)!==1){orderExcluded++;continue;}
  if(o.status==="Concluída"||o.status==="Cancelada"||o.status==="Rascunho")continue;
  if(o.status!=="Agendada"&&o.status!=="Em andamento"){otherStatus++;continue;}
  activeOrders++;
  if(!financeDay(o.date))unscheduled++;else if(o.date<today)lateScheduled++;else if(o.date===today)scheduledToday++;
  const a=idOk(o.employeeId)?o.employeeId:null,b=idOk(o.techId)?o.techId:null;
  if((!a&&!b)||(a&&b&&a!==b))unassigned++;
  const links=Array.isArray(o.equipmentIds)?o.equipmentIds:[];const all=[...links,...(o.equipmentId==null||o.equipmentId===""?[]:[o.equipmentId])];
  if(all.length===0||all.some(x=>!idOk(x)||!eligibleAssets.has(x)))assetReview++;
 }
 return {today,finance:{receiveCents:f.receive.cents,payCents:f.pay.cents,overdueReceiveCents:f.receive.overdueCents,overduePayCents:f.pay.overdueCents,excluded:f.excluded,undated:f.receive.undatedCount+f.pay.undatedCount},orders:{active:activeOrders,lateScheduled,scheduledToday,unscheduled,unassigned,assetReview,excluded:orderExcluded,otherStatus},assets:{eligible:eligibleAssets.size,inactive:assetInactive,excluded:assetExcluded,maintenanceOverdue,maintenanceToday,maintenanceUndated,withoutLabel},persisted:false as const};
}
