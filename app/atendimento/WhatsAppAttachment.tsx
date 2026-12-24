"use client";
import {useEffect,useRef,useState} from "react";
import type {ChatMessage} from "@/lib/chatdesk-local";
import {Download,FileText,Image as ImageIcon,Mic,Paperclip,Video} from "lucide-react";
import {PdfAttachment} from "./WebmailAttachments";
import styles from "./whatsapp-attachment.module.css";
const placeholder="Mensagem sem texto. Consulte o anexo no WhatsApp.";
export function WhatsAppAttachment({companyId,phone,channel,message}:{companyId:string;phone:string;channel:string;message:ChatMessage}){
 const [file,setFile]=useState<{url:string;type:string;name:string;blob:Blob}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const active=useRef<AbortController|null>(null),urlRef=useRef("");
 useEffect(()=>()=>{active.current?.abort();if(urlRef.current)URL.revokeObjectURL(urlRef.current);},[]);
 if(message.hiddenLocally||message.remoteAction?.action==="deleteEveryone"||!["in","out"].includes(message.direction)||(!message.mediaKind&&message.text!==placeholder))return null;
 async function load(){
  const controller=new AbortController();active.current=controller;setBusy(true);setError("");
  try{
   const params=new URLSearchParams({phone,channel,id:message.id,direction:message.direction});
   const response=await fetch("/api/whatsapp/attachment?"+params,{headers:{"x-proar-company-id":companyId},cache:"no-store",signal:controller.signal});
   if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||"Arquivo indisponível.");}
   const blob=await response.blob();if(controller.signal.aborted)return;
   const name=response.headers.get("content-disposition")?.split("filename*=UTF-8''")[1];
   if(urlRef.current)URL.revokeObjectURL(urlRef.current);
   const url=URL.createObjectURL(blob);urlRef.current=url;setFile({url,type:blob.type,name:name?decodeURIComponent(name):message.mediaFileName||"anexo",blob});
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Arquivo indisponível.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const kind=message.mediaKind;
 const Icon=kind==="foto"?ImageIcon:kind==="áudio"?Mic:kind==="vídeo"?Video:kind==="documento"?FileText:Paperclip;
 const label=kind==="foto"?"Foto":kind==="áudio"?"Áudio":kind==="vídeo"?"Vídeo":kind==="documento"?"Documento":"Anexo do WhatsApp";
 return <section className={styles.attachment} data-kind={kind||"unknown"} aria-label={label}><div className={styles.heading}><span className={styles.icon}><Icon size={19} aria-hidden="true"/></span><span><strong>{message.mediaFileName||label}</strong><small>{label}{file?" · "+Math.max(1,Math.round(file.blob.size/1024))+" KB":""}</small></span></div>
 {file?<><div className={styles.preview}>{/^image\/(png|jpeg|gif|webp)$/.test(file.type)?/* eslint-disable-next-line @next/next/no-img-element */<img src={file.url} alt="Imagem do WhatsApp"/>:file.type.startsWith("audio/")?<audio src={file.url} controls preload="metadata"/>:file.type.startsWith("video/")?<video src={file.url} controls preload="metadata"/>:file.type==="application/pdf"?<PdfAttachment blob={file.blob}/>:<small>Prévia indisponível. Use Baixar arquivo.</small>}</div><a className={styles.download} href={file.url} download={file.name}><Download size={15}/> Baixar arquivo</a></>:<button type="button" disabled={busy} onClick={()=>void load()}>{busy?"Carregando anexo…":error?"Tentar novamente":"Abrir anexo"}</button>}
 {error&&<small role="alert">{error}</small>}</section>;
}
