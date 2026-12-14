import {financeCents} from "./automation-finance-overview.ts";
import {manualBreakEven,breakEvenScenario} from "./automation-break-even.ts";
export const projectionKinds=["pessimistic","base","optimistic"] as const;
export type ProjectionKind=typeof projectionKinds[number];
export type ProjectionInput={kind:ProjectionKind;monthlyRevenue:number;monthlyFixed:number;variablePercent:number};
export function profitabilityProjection(inputs:readonly ProjectionInput[],months:number,monthlyTarget:number){
 const targetCents=financeCents(monthlyTarget);
 if(!Number.isInteger(months)||months<1||months>12||targetCents===null||inputs.length!==3)throw Error("Informe três cenários, horizonte de 1 a 12 meses e meta válida.");
 const kinds=new Set(inputs.map(i=>i.kind));
 if(kinds.size!==3||!projectionKinds.every(k=>kinds.has(k)))throw Error("Informe um cenário de cada tipo.");
 const rows=projectionKinds.map(kind=>{
  const i=inputs.find(x=>x.kind===kind)!;
  const r=manualBreakEven(i.monthlyFixed,i.monthlyRevenue,i.variablePercent);
  const required=breakEvenScenario({fixedCents:r.fixedCents+targetCents,expectedRevenueCents:r.expectedRevenueCents,variableNumerator:Math.round(i.variablePercent*100),variableDenominator:10000});
  const scale=(n:number)=>{const v=n*months;if(!Number.isSafeInteger(v))throw Error("Total fora do limite seguro.");return v;};
  return {kind,monthly:r,monthlyTargetCents:targetCents,monthlyTargetRevenueCents:required.breakEvenCents,monthlyTargetGapCents:targetCents-r.operatingResultCents,targetMet:r.operatingResultCents>=targetCents,operatingMarginPercent:r.expectedRevenueCents>0?r.operatingResultCents/r.expectedRevenueCents*100:null,period:{revenueCents:scale(r.expectedRevenueCents),fixedCents:scale(r.fixedCents),variableCents:scale(r.variableCents),resultCents:scale(r.operatingResultCents),targetCents:scale(targetCents),targetGapCents:scale(targetCents-r.operatingResultCents)}};
 });
 const ordered=rows[0].monthly.operatingResultCents<=rows[1].monthly.operatingResultCents&&rows[1].monthly.operatingResultCents<=rows[2].monthly.operatingResultCents;
 return {months,rows,ordered,simulation:true as const,persisted:false as const,accountingResult:false as const};
}
