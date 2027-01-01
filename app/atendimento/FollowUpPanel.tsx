"use client";
import {useState} from "react";
import {Clock3} from "lucide-react";
import {BrazilianScheduleInput} from "@/components/BrazilianScheduleInput";
import type {ChatConversation,ChatActor} from "@/lib/chatdesk-local";
import {canFinishFollowUp,followUpDueAt,followUpStatus,mayCreateFollowUp} from "@/lib/chatdesk-followup-operational";
import styles from "./workspace.module.css";
const stamp=(at:string)=>Number.isFinite(Date.parse(at))?new Date(at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}):"Prazo a conferir";
export function FollowUpPanel({chat,actor,canManage,busy,now,onCommand}:{chat:ChatConversation;actor:Pick<ChatActor,"username"|"admin"|"writeSectors">;canManage:boolean;busy:boolean;now:number;onCommand:(action:"followUp"|"completeFollowUp",extra:Record<string,unknown>)=>Promise<boolean>}){
 const [date,setDate]=useState(""),[time,setTime]=useState(""),[note,setNote]=useState("");
 const task=chat.followUpTask,status=followUpStatus(chat,now),due=followUpDueAt(date,time);
 const allowed=canManage&&mayCreateFollowUp(chat);
 return <section className={styles.contextPanel} aria-label="Tarefa de retorno deste número"><h3><Clock3 size={16} aria-hidden="true"/> Retorno interno</h3><small>Nenhuma mensagem é enviada. O responsável acompanha o prazo nesta conversa.</small>
 {status&&task?<article className={styles.followUpTaskCard} data-status="pending"><span className={styles.badge}>{status==="overdue"?"RETORNO VENCIDO":"RETORNO PENDENTE"}</span><strong>{task.note}</strong><small>Prazo: {stamp(task.dueAt)}</small><small>Responsável: {task.ownerName}</small><button type="button" disabled={busy||!canManage||!canFinishFollowUp(chat,actor)} onClick={()=>void onCommand("completeFollowUp",{taskId:task.id})}>Concluir tarefa</button></article>:
 <>{task?.status==="Concluída"&&<p>Último retorno concluído em {task.completedAt?stamp(task.completedAt):"data não informada"}.</p>}{task?.status==="Cancelada"&&<p role="status">Retorno cancelado: {task.cancelReason||"A conversa mudou."}</p>}
 {allowed?<form className={styles.followUpForm} onSubmit={event=>{event.preventDefault();if(!due||Date.parse(due)<=Date.now()||note.trim().length<3||busy)return;void onCommand("followUp",{dueAt:due,text:note.trim()}).then(saved=>{if(saved){setDate("");setTime("");setNote("");}});}}>
 <label>Data (Brasília)<BrazilianScheduleInput kind="date" aria-label="Data do retorno" required value={date} onValueChange={setDate}/></label><label>Horário (Brasília)<BrazilianScheduleInput kind="time" aria-label="Horário do retorno" required value={time} onValueChange={setTime}/></label><label>O que precisa ser feito?<textarea aria-label="Descrição do retorno" required minLength={3} maxLength={300} rows={2} value={note} onChange={event=>setNote(event.target.value)} placeholder="Ex.: Conferir se o técnico assumiu"/></label><button type="submit" disabled={busy||!due||Date.parse(due)<=now||note.trim().length<3}>Criar tarefa de retorno</button></form>:<p>Reabra ou confira as permissões antes de criar um retorno.</p>}</>}
 </section>;
}
