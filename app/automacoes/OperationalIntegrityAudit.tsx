"use client";
import {useState} from "react";
import styles from "./automation.module.css";
import type {auditOperationalReferences} from "@/lib/audit-operational-references";
type Data={report:ReturnType<typeof auditOperationalReferences>;observedAt:string};
const sourceLabels={orders:"Ordens de serviço",finance:"Financeiro",products:"Produtos",stockBook:"Livro de estoque",financialLedger:"Razão financeiro"};
const linkLabels={financeOrder:"Financeiro → OS",stockProduct:"Estoque → produto",ledgerTitle:"Razão → título financeiro"};
export default function OperationalIntegrityAudit(){
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function load(){setBusy(true);setError("");setData(null);try{const r=await fetch("/api/automation/operational-integrity",{cache:"no-store"});const v=await r.json();if(!r.ok)throw Error(v.error||"Consulta indisponível.");setData(v);}catch(e){setError(e instanceof Error?e.message:"Consulta indisponível.");}finally{setBusy(false);}}
 return <section className={styles.panel}><h2>Integridade operacional e financeira</h2><p>Conferência de identificadores e vínculos explícitos da empresa principal. Não altera registros nem comprova saldos, pagamentos ou baixas.</p><button disabled={busy} onClick={()=>void load()}>{busy?"Consultando...":"Conferir integridade"}</button>{error&&<p role="alert">{error}</p>}{data&&<><h3>Registros por fonte</h3>{Object.entries(data.report.sources).map(([key,s])=><article className={styles.run} key={key}><div><b>{sourceLabels[key as keyof typeof sourceLabels]} • {s.total} registros</b><p>Registros inválidos: {s.invalidRows} • IDs inválidos: {s.invalidIds} • IDs repetidos: {s.duplicateIds}</p></div></article>)}<h3>Vínculos explícitos</h3>{Object.entries(data.report.links).map(([key,s])=><article className={styles.run} key={key}><div><b>{linkLabels[key as keyof typeof linkLabels]}</b><p>Confirmados por ID: {s.matched} • Não localizados: {s.missing} • Ambíguos: {s.ambiguous} • Inválidos: {s.invalid}</p><small>Sem vínculo informado: {s.absent} (não necessariamente uma falha).</small></div></article>)}<small>Consulta: {new Date(data.observedAt).toLocaleString("pt-BR")}</small></>}</section>;
}
