"use client";
import {useEffect,useRef,useState} from "react";
import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
import styles from "./workspace.module.css";
type Item={key:string;customerName:string;service:string;stage:string;canDraft:boolean;budgetId?:string;nextAction?:string};
type Review={items:Item[];chatRevision:number;stateRevision:number};
export function ConversationQuoteAction({companyId,channel,accountNumber,phone}:{companyId:string;channel:string;accountNumber:string;phone:string}){
 const [review,setReview]=useState<Review|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[selected,setSelected]=useState(""),[created,setCreated]=useState("");
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 const headers={"X-Proar-Company-ID":companyId,"Content-Type":"application/json"};
 const exact=(d:Record<string,unknown>)=>{const scope=d.scope as {channel?:string;accountNumber?:string}|undefined;return d.companyId===companyId&&scope?.channel===channel&&scope.accountNumber===accountNumber&&d.phone===phone;};
 async function run(write:boolean){
  if(active.current||write&&(!review||!review.items.some(i=>i.key===selected&&i.canDraft)))return;
  const controller=new AbortController();active.current=controller;setBusy(true);setError("");
  if(!write){setReview(null);setCreated("");setSelected("");}
  const timer=window.setTimeout(()=>controller.abort(),15000);
  try{
   const url="/api/atendimento/crm/numero",query=new URLSearchParams({channel,account:accountNumber,phone});
   const res=await fetch(write?url:url+"?"+query,{method:write?"POST":"GET",headers,signal:controller.signal,cache:"no-store",...(write?{body:JSON.stringify({action:"draft",mode:"conversation",channel,account:accountNumber,phone,key:selected,chatRevision:review!.chatRevision,stateRevision:review!.stateRevision})}:{})});
   const data=await res.json();
   if(controller.signal.aborted)throw Error("Consulta interrompida.");
   if(!res.ok||!exact(data))throw Error(data.error||"Não foi possível confirmar a origem.");
   if(write){
    if(data.saved!==true||typeof data.budgetId!=="string"||! /^[#a-z0-9][a-z0-9-]{0,95}$/i.test(data.budgetId))throw Error("O banco não confirmou o orçamento.");
    setCreated(data.budgetId);setReview(null);setSelected("");
   }else{
    if(!Array.isArray(data.items)||!Number.isSafeInteger(data.chatRevision)||!Number.isSafeInteger(data.stateRevision))throw Error("Conferência incompleta.");
    setReview(data);
   }
  }catch(e){setError(write?"Gravação não confirmada. Consulte novamente antes de repetir. "+(controller.signal.aborted?"":e instanceof Error?e.message:""):controller.signal.aborted?"A consulta demorou. Tente novamente.":e instanceof Error?e.message:"Consulta indisponível.");if(write){setReview(null);setSelected("");}}
  finally{window.clearTimeout(timer);if(active.current===controller){active.current=null;setBusy(false);}}
 }
 const url=(id:string)=>"/?tab=orcamento&registro="+encodeURIComponent(id);
 return <details className={styles.conversationQuoteAction}><summary>Orçamento desta conversa</summary>
  <small>WhatsApp {formatWhatsAppNumber(accountNumber)} · cliente {formatWhatsAppNumber(phone)}</small>
  <button type="button" disabled={busy} onClick={()=>void run(false)}>{busy?"Consultando…":"Consultar orçamento da conversa"}</button>
  {error&&<p role="alert">{error}</p>}
  {created&&<p role="status">Rascunho confirmado. <a href={url(created)} target="_blank" rel="noreferrer">Abrir orçamento no ERP</a></p>}
  {review&&<div aria-label="Conferência do orçamento da conversa">
   {review.items.map(item=><article key={item.key}><strong>{item.customerName.toLocaleUpperCase("pt-BR")} · {item.service||"Serviço a identificar"}</strong>
    {item.budgetId?<p><a href={url(item.budgetId)} target="_blank" rel="noreferrer">Abrir {item.budgetId} no ERP</a></p>:item.canDraft?<label><input type="radio" name={"quote-"+phone} checked={selected===item.key} disabled={busy} onChange={()=>setSelected(item.key)}/> Selecionar solicitação para criar rascunho</label>:<p>{item.nextAction||"Não há nova solicitação confirmada."}</p>}
   </article>)}
   {review.items.some(i=>i.canDraft)&&<><p>O orçamento será salvo sem preço, materiais ou envio. Revise itens e valores comerciais confirmados no ERP.</p><button type="button" disabled={!selected||busy} onClick={()=>void run(true)}>Confirmar criação do rascunho</button></>}
  </div>}
 </details>;
}
