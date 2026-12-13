export type BillingPlanInput={reference:string;firstDue:string;endDate:string;amountCents:number;intervalMonths:number;count:number};
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
export function previewRecurringBilling(input:BillingPlanInput){
 const reference=input.reference.trim();
 if(!reference||reference.length>100||!validDate(input.firstDue)||!validDate(input.endDate)||input.firstDue>input.endDate||!Number.isSafeInteger(input.amountCents)||input.amountCents<1||input.amountCents>100000000||![1,2,3,6,12].includes(input.intervalMonths)||!Number.isInteger(input.count)||input.count<1||input.count>12)throw Error("Confira referência, vigência, valor, periodicidade e quantidade (até 12).");
 const start=new Date(input.firstDue+"T00:00:00Z"),day=start.getUTCDate();
 const rows:{number:number;dueDate:string;amountCents:number}[]=[];
 for(let i=0;i<input.count;i++){
  const date=new Date(start);date.setUTCDate(1);date.setUTCMonth(start.getUTCMonth()+i*input.intervalMonths);
  const last=new Date(date);last.setUTCMonth(last.getUTCMonth()+1,0);
  date.setUTCDate(Math.min(day,last.getUTCDate()));
  const dueDate=date.toISOString().slice(0,10);
  if(!validDate(dueDate)||dueDate>input.endDate)break;
  rows.push({number:i+1,dueDate,amountCents:input.amountCents});
 }
 return {simulation:true as const,persisted:false as const,reference,rows,totalCents:rows.length*input.amountCents,truncated:rows.length<input.count};
}
