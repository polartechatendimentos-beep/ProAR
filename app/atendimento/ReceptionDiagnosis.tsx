"use client";
import {useEffect,useRef,useState} from "react";
import {RefreshCw,Radio} from "lucide-react";
import styles from "./workspace.module.css";
import {receptionHealth,type ReceptionHealthInput} from "@/lib/chatdesk-reception-health";
type Diagnosis=ReceptionHealthInput & {review?:{count:number;partial:boolean}|null};
const timeLabel=(value:string)=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Não confirmado";
export function ReceptionDiagnosis({companyId}:{companyId:string}){
 const [diagnosis,setDiagnosis]=useState<Diagnosis|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const health=diagnosis?receptionHealth(diagnosis):null;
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
  <h3><Radio size={17}/> Diagnóstico de recebimento</h3><p>Confira se o número está conectado, se o recebimento de mensagens está configurado e se chegaram mensagens recentemente. Não envia mensagens nem altera configurações.</p>
  <button data-whatsapp-primary="" type="button" disabled={busy} onClick={()=>void check()}><RefreshCw size={15}/>{busy?"Consultando…":"Verificar recebimento"}</button>
  {diagnosis&&health&&<div role="status"><div className={styles.receptionHealth} data-status-tone={health.tone}><strong>{health.title}</strong><p>{health.detail}</p></div><p><strong>Conexão:</strong> {{open:"Aberta",closed:"Fechada ou aguardando pareamento",unknown:"Não confirmada",not_configured:"Não configurada"}[diagnosis.connection]}</p><p><strong>Recebimento de mensagens:</strong> {{configured:"Configuração confirmada pelo servidor",needs_setup:"Recebimento precisa de configuração — use Ativar recebimento de mensagens",unknown:"Não confirmado"}[diagnosis.webhook]}</p><p><strong>Última entrada registrada:</strong> {diagnosis.lastInbound?timeLabel(diagnosis.lastInbound):diagnosis.queueChecked?"Nenhuma nas conversas consultadas":"Consulta não confirmada"}{diagnosis.partial?" (histórico parcial)":""}</p>{diagnosis.review&&diagnosis.review.count>0&&<p role="status" className={styles.receptionHealth} data-status-tone="warning">{diagnosis.review.count}{diagnosis.review.partial?"+":""} mensagem(ns) preservada(s) separadamente para conferência de origem. Não foram atribuídas a outro cliente.</p>}<p>Consulta realizada em {timeLabel(diagnosis.checkedAt)}. Horário de Brasília. Para verificar o recebimento, envie manualmente uma nova mensagem de um número de teste autorizado e confira se o horário da última entrada muda. A Central não enviará mensagens por esta ação.</p></div>}
  {notice&&<p role="alert">{notice}</p>}
 </section>;
}
