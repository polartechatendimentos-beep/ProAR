"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {CalendarCheck,X} from "lucide-react";
import type {prospectVisitContext,checkProspectVisit} from "@/lib/chatdesk-prospect-visit";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
type Context=ReturnType<typeof prospectVisitContext>;
type Checked=ReturnType<typeof checkProspectVisit>&{checkedAt:string};
export type VisitDraft=Pick<Checked,"customerId"|"customerName"|"phone"|"date"|"time"|"duration"|"tech"|"address"|"service">;
export function ProspectVisitReview({companyId,planId,leadId,onClose,onProceed}:{companyId:string;planId:string;leadId:string;onClose:()=>void;onProceed:(draft:VisitDraft)=>void}){
 const [context,setContext]=useState<Context|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[date,setDate]=useState(""),[time,setTime]=useState(""),[duration,setDuration]=useState("60"),[tech,setTech]=useState(""),[address,setAddress]=useState(""),[confirmed,setConfirmed]=useState(false),[checked,setChecked]=useState<Checked|null>(null);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 const reset=()=>setChecked(null);
 async function request(action:"context"|"check"){
  if(busy)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setNotice("");setChecked(null);
  try{
   const response=await fetch("/api/atendimento/prospeccao/visitas",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action,planId,leadId,...(action==="check"?{date,time,duration:Number(duration),tech,address}:{})}),signal:controller.signal});
   const data=await response.json();if(!response.ok||data.mode!=="review-only")throw Error(data.error||"Consulta indisponível.");
   if(controller.signal.aborted)return;
   if(action==="context"){const c=data.context as Context;setContext(c);setDate(c.date);setAddress(c.address);setTime("");setTech("");setConfirmed(false);}
   else if(data.available===true&&data.reserved===false)setChecked(data);
  }catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Falha na consulta.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(confirmed)void request("check");}
 return <section className={styles.panel}>
  <h2><CalendarCheck size={20}/> Conferir visita comercial</h2><p>Utiliza o cadastro e a agenda atuais do ProAR. A conferência não reserva horário, não cria OS nem envia mensagens.</p>
  <div className={prospect.actions}><button type="button" disabled={busy} onClick={()=>void request("context")}>Consultar cadastro e técnicos</button><button type="button" disabled={busy} onClick={onClose}><X size={16}/> Fechar</button></div>
  {context&&<form onSubmit={submit}>
   <p>Oportunidade: <strong>{context.leadName}</strong> · Cadastro existente: <strong>{context.customerName}</strong> ({context.customerId}). Serviço: {context.service}.</p>
   <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>{setConfirmed(e.target.checked);reset();}}/> Conferi que o cadastro corresponde à empresa e que a visita é pertinente.</label>
   <div className={prospect.fields}><label>Data<input required type="date" disabled={busy} value={date} onChange={e=>{setDate(e.target.value);reset();}}/></label><label>Horário<input required type="time" disabled={busy} value={time} onChange={e=>{setTime(e.target.value);reset();}}/></label><label>Duração (min)<input required type="number" min={15} max={480} disabled={busy} value={duration} onChange={e=>{setDuration(e.target.value);reset();}}/></label><label>Técnico<select required disabled={busy} value={tech} onChange={e=>{setTech(e.target.value);reset();}}><option value="">Selecione</option>{context.technicians.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label></div>
   <label>Endereço confirmado<input required maxLength={500} disabled={busy} value={address} onChange={e=>{setAddress(e.target.value);reset();}}/></label>
   <button type="submit" disabled={busy||!confirmed}>Verificar disponibilidade</button>
  </form>}
  {checked&&<div className={prospect.notice}><strong>Nenhum conflito identificado na consulta.</strong><p>{checked.summary}</p><small>Horário ainda não reservado. Confira deslocamento e autorização da visita. O assistente operacional fará nova revisão antes de qualquer gravação.</small><button type="button" disabled={busy||!confirmed} onClick={()=>onProceed({customerId:checked.customerId,customerName:checked.customerName,phone:checked.phone,date:checked.date,time:checked.time,duration:checked.duration,tech:checked.tech,address:checked.address,service:checked.service})}>Levar rascunho ao assistente operacional</button></div>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
