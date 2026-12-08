"use client";
import {useEffect,useRef,useState} from "react";
export function MediaUpload({phone,companyId}:{phone:string;companyId:string}){
 const [file,pick]=useState<File|null>(null),[busy,lock]=useState(false),[status,say]=useState(""),[recording,record]=useState(false);
 const id=useRef(""),rec=useRef<MediaRecorder|null>(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;rec.current?.stream.getTracks().forEach(t=>t.stop());};},[]);
 function choose(f:File|null){id.current=crypto.randomUUID();pick(f);say(f&&f.size>4000000?"Arquivo maior que 4 MB.":"");}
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
  try{const data=new FormData();data.set("file",file);data.set("phone",phone);data.set("requestId",id.current);
   const res=await fetch("/api/atendimento/midia",{method:"POST",headers:{"X-Proar-Company-ID":companyId},body:data});const result=await res.json();say(result.message);if(res.ok)pick(null);
  }catch{say("Sem confirmação. Confira o histórico.");}finally{lock(false);}
 }
 return <details><summary>Foto, vídeo ou áudio</summary><input aria-label="Selecionar arquivo de até 4 MB" disabled={busy||recording} type="file" accept="image/jpeg,image/png,audio/mpeg,audio/ogg,audio/webm,audio/mp4,video/mp4" onChange={e=>choose(e.target.files?.[0]||null)}/><button disabled={busy} onClick={()=>void mic()}>{recording?"Parar gravação":"Gravar áudio"}</button>{file&&<span>{file.name}</span>}<button disabled={!file||file.size>4000000||busy||recording} onClick={()=>void send()}>Enviar arquivo</button><small>Até 4 MB</small><p role="status">{status}</p></details>;
}