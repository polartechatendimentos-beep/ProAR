import {fieldMeasurements} from "./mobile-report-details.ts";

type Row=Record<string,unknown>;
type Evidence={orderId:string;at:string;value:number};
const DAY=86_400_000;
const locationKeys=["roomId","sectorId","unitId","structureId"] as const;
const dateLabel=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"});

function recordedEpoch(value:unknown){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return NaN;
 const date=Date.parse(value),day=Date.parse(value.slice(0,10));
 return Number.isFinite(day)&&new Date(day).toISOString().slice(0,10)===value.slice(0,10)?date:NaN;
}

export function equipmentConditionEvidence(equipment:Row,current:Row,eligibleOrders:readonly Row[],now:number){
 // Called only after tenant, customer, location, completion and unique OS checks
 // in the authenticated equipment passport. Exclude ambiguous unit/room history.
 const orders=eligibleOrders.flatMap(order=>{
  const links=[...(Array.isArray(order.equipmentIds)?order.equipmentIds:[]),...(order.equipmentId==null||order.equipmentId===""?[]:[order.equipmentId])];
  if(!links.length||links.some(id=>id!==equipment.id))return [];
  if(locationKeys.some(key=>{
   const location=equipment[key]||current[key];
   return location&&order[key]!==location;
  }))return [];
  const epoch=recordedEpoch(order.checkOutAt);
  if(!Number.isFinite(epoch)||epoch>now||epoch<now-90*DAY)return [];
  if(!order.fieldMeasurements||typeof order.fieldMeasurements!=="object"||Array.isArray(order.fieldMeasurements))return [];
  return [{id:String(order.id),at:new Date(epoch).toISOString(),epoch,values:order.fieldMeasurements as Row}];
 }).sort((a,b)=>b.epoch-a.epoch||a.id.localeCompare(b.id));

 const series=fieldMeasurements.map(metric=>{
  const dates=new Set<string>(),points:Evidence[]=[];
  for(const order of orders){
   if(points.length===12)break;
   const raw=order.values[metric.key];
   if(typeof raw!=="number"&&(typeof raw!=="string"||!/^[-+]?\d+(?:[.,]\d+)?$/.test(raw.trim())))continue;
   const value=Number(String(raw).replace(",","."));
   if(!Number.isFinite(value)||value<metric.min||value>metric.max)continue;
   const date=dateLabel.format(order.epoch);
   if(dates.has(date))continue;
   dates.add(date);
   points.push({orderId:order.id,at:order.at,value});
  }
  const comparable=points.length>=3&&Date.parse(points[0].at)-Date.parse(points.at(-1)!.at)>=7*DAY;
  return {key:metric.key,label:metric.label,unit:metric.unit,points,
   variation:comparable?Math.round((points[0].value-points.at(-1)!.value)*1000)/1000:null};
 });
 return {series,reviewAvailable:series.some(metric=>metric.variation!==null)};
}
