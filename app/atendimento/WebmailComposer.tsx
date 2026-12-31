"use client";
import {useState} from "react";
import {Paperclip,Send,Save,X} from "lucide-react";
import styles from "./webmail.module.css";
import {webmailRecipients} from "@/lib/webmail-folders";

export type ComposeValue={to:string;cc:string;bcc:string;subject:string;text:string;useSignature:boolean;includeOriginal:boolean;attachments:{name:string;content:string}[]};
const base64=(file:File)=>new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>typeof reader.result==="string"?resolve(reader.result.split(",",2)[1]||""):reject(Error("Arquivo inválido."));
  reader.onerror=()=>reject(Error("Não foi possível ler o anexo."));
  reader.readAsDataURL(file);
});
export function WebmailComposer({from,signature,original,preset,onSend,onClose,busy,state,onSaveDraft,unavailable=false}:{from:string;unavailable?:boolean;signature:string;preset?:Pick<ComposeValue,"to"|"cc"|"bcc"|"subject"|"text">&{hasAttachments:boolean};original?:{subject:string;hasAttachments:boolean};onSend:(value:ComposeValue)=>void;onClose:()=>void;busy:boolean;onSaveDraft?:(value:ComposeValue)=>void;state:"idle"|"sending"|"uncertain"|"failed"}){
 const [draft,setDraft]=useState(preset||{to:"",cc:"",bcc:"",subject:original?("Enc: "+original.subject).slice(0,400):"",text:""});
 const [copies,setCopies]=useState(Boolean(preset?.cc||preset?.bcc));
 const [useSignature,setUseSignature]=useState(true);
 const [includeOriginal,setIncludeOriginal]=useState(Boolean(preset?.hasAttachments));
 const [files,setFiles]=useState<File[]>([]);
 const [error,setError]=useState("");
 const [preparing,setPreparing]=useState(false);
 const disabled=busy||preparing||state==="uncertain"||state==="sending";
 return <form className={styles.compose} aria-label={original?"Encaminhar e-mail":preset?"Continuar rascunho":"Novo e-mail"} onSubmit={async event=>{
  event.preventDefault();
  if(disabled||unavailable)return;
  const to=webmailRecipients(draft.to),cc=webmailRecipients(draft.cc),bcc=webmailRecipients(draft.bcc);
  const submitter=(event.nativeEvent as SubmitEvent).submitter;
  const save=submitter instanceof HTMLButtonElement&&submitter.value==="draft";
  if(!to||(!to.length&&!save)||!cc||!bcc||new Set([...to,...cc,...bcc]).size>10){setError("Confira os endereços. Use vírgula ou ponto e vírgula para separar até dez destinatários.");return;}
  if(!draft.text.trim()||!draft.subject.trim()){setError("Preencha o assunto e a mensagem.");return;}
  setPreparing(true);setError("");
  try{const value={...draft,useSignature,includeOriginal,attachments:await Promise.all(files.map(async file=>({name:file.name,content:await base64(file)})))};if(save)onSaveDraft?.(value);else onSend(value);}
  catch(e){setError(e instanceof Error?e.message:"Não foi possível preparar os anexos.");}
  finally{setPreparing(false);}
 }}>
  <header className={styles.composeHeader}><div><h3>{original?"Encaminhar e-mail":preset?"Continuar rascunho":"Novo e-mail"}</h3><small>De <strong>{from}</strong></small></div></header>
  {unavailable&&<p role="alert" className={styles.notice} data-status-tone="warning">Sessão desta conta indisponível. Seu texto permanece aqui. Copie o rascunho antes de fechar e reconectar; o envio está bloqueado.</p>}
  <div className={styles.composeRecipients}><label>Para<input aria-label="Para" value={draft.to} disabled={disabled} maxLength={2600} onChange={e=>setDraft({...draft,to:e.target.value})} placeholder="nome@exemplo.com"/></label>
  <button type="button" aria-expanded={copies} disabled={disabled} onClick={()=>setCopies(!copies)}>Cc / Cco</button></div>
  {copies&&<><label>Cc<input aria-label="Cc" value={draft.cc} disabled={disabled} maxLength={2600} onChange={e=>setDraft({...draft,cc:e.target.value})}/></label><label>Cco<input aria-label="Cco" value={draft.bcc} disabled={disabled} maxLength={2600} onChange={e=>setDraft({...draft,bcc:e.target.value})}/></label></>}
  <label>Assunto<input aria-label="Assunto" value={draft.subject} required maxLength={400} disabled={disabled} onChange={e=>setDraft({...draft,subject:e.target.value})}/></label>
  <label>Mensagem<textarea aria-label="Mensagem" rows={7} value={draft.text} required maxLength={20000} disabled={disabled} onChange={e=>setDraft({...draft,text:e.target.value})}/></label>
  {signature&&<><label><input type="checkbox" checked={useSignature} disabled={disabled} onChange={e=>setUseSignature(e.target.checked)}/> Usar assinatura da conta</label>{useSignature&&<pre className={styles.signaturePreview}>{signature}</pre>}</>}
  <label className={styles.composeFile}><span><Paperclip size={16} aria-hidden="true"/> Anexar arquivos (até 5, total de 2 MB)</span><input type="file" multiple disabled={disabled} onChange={e=>{
    const next=[...(e.target.files||[])]; e.target.value="";
    if(next.length>5||next.some(file=>!file.size)||next.reduce((sum,file)=>sum+file.size,0)>2_000_000){setError("Selecione até cinco arquivos não vazios, com até 2 MB no total.");return;}
    setFiles(next);setError("");
  }}/></label>
  {files.length>0&&<div className={styles.tools}>{files.map((file,index)=><button type="button" key={index} disabled={disabled} onClick={()=>setFiles(current=>current.filter((_,i)=>i!==index))}>Remover {file.name}</button>)}</div>}
  {(original?.hasAttachments||preset?.hasAttachments)&&<label><input type="checkbox" checked={includeOriginal} disabled={disabled} onChange={e=>setIncludeOriginal(e.target.checked)}/> Incluir anexos originais</label>}
  {preset&&<small>O rascunho original continua na pasta Rascunhos após o envio.</small>}
  {error&&<p role="alert" className={styles.notice} data-status-tone="error">{error}</p>}
  {(state==="failed"||state==="uncertain")&&<p role="status" className={styles.notice} data-status-tone={state==="uncertain"?"warning":"error"}>{state==="uncertain"?"Envio não confirmado. Confira a pasta Enviados antes de repetir.":"Mensagem não enviada. Revise o aviso da Central."}</p>}
  <div className={styles.composeActions}><button type="submit" value="send" className={styles.primary} disabled={disabled||unavailable}><Send size={16} aria-hidden="true"/> Enviar e-mail</button>
    {onSaveDraft&&<button type="submit" value="draft" formNoValidate disabled={disabled||unavailable}><Save size={16} aria-hidden="true"/> Salvar rascunho</button>}
    <button type="button" disabled={busy||preparing} onClick={()=>{if((!draft.text.trim()&&!draft.to.trim()&&!files.length)||window.confirm("Descartar este e-mail em edição?"))onClose();}}><X size={16} aria-hidden="true"/> Fechar</button></div>
 </form>;
}
