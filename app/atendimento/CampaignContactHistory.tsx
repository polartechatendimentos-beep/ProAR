"use client";
import {useEffect,useRef,useState} from "react";
import type {Campaign} from "@/lib/chatdesk-campaign-library";
import {marketingDecisionLabels,type MarketingDecision,type MarketingAttempt} from "@/lib/chatdesk-marketing-preflight";
import styles from "./workspace.module.css";
type Result={decision:MarketingDecision;historyVerified:boolean;readiness:string;attempts:Pick<MarketingAttempt,"campaignId"|"at"|"status">[];checkedAt:string;sendEnabled:false};
const labels={reserved:"Reserva",accepted:"Aceita pelo provedor",unknown:"Sem confirmação",delivered:"Entregue",read:"Lida",failed:"Falhou",cancelled:"Cancelada"};
export function CampaignContactHistory({companyId,campaigns}:{companyId:string;campaigns:Campaign[]}){
 const [phone,setPhone]=useState(""),[id,setId]=useState(""),[result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 async function lookup(){
  if(pending.current)return;
  const c=new AbortController();pending.current=c;setBusy(true);setResult(null);setError("");
  try{
   const params=new URLSearchParams({phone,campaignId:id});
   const r=await fetch("/api/atendimento/campanhas/historico?"+params.toString(),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:c.signal});
   const d=await r.json();if(!r.ok)throw Error(d.error||"Histórico indisponível.");if(!c.signal.aborted)setResult(d);
  }catch(e){if(!c.signal.aborted)setError(e instanceof Error?e.message:"Falha na consulta.");}
  finally{if(pending.current===c){pending.current=null;if(!c.signal.aborted)setBusy(false);}}
 }
 return <div className={styles.campaignLibrary}><h3>Histórico de marketing por contato</h3><p>Consulta administrativa. Sem histórico verificado, o sistema bloqueia a pré-validação; ausência de registros não equivale a ausência de mensagens. Não permite registrar envios manualmente.</p><div className={styles.broadcastGrid}><label>Campanha<select value={id} disabled={busy} onChange={e=>{setId(e.target.value);setResult(null);setError("");}}><option value="">Selecione</option>{campaigns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Telefone com DDD<input value={phone} maxLength={32} disabled={busy} onChange={e=>{setPhone(e.target.value);setResult(null);setError("");}}/></label></div><button type="button" disabled={busy||!id||!phone.trim()||!campaigns.some(c=>c.id===id)} onClick={()=>void lookup()}>{busy?"Consultando…":"Consultar histórico"}</button>
 {error&&<p role="alert">{error}</p>}
 {result&&<><p><b>{result.decision==="eligible"?"Passou na regra de contato, sem autorização de envio":marketingDecisionLabels[result.decision]}</b> · {result.historyVerified?"Base verificada":"Base não inicializada"}.</p><small>Consulta: {new Date(result.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} · Envio indisponível.</small>
 {result.attempts.map((a,i)=><article key={i} className={styles.campaignRecord}><b>{campaigns.find(c=>c.id===a.campaignId)?.name||"Campanha histórica"}</b><small>{labels[a.status]} · {new Date(a.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small></article>)}</>}
 </div>;
}
