"use client";
import {useEffect,useMemo,useState} from "react";
import {RefreshCw,Search,MessageSquare} from "lucide-react";
import {groupUnifiedCrm,unifiedCrmIndicators,unifiedStaffQuoteReviews,type UnifiedCrmRow,type CrmScanInfo} from "@/lib/chatdesk-crm-unified";
import type {InboxWhatsAppChannel} from "@/lib/whatsapp-multi-inbox";
import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
import styles from "./workspace.module.css";
import compact from "./CommercialCompact.module.css";
type Account={channel:string;accountNumber?:string;label?:string;conflict?:boolean};
type Result={companyId:string;depth:number;channels:CrmScanInfo[];items:UnifiedCrmRow[]};
const labels:Record<string,string>={contact:"Novo contato",qualified:"Qualificação",draft:"Orçamento em rascunho",sent:"Orçamento enviado",approved:"Orçamento aprovado",converted:"OS aberta",scheduled:"OS agendada",executing:"OS em execução",completed:"OS concluída",invoiced:"OS faturada",paid:"OS paga",closed:"Encerrado",review:"Conferir vínculo"};
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
export function UnifiedCrmPipeline({companyId,accounts,onOpen,onNumber,refresh}:{companyId:string;accounts:Account[];onOpen:(target:{channel:InboxWhatsAppChannel;accountNumber:string;phone:string})=>void;onNumber:()=>void;refresh:number}){
 const [depth,setDepth]=useState(2),[sequence,setSequence]=useState(0),[data,setData]=useState<Result|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const [channel,setChannel]=useState("all"),[search,setSearch]=useState(""),[reviewOnly,setReviewOnly]=useState(false);
 useEffect(()=>{
  const abort=new AbortController();let active=true;
  const timer=window.setTimeout(()=>abort.abort(),15000);
  setLoading(true);setError("");setData(null);
  fetch("/api/atendimento/crm?report=unified&depth="+depth,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:abort.signal}).then(async r=>{
   const result=await r.json();
   if(!r.ok||result.companyId!==companyId||result.depth!==depth||!Array.isArray(result.channels)||!Array.isArray(result.items))throw Error(result.error||"Consulta não confirmada.");
   if(active){setData(result);setLoading(false);}
  }).catch(e=>{if(active){setError(abort.signal.aborted?"A consulta demorou. Tente atualizar.":e instanceof Error?e.message:"CRM indisponível.");setLoading(false);}}).finally(()=>window.clearTimeout(timer));
  return()=>{active=false;abort.abort();window.clearTimeout(timer);};
 },[companyId,depth,sequence,refresh]);
 const numberLabel=(ch:string,account:string)=>((accounts.find(a=>a.channel===ch&&a.accountNumber===account&&!a.conflict)?.label)||"WhatsApp")+" · "+formatWhatsAppNumber(account);
 const channelOptions=data?.channels.filter(c=>c.accountNumber&&["complete","partial"].includes(c.state))||[];
 const selected=channel==="all"||channelOptions.some(c=>c.channel+":"+c.accountNumber===channel)?channel:"all";
 const allGroups=useMemo(()=>groupUnifiedCrm(data?.items||[],selected,search),[data,selected,search]);
 const staffReviews=unifiedStaffQuoteReviews(allGroups);
 const groups=reviewOnly?allGroups.filter(group=>unifiedStaffQuoteReviews([group]).length>0):allGroups;
 const stats=unifiedCrmIndicators(groups),stages=[...new Set(groups.map(g=>g.stage))].sort((a,b)=>Object.keys(labels).indexOf(a)-Object.keys(labels).indexOf(b));
 const infos=(data?.channels||[]).filter(c=>c.state!=="unconfigured"&&(selected==="all"||selected===c.channel+":"+c.accountNumber));
 const partial=!channelOptions.length||infos.some(c=>c.state!=="complete"||c.reviewCount>0),review=infos.reduce((sum,c)=>sum+c.reviewCount,0);
 const [view,setView]=useState<"auto"|"lista"|"quadro">("auto");
 return <section aria-label="Funil CRM de todos os canais" className={styles.crmViewBody}>
  <div className={styles.crmFilters}><label>Número do CRM<select aria-label="Canal do funil" value={selected} onChange={e=>setChannel(e.target.value)}><option value="all">Todos os canais</option>{channelOptions.map(c=><option key={c.channel+":"+c.accountNumber} value={c.channel+":"+c.accountNumber}>{numberLabel(c.channel,c.accountNumber!)}</option>)}</select></label><label><span><Search size={14}/> Buscar no funil</span><input aria-label="Buscar em todos os canais" placeholder="Cliente, telefone, serviço ou OS" value={search} onChange={e=>setSearch(e.target.value)}/></label><button type="button" disabled={loading} onClick={()=>setSequence(n=>n+1)}><RefreshCw size={15}/> Atualizar visão</button></div>
  {loading?<p role="status">Consultando os números confirmados da empresa…</p>:error?<div role="alert" className={styles.crmReadError}>{error} <button type="button" onClick={()=>setSequence(n=>n+1)}>Tentar novamente</button></div>:data&&<>
   <p role="status">{!channelOptions.length?"Nenhum número confirmado nesta consulta; não interprete os indicadores como carteira vazia.":partial?"Consulta parcial ou pendente de conferência. Os totais consideram somente os registros com origem comprovada.":"Consulta concluída dos números confirmados no recorte."} {infos.reduce((sum,c)=>sum+c.visibleChats,0)} conversas consultadas. {review>0?review+" com origem a conferir.":""}</p>
   <div className={styles.crmCardActions}>{infos.map(c=><small key={c.channel} title={c.state}>{c.accountNumber?numberLabel(c.channel,c.accountNumber):"WhatsApp "+c.channel} · {c.state==="complete"?"consultado":c.state==="partial"?"parcial":c.state==="conflict"?"número duplicado":"indisponível"}</small>)}</div>
   <div className={styles.crmInsights} aria-label="Indicadores de todos os canais"><article><small>CLIENTES DISTINTOS</small><strong>{stats.customers}</strong></article><article><small>REGISTROS DO FUNIL</small><strong>{stats.total}</strong><span>{stats.review} a conferir</span></article><article><small>ORÇAMENTOS EM NEGOCIAÇÃO</small><strong>{stats.negotiation}</strong></article><article><small>VALOR SEM DUPLICAÇÃO</small><strong>{money(stats.valueCents)}</strong><span>somente valores registrados</span></article></div>
   <details className={styles.crmRecoveryPanel}><summary>Revisão de propostas após 48h · {staffReviews.length} no recorte</summary><p>Propostas com entrega e consentimento comprovados, sem resposta posterior identificada nesta conversa. Antes de contatar, confira se o cliente respondeu pelo link, a validade e a versão vigente. Nenhuma mensagem ou tarefa é criada automaticamente.</p><button type="button" aria-pressed={reviewOnly} onClick={()=>setReviewOnly(value=>!value)}>{reviewOnly?"Ver todas as oportunidades":"Ver propostas para revisão"}</button></details>
   {groups.length===0?<p>Nenhum registro confirmado neste filtro.</p>:<><nav className={compact.layoutSwitch} aria-label="Visualização de todos os canais"><button type="button" aria-pressed={view==="lista"} onClick={()=>setView("lista")}>Lista</button><button type="button" aria-pressed={view==="quadro"} onClick={()=>setView("quadro")}>Quadro</button><button type="button" aria-pressed={view==="auto"} onClick={()=>setView("auto")}>Automático</button></nav><div className={styles.crmPipeline+" "+compact.pipeline} data-pipeline-view={view} aria-label="Oportunidades consolidadas por etapa">{stages.map(stage=><section key={stage} data-stage-tone={stage==="review"?"amber":["completed","invoiced","paid","closed"].includes(stage)?"green":["draft","sent"].includes(stage)?"amber":["approved","converted","scheduled","executing"].includes(stage)?"purple":"cyan"}><h3>{labels[stage]||stage} <small>{groups.filter(g=>g.stage===stage).length}</small></h3>{groups.filter(g=>g.stage===stage).map(g=><article key={g.key}><div className={compact.leadHead}><div><strong>{g.customerName.toLocaleUpperCase("pt-BR")}</strong><small>{g.service||"Contato"}</small></div>{typeof g.value==="number"&&<small className={compact.leadValue}>{money(Math.round(g.value*100))}</small>}</div>{g.possibleDuplicate&&<small>Possível repetição em mais de um número. Confira as solicitações antes de criar outro orçamento.</small>}{g.conflictingRecord&&<small>Vínculo divergente. Valor não contabilizado até conferência.</small>}{unifiedStaffQuoteReviews([g]).length>0&&<small className={styles.crmFollowUpAlert}>Revisar retorno após 48h · confira o aceite pelo link</small>}{g.budgetId&&<a href={"/?tab=orcamento&registro="+encodeURIComponent(g.budgetId)}>Orçamento {g.budgetId}</a>}{g.orderId&&<a href={"/?tab=os&registro="+encodeURIComponent(g.orderId)}>OS {g.orderId}</a>}<div className={styles.crmCardActions}>{[...new Map(g.rows.map(row=>[row.channel+":"+row.accountNumber+":"+row.phone,row])).values()].map(row=><button key={row.channel+":"+row.accountNumber+":"+row.phone} type="button" disabled={!accounts.some(a=>!a.conflict&&a.channel===row.channel&&a.accountNumber===row.accountNumber)} onClick={()=>onOpen(row)}><MessageSquare size={14}/> Abrir {numberLabel(row.channel,row.accountNumber)}</button>)}</div></article>)}</section>)}</div></>}
   {infos.some(c=>c.state==="partial")&&depth<6&&<button type="button" onClick={()=>setDepth(n=>Math.min(6,n+2))}>Consultar mais registros por número</button>}
   <p><small>Esta visão não move, envia ou grava registros. Para criar orçamento ou OS, use a revisão do número exato.</small> <button type="button" onClick={onNumber}>Operações por número</button></p>
  </>}
 </section>;
}
