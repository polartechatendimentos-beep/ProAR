import {previewCompetenceResult,type ResultTitle} from "./automation-competence-result.ts";
export type LinkedTitle=ResultTitle&{serviceOrderId?:unknown;empenhoId?:unknown};
export type LinkedOrder={id?:unknown;certameId?:unknown;serviceType?:unknown;pmoc?:unknown};
export type LinkedContract={id?:unknown};
const id=(v:unknown):v is string=>typeof v==="string"&&!!v.trim()&&v===v.trim()&&v.length<=200;
function uniqueIndex<T extends {id?:unknown}>(rows:readonly T[]){
 const unique=new Map<string,T>(),duplicates=new Set<string>();
 for(const row of rows){if(!row||!id(row.id))continue;if(unique.has(row.id)||duplicates.has(row.id)){unique.delete(row.id);duplicates.add(row.id);}else unique.set(row.id,row);}
 return unique;
}
export function linkedOperationalResult(titles:readonly LinkedTitle[],orders:readonly LinkedOrder[],contracts:readonly LinkedContract[],from:string,to:string){
 if(orders.length>10000||contracts.length>10000||titles.length>10000)throw Error("Fonte acima do limite.");
 const orderIndex=uniqueIndex(orders),contractIndex=uniqueIndex(contracts);
 const mapped=titles.map(t=>{
  if(!t)return {title:t,orderCategory:null,contractCategory:null,serviceCategory:null,pmocCategory:null};
  const order=id(t.serviceOrderId)?orderIndex.get(t.serviceOrderId):undefined;
  const orderCategory=order&&id(order.id)?"OS: "+order.id:null;
  const contractCategory=order&&id(order.certameId)&&contractIndex.has(order.certameId)?"Certame: "+order.certameId:null;
  const serviceCategory=order&&typeof order.serviceType==="string"&&order.serviceType.trim()?"Tipo: "+order.serviceType.trim().slice(0,150):null;
  const p=order?.pmoc;
  const pmocCategory=order?(p&&typeof p==="object"&&"hasPmoc" in p&&p.hasPmoc===true?"OS com PMOC declarado":"OS sem PMOC declarado"):null;
  return {title:t,orderCategory,contractCategory,serviceCategory,pmocCategory};
 });
 const project=(field:"orderCategory"|"contractCategory"|"serviceCategory"|"pmocCategory")=>{
  const result=previewCompetenceResult(mapped.map(m=>m.title?{...m.title,category:m[field]}:m.title),from,to);
  // The unlinked category can fall below the 100 displayed rows. Recompute its
  // totals using the full dataset's eligibility checks via a binary grouping.
  const coverage=previewCompetenceResult(mapped.map(m=>m.title?{...m.title,category:m[field]===null?"unlinked":"linked"}:m.title),from,to);
  const missing=coverage.categories.find(g=>g.category==="unlinked");
  const linked=coverage.categories.find(g=>g.category==="linked");
  return {total:result.total,rows:result.categories,groupCount:result.categoryCount,other:result.otherCategories,linkedCount:(linked?.receiveCount??0)+(linked?.payCount??0),unlinkedCount:(missing?.receiveCount??0)+(missing?.payCount??0),unlinkedReceiveCents:missing?.receiveCents??0,unlinkedPayCents:missing?.payCents??0,excluded:result.excluded,undated:result.undated,complete:result.complete,uncategorized:result.uncategorized};
 };
 return {from,to,orders:project("orderCategory"),contracts:project("contractCategory"),serviceTypes:project("serviceCategory"),pmoc:project("pmocCategory"),persisted:false as const,profitValidated:false as const};
}
