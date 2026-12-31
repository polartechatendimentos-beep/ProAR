import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
import {isEquipmentLabelCode,normalizeEquipmentLabelCode} from "./equipment-label-associations.ts";
import {pmocEquipmentMatches} from "./pmoc-plan-readiness.ts";
import type {PmocVisitPlan} from "./pmoc-visit-monitor.ts";

type Row=Record<string,unknown>;
const text=(value:unknown)=>typeof value==="string"?value.trim():"";
const norm=(value:unknown)=>text(value).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
// Serial numbers are manufacturer-scoped; preserve punctuation and leading zeros.
const serialText=(value:unknown)=>{const s=text(value);return !s||/^(?:s\s*[-./]?\s*n|n\s*[-./]?\s*a|sem (?:número|numero|série|serie|informação|informacao)|não informad[ao]|nao informad[ao]|[-–—]+)$/iu.test(s)?"":s;};
const serialKey=(row:Row)=>{const brand=norm(row.brand),serial=serialText(row.serialNumber);return brand&&serial?JSON.stringify([brand,serial.toLocaleUpperCase("pt-BR")]):"";};
const array=(value:unknown):unknown[]=>Array.isArray(value)?value:[];
const records=(value:unknown):Row[]=>array(value).filter((row):row is Row=>Boolean(row&&typeof row==="object"&&!Array.isArray(row)));
function counts(rows:readonly Row[]){const result=new Map<string,number>();for(const row of rows){const id=text(row.id);if(id)result.set(id,(result.get(id)||0)+1);}return result;}
const terminal=(status:unknown)=>/^(?:os )?(?:concluid[ao]|finalizad[ao]|encerrad[ao]|faturad[ao])$/.test(norm(status));
const inactive=(status:unknown)=>/inativ|cancelad|arquivad|excluid/.test(norm(status));
const scoped=(a:Row,b:Row)=>Boolean(text(a.customerId)&&a.customerId===b.customerId)&&(["unitId","sectorId","roomId"] as const).every(key=>!text(a[key])||!text(b[key])||a[key]===b[key]);
const directReference=(equipment:Row,order:Row)=>order.equipmentId===equipment.id||array(order.equipmentIds).includes(equipment.id);
const references=(equipment:Row,order:Row,allEquipment:readonly Row[])=>directReference(equipment,order)||(!text(order.equipmentId)&&!array(order.equipmentIds).some(text)&&array(equipment.historicalServiceOrderIds).includes(order.id)&&allEquipment.filter(other=>array(other.historicalServiceOrderIds).includes(order.id)).length===1);
const date=(value:unknown)=>{const s=text(value);return validAgendaDate(s)?s:"";};
function executedOn(value:unknown){const s=text(value);if(date(s))return s;if(!/^\d{4}-\d{2}-\d{2}T/.test(s)||!date(s.slice(0,10)))return "";const parsed=new Date(s);return Number.isFinite(parsed.getTime())?agendaToday(parsed):"";}

/** Only an explicit ID or a unique, manually linked historical OS is evidence of an asset relationship. */
export function equipmentLinkedOrders(equipment:Row,orders:readonly Row[],allEquipment:readonly Row[]){
 const equipmentCounts=counts(allEquipment),orderCounts=counts(orders);
 if(!text(equipment.id)||equipmentCounts.get(text(equipment.id))!==1||!text(equipment.customerId))return [];
 return orders.filter(order=>text(order.id)&&orderCounts.get(text(order.id))===1&&scoped(equipment,order)&&references(equipment,order,allEquipment));
}

/** Explicit asset selection for a PMOC execution: only assets already associated with this OS. */
export function pmocExecutionEquipmentOptions(order:Row,equipment:readonly Row[]){
 const ids=counts(equipment);
 return equipment.filter(asset=>text(asset.id)&&ids.get(text(asset.id))===1&&!inactive(asset.status)&&scoped(asset,order)&&(order.equipmentId===asset.id||array(order.equipmentIds).includes(asset.id)));
}

export type CoverageState="review"|"overdue"|"due-soon"|"no-plan"|"no-evidence"|"no-date"|"scheduled";
export const coverageLabels:Record<CoverageState,string>={review:"Revisar cadastro",overdue:"Preventiva vencida","due-soon":"Vence em até 30 dias","no-plan":"Sem plano vigente","no-evidence":"Sem evidência individual","no-date":"Sem próxima data",scheduled:"Data futura registrada"};

