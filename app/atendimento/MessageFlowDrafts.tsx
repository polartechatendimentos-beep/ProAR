"use client";

import {useCallback,useEffect,useRef,useState} from "react";
import {MessageSquareText,Save} from "lucide-react";
import {messageFlowGroups,messageFlowDefaultTexts,previewMessageFlow,MESSAGE_FLOW_TEXT_MAX,validateMessageFlowTexts} from "@/lib/chatdesk-message-flows";
import styles from "./workspace.module.css";
import compact from "./ia-admin-compact.module.css";

type Draft={revision:number;texts:Record<string,string>};
export function MessageFlowDrafts({companyId,companyName}:{companyId:string;companyName:string}){
  const [draft,setDraft]=useState<Draft|null>(null);
  const [texts,setTexts]=useState<Record<string,string>>({});
  const [selected,setSelected]=useState("triagem.novo");
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const request=useRef<AbortController|null>(null);
  const load=useCallback(async()=>{
    request.current?.abort();
    const controller=new AbortController();request.current=controller;
    setBusy(true);setFeedback("");
    try{
      const r=await fetch("/api/atendimento/fluxos",{cache:"no-store",signal:controller.signal,headers:{"X-Proar-Company-ID":companyId}});
      if(!r.ok)throw new Error("Não consegui carregar os rascunhos. Tente novamente.");
      const data=await r.json() as Draft;
      if(controller.signal.aborted)return;
      setDraft(data);setTexts(data.texts);
    }catch(error){
      if(!controller.signal.aborted)setFeedback(error instanceof Error?error.message:"Rascunhos indisponíveis.");
    }finally{
      if(!controller.signal.aborted)setBusy(false);
    }
  },[companyId]);
  useEffect(()=>()=>request.current?.abort(),[]);
  const save=async()=>{
    if(!draft||busy)return;
    const controller=new AbortController();request.current=controller;
    setBusy(true);setFeedback("");
    try{
      const clean=validateMessageFlowTexts(texts);
      const r=await fetch("/api/atendimento/fluxos",{method:"POST",signal:controller.signal,headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({revision:draft.revision,texts:clean})});
      const data=await r.json();
      if(controller.signal.aborted)return;
      if(!r.ok)throw new Error(data.error||"Não consegui salvar os rascunhos.");
      setDraft(data);setTexts(data.texts);setFeedback("Rascunhos salvos. Nenhuma mensagem foi enviada.");
    }catch(error){
      if(!controller.signal.aborted)setFeedback(error instanceof Error?error.message:"Não consegui salvar os rascunhos.");
    }finally{
      if(!controller.signal.aborted)setBusy(false);
    }
  };
  const group=messageFlowGroups.find(item=>selected.startsWith(item.id+"."))??messageFlowGroups[0];
  const value=texts[selected]??messageFlowDefaultTexts[selected];
  const changed=new Set([...Object.keys(draft?.texts??{}),...Object.keys(texts)]);
  const dirty=Array.from(changed).some(key=>(draft?.texts[key]??messageFlowDefaultTexts[key])!==(texts[key]??messageFlowDefaultTexts[key]));
  return <section className={`${styles.panel} ${styles.broadcastDraft} ${compact.compactPanel} ${compact.formCompact}`} aria-labelledby="message-flow-drafts-title">
    <h2 id="message-flow-drafts-title"><MessageSquareText size={20} aria-hidden="true"/> Fluxos de mensagens <small>Rascunhos</small></h2>
    <p>Seis fluxos da empresa, da chegada do cliente ao pós-venda. Esta área salva textos e simula mensagens. Não ativa o assistente, não agenda e não envia.</p>
    {!draft?<button type="button" className={styles.flowDraftAction} disabled={busy} onClick={()=>void load()}>{busy?"Carregando…":"Abrir os seis fluxos"}</button>:<>
      <label className={styles.flowDraftLabel} htmlFor="message-flow-step">Escolha a etapa</label>
      <select id="message-flow-step" value={selected} disabled={busy} onChange={event=>setSelected(event.target.value)}>
        {messageFlowGroups.map((item,index)=><optgroup key={item.id} label={`${index+1}. ${item.title}`}>
          {item.steps.map(step=><option key={step.id} value={item.id+"."+step.id}>{step.title}</option>)}
        </optgroup>)}
      </select>
      <p className={styles.flowDraftHint}><strong>Condição para uso:</strong> {group.trigger}</p>
      <div className={styles.broadcastGrid}>
        <div>
          <label htmlFor="message-flow-text">Texto do rascunho</label>
          <textarea id="message-flow-text" maxLength={MESSAGE_FLOW_TEXT_MAX} disabled={busy} value={value} onChange={event=>setTexts({...texts,[selected]:event.target.value})} rows={7}/>
          <small>Use as variáveis no formato {"{{empresa_nome}}"} e não inclua dados reais de clientes.</small>
        </div>
        <div><h3>Prévia com dados fictícios</h3><p className={styles.broadcastPreview}>{previewMessageFlow(value,companyName)||"A mensagem aparece aqui conforme você escreve."}</p></div>
      </div>
      <div className={styles.flowDraftButtons}>
        <button type="button" className={styles.flowDraftAction} disabled={busy||value===messageFlowDefaultTexts[selected]} onClick={()=>setTexts({...texts,[selected]:messageFlowDefaultTexts[selected]})}>Restaurar texto padrão</button>
        <button type="button" className={styles.flowDraftAction} disabled={busy||!dirty} onClick={()=>void save()}><Save size={16} aria-hidden="true"/> Salvar rascunhos</button>
      </div>
    </>}
    <p className={styles.broadcastStatus} role="status">{feedback}</p>
  </section>;
}
