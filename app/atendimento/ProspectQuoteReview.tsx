"use client";
import {useState,useRef,useEffect} from "react";
import Link from "next/link";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
type Preview={id:string;customerId:string;customerName:string;leadName:string;service:string;similar:{id:string;status:string}[];replay:boolean;prospectRevision:number;erpRevision:number};
export function ProspectQuoteReview({companyId,planId,leadId,onClose}:{companyId:string;planId:string;leadId:string;onClose:()=>void}){
 const [preview,setPreview]=useState<Preview|null>(null),[confirmed,setConfirmed]=useState(false),[similarConfirmed,setSimilarConfirmed]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[saved,setSaved]=useState("");
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function run(action:"preview"|"save"){
  if(busy||action==="save"&&(!preview||!confirmed||preview.similar.length>0&&!similarConfirmed))return;
  const abort=new AbortController();active.current=abort;setBusy(true);setNotice("");
  if(action==="preview"){setPreview(null);setConfirmed(false);setSimilarConfirmed(false);setSaved("");}
  try{
   const response=await fetch("/api/atendimento/prospeccao/orcamentos",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({action,planId,leadId,...(action==="save"&&preview?{customerId:preview.customerId,prospectRevision:preview.prospectRevision,erpRevision:preview.erpRevision,similarConfirmed}:{})}),signal:abort.signal});
   const body=await response.json();
   if(abort.signal.aborted)return;
   if(!response.ok){if(response.status===409)setPreview(null);throw Error(body.error||"Operação não confirmada.");}
   if(action==="preview"&&body.preview)setPreview(body.preview);
   else if(action==="save"&&body.saved===true&&typeof body.id==="string"){setSaved(body.id);setNotice(body.replay?"Orçamento vinculado já existente.":"Rascunho gravado no ERP.");}
   else throw Error("Resposta não confirmada.");
  }catch(e){if(!abort.signal.aborted)setNotice(e instanceof Error?e.message:"Falha na consulta.");}
  finally{if(!abort.signal.aborted)setBusy(false);}
 }
 return <section className={styles.panel}>
  <h2>Preparar orçamento da oportunidade</h2><p>Crie apenas um rascunho interno por oportunidade, com cliente existente. Os itens, preços e condições serão preenchidos no módulo Orçamentos. Não envia mensagens nem cria OS ou cobranças.</p>
  <div className={prospect.actions}><button type="button" disabled={busy} onClick={()=>void run("preview")}>Conferir cadastro e orçamentos</button><button type="button" disabled={busy} onClick={onClose}>Fechar</button></div>
  {preview&&<><p><strong>{preview.leadName}</strong> · Cliente: {preview.customerName} ({preview.customerId}) · Serviço: {preview.service}</p>
  {preview.replay?<p>Já existe um orçamento vinculado: <Link href={"/?tab=orcamento&registro="+encodeURIComponent(preview.id)}>{preview.id}</Link>.</p>:<>
   <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Conferi a identidade do cliente e a necessidade do orçamento.</label>
   {preview.similar.length>0&&<><p>Orçamentos não encerrados deste cliente (até 10):</p>{preview.similar.map(q=><p key={q.id}><Link href={"/?tab=orcamento&registro="+encodeURIComponent(q.id)}>{q.id}</Link> · {q.status}</p>)}<label><input type="checkbox" checked={similarConfirmed} disabled={busy} onChange={e=>setSimilarConfirmed(e.target.checked)}/> Conferi os registros e esta é uma oportunidade distinta.</label></>}
   <button type="button" disabled={busy||Boolean(saved)||!confirmed||preview.similar.length>0&&!similarConfirmed} onClick={()=>void run("save")}>{busy?"Confirmando…":"Salvar rascunho no ERP"}</button>
  </>}</>}
  {saved&&<p><Link href={"/?tab=orcamento&registro="+encodeURIComponent(saved)}>Abrir orçamento {saved}</Link></p>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
