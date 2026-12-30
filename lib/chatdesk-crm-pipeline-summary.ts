import type {CrmItem} from "./chatdesk-crm.ts";
type Filter={search:string;source:string;recoveryOnly:boolean};
type Page<T>={items:T[];hasMore:boolean;nextOffset:number};
type FilterItem={stage:string;customerName?:string;phone:string;service?:string;source?:string;followUpOverdue?:boolean;budgetId?:string;orderId?:string};
type SummaryItem={stage:string;evidenceStage?:string;value?:number};
type SortItem=FilterItem&{followUpHours?:number;leadScore?:number;value?:number};
export type CrmSort="returns"|"score"|"value"|"original";
export function isEligibleCrmRecovery(item:FilterItem){return item.stage==="sent"&&item.followUpOverdue===true&&Boolean(item.budgetId)&&!item.orderId;}
const knownNumber=(n:unknown)=>typeof n==="number"&&Number.isFinite(n)?n:null;
function descendingKnown(a:unknown,b:unknown){
 const first=knownNumber(a),second=knownNumber(b);
 return first===null?(second===null?0:1):second===null?-1:second-first;
}
/** Presentation only: no mutation and no new eligibility or consent decisions. */
export function sortCrmOpportunities<T extends SortItem>(items:readonly T[],order:CrmSort):T[]{
 if(order==="original")return [...items];
 return [...items].sort((a,b)=>{
  if(order==="score")return descendingKnown(a.leadScore,b.leadScore);
  if(order==="value")return descendingKnown(a.value,b.value);
  const ar=isEligibleCrmRecovery(a),br=isEligibleCrmRecovery(b);
  return Number(br)-Number(ar)||(ar&&br?descendingKnown(a.followUpHours,b.followUpHours):0)||descendingKnown(a.leadScore,b.leadScore);
 });
}
export function boundedCrmSearch(value:string){return value.trim().slice(0,120);}
const normalized=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/\s+/g," ").trim();
export function crmSearchKey(value:string){return normalized(boundedCrmSearch(value));}
/** Same predicates for the current cards and the server-side bounded scan. */
export function matchesCrmPipelineFilter(item:FilterItem,filter:Filter){
 const search=boundedCrmSearch(filter.search),needle=crmSearchKey(search);
 const phoneNeedle=/^[+\d().\s-]+$/.test(search)?search.replace(/\D/g,""):"";
 const phoneMatches=phoneNeedle.length>=3&&item.phone.replace(/\D/g,"").includes(phoneNeedle);
 return (!filter.recoveryOnly||isEligibleCrmRecovery(item))&&
 (filter.source==="Todas"||item.source===filter.source)&&
 (!needle||phoneMatches||[item.customerName,item.phone,item.service].some(value=>normalized(String(value||"")).includes(needle)));
}
export function summarizeCrmItems(items:SummaryItem[]){
 const stage=(item:SummaryItem)=>item.evidenceStage||item.stage;
 const valueCents=items.reduce((sum,item)=>sum+(typeof item.value==="number"&&Number.isFinite(item.value)?Math.round(item.value*100):0),0);
 return {total:items.length,active:items.filter(item=>!["completed","invoiced","paid","closed"].includes(stage(item))).length,
  sent:items.filter(item=>["sent","approved"].includes(stage(item))).length,completed:items.filter(item=>["completed","invoiced","paid"].includes(stage(item))).length,valueCents};
}
/** Only rows projected by the authorized channel-specific reader. Bounded, deduplicated and explicitly partial on an incomplete/unstable scan. */
export async function scanCrmPipeline<T>(read:(offset:number,size:number)=>Promise<Page<T>>,project:(row:T)=>CrmItem[],filter:Filter,maxPages=4,pageSize=25){
 const unique=new Map<string,CrmItem>();let offset=0,complete=false,duplicate=false,visibleChats=0;
 for(let index=0;index<maxPages;index++){
  const page=await read(offset,pageSize);visibleChats+=page.items.length;
  for(const row of page.items)for(const item of project(row)){
   if(unique.has(item.key)){duplicate=true;continue;}
   unique.set(item.key,item);
  }
  if(!page.hasMore){complete=!duplicate;break;}
  if(!Number.isSafeInteger(page.nextOffset)||page.nextOffset<=offset){break;}
  offset=page.nextOffset;
 }
 return {...summarizeCrmItems([...unique.values()].filter(item=>matchesCrmPipelineFilter(item,filter))),complete,visibleChats};
}
