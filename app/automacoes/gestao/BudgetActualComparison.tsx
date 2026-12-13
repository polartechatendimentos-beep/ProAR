"use client";
import {useState} from "react";
import {compareBudgetActual,type BudgetActual} from "@/lib/automation-budget-actual";
import type {BudgetPlan} from "@/lib/automation-budget-plan";
import styles from "../automation.module.css";
import BudgetDeviationAlerts from "./BudgetDeviationAlerts";
type Result=ReturnType<typeof compareBudgetActual>;
const money=(c:number|null)=>c===null?"—":(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export default function BudgetActualComparison({plan}:{plan:BudgetPlan}){
 const [month,setMonth]=useState(""),[result,setResult]=useState<Result|null>(null),[source,setSource]=useState<BudgetActual|null>(null),[filter,setFilter]=useState("all"),[busy,setBusy]=useState(false),[error,setError]=useState("");
 function reset(){setResult(null);setSource(null);setError("");}
 async function load(){setBusy(true);reset();try{
  const response=await fetch("/api/automation/budget-actual?"+new URLSearchParams({month}),{cache:"no-store"}),body=await response.json();
  if(!response.ok||body.snapshot?.month!==month||body.snapshot?.persisted!==false||body.snapshot?.nominal!==true)throw Error(body.error||"Consulta não confirmada.");
  const snapshot=body.snapshot as BudgetActual;const comparison=compareBudgetActual(plan,snapshot);
  setSource(snapshot);setResult(comparison);setFilter("all");
 }catch(e){setError(e instanceof Error?e.message:"Comparativo indisponível.");}finally{setBusy(false);}}
 const visible=result?.rows.filter(r=>filter==="all"||(filter==="unfavorable"?r.favorable===false:r.status===filter))??[];
 return <div><h3>Orçado × registrado por competência</h3><p>Compara o orçamento consolidado com títulos nominais registrados no Financeiro, inclusive em aberto e liquidados. Não equivale a recebimentos, pagamentos efetivos ou lucro realizado. O orçamento permanece no navegador; apenas a competência é enviada na consulta.</p>
 <label>Competência<input type="month" min={plan.year+"-01"} max={plan.year+"-12"} value={month} disabled={busy} onChange={e=>{setMonth(e.target.value);reset();}}/></label><button type="button" disabled={busy||!month.startsWith(plan.year+"-")} onClick={()=>void load()}>Comparar com o Financeiro</button>
 {error&&<p role="alert">{error}</p>}{result&&source&&<div role="status"><p>Referência {source.today} • {result.closed?"Competência encerrada no calendário":"Competência em curso, inclui títulos futuros cadastrados"}</p>
 <div className={styles.metrics}><article><strong>{money(result.plannedReceiveCents)}</strong><span>Receitas orçadas</span></article><article><strong>{money(result.registeredReceiveCents)}</strong><span>Receitas nominais registradas</span></article><article><strong>{money(result.plannedPayCents)}</strong><span>Despesas orçadas</span></article><article><strong>{money(result.registeredPayCents)}</strong><span>Despesas nominais registradas</span></article></div>
 <p>{result.matchedCount} linhas correspondentes • {result.noTitleCount} metas sem título correspondente • {result.unplannedCount} categorias/direções não previstas entre as exibidas.</p>
 {!result.coverage&&<p role="alert">Fonte parcial: {source.excluded} títulos inconsistentes, {source.undated} sem competência válida e {source.categoryCount} categorias (limite de 100). Desvios desabilitados; valores não previstos podem estar incompletos.</p>}
 <p>Receitas sem previsão entre as categorias exibidas: {money(result.unplannedReceiveCents)} • Despesas sem previsão: {money(result.unplannedPayCents)}.</p>
 <label>Filtrar linhas<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todas</option><option value="matched">Correspondentes</option><option value="unfavorable">Desvios desfavoráveis</option><option value="unplanned">Sem orçamento</option><option value="no_title">Sem título correspondente</option></select></label>
 {visible.map((r,i)=><article className={styles.run} key={i}><div><b>{r.category??"Sem categoria"} — {r.direction==="Receber"?"Receita":"Despesa"}</b><p>Orçado {money(r.plannedCents)} • Registrado {money(r.registeredCents)} • {r.titleCount} títulos</p><p>{r.status==="no_title"?"Sem título correspondente (não presume zero)":r.status==="unplanned"?"Sem previsão no orçamento":r.deltaCents===null?"Desvio indisponível":"Desvio registrado − orçado: "+money(r.deltaCents)+(r.percent===null?"":" ("+r.percent.toFixed(1)+"%)")+" • "+(r.deltaCents===0?"Igual ao orçamento":r.favorable?"Favorável":"Desfavorável")}</p></div></article>)}{visible.length===0&&<p>Nenhuma linha neste filtro.</p>}<small>Correspondência exata por categoria, competência e direção. Valores sem previsão não são desvios de orçamento zero. Nenhum lançamento foi alterado.</small><BudgetDeviationAlerts key={result.month} comparison={result}/></div>}</div>;
}
