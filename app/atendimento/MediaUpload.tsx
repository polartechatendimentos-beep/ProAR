"use client";
import {useEffect,useRef,useState} from "react";
import {matchesWhatsAppImage,maxWhatsAppCaption,maxWhatsAppImageBytes} from "@/lib/chatdesk-whatsapp-image";
export function MediaUpload({phone,companyId}:{phone:string;companyId:string}){
 const [file,pick]=useState<File|null>(null),[busy,lock]=useState(false),[status,say]=useState(""),[recording,record]=useState(false);
 const [caption,setCaption]=useState(""),[preview,setPreview]=useState("");
 const isImage=file?.type==="image/jpeg"||file?.type==="image/png";
 const previewRef=useRef("");
 const id=useRef(""),rec=useRef<MediaRecorder|null>(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;if(previewRef.current)URL.revokeObjectURL(previewRef.current);rec.current?.stream.getTracks().forEach(t=>t.stop());};},[]);
 function choose(f:File|null){id.current=crypto.randomUUID();if(previewRef.current)URL.revokeObjectURL(previewRef.current);previewRef.current=f&&["image/jpeg","image/png"].includes(f.type)&&f.size<=maxWhatsAppImageBytes?URL.createObjectURL(f):"";setPreview(previewRef.current);pick(f);setCaption("");say(f&&f.size>maxWhatsAppImageBytes?"Arquivo maior que 4 MB.":"");}
 async function mic(){
  if(rec.current?.state==="recording"){rec.current.stop();return;}
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!alive.current){stream.getTracks().forEach(t=>t.stop());return;}
   const chunks:Blob[]=[];const recorder=new MediaRecorder(stream);rec.current=recorder;
   recorder.ondataavailable=e=>chunks.push(e.data);
   recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());if(alive.current){const mime=recorder.mimeType.split(";")[0];choose(new File(chunks,"audio."+mime.split("/")[1],{type:mime}));record(false);}};
   recorder.start();record(true);
  }catch{say("Microfone indisponível. Você pode selecionar um áudio.");}
 }
 async function send(){
  if(!file||busy)return;lock(true);
  try{if(isImage&&!matchesWhatsAppImage(file.type,new Uint8Array(await file.slice(0,8).arrayBuffer()))){say("Selecione uma imagem JPG ou PNG válida.");return;}
   const data=new FormData();if(isImage&&caption.trim())data.set("caption",caption.trim());data.set("file",file);data.set("phone",phone);data.set("requestId",id.current);
   const res=await fetch("/api/atendimento/midia",{method:"POST",headers:{"X-Proar-Company-ID":companyId},body:data});const result=await res.json();say(result.message);if(res.ok){if(previewRef.current)URL.revokeObjectURL(previewRef.current);previewRef.current="";setPreview("");pick(null);setCaption("");}
  }catch{say("Sem confirmação. Confira o histórico.");}finally{lock(false);}
 }
 return <details><summary>Foto, vídeo ou áudio</summary><input aria-label="Selecionar arquivo de até 4 MB" disabled={busy||recording} type="file" accept="image/jpeg,image/png,audio/mpeg,audio/ogg,audio/webm,audio/mp4,video/mp4" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)choose(f);}}/><button disabled={busy} onClick={()=>void mic()}>{recording?"Parar gravação":"Gravar áudio"}</button>{file&&<span>{file.name}</span>}{isImage&&file&&file.size<=maxWhatsAppImageBytes&&<div>
    {/* eslint-disable-next-line @next/next/no-img-element -- URL temporária de arquivo local */}
    {preview&&<img src={preview} alt="Prévia da imagem para WhatsApp" style={{maxWidth:"100%",maxHeight:220,display:"block",objectFit:"contain"}}/>}
    <label>Legenda da imagem<textarea disabled={busy} maxLength={maxWhatsAppCaption} value={caption} onChange={event=>setCaption(event.target.value)} rows={3} placeholder="Escreva uma legenda curta (opcional)"/></label>
   </div>}{file&&<button type="button" disabled={busy} onClick={()=>choose(null)}>Remover arquivo</button>}<button type="button" disabled={!file||file.size>maxWhatsAppImageBytes||busy||recording} onClick={()=>void send()}>{isImage?"Enviar imagem":"Enviar arquivo"}</button><small>Até 4 MB</small><p role="status">{status}</p></details>;
}