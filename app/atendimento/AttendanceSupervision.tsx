"use client";
import type {ChatConversation} from "@/lib/chatdesk-local";
import {attendanceSupervision,type SupervisionState} from "@/lib/proar-attendance-supervision";
import styles from "./workspace.module.css";
const labels:Record<SupervisionState,[string,string]>={unverified:["Origem a conferir","#f59e0b"],optout:["Automação bloqueada","#94a3b8"],human:["Equipe responsável","#38bdf8"],handoff:["Aguardando equipe","#f59e0b"],failed:["Envio não confirmado","#ef4444"],pending_delivery:["Enviando","#8b5cf6"],waiting_customer:["Aguardando cliente","#f59e0b"],awaiting_response:["Aguardando resposta","#f59e0b"],answered:["Respondido","#10b981"],empty:["Sem mensagens","#94a3b8"],closed:["Concluído","#10b981"]};
const timestamp=(at:string)=>Number.isFinite(Date.parse(at))?new Date(at).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}):"Horário não confirmado";
export function AttendanceSupervision({chat,companyId,accountNumber,channel}:{chat:ChatConversation;companyId:string;accountNumber?:string;channel:string}){
 const data=attendanceSupervision(chat,companyId,channel,accountNumber),[label,color]=labels[data.state];
 return <section className={styles.routingReview} aria-label="Supervisão da IA" style={{borderLeft:"3px solid "+color}}>
  <small>SUPERVISÃO DA IA</small><strong style={{color}}>{label}</strong><p>{data.reason}</p>
  {data.pendingQuestion&&<p><b>Pergunta pendente:</b> {data.pendingQuestion}</p>}
  <p><b>Próximo passo:</b> {data.next}</p>
  {(data.customer||data.reply)&&<details><summary>Últimas mensagens verificadas</summary>
   {data.customer&&<div><small>Cliente • {timestamp(data.customer.at)}</small><p>{data.customer.text||"Sem texto"}</p></div>}
   {data.reply&&<div><small>Assistente • {timestamp(data.reply.at)} • {data.reply.delivery}</small><p>{data.reply.text||"Sem texto"}</p></div>}
  </details>}
  <small>Consulta interna, sem envio ou alteração da conversa.</small>
 </section>;
}
