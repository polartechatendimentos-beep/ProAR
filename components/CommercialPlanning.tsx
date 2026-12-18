"use client";
import {useMemo,useState} from "react";
import {SavedCommercialGoals} from "./SavedCommercialGoals";
import {FiscalRevenueForecast} from "./FiscalRevenueForecast";
import {commercialPlanning,goalComparison} from "@/lib/commercial-planning";
import type {CommercialRow} from "@/lib/commercial-insights";
import styles from "./CommercialInsights.module.css";
const money=(v:number)=>(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const number=(s:string)=>s.trim()&&Number.isFinite(Number(s))?Number(s):null;
const percent=(v:number)=>v.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%";
export function CommercialPlanning({companyId,quotes,sales,outcomes,today}:{companyId:string;quotes:CommercialRow[];sales:CommercialRow[];outcomes:Parameters<typeof commercialPlanning>[2];today:string}){
 const [rateText,setRateText]=useState(""),[goals,setGoals]=useState<Record<string,string>>({}),[target,setTarget]=useState("");
 const manual=number(rateText),validRate=rateText===""||manual!==null&&manual>=0&&manual<=100;
 const d=useMemo(()=>commercialPlanning(quotes,sales,outcomes,today,validRate?manual:null),[quotes,sales,outcomes,today,manual,validRate]);
 const goal=goalComparison(d.actual,number(target),d.scenario);
 return <details><summary>Metas e cenário comercial mensal</summary><p>Recorte {d.month.split("-").reverse().join("/")} • valores nominais de vendas confirmadas com data registrada no mês, não faturamento fiscal, caixa ou receita líquida. Vendas originadas de orçamentos são excluídas desta base porque a data pode ter sido copiada da proposta. OS não são somadas.</p>
 <div className={styles.metrics}><article><small>Vendas registradas elegíveis</small><strong>{money(d.actual)}</strong></article><article><small>Propostas elegíveis até fim do mês</small><strong>{money(d.pipeline)}</strong></article><article><small>Valor ponderado do cenário</small><strong>{d.expected===null?"—":money(d.expected)}</strong></article><article><small>Total do cenário</small><strong>{d.scenario===null?"—":money(d.scenario)}</strong></article></div>
 <p>{d.saleCount} vendas elegíveis · {d.saleExcluded} registros excluídos por vínculo, identificação, data ou valor · {d.pipelineCount} propostas elegíveis · {d.pipelineExcluded} abertas sem critérios para este mês. A validade não comprova data de fechamento.</p>
 <p>Histórico exploratório: propostas com data registrada entre {d.older} e {d.mature}. {d.cohort.won} convertidas por vínculo, {d.cohort.closed} encerradas sem vínculo, {d.cohort.unresolved} em aberto e {d.cohort.review} em revisão. Taxa observada: {d.observedRate===null?"Amostra insuficiente (mínimo 20 resolvidas e 80% de resolução)":percent(d.observedRate)}. Não é probabilidade calibrada nem garante fechamento; datas de propostas podem mudar em edições.</p>
 <div className={styles.planningControls}><label>Taxa manual para simulação (%)<input type="number" min="0" max="100" step="0.1" value={rateText} onChange={e=>setRateText(e.target.value)} placeholder="Usar referência histórica"/></label><label>Meta global simulada (R$)<input type="number" min="0" step="0.01" value={target} onChange={e=>setTarget(e.target.value)} placeholder="Informe a meta"/></label></div>
 {!validRate?<p role="alert">Informe taxa entre 0 e 100. O resultado acima usa a referência histórica, se disponível.</p>:<p>Taxa utilizada: {d.rate===null?"—":percent(d.rate)} ({d.rateSource}). Metas e taxa são temporárias, não ficam salvas.</p>}
 {goal&&<div className={styles.goal}><p>Meta global: {money(goal.target)} · alcance registrado {percent(goal.attainment)} · falta {money(goal.remaining)}{goal.scenarioRemaining!==null?" · falta no cenário "+money(goal.scenarioRemaining):""}</p><progress max={100} value={Math.min(100,goal.attainment)} aria-label="Alcance da meta global simulada"/></div>}
 <h4>Metas por vendedor cadastrado</h4><p>O nome do vendedor é um campo de texto, não identidade verificada. As metas não são distribuídas automaticamente e não interferem em comissões.</p><div className={styles.table}><table><thead><tr><th>Vendedor</th><th>Vendas elegíveis</th><th>Propostas elegíveis</th><th>Meta simulada (R$)</th><th>Alcance</th><th>Falta</th></tr></thead><tbody>{d.sellers.map(s=>{const g=goalComparison(s.actual,number(Object.hasOwn(goals,s.seller)?goals[s.seller]:""),null);return <tr key={s.seller}><td>{s.seller}</td><td>{money(s.actual)}</td><td>{money(s.pipeline)}</td><td><input aria-label={"Meta simulada de "+s.seller} type="number" min="0" step="0.01" value={Object.hasOwn(goals,s.seller)?goals[s.seller]:""} onChange={e=>setGoals(old=>({...old,[s.seller]:e.target.value}))}/></td><td>{g?percent(g.attainment):"—"}</td><td>{g?money(g.remaining):"—"}</td></tr>})}</tbody></table></div>
 <SavedCommercialGoals key={companyId+":"+d.month} companyId={companyId} month={d.month} actual={d.actual} sellers={d.sellers.map(s=>({seller:s.seller,actual:s.actual}))}/>
 <FiscalRevenueForecast key={companyId+":"+d.month} currentMonth={d.month}/>
 <p className={styles.note}>Cenário exploratório da base carregada, não previsão estatística validada. Não altera proposta, meta corporativa, venda ou registro financeiro.</p></details>;
}
