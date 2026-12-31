"use client";

import {useEffect,useRef,useState} from "react";
import {Download,FileText,Paperclip,X} from "lucide-react";
import type {MailAttachment} from "@/lib/webmail-attachments";
import styles from "./webmail.module.css";

const base="/vendor/document-audit/v1";
type Choice=MailAttachment;
type PdfDocument=Awaited<ReturnType<typeof import("pdfjs-dist")["getDocument"]>["promise"]>;
type PdfTask=ReturnType<typeof import("pdfjs-dist")["getDocument"]>;
type RenderTask=ReturnType<Awaited<ReturnType<PdfDocument["getPage"]>>["render"]>;

export function PdfAttachment({blob}:{blob:Blob}) {
 const host=useRef<HTMLDivElement>(null);
 const [page,setPage]=useState(1);
 const [document,setDocument]=useState<PdfDocument|null>(null);
 const [error,setError]=useState("");
 const [rendered,setRendered]=useState(0);
 useEffect(()=>{
  let disposed=false,task:PdfTask|undefined;
  void (async()=>{
   try{
    const engine=await import(/* webpackIgnore: true */base+"/mail-pdf-compat.min.mjs") as typeof import("pdfjs-dist");
    const bytes=new Uint8Array(await blob.arrayBuffer());
    if(disposed)return;
    engine.GlobalWorkerOptions.workerSrc=base+"/mail-pdf-compat.worker.min.mjs";
    const safeOptions={isEvalSupported:false,enableXfa:false};
    task=engine.getDocument({data:bytes,...safeOptions,maxImageSize:16_000_000,cMapUrl:base+"/cmaps/",cMapPacked:true,standardFontDataUrl:base+"/standard_fonts/"});
    const pdf=await task.promise;
    if(!disposed)setDocument(pdf);
   }catch{if(!disposed)setError("Não foi possível pré-visualizar este PDF. Use Baixar arquivo.");}
  })();
  return()=>{disposed=true;if(task)void task.destroy().catch(()=>{});};
 },[blob]);
 useEffect(()=>{
  if(!document)return;
  let disposed=false,rendering:RenderTask|undefined,canvas:HTMLCanvasElement|undefined;
  void (async()=>{
   try{
    const pdfPage=await document.getPage(page);
    const size=pdfPage.getViewport({scale:1});
    const scale=Math.min(2,1400/Math.max(size.width,size.height));
    if(disposed)return;
    if(!Number.isFinite(scale)||scale<=0)throw Error();
    const viewport=pdfPage.getViewport({scale});
    canvas=window.document.createElement("canvas");
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    canvas.setAttribute("aria-label","Página "+page+" do PDF");
    rendering=pdfPage.render({canvas,viewport});
    await rendering.promise;
    if(!disposed){host.current?.replaceChildren(canvas);setRendered(page);}
   }catch{if(!disposed)setError("Esta página não pôde ser exibida. Use Baixar arquivo.");}
  })();
  return()=>{disposed=true;rendering?.cancel();if(canvas){canvas.remove();canvas.width=0;canvas.height=0;}};
 },[document,page]);
 return <>
  {document&&document.numPages>1&&<div className={styles.attachmentPager} aria-label="Páginas do PDF">
   <button type="button" disabled={page===1||Boolean(error)} onClick={()=>setPage(x=>x-1)}>Anterior</button>
   <span>Página {page} de {document.numPages}</span>
   <button type="button" disabled={page===document.numPages||Boolean(error)} onClick={()=>setPage(x=>x+1)}>Próxima</button>
  </div>}
  {error?<p role="status">{error}</p>:rendered!==page&&<p role="status">Carregando página do PDF…</p>}
  <div ref={host} className={styles.attachmentCanvas} hidden={Boolean(error)}/>
 </>;
}

