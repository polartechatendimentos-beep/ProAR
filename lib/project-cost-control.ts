import {brazilDay} from "./procurement-readiness.ts";
import {orderCostEvidence} from "./order-cost-evidence.ts";
import {recordedVisitMinutes} from "./agenda-visit-timing.ts";
export const PROJECT_COST_MODULE="Controle financeiro de projetos";
type Row=Record<string,unknown>;
export type ProjectCostRevision={id:string;scope:"work"|"contract";projectId:string;supersedesId:string|null;plannedRevenue:number|null;costBudget:number|null;remainingCost:number|null;manualActualCost:number|null;manualEarnedRevenue:number|null;remainingConfirmed:boolean;reason:string;asOf:string;createdAt:string;status:"Ativo"};
const numeric=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e10&&Math.abs(v*100-Math.round(v*100))<1e-5;
const nullable=(v:unknown)=>v===null||numeric(v);
const dateValid=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(Date.parse(v+"T00:00:00Z")).toISOString().slice(0,10)===v;
const money=(n:number)=>Math.round(n*100)/100;
export function validProjectCostRevision(row:Row):row is Row&ProjectCostRevision{
 return typeof row.id==="string"&&/^PCOST-[a-zA-Z0-9-]{1,80}$/.test(row.id)&&["work","contract"].includes(String(row.scope))&&typeof row.projectId==="string"&&row.projectId.trim().length>0&&row.projectId.length<=150&&
 (row.supersedesId===null||(typeof row.supersedesId==="string"&&row.supersedesId!==row.id&&/^PCOST-[a-zA-Z0-9-]{1,80}$/.test(row.supersedesId)))&&
 [row.plannedRevenue,row.costBudget,row.remainingCost,row.manualActualCost,row.manualEarnedRevenue].every(nullable)&&
 (row.scope!=="contract"||(row.manualActualCost===null&&row.manualEarnedRevenue===null))&&
 [row.plannedRevenue,row.costBudget,row.remainingCost,row.manualActualCost,row.manualEarnedRevenue].some(v=>v!==null)&&
 typeof row.remainingConfirmed==="boolean"&&(!row.remainingConfirmed||row.remainingCost!==null)&&typeof row.reason==="string"&&row.reason.trim().length>=5&&row.reason.length<=500&&dateValid(row.asOf)&&typeof row.createdAt==="string"&&Number.isFinite(Date.parse(row.createdAt))&&row.status==="Ativo";
}
export function projectCostHistory(rows:Row[],scope:"work"|"contract",projectId:string){
 const relevant=rows.filter(r=>r.scope===scope&&r.projectId===projectId);
 if(!relevant.length)return {latest:null as ProjectCostRevision|null,history:[] as ProjectCostRevision[],conflict:false};
 const valid=relevant.filter(validProjectCostRevision);
 const roots=valid.filter(r=>r.supersedesId===null);
 if(valid.length!==relevant.length||new Set(valid.map(r=>r.id)).size!==valid.length||roots.length!==1)return {latest:null,history:[],conflict:true};
 const chain:ProjectCostRevision[]=[roots[0]];
 while(chain.length<=valid.length){const children=valid.filter(r=>r.supersedesId===chain.at(-1)?.id);if(!children.length)break;if(children.length!==1||chain.some(r=>r.id===children[0].id))return {latest:null,history:[],conflict:true};chain.push(children[0]);}
 return chain.length===valid.length?{latest:chain.at(-1)??null,history:chain,conflict:false}:{latest:null,history:[],conflict:true};
}
export function verifyProjectCostRevision(row:Row,prior:Row[],contracts:Row[],now=new Date()){
 if(!validProjectCostRevision(row)||row.asOf>brazilDay(now))throw Error("Revisão financeira inválida ou data futura.");
 if(row.scope==="contract"&&contracts.filter(r=>r.id===row.projectId).length!==1)throw Error("Certame não encontrado na empresa.");
 const previous=projectCostHistory(prior,row.scope,row.projectId);
 if(previous.conflict||row.supersedesId!==(previous.latest?.id??null))throw Error("Controle financeiro atualizado. Recarregue para revisar a última versão.");
}
// Consultive only: one unambiguous OS ID per source; no payroll or financial posting.
export function contractCostEvidence(id:string,orders:Row[],catalog:Row[],stock:Row[],costEntries:Row[],now=Date.now()){
 const orderId=(o:Row)=>typeof o.id==="string"&&o.id.length>0&&o.id.trim()===o.id?o.id:null;
 const counts=new Map<string,number>();
 for(const o of orders){const key=orderId(o);if(key)counts.set(key,(counts.get(key)??0)+1);}
 const linked=orders.filter(o=>id.trim()&&o.certameId===id&&!/cancelad/i.test(String(o.status||"")));
 const unique=linked.filter(o=>{const key=orderId(o);return key!==null&&counts.get(key)===1;});
 const ambiguous=linked.length-unique.length;
 const concluded=unique.filter(o=>/conclu[ií]d|finalizad/i.test(String(o.status||"")));
 const results=concluded.map(o=>({e:orderCostEvidence(o,catalog,stock,costEntries),minutes:recordedVisitMinutes({
  id:String(o.id),date:String(o.date??""),status:String(o.status??""),checkInAt:typeof o.checkInAt==="string"?o.checkInAt:undefined,checkOutAt:typeof o.checkOutAt==="string"?o.checkOutAt:undefined
 },now)}));
 const known=results.filter(r=>r.e.complete),timed=results.filter(r=>r.minutes!==null),paired=timed.filter(r=>r.e.labor!==null&&!r.e.entryConflict);
 const pairedMinutes=paired.reduce((sum,r)=>sum+(r.minutes??0),0);
 const pairedLabor=money(paired.reduce((sum,r)=>sum+(r.e.labor??0),0));
 const sourceComplete=ambiguous===0;
 return {count:concluded.length,complete:known.length,open:unique.length-concluded.length,ambiguous,
  knownCost:money(known.reduce((sum,r)=>sum+r.e.identified,0)),costComplete:sourceComplete&&known.length===concluded.length,
  knownRevenue:money(known.reduce((sum,r)=>sum+(r.e.revenue??0),0)),revenueComplete:sourceComplete&&known.length===concluded.length&&known.every(r=>r.e.revenue!==null),
  measured:timed.length,recordedMinutes:timed.length?Math.round(timed.reduce((sum,r)=>sum+(r.minutes??0),0)):null,
  paired:paired.length,pairedLabor:paired.length?pairedLabor:null,
  laborPerVisitHour:pairedMinutes>0?money(pairedLabor*60/pairedMinutes):null};
}
export function projectCostForecast(revision:ProjectCostRevision|null,actualCost:number|null,complete:boolean,earnedRevenue:number|null){
 const budget=revision?.costBudget??null,plannedRevenue=revision?.plannedRevenue??null,remaining=revision?.remainingCost??null;
 const available=budget!==null&&actualCost!==null?money(budget-actualCost):null;
 const projected=revision?.remainingConfirmed&&remaining!==null&&actualCost!==null&&complete?money(actualCost+remaining):null;
 const projectedProfit=plannedRevenue!==null&&projected!==null?money(plannedRevenue-projected):null;
 const actualResult=earnedRevenue!==null&&actualCost!==null&&complete?money(earnedRevenue-actualCost):null;
 return {available,projected,projectedProfit,projectedMargin:projectedProfit!==null&&plannedRevenue!==null&&plannedRevenue>0?money(projectedProfit/plannedRevenue*100):null,overBudget:budget!==null&&projected!==null&&projected>budget,actualResult};
}
