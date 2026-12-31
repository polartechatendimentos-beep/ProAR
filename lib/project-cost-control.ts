import {brazilDay} from "./procurement-readiness.ts";
import {orderCostEvidence} from "./order-cost-evidence.ts";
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
export function contractCostEvidence(id:string,orders:Row[],catalog:Row[],stock:Row[],costEntries:Row[]){
 const linked=orders.filter(o=>o.certameId===id&&!/cancelad/i.test(String(o.status||"")));
 const concluded=linked.filter(o=>/conclu[ií]d/i.test(String(o.status||"")));
 const results=concluded.map(o=>orderCostEvidence(o,catalog,stock,costEntries));
 const known=results.filter(e=>e.complete);
 return {count:concluded.length,complete:known.length,open:linked.length-concluded.length,knownCost:money(known.reduce((sum,e)=>sum+e.identified,0)),costComplete:known.length===concluded.length,knownRevenue:money(known.reduce((sum,e)=>sum+(e.revenue??0),0)),revenueComplete:known.length===concluded.length&&known.every(e=>e.revenue!==null)};
}
export function projectCostForecast(revision:ProjectCostRevision|null,actualCost:number|null,complete:boolean,earnedRevenue:number|null){
 const budget=revision?.costBudget??null,plannedRevenue=revision?.plannedRevenue??null,remaining=revision?.remainingCost??null;
 const available=budget!==null&&actualCost!==null?money(budget-actualCost):null;
 const projected=revision?.remainingConfirmed&&remaining!==null&&actualCost!==null&&complete?money(actualCost+remaining):null;
 const projectedProfit=plannedRevenue!==null&&projected!==null?money(plannedRevenue-projected):null;
 const actualResult=earnedRevenue!==null&&actualCost!==null&&complete?money(earnedRevenue-actualCost):null;
 const plannedMargin=budget!==null&&plannedRevenue!==null&&plannedRevenue>0?(plannedRevenue-budget)/plannedRevenue*100:null;
 const actualMargin=actualResult!==null&&earnedRevenue!==null&&earnedRevenue>0?actualResult/earnedRevenue*100:null;
 const projectedMargin=projectedProfit!==null&&plannedRevenue!==null&&plannedRevenue>0?projectedProfit/plannedRevenue*100:null;
 return {available,projected,projectedProfit,plannedMargin:plannedMargin===null?null:money(plannedMargin),projectedMargin:projectedMargin===null?null:money(projectedMargin),actualMargin:actualMargin===null?null:money(actualMargin),projectedMarginGap:plannedMargin!==null&&projectedMargin!==null?money(projectedMargin-plannedMargin):null,overBudget:budget!==null&&projected!==null&&projected>budget,actualResult};
}
