"use client";
import {useState} from "react";
type Result={ready:boolean;version:string;releaseRevision:number;releaseActor?:string;releaseAt?:string;releaseState:"not-released"|"released"|"stale"|"revoked";options:{label:string;total:number;status:string;reason?:string|null}[]};
const brl=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const labels={"not-released":"Pendente de liberação interna",released:"Versão liberada internamente",stale:"Liberação desatualizada",revoked:"Liberação revogada"};
function validate(data:Result){
 if(typeof data.ready!=="boolean"||!/^multi-v1-[0-9a-f]{64}$/.test(data.version)||!Number.isSafeInteger(data.releaseRevision)||data.releaseRevision<0||!Object.hasOwn(labels,data.releaseState)||!Array.isArray(data.options)||data.options.length<2||data.options.length>3||data.options.some(option=>!["Bom","Melhor","Ótimo"].includes(option?.label)||!Number.isFinite(option?.total)||option.total<=0||!["ready","manager-review","unknown-cost"].includes(option.status)))throw Error("Conferência indisponível. Tente novamente.");
 if(data.ready!==data.options.every(option=>option.status==="ready")||data.releaseState==="released"&&!data.ready)throw Error("Conferência inconsistente. Tente novamente.");
 return data;
}
/** Internal release only; public choice remains disabled until end-to-end acceptance is implemented. */
export function BudgetOptionsReadiness({budgetId,disabled=false}:{budgetId:string;disabled?:boolean}){
 const [result,setResult]=useState<Result|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(""),[confirmed,setConfirmed]=useState("");
 async function check(){
  if(loading||disabled)return;
  setLoading(true);setResult(null);setError("");setConfirmed("");
  try{
   const response=await fetch("/api/budget-link?optionsPreview="+encodeURIComponent(budgetId),{cache:"no-store"}),data=await response.json();
   if(!response.ok)throw Error(typeof data.error==="string"?data.error:"Não foi possível conferir as alternativas.");
   setResult(validate(data));
  }catch(reason){setError(reason instanceof Error?reason.message:"Conferência indisponível.");}finally{setLoading(false);}
 }
 const confirmationKey=result?result.version+":"+result.releaseRevision+":"+result.releaseState:"";
 async function change(action:"release"|"revoke"){
  if(!result||loading||disabled||confirmed!==confirmationKey||action==="release"&&(!result.ready||result.releaseState==="released")||action==="revoke"&&!["released","stale"].includes(result.releaseState))return;
  setLoading(true);setError("");setConfirmed("");
  try{
   const response=await fetch("/api/budget-link",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({optionsRelease:{budgetId,action,version:result.version,revision:result.releaseRevision,confirmed:true}})}),data=await response.json();
   if(!response.ok)throw Error(typeof data.error==="string"?data.error:"Operação não confirmada. Confira novamente.");
   setResult(validate(data));
  }catch(reason){setResult(null);setError(reason instanceof Error?reason.message:"Operação não confirmada.");}finally{setLoading(false);}
 }
 const canRelease=Boolean(result?.ready&&result.releaseState!=="released"),canRevoke=Boolean(result&&["released","stale"].includes(result.releaseState));
 return <div className="budget-option-readiness">
  <button type="button" disabled={loading||disabled} onClick={()=>void check()}>{loading?"Conferindo alternativas...":"Conferir alternativas salvas"}</button>
  {error&&<small role="alert">{error}</small>}
  {result&&<div><div role="status"><strong>{result.ready?"Composições conferidas.":"Há alternativas que precisam de revisão."}</strong><ul>{result.options.map(option=><li key={option.label}>{option.label}: {brl(option.total)} · {option.status==="ready"?"Margem estimada conferida":option.reason||"Revisão necessária"}</li>)}</ul><strong>{labels[result.releaseState]}</strong>{result.releaseActor&&result.releaseAt&&Number.isFinite(Date.parse(result.releaseAt))&&<small>Última ação: {result.releaseActor} · {new Date(result.releaseAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small>}<small>Esta liberação é interna. Ainda não envia link, registra aceite nem gera OS.</small></div>
   {(canRelease||canRevoke)&&<><label className="budget-option-release-check"><input type="checkbox" checked={confirmed===confirmationKey} disabled={loading||disabled} onChange={event=>setConfirmed(event.target.checked?confirmationKey:"")}/> Confirmo esta versão para a ação selecionada.</label>
    {canRelease&&<button type="button" disabled={confirmed!==confirmationKey||loading||disabled} onClick={()=>void change("release")}>Liberar versão internamente</button>}
    {canRevoke&&<button type="button" disabled={confirmed!==confirmationKey||loading||disabled} onClick={()=>void change("revoke")}>Revogar liberação interna</button>}
   </>}
  </div>}
 </div>;
}
