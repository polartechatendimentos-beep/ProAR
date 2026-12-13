"use client";
import {useEffect,useRef,useState} from "react";
import {RefreshCw,Radio} from "lucide-react";
import styles from "./workspace.module.css";
type Diagnosis={connection:"open"|"closed"|"unknown"|"not_configured";webhook:"configured"|"needs_setup"|"unknown";lastInbound:string|null;queueChecked?:boolean;partial?:boolean;checkedAt:string};
export function ReceptionDiagnosis({companyId}:{companyId:string}){
 const [diagnosis,setDiagnosis]=useState<Diagnosis|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function check(){
  if(busy)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setNotice("");setDiagnosis(null);
  try{
   const r=await fetch("/api/atendimento/recebimento",{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
   const data=await r.json();if(!r.ok)throw Error(data.error||"Consulta indisponível.");
   if(!controller.signal.aborted)setDiagnosis(data);
  }catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Consulta indisponível.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 return <section className={styles.panel} aria-label="Diagnóstico do recebimento">
  <h3><Radio size={17}/> Diagnóstico de recebimento</h3><p>Confira se a conexão está aberta, se o servidor confirmou o webhook correto e se existe entrada no histórico recente. Não envia mensagens nem altera configurações.</p>
  <button type="button" disabled={busy} onClick={()=>void check()}><RefreshCw size={15}/>{busy?"Consultando…":"Verificar recebimento"}</button>
  {diagnosis&&<div role="status"><p><strong>Conexão:</strong> {{open:"Aberta",closed:"Fechada ou aguardando pareamento",unknown:"Não confirmada",not_configured:"Não configurada"}[diagnosis.connection]}</p><p><strong>Webhook:</strong> {{configured:"Configuração confirmada pelo servidor",needs_setup:"Incorreto ou incompleto — use Ativar recebimento de mensagens",unknown:"Não confirmado"}[diagnosis.webhook]}</p><p><strong>Última entrada registrada:</strong> {diagnosis.lastInbound?new Date(diagnosis.lastInbound).toLocaleString("pt-BR"):diagnosis.queueChecked?"Nenhuma nas conversas consultadas":"Consulta não confirmada"}{diagnosis.partial?" (histórico parcial)":""}</p><p>Consulta realizada em {new Date(diagnosis.checkedAt).toLocaleString("pt-BR")}. Webhook configurado não comprova entrega. Envie uma nova mensagem de outro número e confira se o horário da última entrada muda.</p></div>}
  {notice&&<p role="alert">{notice}</p>}
 </section>;
}
