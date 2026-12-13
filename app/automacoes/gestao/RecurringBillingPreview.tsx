"use client";
import {useState} from "react";
import {previewRecurringBilling} from "@/lib/automation-recurring-billing-preview";
import styles from "../automation.module.css";
const money=(c:number)=>(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export default function RecurringBillingPreview(){
 const [reference,setReference]=useState(""),[firstDue,setFirstDue]=useState(""),[endDate,setEndDate]=useState(""),[amount,setAmount]=useState(""),[interval,setInterval]=useState(1),[count,setCount]=useState(12),[result,setResult]=useState<ReturnType<typeof previewRecurringBilling>|null>(null),[error,setError]=useState("");
 function reset(){setResult(null);setError("");}
 return <section className={styles.panel}><h2>Planejamento de cobranças recorrentes — contratos e PMOC</h2><p>Prévia local, sem cadastro ou vínculo automático. Informe as condições financeiras expressamente previstas no contrato: a frequência da manutenção não define a frequência de pagamento. Não cria títulos, autorização Pix ou boletos.</p>
 <form onSubmit={e=>{e.preventDefault();reset();try{const value=Number(amount),cents=Math.round(value*100);if(!Number.isFinite(value)||Math.abs(value*100-cents)>0.0001)throw Error("Informe o valor com até duas casas decimais.");setResult(previewRecurringBilling({reference,firstDue,endDate,amountCents:cents,intervalMonths:interval,count}));}catch(e){setError(e instanceof Error?e.message:"Não foi possível calcular.");}}}>
 <label>Referência do contrato ou PMOC<input required maxLength={100} value={reference} onChange={e=>{setReference(e.target.value);reset();}}/></label>
 <label>Primeiro vencimento<input required type="date" value={firstDue} onChange={e=>{setFirstDue(e.target.value);reset();}}/></label>
 <label>Fim da vigência<input required type="date" value={endDate} onChange={e=>{setEndDate(e.target.value);reset();}}/></label>
 <label>Valor de cada cobrança (R$)<input required type="number" min="0.01" max="1000000" step="0.01" value={amount} onChange={e=>{setAmount(e.target.value);reset();}}/></label>
 <label>Periodicidade financeira<select value={interval} onChange={e=>{setInterval(Number(e.target.value));reset();}}>{[[1,"Mensal"],[2,"Bimestral"],[3,"Trimestral"],[6,"Semestral"],[12,"Anual"]].map(([n,label])=><option key={n} value={n}>{label}</option>)}</select></label>
 <label>Quantidade máxima de cobranças<input required type="number" min="1" max="12" step="1" value={count} onChange={e=>{setCount(Number(e.target.value));reset();}}/></label>
 <button type="submit">Simular calendário financeiro</button></form>
 {error&&<p role="alert">{error}</p>}{result&&<div role="status"><strong>PREVISÃO — NÃO GRAVADA</strong><p>{result.reference} • {result.rows.length} cobranças • {money(result.totalCents)}</p>{result.truncated&&<p>Calendário limitado ao fim da vigência informada.</p>}{result.rows.map(r=><article className={styles.run} key={r.number}><div><b>Parcela {r.number} • {money(r.amountCents)}</b><p>Vencimento: {r.dueDate.split("-").reverse().join("/")}</p></div></article>)}<small>Confira as condições contratuais, dias úteis e autorização bancária antes de emitir qualquer cobrança.</small></div>}</section>;
}
