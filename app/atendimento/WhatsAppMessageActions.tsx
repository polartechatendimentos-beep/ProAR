"use client";
import {useRef,useState,type ReactNode} from "react";
import {MoreHorizontal,Star,Trash2,Smile,Undo2} from "lucide-react";
import type {ChatMessage} from "@/lib/chatdesk-local";
const emojis=["👍","❤️","😂","😮","😢","🙏"];
type Action="hide"|"restore"|"star"|"unstar"|"react"|"deleteEveryone"|"edit";
export function WhatsAppMessageActions({message,companyId,channel,phone,canManage,onChanged,forwardTargets=[],onForward,quickActions}:{message:ChatMessage;companyId:string;channel:string;phone:string;canManage:boolean;onChanged:()=>void;forwardTargets?:{phone:string;name:string}[];onForward?:(phone:string,text:string)=>void;quickActions?:ReactNode}){
 const [cap,setCap]=useState<{deleteEveryone:boolean;edit:boolean}|null>(null),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState(""),[confirm,setConfirm]=useState<Action|null>(null),[text,setText]=useState(""),[forwardTo,setForwardTo]=useState("");
 const lock=useRef(false),pending=useRef<{key:string;id:string}|null>(null);
 const deleted=message.remoteAction?.action==="deleteEveryone"&&message.remoteAction.status==="accepted";
 const remoteBlocked=message.hiddenLocally||deleted||message.remoteAction?.status==="pending"||message.remoteAction?.status==="unknown"||!message.origin?.accountNumber;
 const own=message.direction==="out"&&(!message.status||message.status==="accepted");
 if(!["in","out"].includes(message.direction)||!canManage)return <>{quickActions&&<details data-message-menu="true"><summary aria-label="Opções da mensagem"><MoreHorizontal size={16}/><span>Opções</span></summary>{quickActions}</details>}{message.ownReaction&&<small>Reação enviada: {message.ownReaction}</small>}{message.customerReaction&&<small> Reação do cliente: {message.customerReaction}</small>}</>;
 async function capabilities(){if(cap)return;try{const r=await fetch("/api/whatsapp/message-actions",{headers:{"x-proar-company-id":companyId},cache:"no-store"});if(r.ok)setCap(await r.json());}catch{/* remote options stay disabled */}}
 async function perform(action:Action,extra:Record<string,unknown>={}){
  if(lock.current)return;lock.current=true;setBusy(true);setFeedback("");
  const key=JSON.stringify({action,extra});if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()};
  try{
   const res=await fetch("/api/whatsapp/message-actions",{method:"POST",headers:{"x-proar-company-id":companyId,"Content-Type":"application/json"},body:JSON.stringify({action,phone,channel,id:message.id,direction:message.direction,requestId:pending.current.id,...extra})});
   const data=await res.json();setFeedback(data.message||data.error||"Operação sem confirmação.");
   if(res.ok){pending.current=null;setConfirm(null);}
   onChanged();
  }catch{setFeedback("Sem confirmação. Atualize a conversa antes de repetir.");}
  finally{lock.current=false;setBusy(false);}
 }
 return <details data-message-menu="true" onToggle={event=>{if(event.currentTarget.open)void capabilities();}}><summary aria-label="Opções da mensagem"><MoreHorizontal size={16}/><span>Opções</span></summary>
 <div style={{display:"flex",flexWrap:"wrap",gap:6,alignItems:"center"}}>{quickActions}
 {message.hiddenLocally?<button type="button" disabled={busy} onClick={()=>void perform("restore")}><Undo2 size={14}/> Restaurar no ProAR</button>:<button type="button" disabled={busy||deleted} onClick={()=>setConfirm("hide")}><Trash2 size={14}/> Apagar no ProAR</button>}
 <button type="button" disabled={busy||deleted||!!message.hiddenLocally} onClick={()=>void perform(message.starred?"unstar":"star")}><Star size={14}/> {message.starred?"Desfavoritar":"Favoritar"}</button>
 {!message.hiddenLocally&&!deleted&&!message.mediaKind&&message.text!=="Mensagem sem texto. Consulte o anexo no WhatsApp."&&onForward&&forwardTargets.length>0&&<details><summary>Encaminhar texto</summary><label>Destinatário deste número<select value={forwardTo} onChange={e=>setForwardTo(e.target.value)}><option value="">Selecione a conversa</option>{forwardTargets.map(target=><option key={target.phone} value={target.phone}>{target.name||target.phone} · {target.phone}</option>)}</select></label><p>{message.text.slice(0,180)}</p><button type="button" disabled={busy||!forwardTo} onClick={()=>{if(forwardTargets.some(target=>target.phone===forwardTo))onForward(forwardTo,message.text);}}>Preparar encaminhamento</button><small>Cria um rascunho de texto. Confira o destinatário e envie manualmente.</small></details>}
 {!remoteBlocked&&<details><summary><Smile size={14}/> Reagir</summary>{emojis.map(emoji=><button key={emoji} type="button" aria-label={"Reagir "+emoji} disabled={busy} onClick={()=>void perform("react",{reaction:emoji})}>{emoji}</button>)}{message.ownReaction&&<button type="button" disabled={busy} onClick={()=>void perform("react",{reaction:""})}>Remover reação</button>}</details>}
 {own&&<><button type="button" disabled={busy||!!remoteBlocked||!cap?.deleteEveryone} title={!cap?.deleteEveryone?"Aguardando homologação do provedor":undefined} onClick={()=>setConfirm("deleteEveryone")}>Apagar para todos</button>
 {!message.mediaKind&&<button type="button" disabled={busy||!!remoteBlocked||!cap?.edit} title={!cap?.edit?"Aguardando homologação do provedor":undefined} onClick={()=>{setText(message.text);setConfirm("edit");}}>Editar</button>}</>}
 </div>
 {own&&cap&&!cap.deleteEveryone&&<small>Apagar para todos e editar: aguardando validação do provedor. O histórico original fica protegido.</small>}
 {confirm&&<div role="group" aria-label="Confirmar operação"><p>{confirm==="hide"?"Ocultar esta mensagem na Central? O registro fica preservado para restauração e não altera o WhatsApp.":confirm==="deleteEveryone"?"Solicitar exclusão desta mensagem para todos no WhatsApp? Essa ação não pode ser desfeita.":"Confirme o novo texto que será enviado ao WhatsApp."}</p>{confirm==="edit"&&<textarea aria-label="Novo texto da mensagem" value={text} maxLength={3000} onChange={e=>setText(e.target.value)}/>}<button type="button" disabled={busy||confirm==="edit"&&!text.trim()} onClick={()=>void perform(confirm,{confirmed:true,...(confirm==="edit"?{text}:{})})}>Confirmar</button><button type="button" disabled={busy} onClick={()=>setConfirm(null)}>Cancelar</button></div>}
 {feedback&&<p role="status">{feedback}</p>}
 {message.ownReaction&&<small>Reação enviada: {message.ownReaction}</small>}{message.customerReaction&&<small> Reação do cliente: {message.customerReaction}</small>}{message.starred&&<small> ★ Favorita</small>}{message.editedAt&&<small> · Editada</small>}
 {message.remoteAction?.status==="unknown"&&<small role="alert">Operação sem confirmação no WhatsApp. Confira antes de repetir.</small>}
 </details>;
}
