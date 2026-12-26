"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {codeQuestion,technicalLookupBrands,type TechnicalCodeInput,type TechnicalCodeAnswer} from "@/lib/proar-technical-code-lookup";
import styles from "./ChatGPTAssistant.module.css";
export function TechnicalCodeLookup({companyId,initialText="",initialFields,autoLookup=false}:{companyId:string;initialText?:string;initialFields?:TechnicalCodeInput;autoLookup?:boolean}){
 const [fields,setFields]=useState<TechnicalCodeInput>(()=>initialFields??codeQuestion(initialText));
 const [answer,setAnswer]=useState<TechnicalCodeAnswer|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const pending=useRef<AbortController|null>(null),autoStarted=useRef(false);
 useEffect(()=>()=>pending.current?.abort(),[]);
 const update=(key:keyof TechnicalCodeInput,value:string)=>{setFields(prev=>({...prev,[key]:value}));setAnswer(null);setError("");};
 const lookup=useCallback(async()=>{
  if(pending.current||!fields.brand.trim()||!fields.code.trim())return;
  setBusy(true);setError("");setAnswer(null);const control=new AbortController();pending.current=control;
  try{const response=await fetch("/api/technical-base/code-lookup",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",signal:control.signal,body:JSON.stringify({companyId,...fields})});const result=await response.json();
   if(!response.ok)throw new Error(result.error||"Consulta indisponível.");
   if(!control.signal.aborted)setAnswer(result);
  }catch(e){if(!control.signal.aborted)setError(e instanceof Error?e.message:"Consulta indisponível.");}
  finally{if(pending.current===control){pending.current=null;if(!control.signal.aborted)setBusy(false);}}
 },[companyId,fields]);
 useEffect(()=>{if(autoLookup&&!autoStarted.current&&fields.brand&&fields.model&&fields.code){autoStarted.current=true;void lookup();}},[autoLookup,fields,lookup]);
 return <form className={styles.trainingForm} onSubmit={e=>{e.preventDefault();void lookup();}}>
  <div className={styles.welcome}><strong>Consultar Acervo Técnico</strong>Confirme a marca, código e modelo da etiqueta. A pesquisa usa apenas o catálogo de referência do sistema; não envia dados de clientes à OpenAI.</div>
  <label className={styles.trainingField}>Marca<select value={fields.brand} onChange={e=>update("brand",e.target.value)} disabled={busy}><option value="">Selecione a marca</option>{technicalLookupBrands.map(b=><option key={b}>{b}</option>)}</select></label>
  <label className={styles.trainingField}>Modelo exato<input value={fields.model} onChange={e=>update("model",e.target.value)} disabled={busy} maxLength={120} placeholder="Modelo da etiqueta, incluindo sufixo"/></label>
  <label className={styles.trainingField}>Código<input value={fields.code} onChange={e=>update("code",e.target.value)} disabled={busy} maxLength={32} placeholder="Ex.: E4"/></label>
  <button type="submit" className={styles.trainingPrimary} disabled={busy||!fields.brand.trim()||!fields.code.trim()}>{busy?"Pesquisando...":"Consultar código"}</button>
  {error&&<p className={styles.error} role="alert">{error}</p>}
  {answer&&<div className={styles.welcome} role="status"><strong style={{color:answer.status==="matched"?"#6ee7b7":"#fbbf24"}}>{answer.status==="matched"?"Referência compatível com modelo":"Compatibilidade não confirmada"}</strong><p>{answer.answer}</p>{answer.question&&<p>{answer.question}</p>}{answer.models?.length?<small>Modelos cobertos: {answer.models.join(", ")}</small>:null}{answer.references.map(r=><p key={r.url+r.family}><a className={styles.internalLink} href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a><br/><small>{r.family} · conferência do catálogo: {r.checkedAt}</small></p>)}<p><small>{answer.notice}</small></p></div>}
 </form>;
}
