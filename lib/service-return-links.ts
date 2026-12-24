import {orderCostEvidence} from "./order-cost-evidence.ts";
type Row=Record<string,unknown>;
export const returnKinds=["Garantia em análise","Retrabalho confirmado","Retorno técnico"] as const;
export type ReturnKind=typeof returnKinds[number];
export type ServiceReturnLink={originalOrderId:string;kind:ReturnKind;reason:string};
const id=(v:unknown)=>typeof v==="string"&&v.trim()===v&&v.length>0?v:"";
const completed=(status:unknown)=>/^conclu[ií]d[ao]$/i.test(String(status||"").trim());
export function validReturnLink(v:unknown):v is ServiceReturnLink{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const r=v as Row;return Object.keys(r).length===3&&Boolean(id(r.originalOrderId))&&returnKinds.includes(r.kind as ReturnKind)&&typeof r.reason==="string"&&r.reason.trim().length>=5&&r.reason.length<=500;
}
export function eligibleReturnOrigins(order:Row,orders:Row[]){
 const customer=id(order.customerId),current=id(order.id);
 if(!customer||!current)return [];
 return orders.filter(o=>id(o.id)&&o.id!==current&&o.customerId===customer&&completed(o.status)&&o.returnLink==null&&orders.filter(r=>r.id===o.id).length===1);
}
export function returnLinkProblem(order:Row,orders:Row[]){
 const link=order.returnLink;
 if(!validReturnLink(link))return "Informe OS original, classificação e justificativa do retorno.";
 if(!eligibleReturnOrigins(order,orders).some(o=>o.id===link.originalOrderId))return "A OS original precisa estar concluída, sem outro vínculo de retorno e pertencer ao mesmo cliente confirmado.";
 return "";
}
export function assertReturnLinks(previous:Row[],next:Row[]){
 for(const o of next){
  const old=previous.find(p=>p.id===o.id);
  const has=o.returnLink!=null;
  if(!has&&old?.returnLink!=null)throw Error("Preserve o vínculo histórico do retorno; corrija a referência e justificativa.");
  if(!has)continue;
  const problem=returnLinkProblem(o,next);
  if(problem)throw Error(problem);
 }
}
export function returnCostReview(orders:Row[],catalog:Row[],ledger:Row[],entries:Row[]=[]){
 const rows=orders.filter(o=>o.returnLink!=null).map(o=>{
  const valid=orders.filter(x=>x.id===o.id).length===1&&!returnLinkProblem(o,orders);
  const link=valid&&validReturnLink(o.returnLink)?o.returnLink:null;
  const final=completed(o.status);
  const e=valid&&final?orderCostEvidence(o,catalog,ledger,entries):null;
  return {id:id(o.id),originalOrderId:link?.originalOrderId??"",kind:link?.kind??null,status:String(o.status||""),valid,final,cost:e?.complete?e.identified:null};
 });
 const complete=rows.filter(r=>r.cost!==null);
 return {rows,valid:rows.filter(r=>r.valid).length,complete:complete.length,cost:Math.round(complete.reduce((n,r)=>n+(r.cost??0),0)*100)/100};
}
