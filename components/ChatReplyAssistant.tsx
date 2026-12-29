'use client';
import {useEffect,useRef,useState} from 'react';
import {Sparkles} from 'lucide-react';
import type {ReplyMode} from '@/lib/chatdesk-reply-local';
type Props={phone:string;companyId:string;draft:string;disabled:boolean;canRemember?:boolean;onApply:(text:string)=>void;onOpenSettings?:()=>void};
export function ChatReplyAssistant({phone,companyId,draft,disabled,canRemember=false,onApply,onOpenSettings}:Props){
 const [result,setResult]=useState<{text:string;input:string;source:'ia'|'local'}|null>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[automatic,setAutomatic]=useState(true);
 const sequence=useRef(0),controller=useRef<AbortController|null>(null),latest=useRef({phone,draft,disabled}),applied=useRef(''),manualDraft=useRef<string|null>(null),pendingAuto=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{latest.current={phone,draft,disabled};},[phone,draft,disabled]);
 useEffect(()=>{if(disabled){++sequence.current;controller.current?.abort();setBusy(false);setResult(null);setNotice('');}},[disabled]);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function suggest(mode:ReplyMode,automaticRun=false){
  if(disabled)return;
  if(!automaticRun){if(pendingAuto.current)clearTimeout(pendingAuto.current);manualDraft.current=draft;}
  const id=++sequence.current,original={phone,draft};controller.current?.abort();const abort=new AbortController();controller.current=abort;setBusy(true);setNotice('');setResult(null);
  try{
   const response=await fetch('/api/atendimento/sugestao',{method:'POST',headers:{'Content-Type':'application/json','X-Proar-Company-ID':companyId},body:JSON.stringify({phone,draft,mode,automatic:automaticRun}),signal:abort.signal});
   const data=await response.json();if(!response.ok)throw Error(data.error||'Sugestão indisponível.');
   if(typeof data.suggestion!=='string'||!data.suggestion.trim())throw Error('Não foi possível gerar uma sugestão.');
   if(id===sequence.current&&latest.current.phone===original.phone&&latest.current.draft===original.draft&&!latest.current.disabled)setResult({text:data.suggestion,input:original.draft,source:data.source==='ia'?'ia':'local'});
  }catch(e){if(!abort.signal.aborted&&id===sequence.current&&!latest.current.disabled&&latest.current.draft===original.draft)setNotice(e instanceof Error?e.message:'Falha na sugestão.');}finally{if(id===sequence.current)setBusy(false);}
 }
 useEffect(()=>{
  if(!automatic||disabled||draft.trim().length<3||draft===applied.current||draft===manualDraft.current)return;
  const timer=setTimeout(()=>void suggest('completar',true),2000);pendingAuto.current=timer;return()=>clearTimeout(timer);
  // A suggestion is requested after the text settles, never on every keystroke.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[draft,phone,automatic,disabled]);
 async function remember(){
  if(disabled||!canRemember)return;
  const model=window.prompt('Revise o modelo da empresa. Remova nomes, telefones, endereços, valores e datas específicos. Você poderá editar ou remover em Assistente → Respostas rápidas.',draft);
  if(!model)return;setBusy(true);setNotice('');
  try{const r=await fetch('/api/atendimento/sugestao',{method:'POST',headers:{'Content-Type':'application/json','X-Proar-Company-ID':companyId},body:JSON.stringify({action:'remember',phone,text:model})});const d=await r.json();if(!r.ok)throw Error(d.error||'Modelo não salvo.');setNotice('Referência salva para a empresa. As próximas sugestões poderão usar esse estilo.');}catch(e){setNotice(e instanceof Error?e.message:'Falha ao salvar referência.');}finally{setBusy(false);}
 }
 return <div className="chat-reply-ai" aria-label="Sugestões de mensagem com IA">
  <details className="chat-reply-ai-controls"><summary><Sparkles size={14} aria-hidden="true"/> ProAR IA{busy?" · gerando…":""}</summary><div className="chat-reply-ai-toolbar">
   <button type="button" disabled={disabled||busy} onClick={()=>void suggest(draft.trim()?'completar':'responder')}>✨ {busy?'Gerando sugestão…':'Sugerir mensagem'}</button>
   <button type="button" disabled={disabled||busy||!draft.trim()} onClick={()=>void suggest('melhorar')}>Melhorar texto</button>
   <details>
    <summary>Mais opções</summary>
    <div className="chat-reply-ai-toolbar">
     <button type="button" disabled={disabled||busy||!draft.trim()} onClick={()=>void suggest('cordial')}>Mais cordial</button>
     <button type="button" disabled={disabled||busy||!draft.trim()} onClick={()=>void suggest('direto')}>Mais direto</button>
     <label><input type="checkbox" checked={automatic} disabled={disabled} onChange={e=>{setAutomatic(e.target.checked);if(!e.target.checked&&pendingAuto.current)clearTimeout(pendingAuto.current);}}/> Sugerir ao digitar</label>
    </div>
    {canRemember&&<><button type="button" disabled={disabled||busy||draft.trim().length<10} onClick={()=>void remember()}>Salvar texto como referência da empresa</button>{draft.trim().length>0&&draft.trim().length<10&&<small>Use pelo menos 10 caracteres para salvar uma referência.</small>}</>}
    <small>Ao digitar, a sugestão é local. Nas opções manuais, o ProAR usa a IA quando disponível. Nada é enviado automaticamente ao cliente.</small>
   </details>
  </div></details>
  {result&&result.input===draft&&!disabled&&<section aria-label="Prévia da sugestão"><p>{result.text}</p><small>{result.source==='local'?'Sugestão local. ':'Sugestão de IA. '}Confira antes de enviar.</small><div><button type="button" disabled={disabled||busy} onClick={()=>{applied.current=result.text;onApply(result.text);setResult(null);}}>Usar sugestão</button><button type="button" onClick={()=>setResult(null)}>Descartar</button></div></section>}
  {notice&&<p role="status">{notice}{onOpenSettings&&/ative a ia|configura[cç][aã]o/i.test(notice)&&<> <button type="button" onClick={onOpenSettings}>Abrir configurações do assistente</button></>}</p>}
 </div>;
}
