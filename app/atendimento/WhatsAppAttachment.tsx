"use client";
import {useEffect,useRef,useState} from "react";
import type {ChatMessage} from "@/lib/chatdesk-local";
const placeholder="Mensagem sem texto. Consulte o anexo no WhatsApp.";
export function WhatsAppAttachment({companyId,phone,channel,message}:{companyId:string;phone:string;channel:string;message:ChatMessage}){
 const [file,setFile]=useState<{url:string;type:string;name:string}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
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
   const url=URL.createObjectURL(blob);urlRef.current=url;setFile({url,type:blob.type,name:name?decodeURIComponent(name):message.mediaFileName||"anexo"});
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Arquivo indisponível.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 return <div style={{display:"grid",gap:8,maxWidth:"100%"}}><strong>{message.mediaFileName||message.mediaKind||"Anexo do WhatsApp"}</strong>
 {file?<>{file.type.startsWith("image/")?<img src={file.url} alt="Imagem do WhatsApp" style={{maxWidth:"100%",maxHeight:360,objectFit:"contain"}}/>:file.type.startsWith("audio/")?<audio src={file.url} controls preload="metadata" style={{maxWidth:"100%"}}/>:file.type.startsWith("video/")?<video src={file.url} controls preload="metadata" style={{maxWidth:"100%",maxHeight:360}}/>:null}<a href={file.url} download={file.name}>Baixar arquivo</a></>:<button type="button" disabled={busy} onClick={()=>void load()}>{busy?"Carregando anexo…":"Abrir anexo"}</button>}
 {error&&<small role="alert">{error}</small>}</div>;
}
