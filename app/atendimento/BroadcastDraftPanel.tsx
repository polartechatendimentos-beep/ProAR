"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Megaphone } from "lucide-react";
import { MAX_BROADCAST_DRAFT_LENGTH, type BroadcastAudiencePreview } from "@/lib/chatdesk-broadcast-draft";
import styles from "./workspace.module.css";

export function BroadcastDraftPanel({companyId}:{companyId:string}) {
  const [message,setMessage]=useState("");
  const [audience,setAudience]=useState<BroadcastAudiencePreview|null>(null);
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  async function previewAudience(){
    if(busy)return;
    const controller=new AbortController();
    request.current?.abort();
    request.current=controller;
    setBusy(true);setAudience(null);setFeedback("");
    try {
      const response=await fetch("/api/atendimento/transmissoes",{signal:controller.signal,cache:"no-store",headers:{"X-Proar-Company-ID":companyId}});
      if(!response.ok)throw new Error();
      const result=await response.json() as BroadcastAudiencePreview;
      if(controller.signal.aborted)return;
      const complete=result.complete===true && Number.isSafeInteger(result.eligible) && result.eligible!>=0;
      setAudience(complete?result:{eligible:null,complete:false});
    } catch {
      if(!controller.signal.aborted)setFeedback("Não foi possível conferir o público agora. Tente novamente.");
    } finally {
      if(!controller.signal.aborted)setBusy(false);
    }
  }
  return <section className={`${styles.panel} ${styles.broadcastDraft}`} aria-labelledby="broadcast-draft-title">
    <h2 id="broadcast-draft-title"><Megaphone size={20} aria-hidden="true"/> Transmissões <small>Somente rascunho</small></h2>
    <p>Prepare a mensagem e simule o público da empresa. Esta tela não agenda nem envia nada.</p>
    <div className={styles.broadcastGrid}>
      <div><label htmlFor="broadcast-draft-message">Mensagem do rascunho</label>
        <textarea id="broadcast-draft-message" maxLength={MAX_BROADCAST_DRAFT_LENGTH} value={message} onChange={event=>setMessage(event.target.value)} rows={5} placeholder="Escreva sua mensagem…"/>
        <small>{message.length}/{MAX_BROADCAST_DRAFT_LENGTH} caracteres · rascunho temporário nesta tela</small>
      </div>
      <div><h3>Prévia da mensagem</h3><p className={styles.broadcastPreview}>{message.trim() || "A mensagem aparecerá aqui conforme você escreve."}</p></div>
    </div>
    <div className={styles.broadcastAudience}>
      <div><h3>Público elegível</h3><p>Apenas contatos com autorização registrada para receber marketing pelo WhatsApp. A recusa exclui o contato.</p></div>
      <button type="button" onClick={()=>void previewAudience()} disabled={busy}><Eye size={16} aria-hidden="true"/> {busy?"Conferindo…":"Simular público"}</button>
    </div>
    <div className={styles.broadcastStatus} role="status">{feedback || (audience ? audience.complete
      ? audience.eligible===0?"Nenhum contato com consentimento de marketing verificável nesta consulta."
      : `${audience.eligible} ${audience.eligible===1?"contato elegível":"contatos elegíveis"} nesta consulta. Nenhuma mensagem enviada.`
      :"A conferência não terminou. Nenhum total foi exibido como se fosse definitivo." : "")}</div>
  </section>;
}
