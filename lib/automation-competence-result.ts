import {financeCents,financeDay,type FinanceTitle} from "./automation-finance-overview.ts";
export type ResultTitle=FinanceTitle&{competenceDate?:unknown;category?:unknown;originKey?:unknown};
type Totals={receiveCents:number;payCents:number;receiveCount:number;payCount:number};
const totals=():Totals=>({receiveCents:0,payCents:0,receiveCount:0,payCount:0});
const add=(t:Totals,receiving:boolean,cents:number)=>{if(receiving){t.receiveCents+=cents;t.receiveCount++;}else{t.payCents+=cents;t.payCount++;}};
const text=(v:unknown)=>typeof v==="string"&&v.trim()?v.trim():null;
export function previewCompetenceResult(titles:readonly ResultTitle[],from:string,to:string){
 if(!financeDay(from)||!financeDay(to)||from>to||Date.parse(to)-Date.parse(from)>365*86400000||titles.length>10000)throw Error("Informe um período válido de até 366 dias.");
 const ids=new Map<string,number>(),origins=new Map<string,number>();
 for(const t of titles){if(!t)continue;const id=text(t.id),origin=text(t.originKey);if(id)ids.set(id,(ids.get(id)??0)+1);if(origin&&!/cancelad/i.test(String(t.status??"")))origins.set(origin,(origins.get(origin)??0)+1);}
 const total=totals(),groups=new Map<string|null,Totals>(),months=new Map<string,Totals>();
 let cancelled=0,outside=0,undated=0,excluded=0,uncategorized=0;
 for(const t of titles){
  if(!t){excluded++;continue;}
  if(/cancelad/i.test(String(t.status??""))){cancelled++;continue;}
  if(!financeDay(t.competenceDate)){undated++;continue;}
  if(t.competenceDate<from||t.competenceDate>to){outside++;continue;}
  const id=text(t.id),origin=text(t.originKey),v=financeCents(t.value),s=financeCents(t.settledValue??0);
  const receiving=t.transactionType==="Receber",paying=t.transactionType==="Pagar";
  const full=receiving?"Recebida":"Paga",partial=receiving?"Recebida parcialmente":"Paga parcialmente";
  const validStatus=t.status===full?s===v:t.status===partial?s!==null&&s>0&&v!==null&&s<v:["Em aberto","Vencida"].includes(String(t.status))&&s!==null&&v!==null&&s<v;
  if(!id||ids.get(id)!==1||(origin&&origins.get(origin)!==1)||(!receiving&&!paying)||v===null||v<=0||s===null||s>v||!validStatus){excluded++;continue;}
  const category=text(t.category);if(!category)uncategorized++;
  const month=t.competenceDate.slice(0,7);
  const g=groups.get(category)??totals(),m=months.get(month)??totals();
  add(total,receiving,v);add(g,receiving,v);add(m,receiving,v);groups.set(category,g);months.set(month,m);
 }
 const withNet=(t:Totals)=>({...t,netCents:t.receiveCents-t.payCents});
 const categories=[...groups].map(([category,t])=>({category,...withNet(t)})).sort((a,b)=>(b.receiveCents+b.payCents)-(a.receiveCents+a.payCents)||String(a.category??"").localeCompare(String(b.category??""),"pt-BR"));
 return {from,to,total:withNet(total),categories:categories.slice(0,100),categoryCount:categories.length,otherCategories:categories.slice(100).reduce((a,b)=>({receiveCents:a.receiveCents+b.receiveCents,payCents:a.payCents+b.payCents,receiveCount:a.receiveCount+b.receiveCount,payCount:a.payCount+b.payCount,netCents:a.netCents+b.netCents}),withNet(totals())),months:[...months].sort(([a],[b])=>a.localeCompare(b)).map(([month,t])=>({month,...withNet(t)})),cancelled,outside,undated,excluded,uncategorized,sourceCount:titles.length,complete:undated===0&&excluded===0,accountingDre:false as const,persisted:false as const};
}
