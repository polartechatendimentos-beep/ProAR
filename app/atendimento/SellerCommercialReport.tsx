"use client";
import {useEffect,useRef,useState} from "react";
import type {sellerCommercialReport} from "@/lib/seller-commercial-report";
import {agendaToday} from "@/lib/agenda-calendar";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
type View={companyId:string;checkedAt:string;report:ReturnType<typeof sellerCommercialReport>};
const money=(c:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(c/100);
const rate=(v:number|null)=>v===null?"—":new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1}).format(v);
export function SellerCommercialReport({companyId}:{companyId:string}){
 const [month,setMonth]=useState(agendaToday().slice(0,7)),[data,setData]=useState<View|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[goal,setGoal]=useState("");
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 async function load(){
  if(request.current)return;const c=new AbortController();request.current=c;setBusy(true);setData(null);setError("");
  try{const params=new URLSearchParams({report:"seller",month});const r=await fetch("/api/atendimento/crm?"+params,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:c.signal});const d=await r.json();if(!r.ok||d.companyId!==companyId||d.report?.month!==month)throw Error(d.error||"Relatório indisponível.");if(!c.signal.aborted)setData(d);}
  catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"Falha ao consultar.");}
  finally{if(request.current===c){request.current=null;if(!c.signal.aborted)setBusy(false);}}
 }
 const g=goal!==""&&Number.isFinite(Number(goal))&&Number(goal)>=0&&Number(goal)<=100?Number(goal)/100:null;
 return <details className={styles.crmSourceSummary}><summary><strong>Indicadores por vendedor · metas comerciais</strong></summary>
 <p>Orçamentos do mês (exceto rascunhos) e conversões vinculadas até a data da consulta. A receita exibida é apenas NFS-e autorizada/emitida registrada na OS vinculada, não o valor do pedido ou recebimento em caixa. Não inclui notas de vendas sem vínculo fiscal verificável.</p>
 <div className={prospect.fields}><label>Mês de origem<input disabled={busy} type="month" value={month} max={agendaToday().slice(0,7)} onChange={e=>{setMonth(e.target.value);setData(null);}}/></label><label>Meta de conversão ilustrativa (%)<input type="number" min="0" max="100" step="1" value={goal} onChange={e=>setGoal(e.target.value)} placeholder="Informe se desejar"/></label></div>
 <small>Meta informada apenas para comparação nesta consulta; não é salva nem enviada ao vendedor.</small><button type="button" disabled={busy||!month} onClick={()=>void load()}>{busy?"Consultando…":"Consultar indicadores"}</button>{error&&<p role="alert">{error}</p>}
 {data&&<><p>Consulta: {new Date(data.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} · {data.report.coverage.inPeriod} orçamentos no período; {data.report.coverage.excludedLink} com vínculo inválido, {data.report.coverage.unassigned} sem vendedor, {data.report.coverage.conflictingSeller} sem correspondência inequívoca de cadastro e {data.report.coverage.unknownDate} registros sem data válida na base.</p>
 <div className={prospect.tableWrap}><table><thead><tr><th>Vendedor</th><th>Conversão</th><th>Valor orçado</th><th>NFS-e das OS vinculadas</th><th>Margem operacional</th></tr></thead><tbody>{data.report.groups.map(row=><tr key={row.sellerId}><td><strong>{row.sellerName}</strong><br/><small>{row.idLinks} por ID · {row.nominalLinks} por nome exato</small></td><td><b>{rate(row.conversionRate)}</b><br/><small>{row.converted}/{row.quotes} · {row.ambiguous} vínculos a revisar</small>{g!==null&&<p>{row.conversionRate!==null&&row.conversionRate>=g?"Meta atingida":"Abaixo da meta"}</p>}</td><td>{row.quotes>row.unpriced?money(row.quotedCents):"—"}<br/><small>{row.unpriced} sem valor</small></td><td>{row.billed?money(row.billedCents):"—"}<br/><small>{row.billed}/{row.withOrder} OS · {row.pendingFiscal} sem prova fiscal · {row.withSale} vendas sem medição fiscal</small></td><td>{rate(row.margin)}<br/><small>{row.completeCosts}/{row.billed} OS faturadas com custos completos{row.completeCosts?" · resultado "+money(row.costResultCents):""}</small></td></tr>)}</tbody></table></div>{!data.report.groups.length&&<p>Nenhum vendedor com vínculo verificável neste mês.</p>}<small>Atribuição conforme campo de vendedor atual do orçamento: nome exato único não comprova autoria histórica. Margem usa receita fiscal e custos registrados (materiais, mão de obra, deslocamento, adicionais e comissão) só nas OS concluídas com cobertura completa; não é lucro líquido contábil. — representa ausência de evidência, não valor zero.</small></>}
 </details>;
}