/** Read-only operational evidence, never a certificate of legal compliance or automatic schedule. */
export function equipmentMaintenanceCoverage(equipment:readonly Row[],orders:readonly Row[],plans:readonly PmocVisitPlan[],today:string){
 if(!validAgendaDate(today))return {rows:[],excluded:0};
 const equipmentCounts=counts(equipment),orderCounts=counts(orders),planCounts=counts(plans as unknown as Row[]);
 const labels=new Map<string,number>(),serials=new Map<string,Set<string>>(),byAsset=new Map<string,Row[]>();
 for(const asset of equipment){
  const code=normalizeEquipmentLabelCode(asset.permanentLabelCode);if(isEquipmentLabelCode(code))labels.set(code,(labels.get(code)||0)+1);
  const key=serialKey(asset),id=text(asset.id);if(key&&id){const ids=serials.get(key)??new Set<string>();ids.add(id);serials.set(key,ids);}
 }
 for(const order of orders){for(const id of new Set([order.equipmentId,...array(order.equipmentIds)].map(text).filter(Boolean))){byAsset.set(id,[...(byAsset.get(id)||[]),order]);}}
 const next30=new Date(Date.parse(today+"T00:00:00Z")+30*864e5).toISOString().slice(0,10);
 const rows=[];let excluded=0;
 for(const asset of equipment){
  if(inactive(asset.status))continue;const id=text(asset.id);
  if(!id||equipmentCounts.get(id)!==1){excluded++;continue;}
  const code=normalizeEquipmentLabelCode(asset.permanentLabelCode),issues:string[]=[];
  if(!text(asset.customerId))issues.push("Cliente sem vínculo por código.");
  if(code&&(!isEquipmentLabelCode(code)||labels.get(code)!==1))issues.push("Etiqueta inválida ou repetida.");
  const serial=serialText(asset.serialNumber),key=serialKey(asset);
  if(key&&(serials.get(key)?.size??0)>1)issues.push("Possível série repetida da mesma marca na base consultada. Confira a identificação física antes de usar o histórico.");
  const candidates=[...new Set([...(byAsset.get(id)||[]),...orders.filter(order=>array(asset.historicalServiceOrderIds).includes(order.id))])];
  const linked=candidates.filter(order=>text(order.id)&&orderCounts.get(text(order.id))===1&&scoped(asset,order)&&references(asset,order,equipment));
  if(linked.length!==candidates.length)issues.push("OS vinculada com identidade, cliente ou local divergente.");
  if(array(asset.historicalServiceOrderIds).some(ref=>!orders.some(order=>order.id===ref)))issues.push("OS histórica não localizada.");
  const linkedPlans=plans.filter(plan=>array(plan.equipmentIds).includes(id)&&norm(plan.status)==="ativo");
  const validPlans=linkedPlans.filter(plan=>planCounts.get(plan.id)===1&&pmocEquipmentMatches(plan,asset)&&Boolean(date(plan.startsAt)&&String(plan.startsAt)<=today)&&(!plan.expiresAt||Boolean(date(plan.expiresAt)&&plan.expiresAt>=today)));
  if(linkedPlans.some(plan=>!validPlans.includes(plan)))issues.push("Plano ativo com vínculo ou vigência a conferir.");
  if(validPlans.length>1)issues.push("Mais de um plano vigente para o equipamento.");
  const entries:{orderId:string;on:string;next:string}[]=[];
  for(const order of linked){
   if(!terminal(order.status))continue;
   const executions=records(order.pmocExecutions),execCounts=counts(executions);
   for(const entry of executions){
    // Existing label text may be ambiguous and is never used to infer an asset.
    if(entry.equipmentId!==id||!text(entry.id)||execCounts.get(text(entry.id))!==1||!array(entry.services).some(service=>text(service)&&norm(service)!=="nao aplicavel"))continue;
    const on=executedOn(entry.createdAt),next=date(entry.nextMaintenanceDate);
    if(on&&on<=today)entries.push({orderId:text(order.id),on,next:next&&next>=on?next:""});
   }
  }
  entries.sort((a,b)=>b.on.localeCompare(a.on));
  const recent=entries[0];const sameDay=recent?entries.filter(e=>e.on===recent.on):[];
  if(new Set(sameDay.map(e=>e.next).filter(Boolean)).size>1)issues.push("Datas preventivas diferentes na execução mais recente.");
  const registered=date(asset.nextMaintenanceDate);
  if(text(asset.nextMaintenanceDate)&&!registered)issues.push("Data preventiva do cadastro inválida.");
  if(recent?.next&&registered&&recent.next!==registered)issues.push("Cadastro e última execução têm datas preventivas diferentes.");
  const due=recent?.next||registered;
  if(recent&&registered&&registered<recent.on)issues.push("Data do cadastro anterior à última execução.");
  const state:CoverageState=issues.length?"review":due&&due<today?"overdue":due&&due<=next30?"due-soon":!validPlans.length?"no-plan":!recent?"no-evidence":!due?"no-date":"scheduled";
  rows.push({id,name:text(asset.name)||id,client:text(asset.client)||"Cliente não identificado",place:text(asset.installationLocation)||text(asset.equipmentUnit),label:code,serial,brand:text(asset.brand),state,issues,due,source:recent?.next?"Execução PMOC":registered?"Cadastro":"Não informada",planCount:validPlans.length,lastExecution:recent?.on||"",lastOrderId:recent?.orderId||"",orderCount:linked.length});
 }
 const rank:Record<CoverageState,number>={review:0,overdue:1,"due-soon":2,"no-plan":3,"no-evidence":4,"no-date":5,scheduled:6};
 return {rows:rows.sort((a,b)=>rank[a.state]-rank[b.state]||(a.due||"9999").localeCompare(b.due||"9999")||a.name.localeCompare(b.name,"pt-BR")),excluded};
}
