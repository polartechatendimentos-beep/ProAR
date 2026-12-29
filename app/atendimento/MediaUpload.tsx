"use client";
import {useEffect,useRef,useState} from "react";
import {Mic,Paperclip,Square,Trash2,Send} from "lucide-react";
import {maxWhatsAppCaption,maxWhatsAppImageBytes} from "@/lib/chatdesk-whatsapp-image";
import {detectWhatsAppMedia,whatsAppMediaAccept,whatsAppMediaTypes} from "@/lib/chatdesk-whatsapp-media";
export function MediaUpload({phone,companyId,channel="principal",disabled=false,onSent,accountNumber,legacy=false,artifact}:{phone:string;companyId:string;channel?:string;disabled?:boolean;onSent?:()=>void;accountNumber?:string;legacy?:boolean;artifact?:{file:File;proof:string;requestId:string}}){
 const [file,pick]=useState<File|null>(artifact?.file??null),[busy,lock]=useState(false),[status,say]=useState(""),[recording,record]=useState(false),[permission,setPermission]=useState(false);
 const [caption,setCaption]=useState(""),[preview,setPreview]=useState(""),[elapsed,setElapsed]=useState(0);
 const kind=file?whatsAppMediaTypes[file.type]:undefined;
 const previewRef=useRef(""),id=useRef(artifact?.requestId??""),rec=useRef<MediaRecorder|null>(null),alive=useRef(true),cancelled=useRef(false),sending=useRef(false);
 const timer=useRef<ReturnType<typeof setInterval>|null>(null);
 function stopTimer(){if(timer.current){clearInterval(timer.current);timer.current=null;}}
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;cancelled.current=true;stopTimer();if(previewRef.current)URL.revokeObjectURL(previewRef.current);if(rec.current?.state==="recording")rec.current.stop();rec.current?.stream.getTracks().forEach(t=>t.stop());};},[]);
 function choose(f:File|null){id.current=crypto.randomUUID();if(previewRef.current)URL.revokeObjectURL(previewRef.current);previewRef.current=f&&f.size<=maxWhatsAppImageBytes&&["foto","áudio","vídeo"].includes(whatsAppMediaTypes[f.type])?URL.createObjectURL(f):"";setPreview(previewRef.current);pick(f);setCaption("");say(f&&f.size>maxWhatsAppImageBytes?"Arquivo maior que 4 MB.":f?"Arquivo pronto para revisão.":"");}
 function stop(discard=false){cancelled.current=discard;if(rec.current?.state==="recording")rec.current.stop();}
 async function mic(){
  if(rec.current?.state==="recording"){stop();return;}
  if(disabled||busy||permission)return;
  setPermission(true);cancelled.current=false;let stream:MediaStream|undefined;
  try{
   if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined")throw new Error();
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!alive.current){stream.getTracks().forEach(t=>t.stop());return;}
   const supported=["audio/ogg;codecs=opus","audio/webm;codecs=opus","audio/mp4"].find(m=>MediaRecorder.isTypeSupported(m));
   const recorder=new MediaRecorder(stream,supported?{mimeType:supported}:undefined);rec.current=recorder;
   const chunks:Blob[]=[];let bytes=0;
   recorder.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);bytes+=e.data.size;}if(bytes>maxWhatsAppImageBytes&&recorder.state==="recording")recorder.stop();};
   recorder.onstop=()=>{stream?.getTracks().forEach(t=>t.stop());stopTimer();rec.current=null;if(!alive.current)return;record(false);
    if(cancelled.current){say("Gravação cancelada.");return;}
    const mime=recorder.mimeType.split(";")[0];if(!Object.hasOwn(whatsAppMediaTypes,mime)){say("Formato de gravação não suportado. Selecione um áudio.");return;}
    const ext=mime==="audio/mp4"?"m4a":mime.split("/")[1];choose(new File(chunks,"audio."+ext,{type:mime}));
   };
   recorder.onerror=()=>{cancelled.current=true;stream?.getTracks().forEach(t=>t.stop());stopTimer();if(alive.current){record(false);say("Não foi possível gravar. Tente novamente.");}};
   recorder.start(250);setElapsed(0);record(true);say("Gravando. Pare para ouvir antes de enviar.");
   const start=Date.now();timer.current=setInterval(()=>{const seconds=Math.floor((Date.now()-start)/1000);setElapsed(seconds);if(seconds>=180&&recorder.state==="recording")recorder.stop();},250);
  }catch{stream?.getTracks().forEach(t=>t.stop());if(alive.current)say("Microfone indisponível. Você também pode selecionar um áudio.");}
  finally{if(alive.current)setPermission(false);}
 }
 async function send(){
  if(!file||busy||disabled||sending.current||recording)return;
  if(artifact&&file!==artifact.file){say("Documento alterado. Gere novamente.");return;}
  if(!accountNumber){say("Número de origem não confirmado.");return;}
  if(legacy&&!window.confirm("Há mensagens antigas sem origem confirmada. Enviar este arquivo pelo número +"+accountNumber+"?"))return;
  sending.current=true;lock(true);say("Enviando arquivo…");
  try{
   if(!detectWhatsAppMedia(file.type,new Uint8Array(await file.slice(0,12).arrayBuffer()),file.size)){say("Formato inválido ou arquivo acima de 4 MB.");return;}
   const data=new FormData();if(kind!=="áudio"&&caption.trim())data.set("caption",caption.trim());data.set("file",file);data.set("phone",phone);data.set("channel",channel);data.set("requestId",id.current);if(artifact)data.set("artifactProof",artifact.proof);data.set("expectedAccountNumber",accountNumber);if(legacy)data.set("legacyConfirmed","true");
   const res=await fetch("/api/atendimento/midia",{method:"POST",headers:{"X-Proar-Company-ID":companyId},body:data});
   const result=await res.json();if(!alive.current)return;
   say(result.message||"Sem confirmação. Confira o histórico.");
   if(res.ok){if(previewRef.current)URL.revokeObjectURL(previewRef.current);previewRef.current="";setPreview("");pick(null);setCaption("");onSent?.();}
  }catch{if(alive.current)say("Envio sem confirmação. Confira o histórico antes de repetir.");}finally{sending.current=false;if(alive.current)lock(false);}
 }
 return <details style={{maxWidth:"100%"}}><summary title="Anexar arquivo ou gravar áudio"><Paperclip size={15}/> {artifact?"Documento preparado · revisar e enviar":"Anexo / áudio"}</summary>
 {!artifact&&<div style={{display:"flex",flexWrap:"wrap",gap:8,alignItems:"center"}}>
 <input aria-label="Selecionar foto, vídeo, áudio ou PDF de até 4 MB" disabled={disabled||busy||recording||permission} type="file" accept={whatsAppMediaAccept} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)choose(f);}}/>
 <button type="button" disabled={disabled||busy||permission} onClick={()=>void mic()}>{recording?<Square size={15}/>:<Mic size={15}/>} {recording?"Parar gravação":"Gravar áudio"}</button>
 {recording&&<><time aria-label="Tempo de gravação">{Math.floor(elapsed/60)}:{String(elapsed%60).padStart(2,"0")}</time><button type="button" onClick={()=>stop(true)}>Cancelar gravação</button></>}
 </div>}
 {file&&<div style={{display:"grid",gap:8,maxWidth:"100%"}}><strong>{file.name}</strong>
 {/* eslint-disable-next-line @next/next/no-img-element -- URL temporária de arquivo local */}
 {preview&&kind==="foto"&&<img src={preview} alt="Prévia da imagem para WhatsApp" style={{maxWidth:"100%",maxHeight:220,objectFit:"contain"}}/>}
 {preview&&kind==="áudio"&&<audio src={preview} controls preload="metadata" style={{maxWidth:"100%"}}/>}
 {preview&&kind==="vídeo"&&<video src={preview} controls preload="metadata" style={{maxWidth:"100%",maxHeight:220}}/>}
 {kind!=="áudio"&&<label>Legenda (opcional)<textarea disabled={busy||disabled} maxLength={maxWhatsAppCaption} value={caption} onChange={e=>setCaption(e.target.value)} rows={2}/></label>}
 <button type="button" disabled={busy||recording} onClick={()=>choose(null)}><Trash2 size={14}/> Remover arquivo</button>
 </div>}
 <button type="button" disabled={!file||file.size>maxWhatsAppImageBytes||busy||recording||disabled||permission} onClick={()=>void send()}><Send size={15}/> {artifact?"Enviar documento revisado":kind==="áudio"?"Enviar áudio":"Enviar arquivo"}</button>
 <small>Até 4 MB · gravação até 3 minutos</small><p role="status">{status}</p></details>;
}
