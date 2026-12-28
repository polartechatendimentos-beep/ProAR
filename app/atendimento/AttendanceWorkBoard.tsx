"use client";
import {useState} from "react";
import {attendanceWorkQueue,workPriorityKinds,type WorkPriorityKind} from "@/lib/chatdesk-attendance-work-queue";
import type {ChatConversation} from "@/lib/chatdesk-local";
import styles from "./workspace.module.css";
const labels:Record<WorkPriorityKind,[string,string,string]>={urgencia:["Urgência","#ef4444","Priorizar avaliação técnica humana."],falha:["Envio a conferir","#ef4444","Conferir histórico, sem repetir envio incerto."],encaminhamento:["Encaminhamento","#f59e0b","Assumir o caso encaminhado pela IA."],sla:["SLA vencido","#f97316","Responder conforme prioridade da fila."],retorno:["Tarefa vencida","#f59e0b","Conferir o acompanhamento interno."],comercial:["Intenção comercial","#10b981","Qualificar o pedido de orçamento ou proposta."],aguardando:["Aguardando","#38bdf8","Verificar resposta necessária."]};
export function AttendanceWorkBoard({items,companyId,now,partial,slaExpired,onOpen}:{items:ChatConversation[];companyId:string;now:number;partial:boolean;slaExpired:(chat:ChatConversation)=>boolean;onOpen:(phone:string)=>void}){
 const [filter,setFilter]=useState<WorkPriorityKind|"todos">("todos");
 const {rows,counts}=attendanceWorkQueue(items,companyId,now,slaExpired),visible=rows.filter(row=>filter==="todos"||row.kind===filter);
 return <section className={styles.routingReview} aria-label="Próximas ações inteligentes">
  <h3>Próximas ações · Supervisor ProAR IA</h3>
  <small>{partial?"Somente registros carregados; fila parcial.":"Registros carregados do WhatsApp principal."} Os avisos não confirmam falha de integração nem enviam mensagens.</small>
  <div className={styles.actions} role="group" aria-label="Prioridade da fila">{workPriorityKinds.map(kind=><button key={kind} type="button" aria-pressed={filter===kind} style={{borderLeft:"3px solid "+labels[kind][1]}} onClick={()=>setFilter(filter===kind?"todos":kind)}>{labels[kind][0]} · {counts[kind]}</button>)}</div>
  {visible.slice(0,5).map(row=><div key={row.phone} style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",padding:"6px 0",borderTop:"1px solid var(--line)"}}><div style={{flex:"1 1 160px"}}><strong>{row.name}</strong><small style={{display:"block",color:labels[row.kind][1]}}>{row.sector} · {labels[row.kind][0]}</small><small>{labels[row.kind][2]}</small></div><button type="button" onClick={()=>onOpen(row.phone)}>Abrir conversa</button></div>)}
  {!visible.length&&<p>Nenhum caso nesta visão.</p>}{visible.length>5&&<small>Mostrando os cinco primeiros de {visible.length} avisos.</small>}
 </section>;
}
