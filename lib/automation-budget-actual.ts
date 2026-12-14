import {readBudgetPlan,type BudgetPlan} from "./automation-budget-plan.ts";
import {previewCompetenceResult,type ResultTitle} from "./automation-competence-result.ts";
import {financeDay} from "./automation-finance-overview.ts";
import {comparisonPeriods} from "./automation-finance-period-comparison.ts";
export type BudgetDirection="Receber"|"Pagar";
export function budgetActualSnapshot(titles:readonly ResultTitle[],month:string,today:string){
 if(!financeDay(today))throw Error("Data de referência inválida.");
 const b=comparisonPeriods("month",month).current;
 if(b.from>today)throw Error("Competência ainda não iniciada.");
 const r=previewCompetenceResult(titles,b.from,b.to);
 return {month,today,closed:b.to<today,total:r.total,categories:r.categories,categoryCount:r.categoryCount,excluded:r.excluded,undated:r.undated,uncategorized:r.uncategorized,complete:r.complete&&r.categoryCount<=100,nominal:true as const,persisted:false as const};
}
export type BudgetActual=ReturnType<typeof budgetActualSnapshot>;
type Row={category:string|null;direction:BudgetDirection;plannedCents:number|null;registeredCents:number|null;titleCount:number;status:"matched"|"unplanned"|"no_title";deltaCents:number|null;percent:number|null;favorable:boolean|null};
const key=(category:string|null,direction:BudgetDirection)=>JSON.stringify([category,direction]);
export function compareBudgetActual(plan:BudgetPlan,actual:BudgetActual){
 const p=readBudgetPlan(JSON.stringify(plan));
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(actual.month)||!actual.month.startsWith(p.year+"-")||actual.nominal!==true||actual.persisted!==false||!Array.isArray(actual.categories)||actual.categories.length>100)throw Error("Competência ou fonte incompatível com orçamento.");
 const planned=p.lines.filter(l=>l.month===actual.month);
 const registered=new Map<string,{category:string|null;direction:BudgetDirection;cents:number;count:number}>();
 const categoryKeys=new Set<string|null>();
 for(const g of actual.categories){
  if((g.category!==null&&typeof g.category!=="string")||categoryKeys.has(g.category))throw Error("Categorias da fonte inconsistentes.");
  categoryKeys.add(g.category);
  for(const direction of ["Receber","Pagar"] as const){
   const cents=direction==="Receber"?g.receiveCents:g.payCents,count=direction==="Receber"?g.receiveCount:g.payCount;
   if(!Number.isSafeInteger(cents)||cents<0||!Number.isSafeInteger(count)||count<0||(count===0)!==(cents===0))throw Error("Valores da fonte inconsistentes.");
   if(count>0)registered.set(key(g.category,direction),{category:g.category,direction,cents,count});
  }
 }
 const coverage=actual.complete&&actual.categoryCount===actual.categories.length&&actual.excluded===0&&actual.undated===0;
 const sum=(direction:BudgetDirection)=>[...registered.values()].filter(r=>r.direction===direction).reduce((n,r)=>n+r.cents,0);
 if(coverage&&(sum("Receber")!==actual.total.receiveCents||sum("Pagar")!==actual.total.payCents))throw Error("Totais da fonte não conciliam.");
 const rows:Row[]=planned.map(l=>{
  const match=registered.get(key(l.category,l.direction));registered.delete(key(l.category,l.direction));
  const delta=coverage&&match?match.cents-l.amountCents:null;
  return {category:l.category,direction:l.direction,plannedCents:l.amountCents,registeredCents:match?.cents??null,titleCount:match?.count??0,status:match?"matched":"no_title",deltaCents:delta,percent:delta!==null&&l.amountCents>0?delta/l.amountCents*100:null,favorable:delta===null?null:l.direction==="Receber"?delta>=0:delta<=0};
 });
 for(const r of registered.values())rows.push({category:r.category,direction:r.direction,plannedCents:null,registeredCents:r.cents,titleCount:r.count,status:"unplanned",deltaCents:null,percent:null,favorable:null});
 const totalPlanned=(d:BudgetDirection)=>planned.filter(l=>l.direction===d).reduce((s,l)=>s+l.amountCents,0);
 const totalUnplanned=(d:BudgetDirection)=>rows.filter(r=>r.direction===d&&r.status==="unplanned").reduce((s,r)=>s+(r.registeredCents??0),0);
 return {month:actual.month,closed:actual.closed,coverage,plannedReceiveCents:totalPlanned("Receber"),plannedPayCents:totalPlanned("Pagar"),registeredReceiveCents:actual.total.receiveCents,registeredPayCents:actual.total.payCents,unplannedReceiveCents:totalUnplanned("Receber"),unplannedPayCents:totalUnplanned("Pagar"),matchedCount:rows.filter(r=>r.status==="matched").length,noTitleCount:rows.filter(r=>r.status==="no_title").length,unplannedCount:rows.filter(r=>r.status==="unplanned").length,rows,nominal:true as const,persisted:false as const};
}
