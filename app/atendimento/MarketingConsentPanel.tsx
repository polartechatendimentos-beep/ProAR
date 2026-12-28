"use client";
import {useEffect,useRef,useState} from "react";
import type {MarketingConsentEvent} from "@/lib/chatdesk-marketing-consent";
import type {BroadcastConsent} from "@/lib/chatdesk-broadcast-draft";
import styles from "./workspace.module.css";
type View={revision:number;accountNumber?:string;optOut:boolean;consent:BroadcastConsent|null;history:MarketingConsentEvent[];candidates:{id:string;at:string;text:string}[]};
const phrase="Aceito receber ofertas e promoções pelo WhatsApp";
export function MarketingConsentPanel({companyId,onChanged}:{companyId:string;onChanged:()=>void}){
 const [phone,setPhone]=useState(""),[view,setView]=useState<View|null>(null),[selected,setSelected]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState("");
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 async function request(operation?:"grant"|"revoke"){
  if(pending.current&&!pending.current.signal.aborted)return;
  const c=new AbortController();pending.current=c;setBusy(true);setFeedback("");
  try{
   const headers={"X-Proar-Company-ID":companyId};
   const r=operation?await fetch("/api/atendimento/consentimento-marketing",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({phone,revision:view?.revision,operation,confirmed:true,...(operation==="grant"?{messageId:selected}:{})}),signal:c.signal}):await fetch("/api/atendimento/consentimento-marketing?phone="+encodeURIComponent(phone),{headers,cache:"no-store",signal:c.signal});
   const d=await r.json();if(!r.ok)throw Error(d.error||"Falha na consulta.");if(c.signal.aborted)return;
   setView(d);setSelected("");setConfirmed(false);if(operation){setFeedback("Registro atualizado. Nenhuma mensagem enviada.");onChanged();}
  }catch(e){if(!c.signal.aborted){setView(null);setSelected("");setConfirmed(false);setFeedback(e instanceof Error?e.message:"Falha na operação.");}}
  finally{if(pending.current===c){pending.current=null;if(!c.signal.aborted)setBusy(false);}}
 }
 return <div className={styles.campaignLibrary}><h3>Consentimento de marketing · WhatsApp</h3><p>Consulte o atendimento no número dedicado à prospecção e registre somente uma autorização expressa do próprio cliente nesse canal. Não confunda atendimento comum com marketing.</p>
 <p>Frase de autorização a ser escrita pelo cliente: <b>{phrase}</b>. O sistema não envia essa solicitação automaticamente.</p>
 <div className={styles.broadcastGrid}><label>Telefone com DDD<input value={phone} disabled={busy} maxLength={32} onChange={e=>{setPhone(e.target.value);setView(null);setSelected("");setConfirmed(false);setFeedback("");}}/></label><button type="button" disabled={busy||!phone.trim()} onClick={()=>void request()}>Consultar autorização</button></div>
 {feedback&&<p role="status">{feedback}</p>}
 {view&&<><p>Conta consultada: {view.accountNumber?"+"+view.accountNumber:"não confirmada"}.</p><p><b>{view.optOut?"Contato bloqueado (recusa geral)":view.consent?.status==="granted"?"Autorização registrada":view.consent?.status==="revoked"?"Marketing revogado":"Sem autorização registrada"}</b></p>
 {view.candidates.length>0&&!view.optOut&&<><label>Mensagem de autorização recebida<select value={selected} disabled={busy} onChange={e=>{setSelected(e.target.value);setConfirmed(false);}}><option value="">Selecione a evidência</option>{view.candidates.map(m=><option key={m.id} value={m.id}>{new Date(m.at).toLocaleString("pt-BR")} · {m.text}</option>)}</select></label><label><input type="checkbox" checked={confirmed} disabled={busy||!selected} onChange={e=>setConfirmed(e.target.checked)}/> Conferi que a mensagem é uma autorização expressa do cliente para marketing.</label><button type="button" disabled={busy||!selected||!confirmed} onClick={()=>void request("grant")}>Registrar autorização</button></>}
 {!view.candidates.length&&!view.optOut&&<p>Nenhuma mensagem de autorização elegível encontrada.</p>}
 <button type="button" disabled={busy||view.consent?.status==="revoked"} onClick={()=>{if(window.confirm("Revogar o consentimento de marketing deste contato?"))void request("revoke");}}>Revogar marketing</button>
 <details><summary>Histórico recente ({view.history.length})</summary>{view.history.map((h,i)=><p key={i}>{h.status==="granted"?"Autorizado":"Revogado"} · {h.actor} · {new Date(h.recordedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} · {h.source==="customer_message"?"Mensagem do cliente":h.source==="customer_optout"?"Recusa do cliente":"Revogação manual"}</p>)}</details></>}
 </div>;
}
