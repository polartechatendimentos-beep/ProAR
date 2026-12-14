"use client";
import {useState} from "react";
import {budgetDeviationAlerts} from "@/lib/automation-budget-deviation-alerts";
import type {compareBudgetActual} from "@/lib/automation-budget-actual";
import styles from "../automation.module.css";
type Comparison=ReturnType<typeof compareBudgetActual>;
type Alerts=ReturnType<typeof budgetDeviationAlerts>;
const money=(c:number)=>(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export default function BudgetDeviationAlerts({comparison}:{comparison:Comparison}){
 const [amount,setAmount]=useState(""),[percent,setPercent]=useState(""),[data,setData]=useState<Alerts|null>(null),[error,setError]=useState("");
 function reset(){setData(null);setError("");}
 function calculate(){reset();try{if(!amount.trim()||!percent.trim())throw Error("Informe os dois limites, inclusive zeros explícitos.");setData(budgetDeviationAlerts(comparison,Number(amount),Number(percent)));}catch(e){setError(e instanceof Error?e.message:"Limites inválidos.");}}
 return <div><h3>Alertas de desvios financeiros</h3><p>Configure limites para revisar despesas acima do orçamento e receitas abaixo da meta. Alertas nominais, por consulta, sem envio automático. Para orçamento positivo, ambos os limites devem ser atingidos. Despesas não previstas e orçamento zero usam apenas o limite monetário.</p><label>Desvio mínimo (R$)<input type="number" min="0" max="1000000000" step="0.01" value={amount} onChange={e=>{setAmount(e.target.value);reset();}}/></label><label>Desvio mínimo (%)<input type="number" min="0" max="1000" step="0.01" value={percent} onChange={e=>{setPercent(e.target.value);reset();}}/></label><button type="button" onClick={calculate}>Verificar alertas</button>{error&&<p role="alert">{error}</p>}{data&&<div role="status">{data.blocked?<p>Alertas de desvio bloqueados: fonte incompleta. Revise os títulos.</p>:<><p>{data.alerts.length} alertas encontrados. {data.missing} metas sem título correspondente precisam de conferência separada.</p>{!comparison.closed&&<p>Competência em curso: valores podem mudar e não representam resultado realizado.</p>}{data.alerts.map((a,i)=><article className={styles.run} key={i}><div><b>{a.kind==="unplanned_expense"?"Despesa não prevista":a.kind==="expense_overrun"?"Despesa acima do orçamento":"Receita abaixo da meta"}</b><p>{a.category??"Sem categoria"} • {money(a.amountCents)}{a.percent===null?"":" • "+a.percent.toFixed(2)+"%"}</p></div></article>)}</>}<small>Nenhum alerta foi persistido ou enviado. Não há monitoramento contínuo; atualize a consulta antes de decidir.</small></div>}</div>;
}
