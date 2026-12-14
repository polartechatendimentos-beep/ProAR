import {financeCents} from "./automation-finance-overview.ts";
export type BudgetLine={month:string;category:string;direction:"Receber"|"Pagar";amountCents:number};
export type BudgetPlan={version:1;year:number;lines:BudgetLine[]};
export type BudgetDraft={month:string;category:string;direction:"Receber"|"Pagar";amount:number};
const yearOk=(y:unknown):y is number=>typeof y==="number"&&Number.isInteger(y)&&y>=2001&&y<=2099;
const categoryOk=(c:unknown):c is string=>typeof c==="string"&&c.length>0&&c.length<=150&&c.trim()===c&&!/[\u0000-\u001f\u007f]/.test(c);
function validatePlan(value:unknown):BudgetPlan{
 if(!value||typeof value!=="object"||!("version" in value)||value.version!==1||!("year" in value)||!yearOk(value.year)||!("lines" in value)||!Array.isArray(value.lines)||value.lines.length<1||value.lines.length>1200)throw Error("Plano orçamentário inválido.");
 const year=value.year,seen=new Set<string>();
 const lines=value.lines.map((line:unknown)=>{
  if(!line||typeof line!=="object"||!("month" in line)||!("category" in line)||!("direction" in line)||!("amountCents" in line)||typeof line.month!=="string"||!new RegExp("^"+year+"-(0[1-9]|1[0-2])$").test(line.month)||!categoryOk(line.category)||(line.direction!=="Receber"&&line.direction!=="Pagar")||typeof line.amountCents!=="number"||!Number.isSafeInteger(line.amountCents)||line.amountCents<0||line.amountCents>100000000000)throw Error("Linha inválida: confira mês, categoria, direção e valor.");
  const key=JSON.stringify([line.month,line.category,line.direction]);if(seen.has(key))throw Error("Categoria repetida na mesma competência e direção.");seen.add(key);
  return {month:line.month,category:line.category,direction:line.direction,amountCents:line.amountCents} as BudgetLine;
 });
 return {version:1,year,lines};
}
export function buildBudgetPlan(year:number,drafts:readonly BudgetDraft[]){
 return validatePlan({version:1,year,lines:drafts.map(d=>({month:d.month,category:d.category.trim(),direction:d.direction,amountCents:financeCents(d.amount)}))});
}
export function readBudgetPlan(raw:string){
 if(typeof raw!=="string"||raw.length>500000)throw Error("Arquivo de orçamento acima do limite.");
 let value:unknown;try{value=JSON.parse(raw);}catch{throw Error("Arquivo JSON inválido.");}
 return validatePlan(value);
}
export function summarizeBudget(plan:BudgetPlan){
 const checked=validatePlan(plan),months=Array.from({length:12},(_,i)=>({month:checked.year+"-"+String(i+1).padStart(2,"0"),receiveCents:0,payCents:0,receiveCount:0,payCount:0}));
 for(const line of checked.lines){const m=months[Number(line.month.slice(5))-1];if(line.direction==="Receber"){m.receiveCents+=line.amountCents;m.receiveCount++;}else{m.payCents+=line.amountCents;m.payCount++;}}
 const receiveCents=months.reduce((s,m)=>s+m.receiveCents,0),payCents=months.reduce((s,m)=>s+m.payCents,0);
 return {year:checked.year,receiveCents,payCents,netCents:receiveCents-payCents,plannedMonths:months.filter(m=>m.receiveCount+m.payCount>0).length,months:months.map(m=>({...m,netCents:m.receiveCents-m.payCents})),simulation:true as const,persisted:false as const};
}
export function replicateBudgetDraft(drafts:readonly BudgetDraft[],year:number,sourceMonth:string){
 const plan=buildBudgetPlan(year,drafts);
 if(!new RegExp("^"+year+"-(0[1-9]|1[0-2])$").test(sourceMonth))throw Error("Mês de origem inválido.");
 const source=plan.lines.filter(l=>l.month===sourceMonth);
 if(!source.length)throw Error("Mês de origem sem linhas planejadas.");
 const occupied=new Set(plan.lines.map(l=>JSON.stringify([l.month,l.category,l.direction])));
 const added:BudgetDraft[]=[];
 for(let i=1;i<=12;i++){const month=year+"-"+String(i).padStart(2,"0");if(month<=sourceMonth)continue;for(const line of source){const key=JSON.stringify([month,line.category,line.direction]);if(!occupied.has(key)){added.push({month,category:line.category,direction:line.direction,amount:line.amountCents/100});occupied.add(key);}}}
 const next=[...drafts,...added];buildBudgetPlan(year,next);
 return {drafts:next,added:added.length};
}
