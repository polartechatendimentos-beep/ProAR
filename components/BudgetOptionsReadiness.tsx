"use client";
import {useState} from "react";
type Result={ready:boolean;options:{label:string;total:number;status:string;reason?:string|null}[]};
const brl=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
/** Read-only consultation. Never expose a link or imply that a review is a release. */
export function BudgetOptionsReadiness({budgetId,disabled=false}:{budgetId:string;disabled?:boolean}){
 const [result,setResult]=useState<Result|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState("");
 async function check(){
  if(loading||disabled)return;
  setLoading(true);setResult(null);setError("");
  try{
   const response=await fetch("/api/budget-link?optionsPreview="+encodeURIComponent(budgetId),{cache:"no-store"}),data=await response.json();
   if(!response.ok)throw Error(typeof data.error==="string"?data.error:"Não foi possível conferir as alternativas.");
   if(typeof data.ready!=="boolean"||!Array.isArray(data.options)||data.options.length<2||data.options.length>3||data.options.some((option:Result["options"][number])=>!["Bom","Melhor","Ótimo"].includes(option?.label)||!Number.isFinite(option?.total)||option.total<=0||!["ready","manager-review","unknown-cost"].includes(option.status)))throw Error("Conferência indisponível. Tente novamente.");
   if(data.ready!==data.options.every((option:Result["options"][number])=>option.status==="ready"))throw Error("Conferência inconsistente. Tente novamente.");
   setResult(data);
  }catch(reason){setError(reason instanceof Error?reason.message:"Conferência indisponível.");}finally{setLoading(false);}
 }
 return <div className="budget-option-readiness">
  <button type="button" disabled={loading||disabled} onClick={()=>void check()}>{loading?"Conferindo alternativas...":"Conferir alternativas salvas"}</button>
  {error&&<small role="alert">{error}</small>}
  {result&&<div role="status"><strong>{result.ready?"Composições conferidas.":"Há alternativas que precisam de revisão."}</strong><ul>{result.options.map(option=><li key={option.label}>{option.label}: {brl(option.total)} · {option.status==="ready"?"Margem estimada conferida":option.reason||"Revisão necessária"}</li>)}</ul><small>Consulta ao cadastro atual. Ainda não libera link, registra aceite ou gera OS.</small></div>}
 </div>;
}
