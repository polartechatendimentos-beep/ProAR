"use client";
import {useEffect,useState} from "react";
import {attendanceHandoffDraft} from "@/lib/proar-ia-handoff";
import type {ChatConversation} from "@/lib/chatdesk-local";
import {attendanceSupervision,type SupervisionState} from "@/lib/proar-attendance-supervision";
import {technicalHandoffReview} from "@/lib/chatdesk-operational-next-step";
import styles from "./workspace.module.css";
const labels:Record<SupervisionState,[string,string]>={unverified:["Origem a conferir","#f59e0b"],optout:["Automação bloqueada","#94a3b8"],human:["Equipe responsável","#38bdf8"],handoff:["Aguardando equipe","#f59e0b"],failed:["Envio não confirmado","#ef4444"],pending_delivery:["Enviando","#8b5cf6"],waiting_customer:["Aguardando cliente","#f59e0b"],awaiting_response:["Aguardando resposta","#f59e0b"],answered:["Respondido","#10b981"],empty:["Sem mensagens","#94a3b8"],closed:["Concluído","#10b981"]};
const timestamp=(at:string)=>Number.isFinite(Date.parse(at))?new Date(at).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}):"Horário não confirmado";
type Props={chat:ChatConversation;companyId:string;accountNumber?:string;channel:string;admin?:boolean;onChanged?:()=>void};
function HandoffDraft(props:Props){
 const data=attendanceHandoffDraft(props.chat,props.companyId,props.channel,props.accountNumber);
 const [notice,setNotice]=useState("");
 if(data.status!=="ready")return <small>{data.reason}</small>;
 return <details><summary style={{color:data.urgent?"#ef4444":"#38bdf8"}}>Resumo para a equipe</summary><small>Trecho verificado até {timestamp(data.at)}{data.partial?" · histórico completo não incluído":""}. Revise antes de compartilhar.</small><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontFamily:"inherit",fontSize:12}}>{data.text}</pre><button type="button" onClick={()=>void navigator.clipboard.writeText(data.text).then(()=>setNotice("Resumo copiado com sucesso.")).catch(()=>setNotice("Não foi possível copiar. Selecione o texto manualmente."))}>Copiar resumo interno</button>{notice&&<small role="status">{notice}</small>}</details>;
}
export function AttendanceSupervision({chat,companyId,accountNumber,channel,admin,onChanged}:Props){
 const [recoveryNotice,setRecoveryNotice]=useState(""),[recoveryBusy,setRecoveryBusy]=useState(false);
 const [clock,setClock]=useState(()=>Date.now());
 useEffect(()=>{const timer=window.setInterval(()=>setClock(Date.now()),30_000);return()=>window.clearInterval(timer);},[]);
 const owner=chat.technicalRelayOwner;
 const [closureReason,setClosureReason]=useState("");
 const recover=async(action:"reconcile"|"release"|"close_uncertain")=>{
  if(recoveryBusy||!owner||!admin||!accountNumber)return;
  if(action==="release"&&!window.confirm("Encerrar a ponte técnica? A IA permanecerá pausada até liberação expressa."))return;
  if(action==="close_uncertain"&&(closureReason.trim().length<10||!window.confirm("A entrega não foi confirmada. Encerrar sem reenviar, mantendo o histórico e a IA pausada?")))return;
  setRecoveryBusy(true);setRecoveryNotice("");
  try{const r=await fetch("/api/atendimento/ia-relay-recovery",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action,phone:chat.phone,channel,accountNumber,reference:owner.reference,revision:chat.revision,...(action==="close_uncertain"?{acknowledgeUncertain:true,reason:closureReason.trim()}:{})})});const d=await r.json();if(!r.ok)throw Error(d.error||"Operação não confirmada.");setRecoveryNotice(d.message);onChanged?.();}catch(error){setRecoveryNotice(error instanceof Error?error.message:"Operação não confirmada.");}finally{setRecoveryBusy(false);}
 };
 const data=attendanceSupervision(chat,companyId,channel,accountNumber),[label,color]=labels[data.state];
 const handoffReview=technicalHandoffReview(chat,clock);
 return <section className={styles.routingReview} aria-label="Supervisão da IA" style={{borderLeft:"3px solid "+color}}>
  <small>SUPERVISÃO DA IA</small><strong style={{color}}>{label}</strong><p>{data.reason}</p>
  {data.pendingQuestion&&<p><b>Pergunta pendente:</b> {data.pendingQuestion}</p>}
  <p><b>Próximo passo:</b> {data.next}</p>
  {chat.followUpTask?.agendaWaitlist&&<details><summary>Lista de espera de agendamento</summary><p>{chat.followUpTask.note}</p>{chat.followUpTask.waitlistCheck&&<small style={{color:chat.followUpTask.waitlistCheck.status==="available"?"#10b981":"#f59e0b"}}>Conferido em {timestamp(chat.followUpTask.waitlistCheck.checkedAt)}. Nenhuma reserva automática.</small>}{chat.followUpTask.waitlistOfferId&&<small role="status">Aviso único: {chat.followUpTask.waitlistOfferOutcome==="accepted"?"aceito pelo WhatsApp, aguarda cliente":chat.followUpTask.waitlistOfferOutcome==="blocked"?"bloqueado":chat.followUpTask.waitlistOfferOutcome==="unknown"?"envio sem confirmação; conferir sem reenviar":"em conferência; não reenviar" }.</small>}</details>}
  {handoffReview&&<div data-technical-handoff-review={handoffReview.state} role="status"><strong>{handoffReview.label}</strong><p>{handoffReview.detail}</p><small>Encaminhamento há {handoffReview.minutes} min{handoffReview.state!=="claimed"&&handoffReview.minutes>=30?" • retorno pendente de conferência":""}</small></div>}
  {chat.technicalTransferAlerts?.botId&&<details><summary>Avisos internos aos responsáveis</summary>{chat.technicalTransferAlerts.results.map(r=><p key={r.recipient+":"+r.name}><b>{r.name}</b> · {r.recipient} · {r.status==="accepted"?"Aceito pelo WhatsApp (entrega não confirmada)":r.status==="duplicate"?"Envio já registrado; conferir":r.status.startsWith("blocked")?"Bloqueado pela proteção":r.status==="disconnected"?"WhatsApp desconectado":"Envio não confirmado"}</p>)}<small>{timestamp(chat.technicalTransferAlerts.at)}. Uma pessoa deve assumir o atendimento na Central.</small></details>}
  {(data.customer||data.reply)&&<details><summary>Últimas mensagens verificadas</summary>
   {data.customer&&<div><small>Cliente • {timestamp(data.customer.at)}</small><p>{data.customer.text||"Sem texto"}</p></div>}
   {data.reply&&<div><small>Assistente • {timestamp(data.reply.at)} • {data.reply.delivery}</small><p>{data.reply.text||"Sem texto"}</p></div>}
  </details>}
  <HandoffDraft key={JSON.stringify([companyId,channel,accountNumber,chat.phone,chat.messages.findLast(m=>m.direction==="in")?.id])} chat={chat} companyId={companyId} channel={channel} accountNumber={accountNumber}/>
  {admin&&owner&&accountNumber&&<details><summary>Conferir ponte técnica</summary><p>Responsável: {owner.name}. A conciliação só usa aceite já registrado; não reenvia. O encerramento mantém a IA pausada.</p><div className={styles.actions}><button type="button" disabled={recoveryBusy} onClick={()=>void recover("reconcile")}>Conferir envio original</button><button type="button" disabled={recoveryBusy} onClick={()=>void recover("release")}>Encerrar ponte técnica</button></div><details><summary>Encerrar envio sem confirmação</summary><p>Use somente após conferir o WhatsApp original e o prazo do protocolo expirar. Nenhuma entrega será marcada e nada será reenviado.</p><label>Motivo<input maxLength={240} value={closureReason} onChange={event=>setClosureReason(event.target.value)} placeholder="Ex.: conferido pelo responsável"/></label><button type="button" disabled={recoveryBusy||closureReason.trim().length<10} onClick={()=>void recover("close_uncertain")}>Encerrar sem reenviar</button></details>{recoveryNotice&&<small role="status">{recoveryNotice}</small>}</details>}
  <small>Consulta interna; nenhuma ação envia mensagens.</small>
 </section>;
}
