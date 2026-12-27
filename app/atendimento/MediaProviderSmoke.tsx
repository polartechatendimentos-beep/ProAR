"use client";
import {useEffect,useState} from "react";
import styles from "./workspace.module.css";
type Kind="audio"|"label"|"display";
type Result={kind:Kind;status:string;passed:boolean;observed?:unknown};
const statuses:Record<string,string>={review_required:"Leitura recebida para revisão",rate_limited:"Limite de uso atingido (429); confira os limites da API",quota_exhausted:"Quota insuficiente informada pela OpenAI; confira saldo e limite da API",credential_unavailable:"Credencial própria indisponível ou rejeitada",provider_unavailable:"Provedor indisponível",unreadable:"Amostra sem leitura confirmada"};
const labels:Record<Kind,string>={audio:"Áudio sintético (frase em inglês)",label:"Etiqueta fictícia (PT-X123, 12.000 BTU/h)",display:"Visor fictício (E7)"};
function Inner({companyId}:{companyId:string}){
 const [available,setAvailable]=useState(false),[kind,setKind]=useState<Kind>("audio"),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 useEffect(()=>setAvailable(window.location.hostname.endsWith(".vercel.app")),[]);
 async function run(){
  if(!confirmed||busy)return;
  setBusy(true);setResult(null);setError("");setConfirmed(false);
  try{const r=await fetch("/api/atendimento/ia-midia/simulacao",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({kind,confirmed:true}),cache:"no-store"});const d=await r.json();if(!r.ok||d.result?.kind!==kind)throw Error(d.error||"Não foi possível validar o teste.");setResult(d.result);}
  catch(e){setError(e instanceof Error?e.message:"Teste indisponível.");}finally{setBusy(false);}
 }
 if(!available)return null;
 return <details className={styles.panel}><summary>Homologação de mídia com a IA</summary>
 <p>Somente amostras fictícias processadas com a credencial validada da empresa na prévia. Esta ação pode gerar o custo de uma consulta de IA e não ativa o tratamento de mensagens reais.</p>
 <div className={styles.actions}><label>Amostra<select value={kind} disabled={busy} onChange={e=>{setKind(e.target.value as Kind);setResult(null);setError("");setConfirmed(false);}}>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
 <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Autorizo processar esta amostra fictícia.</label>
 <button type="button" disabled={!confirmed||busy} onClick={()=>void run()}>{busy?"Testando mídia…":"Testar mídia fictícia"}</button></div>
 {error&&<p role="alert">{error}</p>}
 {result&&<div role="status"><strong>{result.passed?"Conteúdo esperado reconhecido":"Resultado a conferir"}</strong><p>Provedor: {statuses[result.status]??"Resultado não confirmado"}</p>{result.observed!==undefined&&<pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{typeof result.observed==="string"?result.observed:JSON.stringify(result.observed,null,2)}</pre>}<small>Não comprova transporte WhatsApp, português real, diagnóstico ou interpretação de anexos arbitrários.</small></div>}
 </details>;
}
export function MediaProviderSmoke({companyId}:{companyId:string}){return <Inner key={companyId} companyId={companyId}/>;}
