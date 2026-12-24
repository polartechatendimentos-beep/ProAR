"use client";
import {useState} from "react";
import type {MobileFieldOrder} from "@/lib/mobile-field";
import {fieldDateTime} from "@/lib/mobile-field-presentation";
import styles from "./ProARFieldMobile.module.css";
const labels:Record<string,string>={"pause-attendance":"Pausar atendimento","resume-attendance":"Retomar atendimento","visit-no-service":"Registrar visita sem execução","request-material":"Solicitar material","request-scope":"Solicitar alteração de escopo","request-reschedule":"Solicitar reagendamento","internal-message":"Registrar mensagem interna","report-delay":"Avisar atraso à gestão","set-duration":"Registrar duração prevista","set-warranty":"Registrar garantia","on-the-way":"Saída para o cliente"};
export function FieldAttendanceControls({order,busy,canApprove,send}:{order:MobileFieldOrder;busy:boolean;canApprove:boolean;send:(action:string,data:Record<string,unknown>)=>Promise<void>}){
  const [eta,setEta]=useState(""),[notify,setNotify]=useState(true);
  const departed=order.onTheWayAt&&/a caminho/i.test(order.status)?new Date(order.onTheWayAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}):"";
  const [action,setAction]=useState("internal-message"),[note,setNote]=useState(""),[date,setDate]=useState(""),[time,setTime]=useState(""),[amount,setAmount]=useState(""),[decisions,setDecisions]=useState<Record<string,string>>({});
  return <details className={styles.journeyPanel}><summary>Atendimento, solicitações e comunicação</summary><p>Pausa do atendimento mantém a jornada de trabalho ativa. Pausa de almoço deve ser registrada na jornada.</p>
    {!order.checkInAt&&(departed?<p>Saída registrada às {departed}{order.onTheWayEtaMinutes?` • previsão de ${order.onTheWayEtaMinutes} min`:""}.</p>:<section className={styles.detailCard}><h3>Saindo para o cliente?</h3><p>Registra &quot;Técnico a caminho&quot;. Quando o aviso automático estiver ligado, o cliente recebe a mensagem no WhatsApp com a previsão de chegada.</p>
      <label className={styles.formLabel}>Chego em quantos minutos? (opcional)<input type="number" min={1} max={240} inputMode="numeric" value={eta} onChange={e=>setEta(e.target.value)}/></label>
      <label><input type="checkbox" checked={notify} onChange={e=>setNotify(e.target.checked)}/> Avisar o cliente pelo WhatsApp</label>
      <button type="button" className={styles.primaryAction} disabled={busy} onClick={()=>void send("on-the-way",{minutes:eta?Number(eta):undefined,notify})}>Estou a caminho</button></section>)}
    <p>{order.attendancePaused?"Atendimento pausado":"Atendimento disponível"} • Duração prevista: {order.estimatedDurationMinutes||"não informada"} min.</p>
    <label className={styles.formLabel}>Ação<select value={action} onChange={e=>setAction(e.target.value)}>{Object.entries(labels).filter(([key])=>key!=="on-the-way"&&(key!=="set-warranty"||canApprove)).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    {action!=="resume-attendance"&&action!=="set-duration"&&<label className={styles.formLabel}>Descrição ou motivo<textarea value={note} maxLength={2000} onChange={e=>setNote(e.target.value)}/></label>}
    {action==="request-reschedule"&&<><label className={styles.formLabel}>Nova data<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><label className={styles.formLabel}>Novo horário<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label></>}
    {["report-delay","set-duration","set-warranty"].includes(action)&&<label className={styles.formLabel}>{action==="set-warranty"?"Dias de garantia":"Minutos"}<input type="number" min={action==="set-warranty"?0:1} value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
    <button type="button" className={styles.primaryAction} disabled={busy} onClick={()=>void send(action,{note,date,time,...(action==="set-warranty"?{days:Number(amount)}:{minutes:Number(amount)})})}>{labels[action]}</button>
    {order.delay&&<p className={styles.warning}>Atraso informado: {order.delay.minutes} min • {order.delay.note}</p>}
    {order.warranty&&<p>Garantia registrada pela gestão: {order.warranty.days} dias • {order.warranty.terms}</p>}
    <h3>Solicitações desta OS</h3>{(order.requests||[]).map(item=><article key={item.id} className={styles.detailCard}><strong>{labels[item.kind]||item.kind} • {item.status}</strong><p>{item.note}</p>{item.date&&<p>{item.date} • {item.time}</p>}{item.decisionNote&&<p>Decisão de {item.decidedBy}: {item.decisionNote}</p>}{canApprove&&item.status==="Pendente"&&<><label className={styles.formLabel}>Justificativa da decisão<textarea maxLength={2000} value={decisions[item.id]||""} onChange={e=>setDecisions({...decisions,[item.id]:e.target.value})}/></label>{["Aprovado","Rejeitado"].map(decision=><button type="button" key={decision} className={styles.secondaryAction} disabled={busy||(decisions[item.id]||"").trim().length<5} onClick={()=>void send("decide-request",{targetId:item.id,decision,note:decisions[item.id]})}>{decision==="Aprovado"?"Aprovar":"Rejeitar"}</button>)}</>}</article>)}
    <h3>Histórico de comunicação e atendimento</h3>{(order.events||[]).slice(-20).reverse().map(item=><p key={item.id}><strong>{labels[item.kind]||item.kind}</strong> • {item.createdBy} • {fieldDateTime(item.createdAt)}<br/>{item.note}</p>)}
  </details>;
}
