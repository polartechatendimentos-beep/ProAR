"use client";
import {useEffect,useRef,useState} from "react";
import {Bot,Save,Copy,X,ShieldCheck,Sparkles} from "lucide-react";
import {canPrepareSdr,composeSdrDraft,localSdrBody,parseSdrInput,parseSdrDraft,type SdrChannel,type SdrTone,type SdrDraft} from "@/lib/chatdesk-prospect-sdr";
import type {ProspectLead} from "@/lib/chatdesk-prospect-plans";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
type Props={lead:ProspectLead;companyId:string;companyName:string;segment:string;service:string;email:boolean;whatsapp:boolean;onSave:(draft:SdrDraft)=>void;onClose:()=>void};
export function ProspectSdrEditor({lead,companyId,companyName,segment,service,email,whatsapp,onSave,onClose}:Props){
 const emailReady=email&&canPrepareSdr(lead,"email"),whatsappReady=whatsapp&&canPrepareSdr(lead,"whatsapp");
 const [channel,setChannel]=useState<SdrChannel>(lead.sdrDraft?.channel==="whatsapp"&&whatsappReady?"whatsapp":emailReady?"email":"whatsapp");
 const [tone,setTone]=useState<SdrTone>("profissional");
 const [draft,setDraft]=useState<SdrDraft|null>(lead.sdrDraft||null);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const ready=channel==="email"?emailReady:whatsappReady;
 async function generate(ai:boolean){
  if(!ready||busy)return;
  let input;
  try{input=parseSdrInput({segment,service,channel,tone});}catch(e){setNotice(e instanceof Error?e.message:"Confira os parâmetros.");return;}
  if(draft?.message.trim()&&!window.confirm("Substituir a abordagem atual?"))return;
  if(!ai){setDraft(composeSdrDraft(input,localSdrBody(input),companyName,lead.name,"local"));setNotice("Modelo local preparado. Revise antes de usar.");return;}
  if(!window.confirm("Gerar uma sugestão com a IA da empresa? A consulta pode consumir créditos. Somente segmento, serviço, canal e tom são enviados ao provedor."))return;
  const controller=new AbortController();request.current=controller;setBusy(true);setNotice("");
  try{
   const response=await fetch("/api/atendimento/prospeccao/sdr",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify(input),signal:controller.signal});
   const result=await response.json();
   if(controller.signal.aborted)return;
   if(!response.ok||typeof result.body!=="string")throw Error(result.error||"Não foi possível gerar a abordagem.");
   setDraft(composeSdrDraft(input,result.body,companyName,lead.name,result.source==="ia"?"ia":"local"));
   setNotice(result.notice||"Sugestão de IA preparada. Revise antes de usar.");
  }catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Falha na sugestão.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 function verifiedDraft(){
  if(!ready||!draft||draft.channel!==channel)throw Error("Selecione um canal revisado e prepare a abordagem.");
  return parseSdrDraft(draft);
 }
 function save(){try{onSave(verifiedDraft());}catch(e){setNotice(e instanceof Error?e.message:"Rascunho inválido.");}}
 async function copy(){try{const d=verifiedDraft();await navigator.clipboard.writeText((d.subject?"Assunto: "+d.subject+"\n\n":"")+d.message);setNotice("Rascunho copiado; nenhuma mensagem enviada.");}catch(e){setNotice(e instanceof Error?e.message:"Não foi possível copiar.");}}
 return <section className={styles.panel} aria-label={"Assistente comercial de "+lead.name}>
  <h2><Bot size={20}/> Assistente SDR — {lead.name}</h2>
  <p>Prepare uma apresentação individual para {segment.toLocaleLowerCase("pt-BR")}, oferecendo {service.toLocaleLowerCase("pt-BR")}. O conteúdo é rascunho; a revisão cadastral não autoriza contato.</p>
  <div className={prospect.fields}>
   <label>Canal<select value={channel} disabled={busy} onChange={e=>{if(draft?.message.trim()&&!window.confirm("Trocar de canal e descartar o rascunho aberto?"))return;setChannel(e.target.value as SdrChannel);setDraft(null);}}><option value="email" disabled={!emailReady}>E-mail institucional</option><option value="whatsapp" disabled={!whatsappReady}>WhatsApp (autorização a conferir)</option></select></label>
   <label>Tom da abordagem<select value={tone} disabled={busy} onChange={e=>setTone(e.target.value as SdrTone)}><option value="profissional">Profissional</option><option value="cordial">Cordial</option><option value="direto">Direto</option></select></label>
  </div>
  <div className={prospect.actions}><button type="button" disabled={!ready||busy} onClick={()=>void generate(false)}>Gerar modelo local</button><button type="button" disabled={!ready||busy} onClick={()=>void generate(true)}><Sparkles size={16}/>{busy?"Gerando…":"Gerar com IA"}</button></div>
  {draft&&draft.channel===channel&&<><small>Origem: {draft.source==="ia"?"IA":draft.source==="editado"?"Editado manualmente":"Modelo local"}</small>
   {channel==="email"&&<label>Assunto<input disabled={busy} value={draft.subject} maxLength={150} onChange={e=>setDraft({...draft,subject:e.target.value,source:"editado"})}/></label>}
   <label>Mensagem<textarea disabled={busy} value={draft.message} rows={8} maxLength={2000} onChange={e=>setDraft({...draft,message:e.target.value,source:"editado"})}/></label>
  </>}
  <p className={prospect.notice}><ShieldCheck size={19}/> Nenhum disparo ou agendamento. Confira consentimento, base legal, bloqueios e pertinência antes de contatar. A sugestão não comprova informações sobre a empresa.</p>
  <div className={prospect.actions}><button type="button" disabled={!ready||!draft||busy} onClick={save}><Save size={16}/> Aplicar rascunho à ficha</button><button type="button" disabled={!ready||!draft||busy} onClick={()=>void copy()}><Copy size={16}/> Copiar rascunho</button><button type="button" onClick={()=>{if(!draft||window.confirm("Fechar sem aplicar as alterações?"))onClose();}}><X size={16}/> Fechar</button></div>
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
