"use client";
import {useEffect,useRef,useState} from "react";
import type {crmConversionReport} from "@/lib/chatdesk-crm-report";
import styles from "./workspace.module.css";
type Data={companyId:string;checkedAt:string;revision:number;report:ReturnType<typeof crmConversionReport>;localAdvice?:{title:string;detail:string}[]};
const money=(c:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(c/100);
const rate=(v:number|null)=>v===null?"—":new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1}).format(v);
export function CrmConversionReport({companyId}:{companyId:string}){
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const pending=useRef<AbortController|null>(null);
 const [advice,setAdvice]=useState<{companyId:string;revision:number;advice:string}|null>(null),[aiBusy,setAiBusy]=useState(false),[aiError,setAiError]=useState("");
 const aiPending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();pending.current=null;aiPending.current?.abort();aiPending.current=null;},[companyId]);
 async function load(){
  if(pending.current||aiPending.current)return;const c=new AbortController();pending.current=c;setBusy(true);setData(null);setError("");setAdvice(null);setAiError("");
  try{const r=await fetch("/api/atendimento/crm?report=conversion",{headers:{"X-Proar-Company-ID":companyId},signal:c.signal,cache:"no-store"});const d=await r.json();if(!r.ok||d.companyId!==companyId)throw Error(d.error||"Relatório indisponível.");if(!c.signal.aborted)setData(d);}
  catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"Falha ao consultar.");}finally{if(pending.current===c){pending.current=null;if(!c.signal.aborted)setBusy(false);}}
 }
 async function ask(){
  if(aiPending.current||pending.current||!data||data.companyId!==companyId)return;
  const c=new AbortController();aiPending.current=c;setAiBusy(true);setAiError("");setAdvice(null);
  try{const r=await fetch("/api/atendimento/crm?report=advice",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({confirm:true}),signal:c.signal});const b=await r.json();if(!r.ok||b.companyId!==companyId||typeof b.advice!=="string")throw Error(b.error||"Análise indisponível.");if(!c.signal.aborted)setAdvice(b);}
  catch(e){if(!c.signal.aborted)setAiError(e instanceof Error?e.message:"Análise indisponível.");}finally{if(aiPending.current===c){aiPending.current=null;if(!c.signal.aborted)setAiBusy(false);}}
 }
 const s=data?.companyId===companyId?data.report:null;
 return <section className={styles.crmSourceSummary}><h3>Conversão consolidada · Orçamentos CRM</h3><p>Consulta todos os orçamentos CRM da base operacional atual, não somente esta página. Conta vínculos válidos de OS ou venda, sem duplicar o orçamento. Não representa pagamento, faturamento ou atribuição a campanhas.</p><button type="button" disabled={busy||aiBusy} onClick={()=>void load()}>{busy?"Consultando…":"Gerar relatório consolidado"}</button>{error&&<p role="alert">{error}</p>}{s&&data&&<><small>Consulta em {new Date(data.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small><div className={styles.crmInsights}>{[["Orçamentos CRM",s.crmQuotes],["Conversões com vínculo",s.converted],["Taxa de conversão",rate(s.conversionRate)],["Valor orçado",money(s.quotedCents)],["Valor orçado convertido",money(s.convertedQuotedCents)],["Com OS",s.withOrder],["Com venda",s.withSale],["Com ambos (contados uma vez)",s.withBoth]].map(([k,v])=><article key={k}><small>{k}</small><strong>{v}</strong></article>)}</div><p>Sem preço: {s.unpriced} · Registros excluídos por inconsistência: {s.excluded} · Vínculos ambíguos: {s.ambiguousLinks} · Status convertido sem vínculo válido: {s.unlinkedConvertedStatus}</p><h3>Conversão por serviço</h3><div className={styles.crmSourceRows}>{s.byService.map(g=><article key={g.service}><strong>{g.service}</strong><span>{g.quotes} orçamentos</span><span>{g.converted} com vínculo</span><b>{rate(g.converted/g.quotes)}</b></article>)}</div><h3>Copilot comercial</h3><p>Recomendações de conferência geradas pelo relatório atual, sem alterar propostas ou enviar mensagens.</p>{(data.localAdvice??[]).map(a=><article key={a.title}><strong>{a.title}</strong><p>{a.detail}</p></article>)}{!data.localAdvice?.length&&<p>Nenhuma recomendação adicional destas regras.</p>}<p>Opcional: a IA configurada recebe somente oito contagens agregadas recalculadas no servidor, sem nomes, mensagens, preços ou identificadores.</p><button type="button" disabled={aiBusy||busy} onClick={()=>void ask()}>{aiBusy?"Analisando…":"Solicitar análise comercial com IA"}</button>{aiError&&<p role="alert">{aiError}</p>}{advice?.companyId===companyId&&<>{advice.revision!==data.revision&&<p>Base atualizada desde o relatório. A análise corresponde a outra revisão; consulte novamente.</p>}<p role="status" style={{whiteSpace:"pre-wrap"}}>{advice.advice}</p></>}</>}</section>;
}
