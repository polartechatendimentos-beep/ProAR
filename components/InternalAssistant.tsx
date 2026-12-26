"use client";
import {useEffect,useRef,useState} from "react";
import {LoaderCircle,Send,ShieldCheck} from "lucide-react";
import {internalPrompts,isInternalScheduleRequest,type InternalAnswer} from "../lib/proar-internal-assistant";
import {isBudgetPreparationRequest} from "../lib/proar-budget-assistant";
import {isTechnicalCodeQuestion} from "../lib/proar-technical-code-lookup";
import {MODULE_TABS} from "../lib/module-navigation";
import styles from "./ChatGPTAssistant.module.css";
type Message={role:"user"|"assistant";content:string;module?:string;recordId?:string;consultedAt?:string};
export function InternalAssistant({companyId,reset,onSchedule,onBudget,onTechnical}:{companyId:string;reset:number;onSchedule?:(text:string)=>void;onBudget?:(text:string)=>void;onTechnical?:(text:string)=>void}){
 const [draft,setDraft]=useState(""),[messages,setMessages]=useState<Message[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const requestRef=useRef<AbortController|null>(null),end=useRef<HTMLDivElement>(null);
 useEffect(()=>{requestRef.current?.abort();requestRef.current=null;setMessages([]);setDraft("");setBusy(false);setError("");return()=>requestRef.current?.abort();},[companyId,reset]);
 useEffect(()=>{end.current?.scrollIntoView({block:"nearest"});},[messages,busy]);
 async function send(value:string){
  const text=value.trim();if(!text||text.length>300||requestRef.current)return;
  if(onTechnical&&isTechnicalCodeQuestion(text)){onTechnical(text);return;}
  if(onBudget&&isBudgetPreparationRequest(text)){onBudget(text);return;}
  if(onSchedule&&isInternalScheduleRequest(text)){onSchedule(text);return;}
  setError("");setDraft("");setMessages(old=>[...old,{role:"user",content:text}]);
  const controller=new AbortController();requestRef.current=controller;setBusy(true);
  try{
   const response=await fetch("/api/proar-internal-assistant",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({companyId,message:text}),signal:controller.signal});
   const result=await response.json() as InternalAnswer&{error?:string;consultedAt?:string};
   if(!response.ok||typeof result.answer!=="string")throw new Error(result.error||"Consulta não confirmada.");
   if(requestRef.current!==controller||controller.signal.aborted)return;
   setMessages(old=>[...old,{role:"assistant",content:result.answer,module:result.module,recordId:result.recordId,consultedAt:result.consultedAt}]);
  }catch(reason){if(requestRef.current===controller&&!controller.signal.aborted){setError(reason instanceof Error?reason.message:"Não foi possível consultar.");setMessages(old=>old.slice(0,-1));setDraft(text);}}
  finally{if(requestRef.current===controller){requestRef.current=null;setBusy(false);}}
 }
 return <>
 <div className={styles.messages} aria-live="polite">
  {!messages.length&&<div className={styles.welcome}><strong>Como posso ajudar na operação?</strong>Consulte a agenda, suas ordens de serviço e os registros permitidos pelo seu perfil. Os dados são consultados na hora, dentro do ProAR.</div>}
  {!messages.length&&<div className={styles.prompts}>{onTechnical&&<button type="button" onClick={()=>onTechnical("")}>Pesquisar código de erro</button>}{onBudget&&<button type="button" onClick={()=>onBudget("")}>Preparar orçamento</button>}{onSchedule&&<button type="button" onClick={()=>onSchedule("")}>Agendar ou preparar OS</button>}{internalPrompts.map(text=><button key={text} type="button" disabled={busy} onClick={()=>text==="Buscar cliente:"||text==="Consultar OS #15561"||text==="Estoque de cobre"?setDraft(text==="Consultar OS #15561"?"Consultar OS #":text==="Estoque de cobre"?"Estoque de ":text+" "):void send(text)}>{text==="Consultar OS #15561"?"Consultar OS pelo número":text==="Estoque de cobre"?"Pesquisar estoque":text}</button>)}</div>}
  {messages.map((message,i)=>{const tab=Object.entries(MODULE_TABS).find(([,name])=>name===message.module)?.[0];const href=tab?"/?tab="+encodeURIComponent(tab)+(message.recordId&&tab==="os"?"&registro="+encodeURIComponent(message.recordId):""):null;return <div key={i} className={styles.message+" "+(message.role==="user"?styles.user:styles.assistant)}>{message.content}{message.consultedAt&&<small className={styles.internalSource}>Fonte: ProAR • {new Date(message.consultedAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"})}</small>}{href&&<a className={styles.internalLink} href={href}>Abrir {message.module}</a>}</div>;})}
  {busy&&<div className={styles.message+" "+styles.assistant}><LoaderCircle size={14} className="spin"/> Consultando...</div>}
  <div ref={end}/>
 </div>
 {error&&<p role="alert" className={styles.error}>{error}</p>}
 <p className={styles.notice}><ShieldCheck size={13}/> Consulta interna, somente leitura. Não envia estes dados à OpenAI, não altera registros e precisa de conexão.</p>
 <form className={styles.composer} onSubmit={e=>{e.preventDefault();void send(draft);}}><textarea aria-label="Pergunte à ProAR IA" value={draft} maxLength={300} placeholder="Ex.: Agenda de amanhã" onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();void send(draft);}}}/><button type="submit" className={styles.send} disabled={!draft.trim()||busy} aria-label="Consultar"><Send size={17}/></button></form>
 </>;
}
