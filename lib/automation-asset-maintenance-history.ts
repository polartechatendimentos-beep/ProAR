import {financeDay} from "./automation-finance-overview.ts";
import {isCompletedMaintenanceStatus,canLinkHistoricalServiceOrder} from "./equipment-label-associations.ts";
type Asset=Record<string,unknown>;
type Order=Record<string,unknown>;
const idOk=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
const text=(v:unknown,max=200)=>typeof v==="string"?v.trim().slice(0,max):"";
const instant=(v:unknown,now:number)=>{
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v))return null;
 const n=Date.parse(v);if(!Number.isFinite(n)||n>now||new Date(n).toISOString()!==v.replace(/(?:\.(\d{1,3}))?Z$/,(_,ms:string|undefined)=>"."+String(ms??"").padEnd(3,"0")+"Z"))return null;
 return new Date(n).toISOString();
};
export function assetMaintenanceHistory(assets:readonly Asset[],orders:readonly Order[],assetId:string,now:string,page:number){
 const current=Date.parse(now);
 if(!idOk(assetId)||!Number.isFinite(current)||assets.length>10000||orders.length>10000||!Number.isInteger(page)||page<1||page>200)throw Error("Consulta inválida.");
 const matches=assets.filter(a=>a?.id===assetId);
 if(matches.length!==1||!idOk(matches[0].customerId))throw Error("Equipamento ou vínculo de cliente não confirmado.");
 const a=matches[0],historical=Array.isArray(a.historicalServiceOrderIds)?a.historicalServiceOrderIds:[],historyIds=new Set(historical.filter(idOk));
 const counts=new Map<string,number>();for(const o of orders)if(o&&idOk(o.id))counts.set(o.id,(counts.get(o.id)??0)+1);
 const seen=new Set<string>();let excluded=0,invalidHistoryReferences=historical.length-historyIds.size,withoutCompletion=0;
 const rows:{id:string;source:"direct"|"historical";status:string;serviceType:string;scheduledDate:string|null;completedAt:string|null}[]=[];
 for(const o of orders){
  if(!o)continue;
  const raw=[...(Array.isArray(o.equipmentIds)?o.equipmentIds:[]),...(o.equipmentId==null||o.equipmentId===""?[]:[o.equipmentId])],direct=raw.includes(assetId),historicalLink=idOk(o.id)&&historyIds.has(o.id);
  if(!direct&&!historicalLink)continue;
  if(idOk(o.id))seen.add(o.id);
  if(!idOk(o.id)||counts.get(o.id)!==1||o.customerId!==a.customerId||raw.some(x=>!idOk(x))||!isCompletedMaintenanceStatus(o.status)||!direct&&(raw.length>0||!canLinkHistoricalServiceOrder(a,o,[...assets].filter(Boolean)))){excluded++;continue;}
  const completedAt=instant(o.checkOutAt,current);if(!completedAt)withoutCompletion++;
  rows.push({id:o.id,source:direct?"direct":"historical",status:text(o.status),serviceType:text(o.serviceType),scheduledDate:financeDay(o.date)?o.date:null,completedAt});
 }
 invalidHistoryReferences+=[...historyIds].filter(id=>!seen.has(id)).length;
 rows.sort((a,b)=>(b.completedAt??"").localeCompare(a.completedAt??"")||a.id.localeCompare(b.id));
 return {assetId,name:text(a.name)||assetId,nextMaintenanceDate:financeDay(a.nextMaintenanceDate)?a.nextMaintenanceDate:null,latestRecordedCompletion:rows.find(r=>r.completedAt)?.completedAt??null,total:rows.length,withoutCompletion,excluded,invalidHistoryReferences,page,pageSize:50,rows:rows.slice((page-1)*50,page*50),persisted:false as const,physicalConditionConfirmed:false as const};
}
