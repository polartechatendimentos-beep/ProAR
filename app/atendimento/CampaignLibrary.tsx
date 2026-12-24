"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import type {Campaign,CampaignFields,CampaignCommand} from "@/lib/chatdesk-campaign-library";
import {parseBroadcastSegment} from "@/lib/chatdesk-broadcast-draft";
import styles from "./workspace.module.css";
import {CampaignComparison} from "./CampaignComparison";
import {CampaignOperations} from "./CampaignOperations";
import {CampaignContactHistory} from "./CampaignContactHistory";
import {OfficialMarketingCheck} from "./OfficialMarketingCheck";
const statusLabels={draft:"Rascunho",review:"Em revisão",approved:"Aprovada (editorial)",archived:"Arquivada"};
const eventLabels={create:"Criada",edit:"Editada",review:"Enviada para revisão",approve:"Aprovada editorialmente",reopen:"Reaberta",archive:"Arquivada",schedule_check:"Conferência programada",cancel_check:"Conferência cancelada",check_audience:"Público conferido"};
type Props={companyId:string;message:string;sector:string;stage:string;onLoad:(fields:CampaignFields)=>void};
export function CampaignLibrary({companyId,message,sector,stage,onLoad}:Props){
 const [campaigns,setCampaigns]=useState<Campaign[]>([]),[revision,setRevision]=useState<number|null>(null);
 const [name,setName]=useState(""),[plannedDate,setPlannedDate]=useState(""),[selected,setSelected]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState(""),[filter,setFilter]=useState("all");
 const [loadedAt,setLoadedAt]=useState(0);
 const [checkDate,setCheckDate]=useState<Record<string,string>>({});
 const pending=useRef<AbortController|null>(null),lock=useRef(false);
 const load=useCallback(async()=>{
  if(lock.current)return;lock.current=true;const c=new AbortController();pending.current=c;setBusy(true);setFeedback("");
  try{const r=await fetch("/api/atendimento/campanhas",{cache:"no-store",headers:{"X-Proar-Company-ID":companyId},signal:c.signal});const d=await r.json();if(!r.ok)throw Error(d.error||"Falha ao carregar.");if(!c.signal.aborted){setCampaigns(d.campaigns);setRevision(d.revision);setLoadedAt(Date.now());}}
  catch(e){if(!c.signal.aborted)setFeedback(e instanceof Error?e.message:"Falha ao carregar.");}
  finally{if(pending.current===c){lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 },[companyId]);
 useEffect(()=>{void load();return()=>{pending.current?.abort();pending.current=null;lock.current=false;};},[load]);
 const current=campaigns.find(c=>c.id===selected);
 async function mutate(command:CampaignCommand){
  if(revision===null||lock.current)return;
  lock.current=true;const c=new AbortController();pending.current=c;setBusy(true);setFeedback("");
  try{const r=await fetch("/api/atendimento/campanhas",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({...command,revision}),signal:c.signal});const d=await r.json();if(!r.ok)throw Error(d.error||"Falha ao salvar.");if(!c.signal.aborted){setCampaigns(d.campaigns);setRevision(d.revision);setLoadedAt(Date.now());if(command.operation==="create")setSelected(command.id);setFeedback("Alteração registrada. Nenhuma mensagem enviada.");}}
  catch(e){if(!c.signal.aborted)setFeedback(e instanceof Error?e.message:"Falha ao salvar.");}
  finally{if(pending.current===c){lock.current=false;if(!c.signal.aborted)setBusy(false);}}
 }
 function save(){
  try{const fields={name,message,segment:parseBroadcastSegment(sector,stage),plannedDate};void mutate({operation:current?"edit":"create",id:current?.id??crypto.randomUUID(),fields});}
  catch(e){setFeedback(e instanceof Error?e.message:"Dados inválidos.");}
 }
 function select(c:Campaign){if(!window.confirm("Carregar o conteúdo salvo no editor de campanha?"))return;setSelected(c.id);setName(c.name);setPlannedDate(c.plannedDate);onLoad(c);setFeedback("");}
 const changed=!!current&&(current.name!==name.trim()||current.message!==message.trim()||current.plannedDate!==plannedDate||(current.segment.sector||"")!==sector||(current.segment.stage||"")!==stage);
 return <div className={styles.campaignLibrary}>
  <h3>Biblioteca e revisão de campanhas</h3><p>Fila de conferência: {campaigns.filter(c=>c.check?.status==="scheduled").length} programadas · {campaigns.filter(c=>c.check?.status==="checked").length} conferidas · {campaigns.filter(c=>c.check?.status==="blocked").length} bloqueadas. A conferência pode ser manual após o horário. A execução automática depende da ativação do piloto pelo administrador de infraestrutura. Nenhum disparo é realizado.</p><p>Armazena rascunhos da empresa. A data é apenas um planejamento; a aprovação é editorial e não autoriza envio. Nenhum destinatário é armazenado aqui.</p>
  <div className={styles.broadcastGrid}><label>Nome<input value={name} maxLength={100} onChange={e=>setName(e.target.value)} disabled={busy}/></label><label>Data planejada (opcional)<input type="date" value={plannedDate} onChange={e=>setPlannedDate(e.target.value)} disabled={busy}/></label></div>
  <div className={styles.campaignActions}><button type="button" disabled={busy||revision===null||name.trim().length<2||message.trim().length<2||!!current&&current.status!=="draft"} onClick={save}>{current?"Salvar alterações":"Salvar novo rascunho"}</button><button type="button" disabled={busy} onClick={()=>{setSelected(null);setName("");setPlannedDate("");setFeedback("Novo registro; o texto atual continua no editor.");}}>Novo registro</button><button type="button" disabled={busy} onClick={()=>void load()}>Atualizar biblioteca</button></div>
  {current&&<p>Selecionada: <b>{current.name}</b> · {statusLabels[current.status]}{changed?" · Editor diferente do conteúdo salvo":""}</p>}
  {feedback&&<p role="status">{feedback}</p>}
  {revision!==null&&<><CampaignOperations campaigns={campaigns} now={loadedAt}/><CampaignComparison key={"compare:"+companyId} campaigns={campaigns} now={loadedAt}/><CampaignContactHistory key={companyId} companyId={companyId} campaigns={campaigns}/><OfficialMarketingCheck key={"meta:"+companyId} companyId={companyId} campaigns={campaigns}/></>}
  <label>Filtrar situação<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todas</option>{Object.entries(statusLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
  <p>{campaigns.length}/50 registros · {campaigns.filter(c=>c.status==="review").length} em revisão · {campaigns.filter(c=>c.status==="approved").length} aprovadas editorialmente</p>
  {campaigns.filter(c=>filter==="all"||c.status===filter).map(c=><article className={styles.campaignRecord} key={c.id}><b>{c.name}</b><small>{statusLabels[c.status]} · {c.plannedDate||"Sem data planejada"} · {c.segment.sector||"Todos os setores"} / {c.segment.stage||"Todas as etapas"}</small><p>{c.message}</p><div className={styles.campaignActions}><button type="button" disabled={busy} onClick={()=>select(c)}>Carregar</button>
   {c.status==="draft"&&<button type="button" disabled={busy||selected===c.id&&changed} onClick={()=>void mutate({operation:"review",id:c.id})}>Enviar para revisão</button>}
   {c.status==="review"&&<button type="button" disabled={busy||selected===c.id&&changed} onClick={()=>{if(window.confirm("Aprovar apenas o texto e segmento salvos, sem disparar mensagens?"))void mutate({operation:"approve",id:c.id});}}>Aprovar texto</button>}
   {(c.status==="review"||c.status==="approved")&&<button type="button" disabled={busy} onClick={()=>void mutate({operation:"reopen",id:c.id})}>Reabrir</button>}
   {c.status!=="archived"&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm("Arquivar esta campanha?"))void mutate({operation:"archive",id:c.id});}}>Arquivar</button>}</div>
   {c.status==="approved"&&<div className={styles.campaignActions}>
    {c.check?.status!=="scheduled"&&<><label>Conferência de público (horário de Brasília)<input type="datetime-local" disabled={busy} value={checkDate[c.id]||""} onChange={e=>setCheckDate(p=>({...p,[c.id]:e.target.value}))}/></label><button type="button" disabled={busy||!checkDate[c.id]} onClick={()=>{const d=new Date(checkDate[c.id]+":00-03:00");if(!Number.isFinite(d.getTime())){setFeedback("Horário inválido.");return;}void mutate({operation:"schedule_check",id:c.id,scheduledAt:d.toISOString()});}}>Programar conferência</button></>}
    {c.check?.status==="scheduled"&&<><button type="button" disabled={busy} onClick={()=>void mutate({operation:"check_audience",id:c.id})}>Conferir público no horário</button><button type="button" disabled={busy} onClick={()=>void mutate({operation:"cancel_check",id:c.id})}>Cancelar conferência</button></>}
   </div>}
   {c.check&&<p>Conferência: {({scheduled:"Programada",checked:"Conferida",blocked:"Bloqueada",cancelled:"Cancelada"})[c.check.status]} · {new Date(c.check.scheduledAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}{c.check.status==="checked"?" · "+c.check.eligible+" elegíveis na consulta":""}{c.check.reason?" · "+c.check.reason:""}. Não autoriza envio.</p>}
   <details><summary>Histórico ({c.history.length})</summary>{[...c.history].reverse().map((h,i)=><p key={i}>{eventLabels[h.action]} · {h.actor==="system-campaign-check"?"Automação ProAR":h.actor} · {new Date(h.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}{h.check?.status==="checked"?" · "+h.check.eligible+" elegíveis":h.check?.status==="blocked"?" · Consulta bloqueada":""}</p>)}</details>
  </article>)}
 </div>;
}
