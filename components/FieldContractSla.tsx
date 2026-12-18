"use client";
import {useState} from "react";
import {formatBrasilia,validSlaPolicy,type SlaPolicy} from "@/lib/contract-sla-policy";
import type {MobileFieldOrder} from "@/lib/mobile-field";
import styles from "./ProARFieldMobile.module.css";

export default function FieldContractSla({order,busy,canApprove,send}:{order:MobileFieldOrder;busy:boolean;canApprove:boolean;send:(action:string,data:Record<string,unknown>)=>Promise<void>}){
 const [hours,setHours]=useState(""),[calendar,setCalendar]=useState<SlaPolicy["calendar"]>("business");
 const [date,setDate]=useState(""),[time,setTime]=useState(""),[reason,setReason]=useState("");
 const [holidays,setHolidays]=useState(""),[start,setStart]=useState(""),[end,setEnd]=useState("");
 const [reviewed,setReviewed]=useState(false);
 const policy:SlaPolicy={hours:Number(hours),calendar,...(calendar==="business"&&holidays.trim()?{localHolidays:holidays.trim().split(/[\s,;]+/)}:{}),
  ...(start&&end?{pause:{startAt:new Date(start+":00-03:00").toJSON()||"",endAt:new Date(end+":00-03:00").toJSON()||""}}:{})};
 const incomplete=Boolean(date)!==Boolean(time)||Boolean(start)!==Boolean(end)||Boolean(start&&!date);
 if(!canApprove&&!order.contractSla)return null;
 return <details className={styles.journeyPanel}><summary>Prazo contratual</summary>
  {order.contractSla&&<p>Prazo registrado: <strong>{formatBrasilia(order.contractSla.dueAt)||order.contractSla.dueAt}</strong> (Brasília). Referência: {order.contractSla.reference}</p>}
  {canApprove&&<fieldset disabled={busy} onChange={()=>setReviewed(false)}>
   <legend>Calcular conforme o contrato</legend>
   <p>Horário útil padrão: seg–sex, 08h–18h. Confira o calendário do contrato e informe datas locais sem atendimento.</p>
   <label className={styles.formLabel}>Prazo em horas<input type="number" min="1" max="2160" value={hours} onChange={e=>setHours(e.target.value)}/></label>
   <label className={styles.formLabel}>Contagem<select value={calendar} onChange={e=>setCalendar(e.target.value as SlaPolicy["calendar"])}><option value="business">Horas úteis</option><option value="continuous">Horas corridas</option></select></label>
   <label className={styles.formLabel}>Data de abertura (opcional)<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
   <label className={styles.formLabel}>Hora de abertura (Brasília)<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
   <details><summary>Datas locais e pausa autorizada</summary>
    {calendar==="business"&&<label className={styles.formLabel}>Datas locais sem atendimento (AAAA-MM-DD, separadas por vírgula)<textarea maxLength={720} value={holidays} onChange={e=>setHolidays(e.target.value)}/></label>}
    <label className={styles.formLabel}>Início da pausa (Brasília)<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)}/></label>
    <label className={styles.formLabel}>Fim da pausa (Brasília)<input type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)}/></label>
    <p>Se houver pausa, informe a abertura do chamado. Só registre pausas encerradas e autorizadas.</p>
   </details>
   <label className={styles.formLabel}>Cláusula ou autorização (mínimo de 10 caracteres)<textarea maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <label><input type="checkbox" checked={reviewed} onChange={e=>{e.stopPropagation();setReviewed(e.target.checked);}}/> Conferi os dados com o contrato.</label>
   {incomplete&&<p role="alert">Confira as datas e horários de abertura e pausa.</p>}
   <button className={styles.secondaryAction} type="button" disabled={busy||!reviewed||incomplete||!validSlaPolicy(policy)||reason.trim().length<10}
    onClick={()=>void send("apply-sla-policy",{policy,reason,...(date?{date,time}:{})})}>Calcular e registrar prazo</button>
  </fieldset>}
 </details>;
}
