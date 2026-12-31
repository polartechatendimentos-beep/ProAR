"use client";
import {memo,useEffect,useRef,useState} from "react";
import type {ChatMessage} from "@/lib/chatdesk-local";
import {Download,FileText,Image as ImageIcon,Mic,Paperclip,Video,Play} from "lucide-react";
import {PdfAttachment} from "./WebmailAttachments";
import styles from "./whatsapp-attachment.module.css";
const placeholder="Mensagem sem texto. Consulte o anexo no WhatsApp.";
type AttachmentProps={companyId:string;phone:string;channel:string;message:ChatMessage};
// Repeated queue polls replace plain JSON objects, not the identity of the attachment.
// Leave a player or in-flight download mounted unless its exact message or channel changes.
const StableWhatsAppAttachment=memo(function StableWhatsAppAttachment({companyId,phone,channel,message}:AttachmentProps){
 const [file,setFile]=useState<{url:string;type:string;name:string;blob:Blob}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const active=useRef<AbortController|null>(null),urlRef=useRef(""),playRequested=useRef(false);
 useEffect(()=>()=>{const request=active.current;active.current=null;request?.abort();if(urlRef.current)URL.revokeObjectURL(urlRef.current);},[]);
 if(message.hiddenLocally||message.remoteAction?.action==="deleteEveryone"||!["in","out"].includes(message.direction)||(!message.mediaKind&&message.text!==placeholder))return null;
 function cancelLoad(){const request=active.current;if(!request)return;active.current=null;request.abort();playRequested.current=false;setBusy(false);setError("Carregamento cancelado. Você pode tentar novamente.");}
 async function load(){
  if(busy||active.current)return;
  playRequested.current=message.mediaKind==="áudio";
  const controller=new AbortController();active.current=controller;setBusy(true);setError("");
  const timeout=window.setTimeout(()=>{if(active.current!==controller)return;active.current=null;controller.abort();playRequested.current=false;setBusy(false);setError("O WhatsApp demorou para disponibilizar o arquivo. Tente novamente.");},65000);
  try{
   const params=new URLSearchParams({phone,channel,id:message.id,direction:message.direction});
   const response=await fetch("/api/whatsapp/attachment?"+params,{headers:{"x-proar-company-id":companyId},cache:"no-store",signal:controller.signal});
   if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||"Arquivo indisponível.");}
   const blob=await response.blob();if(controller.signal.aborted||active.current!==controller)return;
   if(!blob.size)throw new Error("O WhatsApp retornou um arquivo vazio.");
   const name=response.headers.get("content-disposition")?.split("filename*=UTF-8''")[1];
   if(urlRef.current)URL.revokeObjectURL(urlRef.current);
   const url=URL.createObjectURL(blob);urlRef.current=url;setFile({url,type:blob.type,name:name?decodeURIComponent(name):message.mediaFileName||"anexo",blob});
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Arquivo indisponível.");}
  finally{window.clearTimeout(timeout);if(active.current===controller){active.current=null;if(!controller.signal.aborted)setBusy(false);}}
 }
 const kind=message.mediaKind;
 const Icon=kind==="foto"?ImageIcon:kind==="áudio"?Mic:kind==="vídeo"?Video:kind==="documento"?FileText:Paperclip;
 const label=kind==="foto"?"Foto":kind==="áudio"?"Mensagem de voz":kind==="vídeo"?"Vídeo":kind==="documento"?"Documento":"Anexo do WhatsApp";
 return <section className={styles.attachment} data-kind={kind||"unknown"} aria-label={label}><div className={styles.heading}><span className={styles.icon}><Icon size={19} aria-hidden="true"/></span><span><strong>{kind==="áudio"?label:message.mediaFileName||label}</strong>{kind!=="áudio"&&<small>{label}{file?" · "+Math.max(1,Math.round(file.blob.size/1024))+" KB":""}</small>}</span></div>
 {file?<><div className={styles.preview}>{/^image\/(png|jpeg|gif|webp)$/.test(file.type)?/* eslint-disable-next-line @next/next/no-img-element */<img src={file.url} alt="Imagem do WhatsApp" onError={()=>setError("Não foi possível visualizar esta imagem. Você pode baixar o arquivo.")}/>:file.type.startsWith("audio/")?<audio aria-label="Ouvir mensagem de voz" data-proar-voice-playback="" src={file.url} controls preload="metadata" onCanPlay={event=>{if(playRequested.current){playRequested.current=false;void event.currentTarget.play().catch(()=>{/* Browser may require a second tap on its native Play control. */});}}} onPlay={event=>{const current=event.currentTarget;document.querySelectorAll<HTMLAudioElement>("audio[data-proar-voice-playback]").forEach(other=>{if(other!==current)other.pause();});}} onError={()=>setError("Não foi possível reproduzir este áudio. Você pode baixar o arquivo.")}/>:file.type.startsWith("video/")?<video src={file.url} controls preload="metadata" onError={()=>setError("Não foi possível reproduzir este vídeo. Você pode baixar o arquivo.")}/>:file.type==="application/pdf"?<PdfAttachment blob={file.blob}/>:<small>Prévia indisponível. Use Baixar arquivo.</small>}</div><a className={styles.download} href={file.url} download={file.name} title={kind==="áudio"?"Baixar áudio":"Baixar arquivo"}><Download size={15}/> {kind==="áudio"?"Baixar áudio":"Baixar arquivo"}</a></>:<button type="button" className={kind==="áudio"?styles.listenButton:undefined} disabled={busy} onClick={()=>void load()}>{kind==="áudio"&&<Play size={16} aria-hidden="true"/>}{busy?(kind==="áudio"?"Carregando áudio…":"Carregando anexo…"):error?"Tentar novamente":kind==="áudio"?"Ouvir áudio":"Abrir anexo"}</button>}
 {busy&&<div className={styles.loadingActions}><small role="status">Consultando o arquivo no número desta conversa…</small><button type="button" onClick={cancelLoad}>Cancelar carregamento</button></div>}
 {error&&<small role="alert">{error}</small>}</section>;
},(previous,next)=>previous.companyId===next.companyId&&previous.phone===next.phone&&previous.channel===next.channel&&JSON.stringify(previous.message)===JSON.stringify(next.message));
export function WhatsAppAttachment(props:AttachmentProps){return <StableWhatsAppAttachment {...props}/>;}
