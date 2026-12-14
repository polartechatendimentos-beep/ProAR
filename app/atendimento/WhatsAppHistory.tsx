"use client";

import {useEffect,useRef,useState} from "react";
import {AudioLines, Camera, Download, FileText, History, Video, X} from "lucide-react";
import type {ChatMessage} from "@/lib/chatdesk-local";
import {mergeWhatsAppHistory} from "@/lib/chatdesk-history-merge";
import ui from "./whatsapp-history.module.css";

const endpoint="/api/atendimento/whatsapp-historico";
type Source="principal"|"alternativo";
type State={scope:string;items:ChatMessage[];snapshot?:number;next:number|null;source:Source;requested:boolean;status:string;busy:boolean;error:boolean};
const initial=(scope:string):State=>({scope,items:[],next:1,source:"principal",requested:false,status:"",busy:false,error:false});
type Context={companyId:string;id:string;group?:boolean;operator?:string};
const paramsFor=(id:string,group=false)=>new URLSearchParams({[group?"group":"phone"]:id});
export function useWhatsAppHistory({companyId,id,group=false,operator=""}:Context) {
 const scope=JSON.stringify([companyId,operator,id,group]);
 const [saved,setSaved]=useState(()=>initial(scope));
 const state=saved.scope===scope?saved:initial(scope);
 const loading=useRef<AbortController|null>(null);
 useEffect(()=>()=>{loading.current?.abort();loading.current=null;},[scope]);
 async function load(reset=false,all=false){
  if(!companyId||!id||loading.current)return;
  const current=reset?initial(scope):state;
  if(current.next===null)return;
  const controller=new AbortController();loading.current=controller;
  let cursor:State={...current,busy:true,error:false,status:""};
  setSaved(cursor);
  try {
   do{
    const page=cursor.next;
    if(page===null||controller.signal.aborted)break;
    const query=paramsFor(id,group);
    query.set("page",String(page));query.set("source",cursor.source);
    if(cursor.snapshot)query.set("snapshot",String(cursor.snapshot));
    const response=await fetch(endpoint+"?"+query,{cache:"no-store",headers:{"X-Proar-Company-ID":companyId},signal:controller.signal});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!Array.isArray(data?.messages)||!Number.isSafeInteger(data.snapshot)||(data.nextPage!==null&&data.nextPage!==page+1))throw Error(data?.error||"Não foi possível carregar. Tente novamente.");
    if(controller.signal.aborted)break;
    const items=mergeWhatsAppHistory(cursor.items,data.messages);
    let next:number|null=data.nextPage,source=cursor.source;
    const repeated=items.length===cursor.items.length&&data.messages.length>0;
    if((next===null||repeated)&&source==="principal"&&!group){source="alternativo";next=1;}
    else if(repeated)next=null;
    const busy=all&&next!==null;
    const status=next===null?"Fim das mensagens disponíveis na conexão do WhatsApp.":busy?items.length+" mensagens da conexão carregadas…":data.messages.length?"Mensagens do WhatsApp atualizadas.":"Nenhuma mensagem nesta etapa. Você pode continuar a busca.";
    cursor={scope,items,snapshot:data.snapshot,next,source,requested:true,busy,error:false,status};
    setSaved(cursor);
    if(busy)await new Promise(resolve=>setTimeout(resolve,160));
   }while(all&&cursor.next!==null);
  }catch(e){
   if(!controller.signal.aborted)setSaved({...cursor,busy:false,error:true,status:e instanceof TypeError?"Sem conexão com a Central. Confira sua internet e tente novamente.":e instanceof Error?e.message:"Não foi possível consultar o WhatsApp."});
  }finally{
   if(controller.signal.reason==="stopped")setSaved({...cursor,busy:false,error:false,status:"Carregamento interrompido. As mensagens carregadas continuam na tela."});
   if(loading.current===controller)loading.current=null;
  }
 }
 return {state,load,stop:()=>loading.current?.abort("stopped")};
}
export function WhatsAppHistoryToolbar({history}: {history:ReturnType<typeof useWhatsAppHistory>}) {
 const {state,load,stop}=history;
 return <div className={ui.toolbar}>
  {state.next!==null&&<button type="button" disabled={state.busy} onClick={()=>void load()}><History size={16} aria-hidden="true"/>{state.busy?"Carregando histórico…":state.requested?"Carregar mais mensagens do WhatsApp":"Carregar histórico do WhatsApp"}</button>}
  {state.busy?<button type="button" onClick={stop}>Parar carregamento</button>:state.next!==null&&<button type="button" onClick={()=>void load(false,true)}>Carregar todo o histórico disponível</button>}
  {state.requested&&<button type="button" disabled={state.busy} onClick={()=>void load(true)}>Atualizar histórico</button>}
  {state.status&&<small role={state.error?"alert":"status"}>{state.status}</small>}
 </div>;
}

