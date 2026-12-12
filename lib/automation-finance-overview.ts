export type FinanceTitle={id?:unknown;transactionType?:unknown;status?:unknown;value?:unknown;settledValue?:unknown;dueDate?:unknown;date?:unknown};
export function financeDay(value:unknown):value is string{return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;}
export function financeCents(value:unknown):number|null{
 if(typeof value!=="number"||!Number.isFinite(value))return null;
 const n=Math.round(value*100);return Number.isSafeInteger(n)&&n>=0&&n<=100000000000&&Math.abs(value*100-n)<0.001?n:null;
}
type Bucket={count:number;cents:number;overdueCount:number;overdueCents:number;dueTodayCount:number;dueTodayCents:number;undatedCount:number;undatedCents:number};
const bucket=():Bucket=>({count:0,cents:0,overdueCount:0,overdueCents:0,dueTodayCount:0,dueTodayCents:0,undatedCount:0,undatedCents:0});
export function financeOverview(titles:readonly FinanceTitle[],today:string){
 if(!financeDay(today)||titles.length>10000)throw Error("Fonte financeira inválida ou acima do limite.");
 const ids=new Map<string,number>();
 for(const t of titles)if(typeof t?.id==="string"&&t.id.trim())ids.set(t.id,(ids.get(t.id)??0)+1);
 const receive=bucket(),pay=bucket();let excluded=0,closed=0,cancelled=0;
 for(const t of titles){
  if(!t||typeof t.id!=="string"||!t.id.trim()||ids.get(t.id)!==1){excluded++;continue;}
  if(typeof t.status==="string"&&/cancelad/i.test(t.status)){cancelled++;continue;}
  const v=financeCents(t.value),s=financeCents(t.settledValue??0);
  if(v===null||s===null||v<=0||s>v||(t.transactionType!=="Receber"&&t.transactionType!=="Pagar")){excluded++;continue;}
  const isPay=t.transactionType==="Pagar",full=isPay?"Paga":"Recebida",part=isPay?"Paga parcialmente":"Recebida parcialmente";
  if(t.status===full&&s===v){closed++;continue;}
  if(s===v||!(t.status==="Em aberto"||t.status==="Vencida"||t.status===part)){excluded++;continue;}
  const b=isPay?pay:receive,open=v-s; b.count++;b.cents+=open;
  const d=t.dueDate??t.date;
  if(!financeDay(d)){b.undatedCount++;b.undatedCents+=open;}
  else if(d<today){b.overdueCount++;b.overdueCents+=open;}
  else if(d===today){b.dueTodayCount++;b.dueTodayCents+=open;}
 }
 return {today,receive,pay,excluded,closed,cancelled,total:titles.length,complete:excluded===0,netOpenCents:receive.cents-pay.cents};
}
export function hybridBillingReadiness(titles:readonly FinanceTitle[],titleId:string,today:string){
 if(!financeDay(today)||titles.length>10000||typeof titleId!=="string"||!titleId.trim())throw Error("Seleção inválida.");
 const rows=titles.filter(t=>t?.id===titleId);
 if(rows.length!==1)throw Error("Título inexistente ou duplicado.");
 const t=rows[0],v=financeCents(t.value),s=financeCents(t.settledValue??0);
 if(t.transactionType!=="Receber"||!["Em aberto","Recebida parcialmente","Vencida"].includes(String(t.status))||v===null||s===null||v<=s)throw Error("Título sem saldo elegível para conferência.");
 const due=t.dueDate??t.date;
 if(!financeDay(due)||due<today)throw Error("Confira o vencimento antes de preparar a cobrança.");
 return {simulation:true as const,persisted:false as const,issued:false as const,titleId,amountCents:v-s,dueDate:due,providerRequired:true as const};
}
