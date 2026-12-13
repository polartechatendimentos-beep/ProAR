import {financeDay} from "./automation-finance-overview.ts";
import {isCompletedMaintenanceStatus} from "./equipment-label-associations.ts";
import {uniqueRows,ref,txt,expiryState} from "./automation-workforce-planning.ts";
type Row=Record<string,unknown>;
function timestamp(v:unknown,now:number){
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v))return null;
 const n=Date.parse(v);return Number.isFinite(n)&&n<=now&&new Date(n).toISOString()===v.replace(/(?:\.(\d{1,3}))?Z$/,(_,ms:string|undefined)=>"."+String(ms??"").padEnd(3,"0")+"Z")?n:null;
}
const active=(r:Row)=>!/^(inativ|baixad|desativ|descartad)/i.test(txt(r.status));
export function assetCareReview(assets:readonly Row[],orders:readonly Row[],documents:readonly Row[],today:string,now:string){
 const current=Date.parse(now);
 if(!financeDay(today)||!Number.isFinite(current)||[assets,orders,documents].some(a=>a.length>10000))throw Error("Fonte inválida.");
 const aa=uniqueRows(assets),oo=uniqueRows(orders),dd=uniqueRows(documents),byId=new Map(aa.map(a=>[a.id as string,a])),history=new Map<string,number[]>(),incident=new Map<string,number>();
 let invalidLinks=0,unmeasured=0;
 for(const o of oo){
  if(!isCompletedMaintenanceStatus(o.status)||o.serviceType!=="Manutenção corretiva")continue;
  const links=[...(Array.isArray(o.equipmentIds)?o.equipmentIds:[]),...(o.equipmentId==null||o.equipmentId===""?[]:[o.equipmentId])];
  if(!links.length||links.some(v=>!ref(v)||!byId.has(v)||!ref(o.customerId)||byId.get(v)?.customerId!==o.customerId)){invalidLinks++;continue;}
  const end=timestamp(o.checkOutAt,current);
  if(end===null){unmeasured++;continue;}
  if(end<current-180*86400000)continue;
  for(const id of new Set(links as string[])){const entries=history.get(id)??[];entries.push(end);history.set(id,entries);}
 }
 const rows=aa.map(a=>{
  const id=a.id as string,installed=financeDay(a.installationDate)&&a.installationDate<=today?a.installationDate:null,manufactured=financeDay(a.manufactureDate)&&a.manufactureDate<=today?a.manufactureDate:null;
  const dates=history.get(id)??[];dates.sort((x,y)=>x-y);
  const diagnostic=Array.isArray(a.diagnosticHistory)?a.diagnosticHistory.filter(x=>x&&typeof x==="object") as Row[]:[],unique=uniqueRows(diagnostic);
  const recent=unique.flatMap(d=>{const t=timestamp(d.createdAt,current);return t!==null&&t>=current-180*86400000?[{d,t}]:[];}).sort((x,y)=>y.t-x.t);
  const latest=recent[0],severity=latest&&latest.d.result&&typeof latest.d.result==="object"?txt((latest.d.result as Row).severity):"";
  const flagged=recent.filter(({d})=>d.result&&typeof d.result==="object"&&["alta","crítica","critica"].includes(txt((d.result as Row).severity).toLowerCase())).length;
  if(flagged)incident.set(id,flagged);
  const maintenance=financeDay(a.nextMaintenanceDate)?a.nextMaintenanceDate:null;
  const ageDays=installed?Math.floor((Date.parse(today)-Date.parse(installed))/86400000):null;
  return {id,name:txt(a.name)||id,active:active(a),installed,manufactured,ageDays,dateConflict:!!(installed&&manufactured&&manufactured>installed),maintenance,correctiveCompletions:dates.length,meanIntervalDays:dates.length>1?(dates[dates.length-1]-dates[0])/86400000/(dates.length-1):null,diagnostics:recent.length,flaggedDiagnostics:flagged,latestDiagnosticAt:latest?new Date(latest.t).toISOString():null,latestSeverity:severity||null,diagnosticExcluded:diagnostic.length-recent.length,conditionReview:flagged>0||dates.length>=3};
 }).sort((a,b)=>Number(b.conditionReview)-Number(a.conditionReview)||b.correctiveCompletions-a.correctiveCompletions||a.name.localeCompare(b.name,"pt-BR")||a.id.localeCompare(b.id));
 const limit=new Date(Date.parse(today)+30*86400000).toISOString().slice(0,10);
 const docs=dd.map(d=>({id:d.id as string,name:txt(d.name)||String(d.id),category:txt(d.category),expiresAt:financeDay(d.expiresAt)?d.expiresAt:null,state:expiryState(d,today,limit),fileReference:!!txt(d.fileName)})).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
 return {today,assetCount:rows.length,activeCount:rows.filter(r=>r.active).length,missingInstallation:rows.filter(r=>r.active&&!r.installed).length,dateConflicts:rows.filter(r=>r.dateConflict).length,conditionReview:rows.filter(r=>r.conditionReview).length,recurringCorrective:rows.filter(r=>r.correctiveCompletions>=3).length,flaggedAssets:incident.size,invalidLinks,unmeasured,excludedAssets:assets.length-aa.length,excludedOrders:orders.length-oo.length,documents:{count:docs.length,review:docs.filter(d=>d.state!=="recorded"||!d.fileReference).length,excluded:documents.length-dd.length,rows:docs.slice(0,200)},rows:rows.slice(0,200),persisted:false as const,conditionConfirmed:false as const};
}
export function portalReadiness(orders:readonly Row[]){
 if(orders.length>10000)throw Error("Fonte acima do limite.");
 const valid=uniqueRows(orders),counts=new Map<string,number>();
 for(const o of orders){if(!o)continue;const token=typeof o.trackingToken==="string"?o.trackingToken:"";if(token)counts.set(token,(counts.get(token)??0)+1);}
 const rows=valid.filter(o=>o.status==="Agendada"||o.status==="Em andamento"||isCompletedMaintenanceStatus(o.status)).map(o=>{
  const token=typeof o.trackingToken==="string"?o.trackingToken:"";
  const state=!token?"missing":!/^[-_a-zA-Z0-9]{20,200}$/.test(token)||counts.get(token)!==1?"review":"configured";
  const timeline=Array.isArray(o.timeline)?o.timeline.filter(x=>x&&typeof x==="object") as Row[]:[];
  return {id:o.id as string,status:txt(o.status),state,visibleEvents:timeline.filter(e=>e.customerVisible===true).length,updatesDisabled:o.whatsappUpdatesEnabled===false};
 }).sort((a,b)=>a.state.localeCompare(b.state)||a.id.localeCompare(b.id));
 return {total:rows.length,configured:rows.filter(r=>r.state==="configured").length,missing:rows.filter(r=>r.state==="missing").length,review:rows.filter(r=>r.state==="review").length,excluded:orders.length-valid.length,rows:rows.slice(0,200),publishedConfirmed:false as const,persisted:false as const};
}