function AttachmentContent({choice,companyId,accountId,validity,uid,folder}:{choice:Choice;companyId:string;accountId:string;validity:string;uid:number;folder:string}) {
 const [data,setData]=useState<{blob:Blob;url:string}|null>(null);
 const [error,setError]=useState("");
 useEffect(()=>{
  const controller=new AbortController();
  let objectURL="";
  const timer=setTimeout(()=>controller.abort(new DOMException("Tempo esgotado","TimeoutError")),30000);
  const params=new URLSearchParams({account:accountId,validity,uid:String(uid),attachment:String(choice.index),folder});
  void (async()=>{
   try{
    const result=await fetch("/api/atendimento/webmail?"+params,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
    if(!result.ok) {
      const body=await result.json().catch(()=>null);
      throw Error(typeof body?.error==="string"?body.error:"Não foi possível carregar o anexo.");
    }
    const blob=await result.blob();
    if(!controller.signal.aborted){objectURL=URL.createObjectURL(blob);setData({blob,url:objectURL});}
   }catch(e){
    if(!controller.signal.aborted||controller.signal.reason?.name==="TimeoutError")setError(controller.signal.aborted?"O anexo demorou para carregar. Feche e abra novamente.":e instanceof Error?e.message:"Não foi possível carregar o anexo.");
   }finally{clearTimeout(timer);}
  })();
  return()=>{clearTimeout(timer);controller.abort();if(objectURL)URL.revokeObjectURL(objectURL);};
 },[choice.index,companyId,accountId,validity,uid,folder]);
 if(error)return <p role="alert">{error}</p>;
 if(!data)return <p role="status">Carregando anexo…</p>;
 const isImage=/^image\/(png|jpeg|gif|webp)$/.test(data.blob.type);
 const isPdf=data.blob.type==="application/pdf";
 const isAudio=/^audio\/(mpeg|mp4|aac|wav|x-wav|ogg|webm|flac)$/.test(data.blob.type);
 const isVideo=/^video\/(mp4|webm|ogg)$/.test(data.blob.type);
 return <>
  <a className={styles.attachmentDownload} download={choice.name} href={data.url}><Download size={16} aria-hidden="true"/> Baixar arquivo</a>
  {isPdf?<PdfAttachment blob={data.blob}/>:isImage?/* eslint-disable-next-line @next/next/no-img-element */<img className={styles.attachmentImage} src={data.url} alt={choice.name}/>:isAudio?<audio className={styles.attachmentMedia} src={data.url} controls preload="metadata" aria-label={"Ouvir "+choice.name}/>:isVideo?/* eslint-disable-next-line jsx-a11y/media-has-caption */<video className={styles.attachmentMedia} src={data.url} controls preload="metadata" aria-label={"Visualizar "+choice.name}/>:<p>Este formato não tem prévia. Você pode baixar o arquivo sem sair da Central.</p>}
 </>;
}
export function WebmailAttachments({attachments,companyId,accountId,validity,uid,folder="inbox"}:{attachments:MailAttachment[];companyId:string;accountId:string;validity:string;uid:number;folder?:string}) {
 const dialog=useRef<HTMLDialogElement>(null);
 const [choice,setChoice]=useState<Choice|null>(null);
 const opener=useRef<HTMLButtonElement|null>(null);
 function open(file:Choice,event:React.MouseEvent<HTMLButtonElement>) {
  opener.current=event.currentTarget;
  setChoice(file);
  dialog.current?.showModal();
 }
 return <section className={styles.webmailAttachmentBox} aria-label="Anexos do e-mail">
  <strong><Paperclip size={16} aria-hidden="true"/> Anexos</strong>
  <ul>{attachments.map(file=><li key={file.index}><button type="button" onClick={event=>open(file,event)} aria-label={"Abrir anexo: "+file.name}>
    <FileText size={15} aria-hidden="true"/><span>{file.name}</span><small>{file.kind==="pdf"?"PDF":file.kind==="image"?"Imagem":"Arquivo"} · {Math.max(1,Math.round(file.bytes/1024))} KB</small>
  </button></li>)}</ul>
  <dialog ref={dialog} className={styles.attachmentDialog} aria-label={choice?.name||"Visualizar anexo"} onClose={()=>{setChoice(null);opener.current?.focus();}}>
   <header><strong>{choice?.name}</strong><button type="button" onClick={()=>dialog.current?.close()} aria-label="Fechar anexo"><X size={20} aria-hidden="true"/></button></header>
   {choice&&<AttachmentContent key={choice.index} choice={choice} companyId={companyId} accountId={accountId} validity={validity} uid={uid} folder={folder}/>}
  </dialog>
 </section>;
}
