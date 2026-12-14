"use client";
import {useState} from "react";
import {profitabilityProjection,projectionKinds,type ProjectionKind} from "@/lib/automation-profitability-projection";
import styles from "../automation.module.css";
type Draft={kind:ProjectionKind;monthlyRevenue:string;monthlyFixed:string;variablePercent:string};
type Result=ReturnType<typeof profitabilityProjection>;
const labels:Record<ProjectionKind,string>={pessimistic:"Pessimista",base:"Base (realista)",optimistic:"Otimista"};
const money=(n:number|null)=>n===null?"—":(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const percent=(n:number|null)=>n===null?"—":n.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})+"%";
export default function ProfitabilityProjection(){
 const [drafts,setDrafts]=useState<Draft[]>(()=>projectionKinds.map(kind=>({kind,monthlyRevenue:"",monthlyFixed:"",variablePercent:""}))),[months,setMonths]=useState("12"),[target,setTarget]=useState(""),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 function reset(){setResult(null);setError("");}
 function change(kind:ProjectionKind,patch:Partial<Draft>){setDrafts(rows=>rows.map(r=>r.kind===kind?{...r,...patch}:r));reset();}
 function calculate(){reset();try{
  if(!months.trim()||!target.trim()||drafts.some(d=>!d.monthlyRevenue.trim()||!d.monthlyFixed.trim()||!d.variablePercent.trim()))throw Error("Informe todos os valores e percentuais, inclusive zeros explícitos.");
  setResult(profitabilityProjection(drafts.map(d=>({kind:d.kind,monthlyRevenue:Number(d.monthlyRevenue),monthlyFixed:Number(d.monthlyFixed),variablePercent:Number(d.variablePercent)})),Number(months),Number(target)));
 }catch(e){setError(e instanceof Error?e.message:"Projeção inválida.");}}
 return <section className={styles.panel}><h2>Projeção de rentabilidade operacional</h2><p>Compare três hipóteses informadas pelo gestor. Cada hipótese repete as mesmas premissas mensais pelo horizonte selecionado, sem crescimento composto, sazonalidade, probabilidade estimada ou dados futuros inferidos.</p>
 <form onSubmit={e=>{e.preventDefault();calculate();}}><label>Horizonte em meses<input required type="number" min="1" max="12" step="1" value={months} onChange={e=>{setMonths(e.target.value);reset();}}/></label><label>Meta mensal de resultado operacional (R$)<input required type="number" min="0" max="1000000000" step="0.01" value={target} onChange={e=>{setTarget(e.target.value);reset();}}/></label>
 {drafts.map(d=><article className={styles.run} key={d.kind}><div><b>{labels[d.kind]}</b><label>Faturamento bruto mensal previsto (R$)<input required type="number" min="0" max="1000000000" step="0.01" value={d.monthlyRevenue} onChange={e=>change(d.kind,{monthlyRevenue:e.target.value})}/></label><label>Custos fixos mensais (R$)<input required type="number" min="0" max="1000000000" step="0.01" value={d.monthlyFixed} onChange={e=>change(d.kind,{monthlyFixed:e.target.value})}/></label><label>Custos variáveis e deduções sobre faturamento bruto (%)<input required type="number" min="0" max="1000" step="0.01" value={d.variablePercent} onChange={e=>change(d.kind,{variablePercent:e.target.value})}/></label></div></article>)}
 <button type="submit">Projetar resultados</button></form>
 {error&&<p role="alert">{error}</p>}{result&&<div role="status"><h3>Comparativo nominal — {result.months} meses</h3>{!result.ordered&&<p role="alert">As hipóteses não seguem uma ordem crescente de resultado operacional. Revise os rótulos ou as premissas.</p>}
 {result.rows.map(r=><article className={styles.run} key={r.kind}><div><b>{labels[r.kind]}</b><p>Receita projetada {money(r.period.revenueCents)} • Fixos {money(r.period.fixedCents)} • Variáveis e deduções {money(r.period.variableCents)}</p><p>Resultado operacional projetado {money(r.period.resultCents)} • Margem {percent(r.operatingMarginPercent)}</p><p>Meta no período {money(r.period.targetCents)} • {r.targetMet?"Meta atingida na simulação":"Abaixo da meta"} • Diferença para meta (meta − resultado) {money(r.period.targetGapCents)}</p><p>Ponto de equilíbrio mensal {money(r.monthly.breakEvenCents)} • Faturamento mensal para atingir a meta {money(r.monthlyTargetRevenueCents)}</p>{!r.monthly.viable&&<p>Margem de contribuição nula ou negativa: faturamento necessário para equilíbrio e meta indisponível pelo modelo.</p>}<small>Resultado mensal {money(r.monthly.operatingResultCents)} • Margem de segurança {money(r.monthly.safetyCents)} ({percent(r.monthly.safetyPercent)})</small></div></article>)}
 <small>Simulação linear não gravada. Não representa lucro contábil, previsão garantida ou caixa; exclui despesas financeiras, outros ganhos e tributos sobre lucro. Custos variáveis são arredondados conservadoramente por mês.</small></div>}</section>;
}
