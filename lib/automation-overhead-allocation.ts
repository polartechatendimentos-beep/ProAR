import {financeCents} from "./automation-finance-overview.ts";
export type AllocationItem={reference:string;weight:number};
export function overheadAllocation(amount:number,items:readonly AllocationItem[]){
 const cents=financeCents(amount);
 if(cents===null||cents===0||items.length<1||items.length>100)throw Error("Informe valor positivo e de 1 a 100 destinos.");
 const ids=new Set<string>();let total=BigInt(0);
 const normalized=items.map(item=>{
  const reference=item.reference.trim(),weight=Math.round(item.weight*1000);
  if(!reference||reference.length>100||ids.has(reference.toLocaleLowerCase("pt-BR"))||!Number.isFinite(item.weight)||!Number.isSafeInteger(weight)||weight<=0||weight>1000000000||Math.abs(item.weight*1000-weight)>0.0001)throw Error("Destino duplicado ou peso inválido.");
  ids.add(reference.toLocaleLowerCase("pt-BR"));total+=BigInt(weight);return {reference,weight};
 });
 const rows=normalized.map((r,i)=>{const numerator=BigInt(cents)*BigInt(r.weight);return {...r,i,allocatedCents:Number(numerator/total),remainder:numerator%total};});
 const remaining=cents-rows.reduce((n,r)=>n+r.allocatedCents,0);
 const ranked=[...rows].sort((a,b)=>a.remainder===b.remainder?a.i-b.i:a.remainder>b.remainder?-1:1);
 for(let i=0;i<remaining;i++)ranked[i].allocatedCents++;
 return {totalCents:cents,rows:rows.map(r=>({reference:r.reference,weight:r.weight/1000,allocatedCents:r.allocatedCents})),simulation:true as const,persisted:false as const};
}
