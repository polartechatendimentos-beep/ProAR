"use client";
import {useState} from "react";
import {DECISION_AXES,emptyReviews,evaluateDecision,financialScenario,type AxisStatus} from "@/lib/procurement/decision-review";
import {csvCell} from "@/lib/procurement/item-pricing";
const currency=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const labels:Record<AxisStatus,string>={pending:"Pendente",adequate:"Adequado",attention:"Atenção",blocking:"Impedimento"};
export function TenderDecisionReview({reference,distance,documentCandidates,documentTotal,risks}:{reference:string;distance?:number;documentCandidates:number;documentTotal:number;risks:Array<{title:string;severity:string;page:number|null}>}){
 const [reviews,setReviews]=useState(emptyReviews);
 const [financial,setFinancial]=useState({revenue:"",cost:"",tax:"",targetMargin:"",workingCapital:"",availableCapital:""});
 const result=evaluateDecision(reviews),scenario=financialScenario(financial);
 const fields={revenue:"Receita estimada do contrato (R$)",cost:"Custo total sem os tributos sobre receita (R$)",tax:"Tributos sobre receita (%)",targetMargin:"Margem mínima desejada (%)",workingCapital:"Capital de giro necessário (R$)",availableCapital:"Capital de giro disponível (R$)"};
 const exportReview=()=>{
 const lines=[["AVALIAÇÃO INTERNA — NÃO COMPROVA HABILITAÇÃO"],["Referência",reference],["Situação",result.decision],["Cobertura da avaliação (%)",result.coverage],["Pontuação",result.score??"Incompleta"],["Critério","Peso","Situação","Justificativa"],...result.axes.map(a=>[a.label,a.weight,labels[a.status],a.note]),...(scenario?[["Resultado estimado",scenario.net],["Margem estimada (%)",scenario.margin],["Receita mínima para margem-alvo",scenario.minimumRevenue],["Capital de giro faltante",scenario.capitalGap]]:[])];
 const url=URL.createObjectURL(new Blob(["\ufeff"+lines.map(row=>row.map(csvCell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="avaliacao-interna-licitacao.csv";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return <section className="panel" style={{padding:12,display:"grid",gap:12,minWidth:0}}>
 <h3>Viabilidade e decisão de participação</h3><small>{reference}</small>
 <p>Indicador interno baseado na avaliação da equipe. Os pesos são operacionais, não exigências legais. Não aprova habilitação nem altera a situação do certame.</p>
 <b>{result.decision}</b><p>Cobertura dos critérios: {result.coverage}% • Pontuação: {result.score===null?"Aguardando avaliação completa":result.score+" / 100"}</p>
 <progress max={100} value={result.coverage} style={{width:"100%"}}/>
 <p>Distância geográfica: {typeof distance==="number"&&Number.isFinite(distance)?distance.toLocaleString("pt-BR")+" km":"Não informada"} • Registros documentais candidatos: {documentCandidates}/{documentTotal} categorias extraídas. Não representam aprovação.</p>
 {!!risks.length&&<details><summary>Riscos sugeridos pela análise do PDF</summary>{risks.map((r,i)=><p key={i}>{r.severity} • {r.title}{r.page?" • p. "+r.page:""}</p>)}</details>}
 {DECISION_AXES.map(axis=><div key={axis.id} style={{display:"grid",gap:6,borderBottom:"1px solid var(--border,#405565)",paddingBottom:10}}><b>{axis.label} ({axis.weight} pontos)</b><label>Situação<select value={reviews[axis.id].status} onChange={e=>setReviews(old=>({...old,[axis.id]:{...old[axis.id],status:e.target.value as AxisStatus}}))}>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>Evidência ou justificativa<textarea value={reviews[axis.id].note} maxLength={1500} onChange={e=>setReviews(old=>({...old,[axis.id]:{...old[axis.id],note:e.target.value}}))}/></label></div>)}
 <details><summary>Simulação financeira do contrato</summary><p>Use valores do mesmo período contratual e custos completos, sem duplicar tributos. A necessidade de capital de giro deve ser estimada pela equipe financeira; este cálculo não estima o fluxo de caixa automaticamente.</p>{(Object.keys(fields) as Array<keyof typeof fields>).map(key=><label key={key}>{fields[key]}<input inputMode="decimal" value={financial[key]} onChange={e=>setFinancial(old=>({...old,[key]:e.target.value}))}/></label>)}{scenario?<div role="status"><p>Resultado estimado: {currency(scenario.net)} • Margem: {scenario.margin.toFixed(2)}%</p><p>Receita mínima para margem-alvo: {currency(scenario.minimumRevenue)}</p><p>Capital de giro faltante: {currency(scenario.capitalGap)}</p>{(scenario.loss||scenario.belowTarget||scenario.capitalGap>0)&&<p role="alert">Atenção: {scenario.loss?"Resultado negativo. ":""}{scenario.belowTarget?"Margem abaixo da meta. ":""}{scenario.capitalGap>0?"Capital de giro insuficiente.":""}</p>}</div>:<small>Preencha todos os valores com números válidos para calcular.</small>}</details>
 <button className="outline-btn" type="button" onClick={exportReview}>Exportar avaliação interna (CSV)</button><small>O relatório contém dados financeiros internos. Não o envie ao órgão comprador. Avaliação mantida apenas nesta sessão.</small>
 </section>;
}
