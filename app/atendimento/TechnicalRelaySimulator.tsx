"use client";
import {useState} from "react";
import type {RelayScenario,simulateTechnicalRelay} from "@/lib/proar-technical-relay-simulation";
import styles from "./workspace.module.css";
type Result=ReturnType<typeof simulateTechnicalRelay>;
const scenarios:Record<RelayScenario,string>={continuar:"Assumir e responder",segundo_tecnico:"Outro técnico tenta assumir",origem_incorreta:"Conexão incorreta",confirmacao_errada:"Código de confirmação incorreto",expirado:"Protocolo expirado",cliente_optout:"Cliente interrompeu mensagens"};
export function TechnicalRelaySimulator({companyId}:{companyId:string}){
 const [scenario,setScenario]=useState<RelayScenario>("continuar"),[busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 async function run(){
  if(busy)return;setBusy(true);setResult(null);setError("");
  try{const r=await fetch("/api/atendimento/ia-relay-sim?scenario="+scenario,{cache:"no-store",headers:{"X-Proar-Company-ID":companyId}});const data=await r.json();if(!r.ok)throw Error(data.error||"Simulação indisponível.");setResult(data);}
  catch(e){setError(e instanceof Error?e.message:"Simulação indisponível.");}finally{setBusy(false);}
 }
 return <section className={styles.panel} aria-label="Simular resposta por WhatsApp pessoal"><h2>WhatsApp pessoal • retorno pelo ProAR</h2><small>Simulação fictícia: o responsável assume, prepara uma resposta e confirma. O cliente receberia pelo número original. Nenhum envio real ou cadastro é feito por este teste.</small><div className={styles.actions}><label>Cenário<select value={scenario} onChange={e=>{setScenario(e.target.value as RelayScenario);setResult(null);setError("");}} disabled={busy}>{Object.entries(scenarios).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><button type="button" disabled={busy} onClick={()=>void run()}>{busy?"Simulando…":"Executar simulação"}</button></div>{error&&<p role="alert">{error}</p>}{result&&<div role="status">{result.timeline.map((step,i)=><article key={i} className={styles.routingReview} style={{borderLeft:"3px solid "+(step.status==="blocked"?"#ef4444":step.status==="preview"?"#f59e0b":"#10b981")}}><strong>{step.sender}</strong><p>{step.command}</p><small style={{whiteSpace:"pre-wrap"}}>{step.reply}</small></article>)}<p>{result.notice}</p></div>}</section>;
}
