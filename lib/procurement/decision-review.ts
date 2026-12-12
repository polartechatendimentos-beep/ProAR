import {reviewNumber} from "./item-pricing.ts";
export const DECISION_AXES=[
 {id:"technical",label:"Escopo e capacidade técnica",weight:30},
 {id:"documents",label:"Habilitação documental",weight:25},
 {id:"operations",label:"Equipe, equipamentos e prazos",weight:20},
 {id:"financial",label:"Viabilidade financeira",weight:15},
 {id:"logistics",label:"Logística e deslocamento",weight:10}
] as const;
export type AxisId=typeof DECISION_AXES[number]["id"];
export type AxisStatus="pending"|"adequate"|"attention"|"blocking";
export type AxisReview={status:AxisStatus;note:string};
export type Reviews=Record<AxisId,AxisReview>;
export function emptyReviews():Reviews{return Object.fromEntries(DECISION_AXES.map(axis=>[axis.id,{status:"pending",note:""}])) as Reviews;}
export function evaluateDecision(reviews:Reviews){
 const axes=DECISION_AXES.map(axis=>{const review=reviews[axis.id];const status=review&&review.note.trim().length>=5&&["adequate","attention","blocking"].includes(review.status)?review.status:"pending";return {...axis,status,note:review?.note||""};});
 const coverage=axes.filter(a=>a.status!=="pending").reduce((sum,a)=>sum+a.weight,0);
 const score=axes.reduce((sum,a)=>sum+a.weight*(a.status==="adequate"?1:a.status==="attention"?0.5:0),0);
 const blocking=axes.some(a=>a.status==="blocking");
 return {axes,coverage,score:coverage===100?score:null,decision:blocking?"Impedimento identificado":coverage<100?"Avaliação incompleta":axes.some(a=>a.status==="attention")?"Revisar antes de decidir":"Favorável para revisão gerencial"};
}
export function financialScenario(input:{revenue:string;cost:string;tax:string;targetMargin:string;workingCapital:string;availableCapital:string}){
 const revenue=reviewNumber(input.revenue),cost=reviewNumber(input.cost),tax=reviewNumber(input.tax),target=reviewNumber(input.targetMargin),working=reviewNumber(input.workingCapital),available=reviewNumber(input.availableCapital);
 if(revenue===null||revenue<=0||cost===null||tax===null||tax>=100||target===null||target>=100||tax+target>=100||working===null||available===null)return null;
 const net=revenue-cost-revenue*tax/100,margin=net/revenue*100;
 return {net,margin,minimumRevenue:cost/(1-tax/100-target/100),capitalGap:Math.max(0,working-available),belowTarget:margin<target,loss:net<0};
}
