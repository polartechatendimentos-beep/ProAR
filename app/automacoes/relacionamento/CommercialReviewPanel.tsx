"use client";

import Link from "next/link";
import {useState} from "react";
import type {commercialReview} from "@/lib/commercial-review";
import {FiscalRevenueForecast} from "@/components/FiscalRevenueForecast";
import CommercialTeamGoals from "./CommercialTeamGoals";
import styles from "../automation.module.css";

type Review=ReturnType<typeof commercialReview>&{teamGoalsEnabled?:boolean};
const money=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const percent=(pct:number)=>pct.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%";

export default function CommercialReviewPanel({refreshKey}:{refreshKey:number}){
 const [active,setActive]=useState<{data:Review;revision:number}|null>(null);
 const [error,setError]=useState(""),[pending,setPending]=useState(false),[rate,setRate]=useState("");
 const data=active?.revision===refreshKey?active.data:null;
 async function load(){
  setError("");setPending(true);setActive(null);
  try{
   const params=new URLSearchParams();
   if(rate.trim())params.set("monthRate",rate.trim().replace(",","."));
   const response=await fetch("/api/automation/commercial-review?"+params,{cache:"no-store"});
   const body=await response.json();
   if(!response.ok)throw Error(body.error||"Consulta indisponível.");
   setActive({data:body,revision:refreshKey});
  }catch(e){setError(e instanceof Error?e.message:"Consulta indisponível.");}
  finally{setPending(false);}
 }
 return <section className={styles.panel} aria-label="Prioridades e cenário comercial">
  <h2>Prioridades e cenário comercial</h2>
  <p>Consulte os orçamentos da empresa, confira vínculos e simule o mês. A consulta não altera registros nem envia mensagens.</p>
  <form onSubmit={e=>{e.preventDefault();void load();}}>
   <label>Taxa manual do cenário (%, opcional)<input type="number" min="0" max="100" step="0.01" value={rate} onChange={e=>{setRate(e.target.value);setActive(null);}} disabled={pending}/></label>
   <button disabled={pending} type="submit">{pending?"Consultando…":"Consultar prioridades"}</button>
  </form>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  {data&&<>
   <div className={styles.metrics}>{[
    [data.summary.open,"Orçamentos em aberto"],[data.summary.converted,"Conversões vinculadas"],[data.summary.review,"Vínculos ou situações a revisar"],[data.summary.expired,"Validades vencidas"],
   ].map(([value,label])=><article key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>
   <p>{data.summary.excluded} registros sem identificador único excluídos. {data.summary.missingDate} em aberto sem validade. {data.summary.unpriced} em aberto sem valor válido. Venda e OS do mesmo orçamento contam uma vez; não é confirmação de recebimento.</p>
   <details><summary>Fila de revisão ({data.priorityTotal})</summary>
    {!data.priorities.length&&<p>Nenhuma prioridade identificada.</p>}
    {data.priorities.map(item=><article className={styles.run} key={item.id}><div><b>{item.id}</b><p>{item.reason} • {item.status||"Sem situação"}</p><small>{item.due||"Sem validade registrada"} • {item.value===null?"Sem valor":money(item.value)}</small></div><Link href={"/?tab=orcamento&registro="+encodeURIComponent(item.id)}>Abrir no ProAR</Link></article>)}
    {data.priorityTotal>data.priorities.length&&<p>Exibindo as primeiras {data.priorities.length} prioridades.</p>}
   </details>
   <p>Para criar tarefas internas de retorno, use o modelo <b>Orçamento: retorno comercial</b> na <Link href="/automacoes">Automação 360</Link>. O modelo inicia pausado e não envia mensagens.</p>
   <details><summary>Simulação mensal ({data.planning.month})</summary>
    <p>Vendas confirmadas datadas: {money(data.planning.actual)}. Propostas elegíveis até o fim do mês: {money(data.planning.pipeline)}. {data.planning.pipelineExcluded} abertas não atenderam aos critérios do recorte.</p>
    <p>Taxa: {data.planning.rate===null?"Indisponível":percent(data.planning.rate)} ({data.planning.rateSource}). {data.planning.cohort.won} convertidos e {data.planning.cohort.closed} encerrados na amostra histórica. A referência histórica exige 20 propostas resolvidas e 80% de resolução.</p>
    {data.invalidRate&&<p role="alert">Taxa manual inválida; foi usada a referência histórica, quando disponível.</p>}
    <p><b>Cenário: {data.planning.scenario===null?"Não calculado; informe taxa ou aguarde histórico suficiente":money(data.planning.scenario)}.</b> É uma simulação comercial, não faturamento, caixa ou receita garantida.</p>
   </details>
   <details><summary>Revisar manutenção pós-instalação ({data.recommendations.length})</summary><p>Até 10 sugestões com vínculo confirmado. O histórico carregado não comprova ausência de manutenção fora do sistema. Revise antes de ofertar; não há contato automático.</p>{!data.recommendations.length&&<p>Nenhuma sugestão elegível na base consultada.</p>}{data.recommendations.map(item=><article key={item.customerId} className={styles.run}><div><b>Cliente {item.customerId}</b><p>Instalação registrada em {item.installedAt} • {item.days} dias</p></div><Link href={"/?tab=os&registro="+encodeURIComponent(item.orderId)}>Consultar OS</Link></article>)}</details>
   {data.teamGoalsEnabled&&<details><summary>Metas mensais por equipe</summary><CommercialTeamGoals key={data.planning.month} currentMonth={data.planning.month}/></details>}
   {data.canUseFiscal&&<details><summary>Previsão fiscal com fechamentos conferidos</summary><FiscalRevenueForecast key={data.planning.month} currentMonth={data.planning.month}/></details>}
  </>}
 </section>;
}
