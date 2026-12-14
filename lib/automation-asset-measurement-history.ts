import {fieldMeasurements} from "./mobile-report-details.ts";
import {isCompletedMaintenanceStatus} from "./equipment-label-associations.ts";
import {uniqueRows,ref} from "./automation-workforce-planning.ts";
import {assetConditionTrends} from "./asset-condition-trends.ts";
type Row=Record<string,unknown>;
export function assetMeasurementHistory(assets:readonly Row[],orders:readonly Row[],assetId:string,now:string){
 if(!ref(assetId)||assets.length>10000||orders.length>10000||!Number.isFinite(Date.parse(now)))throw Error("Fonte inválida.");
 const matches=assets.filter(a=>a?.id===assetId);
 if(matches.length!==1||!ref(matches[0].customerId))throw Error("Vínculo de ativo não confirmado.");
 const valid=uniqueRows(orders),series=fieldMeasurements.map(m=>({key:m.key,label:m.label,unit:m.unit,points:[] as {orderId:string;at:string;value:number}[]}));
 let excluded=0;
 for(const o of valid){
  const links=[...(Array.isArray(o.equipmentIds)?o.equipmentIds:[]),...(o.equipmentId===undefined||o.equipmentId===null||o.equipmentId===""?[]:[o.equipmentId])];
  if(!links.includes(assetId)||!isCompletedMaintenanceStatus(o.status))continue;
  const data=o.fieldMeasurements;
  if(!data||typeof data!=="object"||Array.isArray(data))continue;
  const at=typeof o.checkOutAt==="string"?o.checkOutAt:"",n=Date.parse(at);
  if(links.some(x=>x!==assetId)||o.customerId!==matches[0].customerId||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)||!Number.isFinite(n)||n>Date.parse(now)||new Date(n).toISOString()!==at){excluded++;continue;}
  for(const m of fieldMeasurements){
   const raw=(data as Row)[m.key];if(raw===undefined||raw==="")continue;
   if((typeof raw!=="number"&&typeof raw!=="string")||typeof raw==="string"&&!/^-?\d+(?:\.\d+)?$/.test(raw)){excluded++;continue;}
   const value=Number(raw);if(!Number.isFinite(value)||value<m.min||value>m.max){excluded++;continue;}
   series.find(s=>s.key===m.key)!.points.push({orderId:o.id as string,at,value});
  }
 }
 const condition=assetConditionTrends(series.map(s=>({...s,points:[...s.points].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,50)})),matches[0],now);
 const rows=series.map(s=>{const points=s.points.sort((a,b)=>b.at.localeCompare(a.at)||a.orderId.localeCompare(b.orderId)),latest=points[0],previous=latest&&points.find(p=>p.at!==latest.at);return {...s,points:points.slice(0,20),total:points.length,lastDifference:latest&&previous?latest.value-previous.value:null};});
 return {assetId,rows,condition,excluded,duplicateOrders:orders.length-valid.length,persisted:false as const,predictionValidated:false as const};
}