const kinds={foto:{label:"Foto",icon:Camera},áudio:{label:"Áudio",icon:AudioLines},vídeo:{label:"Vídeo",icon:Video},documento:{label:"Documento",icon:FileText}} as const;
const mediaMimes={foto:/^image\/(jpeg|png|webp|gif)$/,áudio:/^audio\/(ogg|mpeg|wav|mp4|webm)$/,vídeo:/^video\/(mp4|webm)$/,documento:/^application\/pdf$/};
type FileResult={url:string;file:string};
export function WhatsAppAttachment({companyId,id,group=false,message}:Context&{message:ChatMessage}) {
 const kind=message.mediaKind;
 const mediaId=message.providerMessageId||(message.direction==="in"?message.id:"");
 const direction=message.direction;
 const dialog=useRef<HTMLDialogElement>(null),opener=useRef<HTMLButtonElement>(null);
 const request=useRef<AbortController|null>(null),url=useRef("");
 const [data,setData]=useState<FileResult|null>(null),[error,setError]=useState(""),[playError,setPlayError]=useState(false);
 function release(){
  request.current?.abort();request.current=null;
  if(url.current){URL.revokeObjectURL(url.current);url.current="";}
 }
 useEffect(()=>()=>{request.current?.abort();if(url.current)URL.revokeObjectURL(url.current);},[]);
 if(!kind||!mediaId||(direction!=="in"&&direction!=="out"))return null;
 const {label,icon:Icon}=kinds[kind];
 async function open(){
  if(!kind||!dialog.current)return;
  release();setData(null);setError("");setPlayError(false);
  if(!dialog.current.open)dialog.current.showModal();
  const ctrl=new AbortController();request.current=ctrl;
  const timer=window.setTimeout(()=>ctrl.abort("timeout"),35000);
  try{
   const query=paramsFor(id,group);query.set("file",mediaId);query.set("direction",direction);
   const result=await fetch(endpoint+"?"+query,{cache:"no-store",headers:{"X-Proar-Company-ID":companyId},signal:ctrl.signal});
   if(!result.ok){const body=await result.json().catch(()=>null);throw Error(body?.error||"Não foi possível abrir o arquivo.");}
   const blob=await result.blob();
   if(!mediaMimes[kind].test(blob.type)||blob.size<12||blob.size>12*1024*1024)throw Error("Formato de arquivo indisponível na Central.");
   if(!ctrl.signal.aborted){
    const file=result.headers.get("Content-Disposition")?.match(/filename="([a-zA-Z0-9_.-]+)"/)?.[1]||"anexo";
    url.current=URL.createObjectURL(blob);setData({url:url.current,file});
   }
  }catch(e){
   if(!ctrl.signal.aborted||ctrl.signal.reason==="timeout")setError(ctrl.signal.reason==="timeout"?"O arquivo demorou para carregar. Tente novamente.":e instanceof Error?e.message:"Não foi possível abrir o arquivo.");
  }finally{window.clearTimeout(timer);}
 }
 return <div className={ui.attachment}>
  <button ref={opener} type="button" onClick={()=>void open()}><Icon size={16} aria-hidden="true"/> {kind==="áudio"?"Ouvir áudio":kind==="vídeo"?"Reproduzir vídeo":kind==="foto"?"Abrir foto":"Abrir documento"}</button>
  <dialog className={ui.dialog} ref={dialog} aria-label={label+" do WhatsApp"} onClose={()=>{release();setData(null);opener.current?.focus();}}>
   <header><strong>{message.mediaFileName||label+" do WhatsApp"}</strong><button type="button" onClick={()=>dialog.current?.close()} aria-label="Fechar anexo"><X size={19} aria-hidden="true"/></button></header>
   {error?<><p role="alert">{error}</p><button type="button" onClick={()=>void open()}>Tentar novamente</button></>:!data?<p role="status">Carregando arquivo…</p>:<>
    {kind==="foto"&&/* eslint-disable-next-line @next/next/no-img-element */<img src={data.url} alt={message.mediaFileName||"Foto recebida pelo WhatsApp"} onError={()=>setPlayError(true)}/>}
    {kind==="áudio"&&<audio aria-label="Áudio do WhatsApp" controls src={data.url} preload="metadata" onError={()=>setPlayError(true)}/>}
    {kind==="vídeo"&&<video aria-label="Vídeo do WhatsApp" controls playsInline src={data.url} preload="metadata" onError={()=>setPlayError(true)}/>}
    {kind==="documento"&&<p>PDF disponível para baixar.</p>}
    {playError&&<p role="alert">O navegador não conseguiu reproduzir este arquivo. Você ainda pode baixá-lo.</p>}
    <a href={data.url} download={data.file}><Download size={16} aria-hidden="true"/> Baixar arquivo</a>
   </>}
  </dialog>
 </div>;
}
