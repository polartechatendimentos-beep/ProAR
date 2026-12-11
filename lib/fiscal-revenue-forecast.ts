// Closed fiscal months, supplied and confirmed by management; never infer totals from sales or OS.
export type FiscalMonth={month:string;cents:number};
const validMonth=(value:unknown):value is string=>typeof value==="string"&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
const maxCents=100000000000000;
function offsetMonth(month:string,offset:number){
 const d=new Date(month+"-01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+offset);return d.toISOString().slice(0,7);
}
function parseMoney(value:string){
 const match=/^(\d{1,12})(?:[,.](\d{1,2}))?$/.exec(value.trim());
 if(!match)throw Error("Valor inválido. Use números sem separador de milhar, com até duas casas decimais.");
 const cents=Number(match[1])*100+Number((match[2]||"").padEnd(2,"0"));
 if(!Number.isSafeInteger(cents)||cents<0||cents>maxCents)throw Error("Valor fora do limite.");
 return cents;
}
export function parseFiscalMonths(text:string):FiscalMonth[]{
 if(typeof text!=="string"||text.length>6000)throw Error("Histórico muito extenso.");
 const lines=text.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(lines.length>36)throw Error("Informe até 36 fechamentos mensais.");
 const rows=lines.map((line,i)=>{const parts=line.split(";").map(s=>s.trim());if(parts.length!==2||!validMonth(parts[0]))throw Error("Linha "+(i+1)+": informe AAAA-MM;valor.");return {month:parts[0],cents:parseMoney(parts[1])};});
 if(new Set(rows.map(r=>r.month)).size!==rows.length)throw Error("Há mês duplicado. Confira os fechamentos.");
 return rows.sort((a,b)=>a.month.localeCompare(b.month));
}
const average=(values:number[])=>Math.round(values.reduce((a,b)=>a+b,0)/values.length);
const wape=(absoluteError:number,actual:number)=>actual>0?absoluteError/actual*100:null;
export function fiscalForecast(rows:FiscalMonth[],currentMonth:string,confirmed:boolean){
 if(!confirmed)throw Error("Confirme a origem e o fechamento fiscal dos valores.");
 if(!validMonth(currentMonth)||rows.length<18||rows.length>36)throw Error("São necessários de 18 a 36 meses fiscais encerrados e consecutivos.");
 const sorted=[...rows].sort((a,b)=>a.month.localeCompare(b.month));
 const last=offsetMonth(currentMonth,-1),first=offsetMonth(currentMonth,-sorted.length);
 for(let i=0;i<sorted.length;i++){
  const r=sorted[i];
  if(!validMonth(r.month)||r.month!==offsetMonth(first,i)||!Number.isSafeInteger(r.cents)||r.cents<0||r.cents>maxCents)throw Error("Série inválida: inclua todos os meses consecutivos até "+last+", sem duplicidade ou mês em aberto.");
 }
 const values=sorted.map(r=>r.cents),checks:{month:string;actual:number;model:number;baseline:number;error:number}[]=[];
 // Fixed 3-month rolling mean, evaluated on the last six closed months with only prior observations.
 for(let i=values.length-6;i<values.length;i++){
  const model=average(values.slice(i-3,i)),actual=values[i],baseline=values[i-1];
  checks.push({month:sorted[i].month,actual,model,baseline,error:Math.abs(actual-model)});
 }
 const actualSum=checks.reduce((n,r)=>n+r.actual,0),errorSum=checks.reduce((n,r)=>n+r.error,0),baseError=checks.reduce((n,r)=>n+Math.abs(r.actual-r.baseline),0);
 const errorPct=wape(errorSum,actualSum),baselinePct=wape(baseError,actualSum),mae=average(checks.map(r=>r.error));
 const eligible=errorPct!==null&&baselinePct!==null&&errorPct<=baselinePct&&errorPct<=30;
 const forecast=eligible?average(values.slice(-3)):null;
 const maxError=Math.max(...checks.map(r=>r.error));
 return {month:currentMonth,history:sorted.length,lastMonth:last,checks,errorPct,baselinePct,mae,forecast,range:forecast===null?null:{low:Math.max(0,forecast-maxError),high:forecast+maxError},reason:eligible?null:errorPct===null?"Os seis meses de teste têm soma zero: erro percentual não avaliável.":errorPct>30?"Erro retrospectivo superior ao limite de 30%.":"A média móvel ficou pior que a referência do último mês."};
}
