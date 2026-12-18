"use client";
import {useEffect,useRef,useState} from "react";
import type {crmConversionReport} from "@/lib/chatdesk-crm-report";
import styles from "./workspace.module.css";
type Data={companyId:string;checkedAt:string;revision:number;report:ReturnType<typeof crmConversionReport>};
const money=(c:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(c/100);
const rate=(v:number|null)=>v===null?"—":new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1}).format(v);
export function CrmConversionReport({companyId}:{companyId:string}){
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[]);
 async function load(){
  if(pending.current)return;const c=new AbortController();pending.current=c;setBusy(true);setData(null);setError("");
  try{const r=await fetch("/api/atendimento/crm?report=conversion",{headers:{"X-Proar-Company-ID":companyId},signal:c.signal,cache:"no-store"});const d=await r.json();if(!r.ok||d.companyId!==companyId)throw Error(d.error||"Relatório indisponível.");if(!c.signal.aborted)setData(d);}
  catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"Falha ao consultar.");}finally{if(pending.current===c){pending.current=null;if(!c.signal.aborted)setBusy(false);}}
 }
 const s=data?.report;
 return <section className={styles.crmSourceSummary}><h3>Conversão consolidada · Orçamentos CRM</h3><p>Consulta todos os orçamentos CRM da base operacional atual, não somente esta página. Conta vínculos válidos de OS ou venda, sem duplicar o orçamento. Não representa pagamento, faturamento ou atribuição a campanhas.</p><button type="button" disabled={busy} onClick={()=>void load()}>{busy?"Consultando…":"Gerar relatório consolidado"}</button>{error&&<p role="alert">{error}</p>}{s&&data&&<><small>Consulta em {new Date(data.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small><div className={styles.crmInsights}>{[["Orçamentos CRM",s.crmQuotes],["Conversões com vínculo",s.converted],["Taxa de conversão",rate(s.conversionRate)],["Valor orçado",money(s.quotedCents)],["Valor orçado convertido",money(s.convertedQuotedCents)],["Com OS",s.withOrder],["Com venda",s.withSale],["Com ambos (contados uma vez)",s.withBoth]].map(([k,v])=><article key={k}><small>{k}</small><strong>{v}</strong></article>)}</div><p>Sem preço: {s.unpriced} · Registros excluídos por inconsistência: {s.excluded} · Vínculos ambíguos: {s.ambiguousLinks} · Status convertido sem vínculo válido: {s.unlinkedConvertedStatus}</p><h3>Conversão por serviço</h3><div className={styles.crmSourceRows}>{s.byService.map(g=><article key={g.service}><strong>{g.service}</strong><span>{g.quotes} orçamentos</span><span>{g.converted} com vínculo</span><b>{rate(g.converted/g.quotes)}</b></article>)}</div>
 <h3>Propostas perdidas por motivo</h3>
 {s.byLossReason.length ? <div className={styles.crmSourceRows}>{s.byLossReason.map(row=><article key={row.reason}><strong>{row.reason}</strong><span>{row.count} {row.count===1?"proposta":"propostas"}</span></article>)}</div> : <p>Nenhuma proposta perdida na base consultada.</p>}
 <h3>Conversão pela origem registrada no orçamento</h3>
 <div className={styles.crmSourceRows}>{s.bySource.map(group=><article key={group.source}>
  <strong>{group.source}</strong><span>{group.quotes} orçamentos</span><span>{group.converted} com vínculo</span><b>{rate(group.converted/group.quotes)}</b>
 </article>)}</div></>}</section>;
}
