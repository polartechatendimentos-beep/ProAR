"use client";
import {useState} from "react";
import styles from "./automation.module.css";
const labels:Record<string,string>={success:"Logins aprovados",invalid:"Credenciais inválidas",denied:"Acessos negados",limited:"Tentativas limitadas",unavailable:"Indisponibilidade",invalid_request:"Solicitações inválidas"};
type Audit={enabled:boolean;rateLimitEnabled:boolean;windowHours:number;rows:{outcome:string;total:string}[]|null;observedAt:string};
export default function AuthAuditHealth(){
 const [data,setData]=useState<Audit|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function load(){
  setBusy(true);setError("");setData(null);
  try{const res=await fetch("/api/automation/auth-audit",{cache:"no-store"});const value=await res.json();if(!res.ok)throw Error(value.error||"Consulta indisponível.");setData(value);}
  catch(e){setError(e instanceof Error?e.message:"Consulta indisponível.");}finally{setBusy(false);}
 }
 return <section className={styles.panel}><h2>Auditoria de autenticação</h2><p>Indicadores agregados do domínio principal. Não registra senhas, tokens, nomes de usuário ou IPs. Não identifica ataques nem confirma a entrega de todos os registros.</p><button disabled={busy} onClick={()=>void load()}>{busy?"Consultando...":"Consultar indicadores"}</button>{error&&<p role="alert">{error}</p>}{data&&<><p role="status">Coleta: {data.enabled?"habilitada na configuração":"desabilitada"} • Limite de login: {data.rateLimitEnabled?"habilitado na configuração":"desabilitado"}</p>{data.enabled&&data.rows&&<div className={styles.metrics}>{Object.entries(labels).map(([key,label])=><article key={key}><strong>{data.rows?.find(r=>r.outcome===key)?.total??"0"}</strong><span>{label}</span></article>)}</div>}<small>{data.enabled?"Janela: 24 horas de calendário UTC, incluindo a hora atual parcial. Zero significa ausência de registros, não ausência comprovada de eventos.":"Ative a coleta somente após homologação."} Consulta: {new Date(data.observedAt).toLocaleString("pt-BR")}</small></>}</section>;
}
