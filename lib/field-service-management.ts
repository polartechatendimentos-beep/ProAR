import {validAgendaDate,shiftAgendaDate,agendaToday,type AgendaOrder} from "./agenda-calendar.ts";
import {agendaRouteUrl} from "./agenda-mobile-actions.ts";
import type {FieldAdviceMetrics} from "./field-service-advice.ts";
export type FieldResource={id:string;name:string;status?:string;documents?:{name:string;kind:string;expiresAt?:string;status?:string}[];assets?:{name:string;kind:string;returnedAt?:string;condition?:string}[]};
type CostFields={total?:number;laborCost?:number;travelCost?:number;materialCost?:number;outsourcedCost?:number;taxCost?:number;commissionCost?:number;totalCost?:number};
export type ManagementOrder=AgendaOrder&CostFields;
export type FieldRegionCustomer={id:string;address?:string;city?:string;state?:string};
const closed=(o:AgendaOrder)=>/cancelad|conclu[ií]d|finalizad/i.test(o.status);
const complete=(o:AgendaOrder)=>!/cancelad/i.test(o.status)&&/conclu[ií]d|finalizad/i.test(o.status);
const norm=(v:unknown)=>String(v??"").trim().normalize("NFC").toLocaleLowerCase("pt-BR");
const time=(s:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))?Math.round(v*100):null;
const duration=(o:AgendaOrder)=>{const v=o.estimatedDurationMinutes??o.durationMinutes;return typeof v==="number"&&Number.isInteger(v)&&v>0&&v<=1440?v:null;};
const id=(v:unknown)=>typeof v==="string"?v.trim():"";
const equipment=(o:AgendaOrder)=>{const a=[...new Set([o.equipmentId,...(Array.isArray(o.equipmentIds)?o.equipmentIds:[])].map(id).filter(Boolean))];return a.length===1?a[0]:"";};
export function fieldManagement(company:string,orders:ManagementOrder[],staff:FieldResource[],day:string,now:number,customers:FieldRegionCustomer[]=[]){
 if(!company||orders.some(o=>o.companyId&&o.companyId!==company)||!validAgendaDate(day)||!Number.isFinite(now))throw Error("Escopo ou período inválido.");
 const today=agendaToday(new Date(now)),limit=shiftAgendaDate(today,30),historyStart=shiftAgendaDate(today,-28),futureEnd=shiftAgendaDate(today,6);
 const seen=new Set<string>(),unique=orders.filter(o=>{if(!id(o.id)||seen.has(o.id))return false;seen.add(o.id);return true;});
 const active=staff.filter(s=>norm(s.status)==="ativo");
 const compliance=active.map(s=>{
  const docs=(Array.isArray(s.documents)?s.documents:[]).filter(d=>d&&["NR","Certificado"].includes(d.kind));
  const entries=docs.map(d=>({name:d.name,expiresAt:d.expiresAt??"",state:!validAgendaDate(d.expiresAt??"")?"Sem validade informada":d.expiresAt!<today?"Vencido":norm(d.status)==="pendente"?"Pendente":norm(d.status)==="vencido"?"Revisar divergência":d.expiresAt!<=limit?"Vence em até 30 dias":"Prazo registrado válido"}));
  const assets=(Array.isArray(s.assets)?s.assets:[]).filter(a=>a&&!a.returnedAt);
  return {id:s.id,name:s.name,entries,nr10:docs.some(d=>/\bnr\s*[- ]?10\b/i.test(d.name)),nr35:docs.some(d=>/\bnr\s*[- ]?35\b/i.test(d.name)),vehicles:assets.filter(a=>a.kind==="Veículo").map(a=>a.name),tools:assets.filter(a=>a.kind==="Ferramenta"||a.kind==="Equipamento").map(a=>a.name),epis:assets.filter(a=>a.kind==="EPI").map(a=>a.name)};
 });
 const visits=unique.filter(o=>o.date===day&&!closed(o));
 const region=(o:AgendaOrder)=>{const candidates=customers.filter(c=>c.id===o.customerId&&norm(c.address)===norm(o.address)&&id(c.city));return candidates.length===1?[candidates[0].city,candidates[0].state].filter(Boolean).join(" / "):"Região não confirmada";};
 const routes=visits.filter(o=>time(o.time)&&id(o.tech)&&active.filter(s=>norm(s.name)===norm(o.tech)).length===1&&agendaRouteUrl(o.address)).sort((a,b)=>a.tech.localeCompare(b.tech,"pt-BR")||a.time.localeCompare(b.time)||a.id.localeCompare(b.id)).map(o=>({id:o.id,tech:o.tech,time:o.time,region:region(o),url:agendaRouteUrl(o.address)!}));
 const routeMissing=visits.length-routes.length;
 const period=unique.filter(o=>complete(o)&&validAgendaDate(o.date)&&o.date>=historyStart&&o.date<today);
 const costKeys=["laborCost","travelCost","materialCost","outsourcedCost","taxCost","commissionCost"] as const;
 type Group={key:string;count:number;revenue:number;cost:number;margin:number};
 const groupMaps={technician:new Map<string,Group>(),customer:new Map<string,Group>(),equipment:new Map<string,Group>()};
 let costed=0,laborKnown=0,labor=0,revenue=0,cost=0;
 const margins:{id:string;revenue:number;cost:number;labor:number;margin:number}[]=[];
 const add=(m:Map<string,Group>,key:string,r:number,c:number)=>{if(!key)return;const g=m.get(key)??{key,count:0,revenue:0,cost:0,margin:0};g.count++;g.revenue+=r;g.cost+=c;g.margin+=r-c;m.set(key,g);};
 for(const o of period){
  const lc=cents(o.laborCost);if(lc!==null){laborKnown++;labor+=lc;}
  const r=cents(o.total),c=cents(o.totalCost),parts=costKeys.map(k=>cents(o[k]));
  if(r===null||c===null||parts.some(v=>v===null)||parts.reduce<number>((n,v)=>n+(v??0),0)!==c)continue;
  costed++;revenue+=r;cost+=c;margins.push({id:o.id,revenue:r,cost:c,labor:lc!,margin:r-c});
  add(groupMaps.technician,id(o.employeeId)||id(o.techId),r,c);add(groupMaps.customer,id(o.customerId),r,c);add(groupMaps.equipment,equipment(o),r,c);
 }
 const history=unique.filter(o=>validAgendaDate(o.date)&&o.date>=historyStart&&o.date<today&&!/cancelad|rascunho/i.test(o.status));
 const weeks=Array.from({length:4},(_,i)=>{const start=shiftAgendaDate(historyStart,i*7),end=shiftAgendaDate(start,6),items=history.filter(o=>o.date>=start&&o.date<=end);return{start,end,count:items.length};});
 const next=unique.filter(o=>validAgendaDate(o.date)&&o.date>=today&&o.date<=futureEnd&&!closed(o)&&!/rascunho/i.test(o.status));
 const estimated=next.reduce((n,o)=>n+(duration(o)??0),0);
 const missingDuration=next.filter(o=>duration(o)===null).length;
 const pendingDocuments=compliance.reduce((n,s)=>n+s.entries.filter(e=>e.state!=="Prazo registrado válido").length,0);
 const missingAssets=compliance.filter(s=>!s.tools.length||!s.vehicles.length).length;
 const advice=[
 ...(pendingDocuments?[{title:"Revisar treinamentos e certificados",detail:pendingDocuments+" registro(s) exigem conferência de validade."}]:[]),
 ...(compliance.some(s=>!s.nr10||!s.nr35)?[{title:"Conferir cadastro de NRs",detail:"Há funcionário(s) ativo(s) sem referência registrada de NR10 ou NR35. Não conclui irregularidade."}]:[]),
 ...(routeMissing?[{title:"Completar programação de deslocamentos",detail:routeMissing+" OS do dia sem dados suficientes para a lista de rota."}]:[]),
 ...(missingAssets?[{title:"Conferir recursos da equipe",detail:missingAssets+" funcionário(s) ativo(s) sem ferramenta/equipamento ou veículo vinculado. Não comprova falta física."}]:[]),
 ...(period.length>costed?[{title:"Revisar custos das OS",detail:(period.length-costed)+" OS concluída(s) sem composição integral consistente."}]:[]),
 ...(missingDuration?[{title:"Completar duração prevista",detail:missingDuration+" OS nos próximos sete dias sem duração válida."}]:[])
 ];
 const aiMetrics:FieldAdviceMetrics={activeStaff:active.length,documentReviews:pendingDocuments,missingNrReferences:compliance.filter(s=>!s.nr10||!s.nr35).length,routeMissing,resourceReviews:missingAssets,completedOrders:period.length,incompleteCosts:period.length-costed,plannedOrders:next.length,missingDuration,plannedMinutes:estimated};
 return {aiMetrics,today,day,historyStart,futureEnd,compliance,routes,routeMissing,visits:visits.length,cost:{completed:period.length,costed,laborKnown,labor,revenue,cost,margin:revenue-cost,margins,groups:Object.fromEntries(Object.entries(groupMaps).map(([k,v])=>[k,[...v.values()].sort((a,b)=>a.key.localeCompare(b.key))])) as Record<keyof typeof groupMaps,Group[]>},demand:{weeks,average:history.length/4,next:next.length,estimated,missingDuration,activeStaff:active.length},advice};
}

export type AssetRequirement={kind:"Veículo"|"Ferramenta"|"Equipamento"|"EPI";name:string};
export function checkFieldResources(order:ManagementOrder,staff:FieldResource[],requirements:AssetRequirement[]){
 const employee=id(order.employeeId)||id(order.techId);
 const match=staff.filter(s=>employee?s.id===employee:norm(s.name)===norm(order.tech));
 if(match.length!==1||norm(match[0].status)!=="ativo")return {technician:null,items:[]};
 const assets=Array.isArray(match[0].assets)?match[0].assets:[];
 return {technician:match[0].name,items:requirements.map(r=>{
  const found=assets.filter(a=>a&&a.kind===r.kind&&norm(a.name)===norm(r.name)&&!a.returnedAt);
  return {...r,linked:found.length>0,conditions:found.map(a=>a.condition||"Não informada")};
 })};
}
