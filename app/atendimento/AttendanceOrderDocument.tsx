"use client";
import {useEffect,useRef,useState} from "react";
import {MediaUpload} from "./MediaUpload";
type Artifact={file:File;proof:string;requestId:string;url:string};
export function AttendanceOrderDocument({companyId,channel,accountNumber,phone,eventId,orderId,identity,canDraft}:{companyId:string;channel:string;accountNumber:string;phone:string;eventId:string;orderId:string;identity:boolean;canDraft:boolean}){
 const [photos,setPhotos]=useState(true),[artifact,setArtifact]=useState<Artifact|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const pending=useRef<AbortController|null>(null),preview=useRef("");
 useEffect(()=>()=>{pending.current?.abort();if(preview.current)URL.revokeObjectURL(preview.current);},[]);
 function reset(){pending.current?.abort();if(preview.current)URL.revokeObjectURL(preview.current);preview.current="";setArtifact(null);}
 async function prepare(){
  if(busy||!identity||!canDraft)return;
  reset();const controller=new AbortController();pending.current=controller;setBusy(true);setNotice("");
  try{
   const res=await fetch("/api/atendimento/ia-order-document",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({phone,channel,accountNumber,eventId,orderId,holderVerified:true,includePhotos:photos}),signal:controller.signal});
   if(!res.ok){const data=await res.json();throw Error(data.error||"Relatório indisponível.");}
   const proof=res.headers.get("X-Proar-Artifact-Proof"),requestId=res.headers.get("X-Proar-Artifact-Request"),blob=await res.blob();
   if(!proof||!requestId||blob.type!=="application/pdf"||!blob.size||blob.size>4000000)throw Error("Documento não confirmado.");
   if(controller.signal.aborted)return;
   const file=new File([blob],"ordem-servico-"+orderId.replace(/[^a-zA-Z0-9-]/g,"")+".pdf",{type:"application/pdf"}),url=URL.createObjectURL(blob);
   preview.current=url;setArtifact({file,proof,requestId,url});setNotice("PDF preparado para revisão. Nada enviado.");
  }catch(error){if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Documento indisponível.");}
  finally{if(pending.current===controller&&!controller.signal.aborted){pending.current=null;setBusy(false);}}
 }
 return <section style={{display:"grid",gap:6,borderLeft:"3px solid #38bdf8",paddingLeft:8}} aria-label="Relatório autorizado para o cliente">
  <strong>Relatório de atendimento (PDF)</strong><small>Somente OS concluída, salva e vinculada ao titular confirmado. Confira a versão antes de enviar. A autorização expira em 5 minutos ou quando a conversa/OS mudar.</small>
  <label><input type="checkbox" disabled={busy} checked={photos} onChange={e=>{reset();setPhotos(e.target.checked);setNotice("");}}/> Incluir fotos registradas na OS</label>
  <button type="button" disabled={!identity||!canDraft||busy} onClick={()=>void prepare()}>{busy?"Preparando…":"Preparar relatório para revisão"}</button>
  {notice&&<small role="status">{notice}</small>}
  {artifact&&identity&&<><a href={artifact.url} target="_blank" rel="noopener noreferrer">Abrir PDF para conferir</a><a href={artifact.url} download={artifact.file.name}>Baixar cópia</a><p>Destinatário: +{phone} · WhatsApp +{accountNumber}</p><MediaUpload key={artifact.requestId} artifact={artifact} phone={phone} companyId={companyId} channel={channel} accountNumber={accountNumber} disabled={!canDraft||!identity}/></>}
 </section>;
}
