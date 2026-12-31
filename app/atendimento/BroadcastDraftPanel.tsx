"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Megaphone } from "lucide-react";
import { MAX_BROADCAST_DRAFT_LENGTH, broadcastDraftTemplates, type BroadcastAudiencePreview } from "@/lib/chatdesk-broadcast-draft";
import {chatSectors,chatStages} from "@/lib/chatdesk-local";
import styles from "./workspace.module.css";
import compact from "./ia-admin-compact.module.css";
import {CampaignLibrary} from "./CampaignLibrary";
import {MarketingConsentPanel} from "./MarketingConsentPanel";

export function BroadcastDraftPanel({companyId}:{companyId:string}) {
  const [message,setMessage]=useState("");
  const [sector,setSector]=useState(""),[stage,setStage]=useState(""),[checkedAt,setCheckedAt]=useState("");
  const [audience,setAudience]=useState<BroadcastAudiencePreview|null>(null);
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  function resetAudience(){request.current?.abort();setBusy(false);setAudience(null);setCheckedAt("");setFeedback("");}
  async function previewAudience(){
    if(busy)return;
    const controller=new AbortController();
    request.current?.abort();
    request.current=controller;
    setBusy(true);setAudience(null);setCheckedAt("");setFeedback("");
    try {
      const params=new URLSearchParams();if(sector)params.set("sector",sector);if(stage)params.set("stage",stage);
      const response=await fetch("/api/atendimento/transmissoes?"+params.toString(),{signal:controller.signal,cache:"no-store",headers:{"X-Proar-Company-ID":companyId}});
      if(!response.ok)throw new Error();
      const result=await response.json() as BroadcastAudiencePreview&{checkedAt?:string};
      if(controller.signal.aborted)return;
      const complete=result.complete===true && Number.isSafeInteger(result.eligible) && result.eligible!>=0;
      setAudience(complete?result:{eligible:null,complete:false});if(complete&&result.checkedAt&&Number.isFinite(Date.parse(result.checkedAt)))setCheckedAt(result.checkedAt);
    } catch {
      if(!controller.signal.aborted)setFeedback("Não foi possível conferir o público agora. Tente novamente.");
    } finally {
      if(!controller.signal.aborted)setBusy(false);
    }
  }
  return <section className={`${styles.panel} ${styles.broadcastDraft} ${compact.compactPanel} ${compact.formCompact}`} aria-labelledby="broadcast-draft-title">
    <h2 id="broadcast-draft-title"><Megaphone size={20} aria-hidden="true"/> Transmissões <small>Somente rascunho</small></h2>
    <p>Prepare a mensagem e simule o público da empresa. Esta tela não agenda nem envia nada.</p>
    <label>Modelo de campanha<select value="" onChange={e=>{const selected=broadcastDraftTemplates.find(t=>t.title===e.target.value);if(selected&&(!message.trim()||window.confirm("Substituir o rascunho atual pelo modelo?")))setMessage(selected.text);}}><option value="">Escolher modelo opcional</option>{broadcastDraftTemplates.map(t=><option key={t.title}>{t.title}</option>)}</select></label>
    <div className={styles.broadcastGrid}>
      <div><label htmlFor="broadcast-draft-message">Mensagem do rascunho</label>
        <textarea id="broadcast-draft-message" maxLength={MAX_BROADCAST_DRAFT_LENGTH} value={message} onChange={event=>setMessage(event.target.value)} rows={5} placeholder="Escreva sua mensagem…"/>
        <small>{message.length}/{MAX_BROADCAST_DRAFT_LENGTH} caracteres · rascunho temporário nesta tela</small>
      </div>
      <div><h3>Prévia da mensagem</h3><p className={styles.broadcastPreview}>{message.trim() || "A mensagem aparecerá aqui conforme você escreve."}</p></div>
    </div>
    <div className={styles.broadcastGrid}><label>Setor do atendimento<select value={sector} onChange={e=>{resetAudience();setSector(e.target.value);}}><option value="">Todos os setores</option>{chatSectors.map(s=><option key={s}>{s}</option>)}</select></label><label>Etapa do CRM<select value={stage} onChange={e=>{resetAudience();setStage(e.target.value);}}><option value="">Todas as etapas</option>{chatStages.map(s=><option key={s}>{s}</option>)}</select></label></div>
    <div className={styles.broadcastAudience}>
      <div><h3>Público elegível</h3><p>Apenas contatos com autorização registrada para receber marketing pelo WhatsApp. A recusa exclui o contato mesmo fora do segmento escolhido. O resultado é uma contagem pontual, não uma lista de envio.</p></div>
      <button type="button" onClick={()=>void previewAudience()} disabled={busy}><Eye size={16} aria-hidden="true"/> {busy?"Conferindo…":"Simular público"}</button>
    </div>
    <div className={styles.broadcastStatus} role="status">{feedback || (audience ? audience.complete
      ? audience.eligible===0?"Nenhum contato com consentimento de marketing verificável nesta consulta."
      : `${audience.eligible} ${audience.eligible===1?"contato elegível":"contatos elegíveis"} nesta consulta. Nenhuma mensagem enviada.`
      :"A conferência não terminou. Nenhum total foi exibido como se fosse definitivo." : "")}{checkedAt&&<small> Consulta: {new Date(checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} (Brasília).</small>}</div>
    <MarketingConsentPanel key={"consent:"+companyId} companyId={companyId} onChanged={resetAudience}/>
    <CampaignLibrary key={"campaign:"+companyId} companyId={companyId} message={message} sector={sector} stage={stage} onLoad={fields=>{resetAudience();setMessage(fields.message);setSector(fields.segment.sector||"");setStage(fields.segment.stage||"");}}/>
  </section>;
}
