import {financeCents} from "./automation-finance-overview.ts";
export type BreakEvenInput={fixedCents:number;expectedRevenueCents:number;variableNumerator:number;variableDenominator:number};
const safe=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=1000000000000000;
const checked=(v:bigint)=>{const n=Number(v);if(!Number.isSafeInteger(n))throw Error("Resultado fora do limite seguro.");return n;};
const ceilDiv=(a:bigint,b:bigint)=>(a+b-BigInt(1))/b;
export function breakEvenScenario(input:BreakEvenInput){
 const {fixedCents,expectedRevenueCents,variableNumerator,variableDenominator}=input;
 if(![fixedCents,expectedRevenueCents,variableNumerator,variableDenominator].every(safe)||variableDenominator===0)throw Error("Informe custos, receita e base de cálculo válidos.");
 const den=BigInt(variableDenominator),num=BigInt(variableNumerator),fixed=BigInt(fixedCents),revenue=BigInt(expectedRevenueCents);
 const variableCents=checked(ceilDiv(revenue*num,den)),contributionCents=expectedRevenueCents-variableCents,operatingResultCents=contributionCents-fixedCents;
 if(!Number.isSafeInteger(operatingResultCents))throw Error("Resultado fora do limite seguro.");
 const contributionPercent=(variableDenominator-variableNumerator)/variableDenominator*100;
 const viable=num<den;
 let breakEvenCents:number|null=null,safetyCents:number|null=null,safetyPercent:number|null=null,additionalRevenueCents:number|null=null;
 if(viable){
  breakEvenCents=checked(ceilDiv(fixed*den,den-num));
  safetyCents=expectedRevenueCents-breakEvenCents;
  additionalRevenueCents=Math.max(0,-safetyCents);
  safetyPercent=expectedRevenueCents>0?safetyCents/expectedRevenueCents*100:null;
 }
 return {fixedCents,expectedRevenueCents,variableCents,variablePercent:variableNumerator/variableDenominator*100,contributionCents,contributionPercent,operatingResultCents,viable,breakEvenCents,safetyCents,safetyPercent,additionalRevenueCents,simulation:true as const,persisted:false as const,accountingResult:false as const};
}
export function manualBreakEven(fixed:number,expectedRevenue:number,variablePercent:number){
 const f=financeCents(fixed),r=financeCents(expectedRevenue),v=Math.round(variablePercent*100);
 if(f===null||r===null||!Number.isFinite(variablePercent)||variablePercent<0||variablePercent>1000||Math.abs(variablePercent*100-v)>0.00001)throw Error("Informe valores válidos e percentual com até duas casas decimais.");
 return breakEvenScenario({fixedCents:f,expectedRevenueCents:r,variableNumerator:v,variableDenominator:10000});
}
export function classifiedBreakEven(operatingRevenueCents:number,deductionsCents:number,variableCents:number,fixedCents:number){
 if(![operatingRevenueCents,deductionsCents,variableCents,fixedCents].every(safe)||operatingRevenueCents===0)throw Error("Receita operacional bruta positiva e classificação válida são necessárias.");
 return breakEvenScenario({fixedCents,expectedRevenueCents:operatingRevenueCents,variableNumerator:deductionsCents+variableCents,variableDenominator:operatingRevenueCents});
}
