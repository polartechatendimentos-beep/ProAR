import type {CrmItem} from "./chatdesk-crm.ts";
import type {InboxWhatsAppChannel} from "./whatsapp-multi-inbox.ts";
export type CrmNumber={channel:InboxWhatsAppChannel;accountNumber:string};
export type UnifiedCrmRow=Pick<CrmItem,"key"|"phone"|"customerId"|"customerName"|"service"|"stage"|"source"|"value"|"budgetId"|"orderId"|"evidenceStage"|"nextAction"|"originVerified"|"followUpOverdue"|"staffQuoteReview">&CrmNumber;
export type CrmScanInfo={channel:InboxWhatsAppChannel;accountNumber?:string;state:"complete"|"partial"|"unavailable"|"conflict"|"unconfigured";visibleChats:number;reviewCount:number};
export type UnifiedCrmGroup={key:string;customerName:string;service:string;stage:string;value?:number;budgetId?:string;orderId?:string;possibleDuplicate:boolean;conflictingRecord:boolean;rows:UnifiedCrmRow[]};
const norm=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLocaleLowerCase("pt-BR");
const person=(row:UnifiedCrmRow)=>row.customerId?"c:"+row.customerId:"p:"+row.phone;
const identity=(row:UnifiedCrmRow)=>[row.channel,row.accountNumber,row.phone,row.key].join(":");
const record=(row:UnifiedCrmRow)=>row.orderId?"os:"+row.orderId:row.budgetId?"budget:"+row.budgetId:"";
export function groupUnifiedCrm(rows:UnifiedCrmRow[],channel="all",search=""){
 const needle=norm(search),unique=new Map<string,UnifiedCrmRow>();
 for(const row of rows){
  if(!row.originVerified||!row.accountNumber||!row.phone||channel!=="all"&&channel!==row.channel+":"+row.accountNumber)continue;
  if(needle&&![row.customerName,row.phone,row.service,row.budgetId||"",row.orderId||""].some(v=>norm(v).includes(needle)))continue;
  unique.set(identity(row),row);
 }
 const byRecord=new Map<string,UnifiedCrmRow[]>(),unlinked=new Map<string,UnifiedCrmRow[]>();
 for(const row of unique.values()){
  const persisted=record(row),map=persisted?byRecord:unlinked,key=persisted||person(row)+":"+norm(row.service||"sem serviço");
  map.set(key,[...(map.get(key)||[]),row]);
 }
 const group=(key:string,entries:UnifiedCrmRow[],potential=false):UnifiedCrmGroup=>{
  const first=entries[0],budgetIds=[...new Set(entries.flatMap(x=>x.budgetId?[x.budgetId]:[]))],orderIds=[...new Set(entries.flatMap(x=>x.orderId?[x.orderId]:[]))],stages=[...new Set(entries.map(x=>x.evidenceStage||x.stage))];
  const cents=[...new Set(entries.flatMap(x=>typeof x.value==="number"&&Number.isFinite(x.value)?[Math.round(x.value*100)]:[]))];
  const inconsistent=!potential&&(budgetIds.length>1||orderIds.length>1||cents.length>1||stages.length>1||new Set(entries.map(person)).size>1);
  return {key,customerName:first.customerName,service:first.service,stage:inconsistent?"review":potential&&stages.includes("qualified")?"qualified":stages[0],
   ...(budgetIds.length===1?{budgetId:budgetIds[0]}:{}),...(orderIds.length===1?{orderId:orderIds[0]}:{}),...(cents.length===1&&!inconsistent&&!potential?{value:cents[0]/100}:{}),possibleDuplicate:potential,conflictingRecord:inconsistent,rows:entries};
 };
 const groups:UnifiedCrmGroup[]=[];
 for(const [key,entries] of byRecord)groups.push(group(key,entries));
 for(const [key,entries] of unlinked){
  if(new Set(entries.map(x=>x.channel+":"+x.accountNumber)).size>1)groups.push(group("review:"+key,entries,true));
  else for(const row of entries)groups.push(group("source:"+identity(row),[row]));
 }
 return groups;
}
export function unifiedCrmIndicators(groups:UnifiedCrmGroup[]){
 const all=groups.flatMap(g=>g.rows);
 const uniqueCustomers=new Set(all.map(person)).size;
 return {total:groups.length,customers:uniqueCustomers,negotiation:groups.filter(g=>["sent","approved"].includes(g.stage)).length,
  valueCents:groups.reduce((sum,g)=>sum+(typeof g.value==="number"?Math.round(g.value*100):0),0),
  review:groups.filter(g=>g.possibleDuplicate||g.conflictingRecord).length};
}

/** One confirmed origin per active proposal. Conflicts are not follow-up candidates. */
export function unifiedStaffQuoteReviews(groups:UnifiedCrmGroup[]){
 return groups.flatMap(group=>group.stage==="sent"&&!group.possibleDuplicate&&!group.conflictingRecord&&group.budgetId&&group.rows.length===1&&group.rows[0].staffQuoteReview?[group.rows[0]]:[]);
}
