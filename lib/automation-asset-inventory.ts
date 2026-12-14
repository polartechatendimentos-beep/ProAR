import {financeDay} from "./automation-finance-overview.ts";
import {normalizeEquipmentLabelCode,isEquipmentLabelCode} from "./equipment-label-associations.ts";
type Asset={id?:unknown;name?:unknown;equipmentType?:unknown;brand?:unknown;model?:unknown;status?:unknown;customerId?:unknown;equipmentUnit?:unknown;permanentLabelCode?:unknown;nextMaintenanceDate?:unknown};
type Order={id?:unknown;status?:unknown;equipmentId?:unknown;equipmentIds?:unknown;customerId?:unknown};
export const assetFilters=["all","overdue","today","undated","label_review","link_review"] as const;
export type AssetFilter=typeof assetFilters[number];
const idOk=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v===v.trim();
const str=(v:unknown,max=200)=>typeof v==="string"?v.trim().slice(0,max):"";
function counts<T extends {id?:unknown}>(rows:readonly T[]){
 const m=new Map<string,number>();for(const r of rows)if(r&&idOk(r.id))m.set(r.id,(m.get(r.id)??0)+1);return m;
}
export function assetInventory(assets:readonly Asset[],orders:readonly Order[],today:string,filter:AssetFilter,search:string,page:number){
 if(!financeDay(today)||assets.length>10000||orders.length>10000||!assetFilters.includes(filter)||typeof search!=="string"||search.length>150||!Number.isInteger(page)||page<1||page>200)throw Error("Consulta inválida.");
 const ids=counts(assets),orderIds=counts(orders),labels=new Map<string,number>(),active=new Map<string,Asset>();
 let excluded=0,inactive=0,invalidOrderLinks=0;
 for(const a of assets){
  const code=normalizeEquipmentLabelCode(typeof a?.permanentLabelCode==="string"?a.permanentLabelCode:"");
  if(code)labels.set(code,(labels.get(code)??0)+1);
  if(!a||!idOk(a.id)||ids.get(a.id)!==1){excluded++;continue;}
  if(/^(inativ|baixad|desativ|descartad)/i.test(String(a.status??""))){inactive++;continue;}
  active.set(a.id,a);
 }
 const activeOrders=new Map<string,number>(),linkReview=new Set<string>();
 for(const o of orders){
  if(!o||!idOk(o.id)||orderIds.get(o.id)!==1||(o.status!=="Agendada"&&o.status!=="Em andamento"))continue;
  const raw=[...(Array.isArray(o.equipmentIds)?o.equipmentIds:[]),...(o.equipmentId==null||o.equipmentId===""?[]:[o.equipmentId])];
  const links=new Set(raw.filter(idOk));
  let review=raw.some(x=>!idOk(x))||links.size===0;
  for(const id of links){
   const a=active.get(id);if(!a){review=true;continue;}
   if(!idOk(a.customerId)||!idOk(o.customerId)||a.customerId!==o.customerId){linkReview.add(id);review=true;continue;}
   activeOrders.set(id,(activeOrders.get(id)??0)+1);
  }
  if(review)invalidOrderLinks++;
 }
 const rows=[...active].map(([id,a])=>{
  const label=normalizeEquipmentLabelCode(typeof a.permanentLabelCode==="string"?a.permanentLabelCode:"");
  const labelStatus=!label?"missing":!isEquipmentLabelCode(label)?"invalid":labels.get(label)!==1?"duplicate":"valid";
  const nextMaintenanceDate=financeDay(a.nextMaintenanceDate)?a.nextMaintenanceDate:null;
  const maintenance=!nextMaintenanceDate?"undated":nextMaintenanceDate<today?"overdue":nextMaintenanceDate===today?"today":"future";
  return {id,name:str(a.name)||id,equipmentType:str(a.equipmentType),brand:str(a.brand),model:str(a.model),unit:str(a.equipmentUnit),label:label.slice(0,120),labelStatus,nextMaintenanceDate,maintenance,activeOrders:activeOrders.get(id)??0,linkReview:linkReview.has(id),customerLinkPresent:idOk(a.customerId)};
 }).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")||a.id.localeCompare(b.id));
 const query=search.trim().toLocaleLowerCase("pt-BR");
 const filtered=rows.filter(r=>(filter==="all"||filter==="label_review"&&r.labelStatus!=="valid"||filter==="link_review"&&(r.linkReview||!r.customerLinkPresent)||r.maintenance===filter)&&(!query||[r.id,r.name,r.equipmentType,r.brand,r.model,r.unit,r.label].some(v=>v.toLocaleLowerCase("pt-BR").includes(query))));
 return {today,summary:{eligible:rows.length,inactive,excluded,overdue:rows.filter(r=>r.maintenance==="overdue").length,today:rows.filter(r=>r.maintenance==="today").length,undated:rows.filter(r=>r.maintenance==="undated").length,labelReview:rows.filter(r=>r.labelStatus!=="valid").length,linkReview:rows.filter(r=>r.linkReview||!r.customerLinkPresent).length,invalidOrderLinks},page,pageSize:50,matching:filtered.length,rows:filtered.slice((page-1)*50,page*50),persisted:false as const};
}
