import {previewCompetenceResult} from "./automation-competence-result.ts";
import type {LinkedTitle,LinkedOrder} from "./automation-linked-operational-result.ts";
export type PortfolioOrder=LinkedOrder&{customerId?:unknown;status?:unknown};
export type PortfolioContract={id?:unknown;status?:unknown};
export type PortfolioCommitment={id?:unknown;certameId?:unknown;status?:unknown};
export type PortfolioSelection={mode:"contract";contractId:string}|{mode:"pmoc";customerId:string;identifier:string};
const valid=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v;
const cancelled=(v:unknown)=>typeof v==="string"&&/cancelad/i.test(v);
function index<T extends {id?:unknown}>(rows:readonly T[]){
 const m=new Map<string,T>(),duplicates=new Set<string>();
 for(const r of rows){if(!r||!valid(r.id))continue;if(m.has(r.id)||duplicates.has(r.id)){m.delete(r.id);duplicates.add(r.id);}else m.set(r.id,r);}
 return m;
}
export function portfolioMarginEvidence(titles:readonly LinkedTitle[],orders:readonly PortfolioOrder[],contracts:readonly PortfolioContract[],commitments:readonly PortfolioCommitment[],selection:PortfolioSelection,from:string,to:string){
 if([titles,orders,contracts,commitments].some(r=>r.length>10000))throw Error("Fonte acima do limite.");
 const oi=index(orders),ci=index(contracts),ei=index(commitments);
 const target=selection.mode==="contract"?ci.get(selection.contractId):null;
 if(selection.mode==="contract"&&(!valid(selection.contractId)||!target||cancelled(target.status)))throw Error("Certame inexistente, duplicado ou cancelado.");
 if(selection.mode==="pmoc"&&(!valid(selection.customerId)||!valid(selection.identifier)))throw Error("Informe cliente e identificador declarado na OS.");
 const selectedOrders=new Set<string>();
 for(const [id,o] of oi){
  if(cancelled(o.status))continue;
  if(selection.mode==="contract"?o.certameId===selection.contractId:o.customerId===selection.customerId&&o.pmoc&&typeof o.pmoc==="object"&&"hasPmoc" in o.pmoc&&o.pmoc.hasPmoc===true&&"identifier" in o.pmoc&&o.pmoc.identifier===selection.identifier)selectedOrders.add(id);
 }
 const selectedCommitments=new Set<string>();
 if(selection.mode==="contract")for(const [id,e] of ei)if(e.certameId===selection.contractId&&!cancelled(e.status))selectedCommitments.add(id);
 const rawOrderIds=new Set(orders.filter(o=>o&&valid(o.id)&&(selection.mode==="contract"?o.certameId===selection.contractId:o.customerId===selection.customerId&&o.pmoc&&typeof o.pmoc==="object"&&"identifier" in o.pmoc&&o.pmoc.identifier===selection.identifier)).map(o=>o.id));
 const rawCommitmentIds=new Set(selection.mode==="contract"?commitments.filter(e=>e&&valid(e.id)&&e.certameId===selection.contractId).map(e=>e.id):[]);
 let conflicting=0;
 const tagged=titles.map(t=>{
  if(!t)return t;
  const os=valid(t.serviceOrderId)?oi.get(t.serviceOrderId):undefined,emp=valid(t.empenhoId)?ei.get(t.empenhoId):undefined;
  const byOs=valid(t.serviceOrderId)&&selectedOrders.has(t.serviceOrderId),byEmp=valid(t.empenhoId)&&selectedCommitments.has(t.empenhoId);
  const rawOs=valid(t.serviceOrderId)&&rawOrderIds.has(t.serviceOrderId);
  const rawEmp=selection.mode==="contract"&&valid(t.empenhoId)&&rawCommitmentIds.has(t.empenhoId);
  let selected=byOs||byEmp;
  const bad=(byOs||byEmp||rawOs||rawEmp)&&(!selected||(t.serviceOrderId!=null&&t.serviceOrderId!==""&&(!os||cancelled(os.status)||!byOs))||(t.empenhoId!=null&&t.empenhoId!==""&&(selection.mode==="pmoc"||!emp||cancelled(emp.status)||!byEmp)));
  if(bad){selected=false;if(!cancelled(t.status))conflicting++;}
  return {...t,category:bad?"conflict":selected?"selected":"outside"};
 });
 const result=previewCompetenceResult(tagged,from,to);
 const selected=result.categories.find(c=>c.category==="selected");
 const revenueCents=selected?.receiveCents??0,payableCents=selected?.payCents??0;
 return {mode:selection.mode,from,to,orderCount:selectedOrders.size,commitmentCount:selectedCommitments.size,revenueCents,payableCents,receiveCount:selected?.receiveCount??0,payCount:selected?.payCount??0,conflicting,sourceExcluded:result.excluded,sourceUndated:result.undated,simulationAllowed:revenueCents>0&&conflicting===0&&result.complete,persisted:false as const,profitValidated:false as const};
}
