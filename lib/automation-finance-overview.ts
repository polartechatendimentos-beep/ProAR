export type FinanceTitle={id?:unknown;customerId?:unknown;transactionType?:unknown;status?:unknown;value?:unknown;settledValue?:unknown;dueDate?:unknown;date?:unknown};
export function financeDay(value:unknown):value is string{return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;}
export function financeCents(value:unknown):number|null{
 if(typeof value!=="number"||!Number.isFinite(value))return null;
 const n=Math.round(value*100);return Number.isSafeInteger(n)&&n>=0&&n<=100000000000&&Math.abs(value*100-n)<0.001?n:null;
}
export const agingRanges=["overdue_90_plus","overdue_31_90","overdue_1_30","today","next_7","next_8_30","next_31_90","next_90_plus","undated"] as const;
export type AgingRange=typeof agingRanges[number];
type AgingCell={count:number;cents:number};
const agingBucket=()=>Object.fromEntries(agingRanges.map(k=>[k,{count:0,cents:0}])) as Record<AgingRange,AgingCell>;
export function financeAgingRange(d:unknown,today:string):AgingRange{
 if(!financeDay(today))throw Error("Data de referência inválida.");
 if(!financeDay(d))return "undated";
 const days=Math.round((Date.parse(d)-Date.parse(today))/86400000);
 return days< -90?"overdue_90_plus":days< -30?"overdue_31_90":days<0?"overdue_1_30":days===0?"today":days<=7?"next_7":days<=30?"next_8_30":days<=90?"next_31_90":"next_90_plus";
}
type Bucket={aging:Record<AgingRange,AgingCell>;count:number;cents:number;overdueCount:number;overdueCents:number;dueTodayCount:number;dueTodayCents:number;undatedCount:number;undatedCents:number};
const bucket=():Bucket=>({aging:agingBucket(),count:0,cents:0,overdueCount:0,overdueCents:0,dueTodayCount:0,dueTodayCents:0,undatedCount:0,undatedCents:0});
export function financeOverview(titles:readonly FinanceTitle[],today:string){
 if(!financeDay(today)||titles.length>10000)throw Error("Fonte financeira inválida ou acima do limite.");
 const ids=new Map<string,number>();
 for(const t of titles)if(typeof t?.id==="string"&&t.id.trim())ids.set(t.id,(ids.get(t.id)??0)+1);
 const receive=bucket(),pay=bucket();let excluded=0,closed=0,cancelled=0;
 const collection:{id:string;dueDate:string;amountCents:number;daysLate:number;stage:"before_due"|"due_today"|"late_1_7"|"late_8_30"|"late_31_plus"}[]=[];
 let fallbackDueDates=0;
 const calendar=Array.from({length:90},(_,i)=>({date:new Date(Date.parse(today)+i*86400000).toISOString().slice(0,10),receiveCents:0,payCents:0,receiveCount:0,payCount:0}));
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
  const range=b.aging[financeAgingRange(d,today)];range.count++;range.cents+=open;
  if(financeDay(d)){const offset=Math.round((Date.parse(d)-Date.parse(today))/86400000);const day=calendar[offset];if(day){if(t.dueDate==null)fallbackDueDates++;if(isPay){day.payCents+=open;day.payCount++;}else{day.receiveCents+=open;day.receiveCount++;}}if(!isPay&&offset<=3){const daysLate=-offset;collection.push({id:t.id,dueDate:d,amountCents:open,daysLate,stage:offset>0?"before_due":offset===0?"due_today":daysLate<=7?"late_1_7":daysLate<=30?"late_8_30":"late_31_plus"});}}
  if(!financeDay(d)){b.undatedCount++;b.undatedCents+=open;}
  else if(d<today){b.overdueCount++;b.overdueCents+=open;}
  else if(d===today){b.dueTodayCount++;b.dueTodayCents+=open;}
 }
 collection.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.id.localeCompare(b.id));
 const projection={
  source:"erp_open_titles" as const,
  openingBankBalanceIncluded:false as const,
  fallbackDueDates,
  undated:{receivablesCents:receive.undatedCents,payablesCents:pay.undatedCents},
  overdue:{receivablesCents:receive.overdueCents,payablesCents:pay.overdueCents},
  scenarios:[7,30,60,90].map(days=>{
   const window=calendar.slice(0,days);
   const scheduledReceiptsCents=window.reduce((n,d)=>n+d.receiveCents,0);
   const scheduledPaymentsCents=window.reduce((n,d)=>n+d.payCents,0);
   return {days,from:today,to:window[days-1].date,scheduledReceiptsCents,scheduledPaymentsCents,
    nominalNetCents:scheduledReceiptsCents-scheduledPaymentsCents,
    stressNetCents:0-scheduledPaymentsCents-pay.overdueCents};
  }),
 };
 return {today,receive,pay,calendar,projection,collection:{total:collection.length,items:collection.slice(0,50)},excluded,closed,cancelled,total:titles.length,complete:excluded===0,netOpenCents:receive.cents-pay.cents};
}
export function hybridBillingReadiness(titles:readonly FinanceTitle[],titleId:string,today:string){
 if(!financeDay(today)||titles.length>10000||typeof titleId!=="string"||!titleId.trim())throw Error("Seleção inválida.");
 const rows=titles.filter(t=>t?.id===titleId);
 if(rows.length!==1)throw Error("Título inexistente ou duplicado.");
 const t=rows[0],v=financeCents(t.value),s=financeCents(t.settledValue??0);
 if(t.transactionType!=="Receber"||!["Em aberto","Recebida parcialmente","Vencida"].includes(String(t.status))||v===null||s===null||v<=s)throw Error("Título sem saldo elegível para conferência.");
 // A data contábil pode orientar o cenário, mas não substitui vencimento na cobrança.
 const due=t.dueDate;
 if(!financeDay(due)||due<today)throw Error("Confira o vencimento antes de preparar a cobrança.");
 return {simulation:true as const,persisted:false as const,issued:false as const,titleId,amountCents:v-s,dueDate:due,providerRequired:true as const};
}
