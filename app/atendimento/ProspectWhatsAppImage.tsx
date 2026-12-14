"use client";
import {useEffect,useRef,useState} from "react";
import {Download,ImagePlus,Trash2} from "lucide-react";
import {localProspectImage,localProspectImageKey} from "@/lib/chatdesk-prospect-image-local";
import {matchesWhatsAppImage,maxWhatsAppImageBytes,whatsappImageAccept} from "@/lib/chatdesk-whatsapp-image";
import prospect from "./prospect.module.css";

export function ProspectWhatsAppImage({companyId,operator,planId}:{companyId:string;operator:string;planId:string}){
 const key=localProspectImageKey(companyId,operator,planId);
 const [picked,setPicked]=useState<{file:File;url:string}|null>(null);
 const [busy,setBusy]=useState(true),[notice,setNotice]=useState("");
 const url=useRef(""),active=useRef<AbortController|null>(null),lock=useRef(true);
 function setFile(file:File|null){
  if(url.current)URL.revokeObjectURL(url.current);
  url.current=file?URL.createObjectURL(file):"";
  setPicked(file?{file,url:url.current}:null);
 }
 useEffect(()=>{
  const controller=new AbortController();active.current=controller;
  localProspectImage(key).then(file=>{if(!controller.signal.aborted)setFile(file);}).catch(()=>{if(!controller.signal.aborted)setNotice("Não consegui abrir os anexos salvos neste aparelho.");}).finally(()=>{if(!controller.signal.aborted){lock.current=false;setBusy(false);}});
  return ()=>{controller.abort();if(url.current)URL.revokeObjectURL(url.current);};
 },[key]);
 async function write(file:File|null){
  if(lock.current)return;
  const controller=active.current;if(!controller)return;
  lock.current=true;setBusy(true);setNotice("");
  try{
   if(file&&(!file.size||file.size>maxWhatsAppImageBytes||!matchesWhatsAppImage(file.type,new Uint8Array(await file.slice(0,8).arrayBuffer()))))throw Error("Escolha uma imagem JPG ou PNG válida de até 4 MB.");
   if(controller.signal.aborted)return;
   try{await localProspectImage(key,file);}catch{throw Error("Não consegui salvar o anexo neste aparelho. O rascunho anterior foi mantido.");}
   if(controller.signal.aborted)return;
   setFile(file);setNotice(file?"Imagem salva neste aparelho. Nenhuma mensagem enviada.":"Imagem removida do rascunho.");
  }catch(error){if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Não consegui atualizar a imagem.");}
  finally{if(!controller.signal.aborted){lock.current=false;setBusy(false);}}
 }
 return <fieldset className={prospect.waImage}>
  <legend><ImagePlus size={17} aria-hidden="true"/> Imagem do WhatsApp</legend>
  <p>A arte fica vinculada à pesquisa neste navegador. Para enviar, abra uma conversa autorizada e anexe a imagem em Foto, vídeo ou áudio.</p>
  <label>Anexar imagem (JPG ou PNG, até 4 MB)<input type="file" accept={whatsappImageAccept} disabled={busy} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value="";if(file)void write(file);}}/></label>
  {picked&&<div className={prospect.waImagePreview}>
   {/* eslint-disable-next-line @next/next/no-img-element -- URL temporária de arquivo local */}
   <img src={picked.url} alt="Prévia da imagem da prospecção"/>
   <div><small>{picked.file.name}</small><div className={prospect.actions}><a className={prospect.external} download={picked.file.name} href={picked.url}><Download size={16}/> Baixar imagem</a><button type="button" disabled={busy} onClick={()=>void write(null)}><Trash2 size={16}/> Remover imagem</button></div></div>
  </div>}
  {notice&&<p role="status">{notice}</p>}
 </fieldset>;
}
