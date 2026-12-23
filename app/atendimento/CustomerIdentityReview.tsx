"use client";
import {useEffect,useRef,useState} from "react";
import type {customerIdentityReview} from "@/lib/chatdesk-customer-identity";
import styles from "./workspace.module.css";

type Report=ReturnType<typeof customerIdentityReview>;
const labels={documento:"CPF/CNPJ",email:"E-mail",telefone:"Telefone"};

export function CustomerIdentityReview({companyId}:{companyId:string}){
 const [report,setReport]=useState<Report|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[]);
 async function load(){
  if(pending.current)return;
  const controller=new AbortController();
  pending.current=controller;setReport(null);setError("");setBusy(true);
  try{
   const response=await fetch("/api/atendimento/crm?report=identity",{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
   const body=await response.json();
   if(!response.ok||body.companyId!==companyId)throw Error(body.error||"Revisão indisponível.");
   if(!controller.signal.aborted)setReport(body.report);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Revisão indisponível.");}
  finally{if(pending.current===controller){pending.current=null;setBusy(false);}}
 }
 return <section className={styles.crmSourceSummary}>
  <h3>Possíveis cadastros duplicados</h3>
  <p>Telefone ou e-mail pode ser compartilhado. Confira antes de alterar o cadastro. Esta consulta não unifica clientes nem exibe o documento ou o contato.</p>
  <button type="button" disabled={busy} onClick={()=>void load()}>{busy?"Consultando…":"Conferir duplicidades"}</button>
  {error&&<p role="alert">{error}</p>}
  {report&&<><p role="status">{report.affected} cliente(s) com coincidências · {report.repeatedIds} ID(s) de cadastro repetidos na base.</p>
   <p>{report.bySignal.documento} grupo(s) por CPF/CNPJ · {report.bySignal.email} por e-mail · {report.bySignal.telefone} por telefone.</p>
   {report.sample.length>0&&<><p>Amostra de até 20 grupos, com até 6 cadastros por grupo.</p>
    <ol>{report.sample.map((group,i)=><li key={i}><b>{labels[group.signal]} em comum ({group.size}):</b> {group.customers.map(c=>c.name+" ("+c.id+")").join(", ")}</li>)}</ol>
   </>}
  </>}
 </section>;
}
