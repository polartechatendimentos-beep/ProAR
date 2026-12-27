"use client";
import {useEffect,useRef,useState} from "react";
import type {PostSaleContext} from "@/lib/proar-attendance-postsale";
import styles from "@/components/ChatGPTAssistant.module.css";
const types={nps:"Pesquisa de satisfação",maintenance:"Manutenção preventiva",pmoc:"Vigência PMOC",contract:"Vigência contratual"};
const status={review:"Revisar dados",ready:"Pesquisa registrada, sem resposta confirmada",answered:"Avaliação recebida",priority:"Avaliação baixa • priorizar retorno",due:"Prazo próximo",overdue:"Prazo passado • conferir"};
export function AttendancePostSale({companyId,channel,accountNumber,phone,eventId}:{companyId:string;channel:string;accountNumber:string;phone:string;eventId:string}){
 const [context,setContext]=useState<PostSaleContext|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const pending=useRef<AbortController|null>(null);useEffect(()=>()=>pending.current?.abort(),[]);
 async function lookup(){
  pending.current?.abort();const ctrl=new AbortController();pending.current=ctrl;setBusy(true);setContext(null);setError("");
  try{const q=new URLSearchParams({companyId,channel,accountNumber,phone,eventId}),res=await fetch("/api/atendimento/ia-pos-venda?"+q,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:ctrl.signal}),data=await res.json();
   if(ctrl.signal.aborted||pending.current!==ctrl)return;
   if(!res.ok||data.eventId!==eventId||data.accountNumber!==accountNumber)throw Error(data.error||"Conversa mudou.");
   setContext(data.context);
  }catch(e){if(!ctrl.signal.aborted&&pending.current===ctrl)setError(e instanceof Error?e.message:"Consulta indisponível.");}
  finally{if(pending.current===ctrl){pending.current=null;setBusy(false);}}
 }
 return <details className={styles.welcome}><summary>Pós-venda • avaliação, preventiva e contratos</summary><button disabled={busy} type="button" onClick={()=>void lookup()}>{busy?"Consultando…":"Conferir próximos passos"}</button>{error&&<p role="alert">{error}</p>}{context&&<><small>{context.notice}</small>{!context.items.length&&<p>Nenhuma oportunidade comprovada no escopo consultado.</p>}{context.items.map(row=><article key={row.kind+":"+row.id} className={styles.welcome}><strong>{types[row.kind]} · {row.id}</strong><p>{status[row.state]}{row.date?" · "+row.date.split("-").reverse().join("/"):""}</p>{row.orderId&&<a target="_blank" rel="noopener noreferrer" href={"/?tab=os&registro="+encodeURIComponent(row.orderId)}>Abrir OS para revisar</a>}</article>)}</>}</details>;
}
