"use client";
import {useEffect,useRef,useState} from "react";
import {MediaUpload} from "./MediaUpload";
type Artifact={file:File;proof:string;requestId:string;url:string};
export function AttendanceFinancialDocument({companyId,channel,accountNumber,phone,eventId,recordId,fiscal,identity,canDraft}:{companyId:string;channel:string;accountNumber:string;phone:string;eventId:string;recordId:string;fiscal:boolean;identity:boolean;canDraft:boolean}){
 const [method,setMethod]=useState<"boleto"|"pix">("boleto"),[original,setOriginal]=useState<File|null>(null),[confirmed,setConfirmed]=useState(false),[artifact,setArtifact]=useState<Artifact|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const pending=useRef<AbortController|null>(null),preview=useRef("");
 const kind=fiscal?"nfse":method;
 useEffect(()=>()=>{pending.current?.abort();if(preview.current)URL.revokeObjectURL(preview.current);},[]);
 function reset(){pending.current?.abort();if(preview.current)URL.revokeObjectURL(preview.current);preview.current="";setArtifact(null);}
 async function run(register:boolean){
  if(!identity||!canDraft||busy||register&&(!confirmed||!original))return;
  reset();const controller=new AbortController();pending.current=controller;setBusy(true);setNotice("");
  const base={phone,channel,accountNumber,eventId,recordId,kind};
  try{
   let body:FormData|string,headers:Record<string,string>={"X-Proar-Company-ID":companyId};
   if(register&&original){const form=new FormData();for(const [k,v] of Object.entries(base))form.set(k,v);form.set("holderVerified","true");form.set("originalVerified","true");form.set("file",original);body=form;}
   else{headers={...headers,"Content-Type":"application/json"};body=JSON.stringify({...base,holderVerified:true});}
   const res=await fetch("/api/atendimento/ia-financial-document",{method:"POST",headers,body,signal:controller.signal});
   if(!res.ok){const data=await res.json();throw Error(data.error||"Documento indisponível.");}
   if(register){const d=await res.json();if(!controller.signal.aborted){setNotice(d.message);setOriginal(null);setConfirmed(false);}return;}
   const proof=res.headers.get("X-Proar-Artifact-Proof"),requestId=res.headers.get("X-Proar-Artifact-Request"),blob=await res.blob();
   if(!proof||!requestId||blob.type!=="application/pdf"||!blob.size||blob.size>4000000)throw Error("Documento não confirmado.");
   if(controller.signal.aborted)return;
   const file=new File([blob],kind+"-"+recordId.replace(/[^a-zA-Z0-9-]/g,"")+".pdf",{type:"application/pdf"}),url=URL.createObjectURL(blob);
   preview.current=url;setArtifact({file,proof,requestId,url});setNotice("Cópia revisada preparada. Nenhum envio realizado.");
  }catch(error){if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Documento indisponível.");}
  finally{if(pending.current===controller&&!controller.signal.aborted){pending.current=null;setBusy(false);}}
 }
 return <section style={{display:"grid",gap:5,borderLeft:"3px solid #38bdf8",paddingLeft:8}} aria-label="Cópia original autorizada">
  <strong>{fiscal?"Segunda via NFS-e":"Segunda via de pagamento"}</strong><small>Usa o PDF original cadastrado e revisado pela equipe. Não emite nota, boleto ou Pix; não cria cobrança, baixa ou link.</small>
  {!fiscal&&<label>Tipo de documento<select disabled={busy} value={method} onChange={e=>{reset();setMethod(e.target.value as "boleto"|"pix");setOriginal(null);setConfirmed(false);setNotice("");}}><option value="boleto">Boleto</option><option value="pix">Pix (PDF original)</option></select></label>}
  <button type="button" disabled={!identity||!canDraft||busy} onClick={()=>void run(false)}>{busy?"Conferindo…":"Preparar cópia original"}</button>
  <details><summary>Registrar PDF original emitido (perfil autorizado)</summary><label>Selecionar documento PDF<input type="file" accept="application/pdf" disabled={!identity||busy} onChange={e=>{setOriginal(e.target.files?.[0]??null);e.currentTarget.value="";setConfirmed(false);}}/></label>{original&&<small>{original.name}</small>}
  <label><input type="checkbox" checked={confirmed} disabled={!identity||busy} onChange={e=>setConfirmed(e.target.checked)}/> Conferi o PDF original emitido, o titular, identificador, valor e vencimento quando aplicável.</label><button type="button" disabled={!identity||!canDraft||busy||!original||!confirmed||original.size>4000000} onClick={()=>void run(true)}>Registrar cópia revisada</button></details>
  {notice&&<small role="status">{notice}</small>}
  {artifact&&identity&&<><a href={artifact.url} target="_blank" rel="noopener noreferrer">Abrir PDF para conferir</a><a href={artifact.url} download={artifact.file.name}>Baixar cópia</a><p>Destinatário: +{phone} · WhatsApp +{accountNumber}</p><MediaUpload key={artifact.requestId} artifact={artifact} phone={phone} companyId={companyId} channel={channel} accountNumber={accountNumber} disabled={!canDraft||!identity}/></>}
 </section>;
}
