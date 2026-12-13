import type {compareBudgetActual} from "./automation-budget-actual.ts";
import {financeCents} from "./automation-finance-overview.ts";
type Comparison=ReturnType<typeof compareBudgetActual>;
export function budgetDeviationAlerts(result:Comparison,minimumAmount:number,minimumPercent:number){
 const amount=financeCents(minimumAmount),bp=Math.round(minimumPercent*100);
 if(amount===null||!Number.isFinite(minimumPercent)||minimumPercent<0||minimumPercent>1000||Math.abs(minimumPercent*100-bp)>0.00001)throw Error("Limites de alerta inválidos.");
 if(!result.coverage)return {blocked:true,alerts:[],missing:result.noTitleCount,unplanned:result.unplannedCount,persisted:false as const};
 type Alert={category:string|null;direction:"Receber"|"Pagar";kind:"unplanned_expense"|"expense_overrun"|"revenue_shortfall";amountCents:number;percent:number|null};
 const alerts=result.rows.flatMap<Alert>(r=>{
  if(r.status==="unplanned"&&r.direction==="Pagar"&&r.registeredCents!==null&&r.registeredCents>0&&r.registeredCents>=amount)return [{category:r.category,direction:r.direction,kind:"unplanned_expense" as const,amountCents:r.registeredCents,percent:null}];
  if(r.status!=="matched"||r.favorable!==false||r.deltaCents===null||r.plannedCents===null)return [];
  const deviation=Math.abs(r.deltaCents);
  if(deviation<amount||deviation===0)return [];
  if(r.plannedCents>0&&BigInt(deviation)*BigInt(10000)<BigInt(r.plannedCents)*BigInt(bp))return [];
  return [{category:r.category,direction:r.direction,kind:r.direction==="Pagar"?"expense_overrun" as const:"revenue_shortfall" as const,amountCents:deviation,percent:r.percent===null?null:Math.abs(r.percent)}];
 }).sort((a,b)=>b.amountCents-a.amountCents||String(a.category??"").localeCompare(String(b.category??""),"pt-BR"));
 return {blocked:false,alerts,missing:result.noTitleCount,unplanned:result.unplannedCount,persisted:false as const};
}
