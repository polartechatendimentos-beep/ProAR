import {installationsWithConfirmedCompletion} from "./commercial-opportunities.ts";
import {commercialInsights,type CommercialRow} from "./commercial-insights.ts";
import {commercialPlanning} from "./commercial-planning.ts";

type Row=Record<string,unknown>;
const record=(v:unknown):v is Row=>!!v&&typeof v==="object"&&!Array.isArray(v);
const string=(v:unknown)=>typeof v==="string"&&v.length<=200?v:undefined;
function sourceRows(value:unknown){
 if(value===undefined||value===null)return [];
 if(!Array.isArray(value)||value.length>10_000)throw new Error("Base comercial inválida.");
 return value.filter(record);
}
const rows=(value:unknown):CommercialRow[]=>sourceRows(value).map(row=>({
 id:string(row.id)??"", customerId:string(row.customerId), sourceBudgetId:string(row.sourceBudgetId),
 status:string(row.status), value:typeof row.value==="number"?row.value:undefined,
 endDate:string(row.endDate), date:string(row.date), seller:string(row.seller),
 approvalRequired:row.approvalRequired===true, approvalStatus:string(row.approvalStatus),
}));

export function commercialReview(source:Row,today:string,monthRate:string|null,canUseFiscal:boolean){
 const rate=monthRate!==null&&/^(?:\d{1,2}(?:\.\d{1,2})?|100(?:\.0{1,2})?)$/.test(monthRate)?Number(monthRate):null;
 const quotes=rows(source.quotes),sales=rows(source.sales),orders=rows(source.orders);
 const insights=commercialInsights(quotes,sales,orders,today);
 const {outcomes,priorities,...summary}=insights;
 const pendingId=new Set(outcomes.filter(row=>row.state==="open"||row.state==="review"||row.state==="draft").map(row=>row.id));
 const blockedCustomers=new Set(quotes.flatMap(row=>row.customerId&&pendingId.has(row.id)?[row.customerId]:[]));
 const recommendations=installationsWithConfirmedCompletion(sourceRows(source.orders),sourceRows(source.plans),today,sourceRows(source.customers),blockedCustomers);
 const planning=commercialPlanning(quotes,sales,outcomes,today,rate);
 return {today,summary,priorityTotal:priorities.length,priorities:priorities.slice(0,50),planning,recommendations,canUseFiscal,
  invalidRate:monthRate!==null&&rate===null};
}
