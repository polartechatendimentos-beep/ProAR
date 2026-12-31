"use client";
import {useEffect,useRef,useState} from "react";
import {stageLabels} from "@/lib/chatdesk-prospect-pipeline";
import type {crmProspectPage,CrmProspectRow} from "@/lib/chatdesk-prospect-crm";
import {ProspectVisitReview,type VisitDraft} from "./ProspectVisitReview";
import {ProspectQuoteReview} from "./ProspectQuoteReview";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
type View=ReturnType<typeof crmProspectPage>;
export function ProspectCrmOverview({companyId,onOpenConversation,onProspect,onVisit}:{companyId:string;onOpenConversation:(phone:string)=>void;onProspect:()=>void;onVisit:(draft:VisitDraft)=>void}){
 const [data,setData]=useState<View|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[q,setQ]=useState(""),[filter,setFilter]=useState("todos"),[offset,setOffset]=useState(0);
 const [visit,setVisit]=useState<{planId:string;leadId:string}|null>(null);
 const [quote,setQuote]=useState<{planId:string;leadId:string}|null>(null);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function load(nextOffset:number){
  if(busy)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setNotice("");setData(null);setVisit(null);setQuote(null);
  try{
   const params=new URLSearchParams({offset:String(nextOffset),q,filter});
   const r=await fetch("/api/atendimento/prospeccao/crm?"+params,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
   const body=await r.json();if(!r.ok)throw Error(body.error||"Consulta indisponível.");
   if(!controller.signal.aborted){setData(body);setOffset(nextOffset);}
  }catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Falha na consulta.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 async function check(row:CrmProspectRow){
  if(busy)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setNotice("");
  try{
   const params=new URLSearchParams({action:"conversation",planId:row.planId,leadId:row.leadId});
   const r=await fetch("/api/atendimento/prospeccao/crm?"+params,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
   const body=await r.json();if(!r.ok||body.matched!==true||!/^55[1-9]\d{9,10}$/.test(body.phone))throw Error(body.error||"Atendimento não confirmado.");
   if(!controller.signal.aborted&&window.confirm("O telefone revisado corresponde ao atendimento "+String(body.name||"existente")+". Confira se pertence à mesma empresa. Abrir conversa sem enviar mensagem?"))onOpenConversation(body.phone);
  }catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Falha na consulta.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 return <section className={styles.panel}>
  <h2>Oportunidades de prospecção</h2><p>Visão administrativa de todas as pesquisas salvas. Estes registros são distintos do CRM de orçamentos e OS; não criam clientes, conversas ou faturamento. Identidades repetidas são sinalizadas para revisão.</p>
  <div className={prospect.fields}><label>Buscar empresa, região ou serviço<input disabled={busy} value={q} maxLength={120} onChange={e=>{setQ(e.target.value);setData(null);setOffset(0);}}/></label><label>Filtro<select disabled={busy} value={filter} onChange={e=>{setFilter(e.target.value);setData(null);setOffset(0);}}><option value="todos">Todas</option><option value="qualificados">Qualificadas</option><option value="duplicados">Possíveis duplicidades</option><option value="bloqueados">Suspensas</option></select></label></div>
  <div className={prospect.actions}><button type="button" disabled={busy} onClick={()=>void load(0)}>{busy?"Consultando…":"Consultar oportunidades"}</button><button type="button" onClick={onProspect}>Abrir Prospecção IA</button></div>
  {data&&<>
   <div className={prospect.metrics}>{Object.entries({"Registros":data.metrics.records,"Qualificados":data.metrics.qualified,"Suspensos":data.metrics.blocked,"Possíveis duplicidades":data.metrics.duplicates}).map(([label,value])=><article key={label}><span><small>{label}</small><strong>{value}</strong></span></article>)}</div>
   <p>Contagem de registros por pesquisa, não de empresas únicas. {data.total} resultados no filtro.</p>
   <div className={prospect.tableWrap}><table className={prospect.crmOverviewTable} role="table" aria-label="Oportunidades de prospecção"><thead><tr><th>Empresa</th><th>Pesquisa / serviço</th><th>Etapa</th><th>Próxima tarefa</th><th>Valor estimado</th><th>Atendimento</th></tr></thead><tbody>{data.rows.map(row=><tr key={row.planId+":"+row.leadId}><td>{row.name}<br/><small>{row.city}{row.duplicate?" · Possível duplicidade":""}</small></td><td>{row.planName}<br/><small>{row.service}</small></td><td>{row.blocked?"Suspensa":stageLabels[row.stage]}</td><td>{row.dueDate||"—"}</td><td>{new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(row.estimateCents/100)}</td><td><button type="button" disabled={busy||row.blocked||!row.qualified||!row.hasReviewedPhone} onClick={()=>void check(row)}>Conferir conversa existente</button>{row.visitPlanned&&<button type="button" disabled={busy||!row.hasReviewedPhone} onClick={()=>{setQuote(null);setVisit({planId:row.planId,leadId:row.leadId});}}>Conferir visita</button>}{row.quotePlanned&&<button type="button" disabled={busy||!row.hasReviewedPhone} onClick={()=>{setVisit(null);setQuote({planId:row.planId,leadId:row.leadId});}}>Preparar orçamento</button>}</td></tr>)}</tbody></table></div>
   <div className={prospect.actions}><button type="button" disabled={busy||offset===0} onClick={()=>void load(Math.max(0,offset-50))}>Anterior</button><span>Página {Math.floor(offset/50)+1}</span><button type="button" disabled={busy||!data.hasMore} onClick={()=>void load(offset+50)}>Próxima</button></div>
  </>}
  {visit&&<ProspectVisitReview key={visit.planId+":"+visit.leadId} companyId={companyId} planId={visit.planId} leadId={visit.leadId} onClose={()=>setVisit(null)} onProceed={onVisit}/>}
  {quote&&<ProspectQuoteReview key={quote.planId+":"+quote.leadId} companyId={companyId} planId={quote.planId} leadId={quote.leadId} onClose={()=>setQuote(null)}/>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
