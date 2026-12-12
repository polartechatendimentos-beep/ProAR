"use client";
import {useState,useRef,useEffect} from "react";
import type {Campaign} from "@/lib/chatdesk-campaign-library";
import styles from "./workspace.module.css";
const labels={verified:"Modelo estático aprovado e conteúdo correspondente",not_approved:"Modelo não aprovado, diferente ou não suportado",unavailable:"Verificação indisponível"};
export function OfficialMarketingCheck({companyId,campaigns}:{companyId:string;campaigns:Campaign[]}){
 const [id,setId]=useState(""),[name,setName]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[]);
 async function check(template:boolean,phone=false){
  if(pending.current)return;const c=new AbortController();pending.current=c;setBusy(true);setStatus("");
  try{
   const query=template?"?"+new URLSearchParams({campaignId:id,template:name}).toString():phone?"?check=phone":"";
   const r=await fetch("/api/atendimento/campanhas/provedor"+query,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:c.signal});
   const data=await r.json();if(!r.ok)throw Error(data.error||"Consulta indisponível.");
   const phoneLabel=data.phoneVerification==="verified"?"Número associado à conta empresarial confirmado.":data.phoneVerification==="not_linked"?"Número não localizado na conta empresarial.":"Vínculo do número não confirmado."; 
   if(!c.signal.aborted)setStatus(!data.configured?"Configuração oficial incompleta.":template?(phoneLabel+" "+(labels[data.verification as keyof typeof labels]||"Verificação indisponível")):phone?phoneLabel+" Envio desativado.":"Configuração presente; credenciais ainda não verificadas. Envio desativado.");
  }catch(e){if(!c.signal.aborted)setStatus(e instanceof Error?e.message:"Consulta indisponível.");}
  finally{if(pending.current===c){pending.current=null;if(!c.signal.aborted)setBusy(false);}}
 }
 return <details className={styles.campaignLibrary}><summary>Configuração oficial Meta · verificação sem envio</summary><p>Somente piloto administrativo. A consulta confere um modelo de marketing estático em português do Brasil; não autoriza disparos.</p><button type="button" disabled={busy} onClick={()=>void check(false)}>Verificar configuração</button><button type="button" disabled={busy} onClick={()=>void check(false,true)}>Conferir número na Meta</button><label>Campanha aprovada<select disabled={busy} value={id} onChange={e=>{setId(e.target.value);setStatus("");}}><option value="">Selecione</option>{campaigns.filter(c=>c.status==="approved").map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Nome do modelo na Meta<input disabled={busy} value={name} maxLength={512} onChange={e=>{setName(e.target.value);setStatus("");}}/></label><button type="button" disabled={busy||!campaigns.some(c=>c.id===id&&c.status==="approved")||!/^[a-z0-9_]{1,512}$/.test(name)} onClick={()=>void check(true)}>Conferir modelo oficial</button><p role="status">{status}</p></details>;
}
