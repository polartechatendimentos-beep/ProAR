"use client";
import {useState} from "react";
import type {ChatConversation} from "@/lib/chatdesk-local";
export function AttendanceCustomerContact({chat,companyId,channel,accountNumber,canDraft,onDraft}:{chat:ChatConversation;companyId:string;channel:string;accountNumber:string;canDraft:boolean;onDraft:(value:string)=>void}){
 const [holder,setHolder]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[draft,setDraft]=useState("");
 const event=chat.messages.findLast(m=>m.direction==="in"),proposal=chat.customerContactProposal;
 if(!event||event.origin?.accountNumber!==accountNumber||event.origin.channel!==channel||event.hiddenLocally||event.editedAt||!canDraft)return null;
 const request=/^ATUALIZAR CADASTRO\s*\|/i.test(event.text.trim()),confirmation=Boolean(proposal&&event.text.trim().toUpperCase()==="CONFIRMO CADASTRO "+proposal.reference);
 if(!request&&!confirmation)return null;
 async function run(action:"prepare"|"commit"){
  if(!event||busy||!holder)return;
  if(action==="commit"&&!window.confirm("Salvar somente os dados explicitamente confirmados pelo titular?"))return;
  setBusy(true);setNotice("");
  try{const res=await fetch("/api/atendimento/ia-customer-contact",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action,phone:chat.phone,channel,accountNumber,eventId:event.id,holderVerified:true,requestId:action==="prepare"?crypto.randomUUID():proposal?.requestId,reference:action==="commit"?proposal?.reference:undefined})});const data=await res.json();if(!res.ok)throw Error(data.error||"Operação não confirmada.");
   if(action==="prepare"){setDraft(data.draft);setNotice("Proposta registrada. Revise e envie pela conversa; aguarde a confirmação do cliente.");}
   else setNotice(data.message);
  }catch(error){setNotice(error instanceof Error?error.message:"Não foi possível confirmar.");}finally{setBusy(false);}
 }
 return <section style={{borderLeft:"3px solid #8b5cf6",paddingLeft:8,display:"grid",gap:5}} aria-label="Atualização de cadastro"><strong>Atualização de cadastro</strong><small>Somente e-mail ou endereço solicitado expressamente; telefone, documentos, crédito e filiais não são alterados. Confirme a identidade por procedimento interno antes de continuar.</small>
 <label><input type="checkbox" checked={holder} onChange={e=>setHolder(e.target.checked)}/> Confirmei a identidade e a autorização do titular.</label>
 {request&&<button type="button" disabled={!holder||busy} onClick={()=>void run("prepare")}>Preparar confirmação de dados</button>}
 {confirmation&&<button type="button" disabled={!holder||busy} onClick={()=>void run("commit")}>Salvar alteração confirmada</button>}
 {draft&&<><blockquote>{draft}</blockquote><button type="button" disabled={busy} onClick={()=>onDraft(draft)}>Inserir proposta para revisar e enviar</button></>}
 {notice&&<small role="status">{notice}</small>}
 </section>;
}
