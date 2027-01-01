"use client";
import {useState} from "react";
type Link={url:string;responseRevision:number;decision?:{decision:string;name:string;label?:string;total?:number}|null};
type Result={ready:boolean;version:string;releaseRevision:number;releaseActor?:string;releaseAt?:string;responseRecorded?:boolean;releaseState:"not-released"|"released"|"stale"|"revoked";options:{label:string;total:number;status:string;reason?:string|null}[]};
const brl=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const labels={"not-released":"Pendente de liberação interna",released:"Versão liberada internamente",stale:"Liberação desatualizada",revoked:"Liberação revogada"};
function validate(data:Result){
 if(typeof data.ready!=="boolean"||!/^multi-v1-[0-9a-f]{64}$/.test(data.version)||!Number.isSafeInteger(data.releaseRevision)||data.releaseRevision<0||!Object.hasOwn(labels,data.releaseState)||!Array.isArray(data.options)||data.options.length<2||data.options.length>3||data.options.some(option=>!["Bom","Melhor","Ótimo"].includes(option?.label)||!Number.isFinite(option?.total)||option.total<=0||!["ready","manager-review","unknown-cost"].includes(option.status)))throw Error("Conferência indisponível. Tente novamente.");
 if(data.ready!==data.options.every(option=>option.status==="ready")||data.releaseState==="released"&&!data.ready)throw Error("Conferência inconsistente. Tente novamente.");
 return data;
}
/** Internal release and explicit public link; ERP import remains a separate operation. */
export function BudgetOptionsReadiness({budgetId,disabled=false}:{budgetId:string;disabled?:boolean}){
 const [link,setLink]=useState<Link|null>(null),[importConfirmed,setImportConfirmed]=useState(false),[imported,setImported]=useState(false);
 const [result,setResult]=useState<Result|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(""),[confirmed,setConfirmed]=useState("");
 async function check(){
  if(loading||disabled)return;
  setLoading(true);setLink(null);setResult(null);setError("");setConfirmed("");
  try{
   const response=await fetch("/api/budget-link?optionsPreview="+encodeURIComponent(budgetId),{cache:"no-store"}),data=await response.json();
   if(!response.ok)throw Error(typeof data.error==="string"?data.error:"Não foi possível conferir as alternativas.");
   setResult(validate(data));
  }catch(reason){setError(reason instanceof Error?reason.message:"Conferência indisponível.");}finally{setLoading(false);}
 }
 const confirmationKey=result?result.version+":"+result.releaseRevision+":"+result.releaseState:"";
 async function change(action:"release"|"revoke"){
  if(!result||result.responseRecorded||loading||disabled||confirmed!==confirmationKey||action==="release"&&(!result.ready||result.releaseState==="released")||action==="revoke"&&!["released","stale"].includes(result.releaseState))return;
  setLoading(true);setLink(null);setError("");setConfirmed("");
  try{
   const response=await fetch("/api/budget-link",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({optionsRelease:{budgetId,action,version:result.version,revision:result.releaseRevision,confirmed:true}})}),data=await response.json();
   if(!response.ok)throw Error(typeof data.error==="string"?data.error:"Operação não confirmada. Confira novamente.");
   setResult(validate(data));
  }catch(reason){setResult(null);setError(reason instanceof Error?reason.message:"Operação não confirmada.");}finally{setLoading(false);}
 }
 async function createLink(){
  if(!result||result.releaseState!=="released"||!result.ready||loading||disabled||confirmed!==confirmationKey)return;
  setLoading(true);setLink(null);setError("");setConfirmed("");
  try{
   const response=await fetch("/api/budget-link",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({optionsLink:{budgetId,version:result.version,releaseRevision:result.releaseRevision,confirmed:true}})}),data=await response.json();
   if(!response.ok||data.saved!==true||data.version!==result.version||data.releaseRevision!==result.releaseRevision||!(/^[A-Za-z0-9_-]{32}$/.test(data.token)))throw Error(data.error||"Link não confirmado.");
   if(data.decision)setResult(previous=>previous?{...previous,responseRecorded:true}:previous);
   setLink({url:window.location.origin+"/orcamento/opcoes/"+data.token,decision:data.decision,responseRevision:data.responseRevision});setImportConfirmed(false);
  }catch(reason){setResult(null);setError(reason instanceof Error?reason.message:"Link não confirmado.");}finally{setLoading(false);}
 }
 async function importChoice(){
  if(!result||!link||link.decision?.decision!=="Aprovado"||!Number.isSafeInteger(link.responseRevision)||!importConfirmed||loading||disabled||imported)return;
  setLoading(true);setError("");setImportConfirmed(false);
  try{
   const r=await fetch("/api/budget-link",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({optionsImport:{budgetId,version:result.version,releaseRevision:result.releaseRevision,responseRevision:link.responseRevision,confirmed:true}})}),data=await r.json();
   if(!r.ok||data.saved!==true||data.imported!==true||data.budgetId!==budgetId)throw Error(data.error||"Gravação não confirmada.");
   setImported(true);setResult(null);setLink(null);
  }catch(reason){setError(reason instanceof Error?reason.message:"Importação não confirmada.");}finally{setLoading(false);}
 }
 const canRelease=Boolean(result?.ready&&!result.responseRecorded&&result.releaseState!=="released"),canRevoke=Boolean(result&&!result.responseRecorded&&["released","stale"].includes(result.releaseState)),canConsult=Boolean(result?.ready&&result.releaseState==="released");
 return <div className="budget-option-readiness">
  <button type="button" disabled={loading||disabled||imported} onClick={()=>void check()}>{loading?"Conferindo alternativas...":"Conferir alternativas salvas"}</button>
  {error&&<small role="alert">{error}</small>}{imported&&<small role="status">Aceite importado. Atualize a lista para consultar o orçamento aprovado. Nenhuma OS foi criada.</small>}
  {result&&<div><div role="status"><strong>{result.ready?"Composições conferidas.":"Há alternativas que precisam de revisão."}</strong><ul>{result.options.map(option=><li key={option.label}>{option.label}: {brl(option.total)} · {option.status==="ready"?"Margem estimada conferida":option.reason||"Revisão necessária"}</li>)}</ul><strong>{labels[result.releaseState]}</strong>{result.releaseActor&&result.releaseAt&&Number.isFinite(Date.parse(result.releaseAt))&&<small>Última ação: {result.releaseActor} · {new Date(result.releaseAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small>}<small>A liberação interna permite criar um link separado. A resposta do cliente não converte automaticamente o orçamento nem gera OS.</small></div>
   {result.responseRecorded&&<small role="status">Resposta registrada: a liberação não pode ser revogada. Preserve o histórico e crie outro orçamento para novas condições.</small>}
   {(canRelease||canRevoke||canConsult)&&<><label className="budget-option-release-check"><input type="checkbox" checked={confirmed===confirmationKey} disabled={loading||disabled} onChange={event=>setConfirmed(event.target.checked?confirmationKey:"")}/> Confirmo esta versão para a ação selecionada.</label>
    {canRelease&&<button type="button" disabled={confirmed!==confirmationKey||loading||disabled} onClick={()=>void change("release")}>Liberar versão internamente</button>}
    {canConsult&&<button type="button" disabled={confirmed!==confirmationKey||loading||disabled} onClick={()=>void createLink()}>Criar ou consultar link das alternativas</button>}
    {canRevoke&&<button type="button" disabled={confirmed!==confirmationKey||loading||disabled} onClick={()=>void change("revoke")}>Revogar liberação interna</button>}
   </>}
   {link&&<div role="status"><a href={link.url} target="_blank" rel="noreferrer">Abrir link das alternativas</a><input aria-label="Link das alternativas" readOnly value={link.url}/>{link.decision&&<small>Resposta recebida: {link.decision.decision} {link.decision.label||""} por {link.decision.name}. Aguardando conferência para registrar no ERP.</small>}{link.decision?.decision==="Aprovado"&&<><label><input type="checkbox" checked={importConfirmed} disabled={loading||disabled} onChange={event=>setImportConfirmed(event.target.checked)}/> Confirmo a alternativa escolhida e sua importação para o orçamento.</label><button type="button" disabled={!importConfirmed||loading||disabled||!Number.isSafeInteger(link.responseRevision)} onClick={()=>void importChoice()}>Registrar alternativa aprovada no ERP</button></>}</div>}
  </div>}
 </div>;
}
