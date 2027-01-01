"use client";
import {useEffect,useState} from "react";
import {Search,RefreshCw,MessageSquare} from "lucide-react";
import type {AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
import type {additionalCrmReview} from "@/lib/chatdesk-crm-channel-review";
import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
import styles from "./workspace.module.css";
import compact from "./CommercialCompact.module.css";

type Account={channel:string;accountNumber?:string;label?:string;conflict?:boolean};
type NumberAccount={channel:AdditionalWhatsAppChannel;accountNumber:string;label?:string};
export type CrmChannelTarget=Pick<NumberAccount,"channel"|"accountNumber">&{phone:string};
type Page=ReturnType<typeof additionalCrmReview>&{hasMore:boolean;nextOffset:number};
const labels:Record<string,string>={contact:"Novo contato",qualified:"Qualificação",draft:"Orçamento em rascunho",sent:"Orçamento enviado",approved:"Orçamento aprovado",converted:"OS aberta",scheduled:"OS agendada",executing:"OS em execução",completed:"OS concluída",invoiced:"OS faturada",paid:"OS paga",closed:"Encerrado"};
const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v);
export function AdditionalCrmReview({companyId,accounts,onOpen}:{companyId:string;accounts:Account[];onOpen:(target:CrmChannelTarget)=>void}){
 const available=accounts.filter((a):a is NumberAccount=>Boolean(["2","3","4"].includes(a.channel)&&a.accountNumber&&!a.conflict));
 const [selected,setSelected]=useState("");
 const account=available.find(a=>a.channel+":"+a.accountNumber===selected);
 return <section aria-label="CRM por número de WhatsApp">
  <div className={styles.crmFilters}><label>Número de atendimento<select aria-label="Número do CRM" value={account?selected:""} onChange={event=>setSelected(event.target.value)}><option value="">Selecione o WhatsApp</option>{available.map(a=><option key={a.channel+":"+a.accountNumber} value={a.channel+":"+a.accountNumber}>{a.label||"WhatsApp"} · {formatWhatsAppNumber(a.accountNumber)}</option>)}</select></label><small>Consulta por número confirmado. Os orçamentos e as OS não são somados entre caixas.</small></div>
  {!available.length?<p role="status">Nenhum número adicional confirmado. Confira as conexões de WhatsApp.</p>:!account?<p>Escolha um número para consultar seu funil.</p>:<ChannelPage key={companyId+":"+selected} companyId={companyId} account={account} onOpen={onOpen}/>}
 </section>;
}
function ChannelPage({companyId,account,onOpen}:{companyId:string;account:NumberAccount;onOpen:(target:CrmChannelTarget)=>void}){
 const [page,setPage]=useState<Page|null>(null),[offsets,setOffsets]=useState([0]),[refresh,setRefresh]=useState(0),[error,setError]=useState(""),[search,setSearch]=useState("");
 const offset=offsets.at(-1)||0;
 useEffect(()=>{
  const controller=new AbortController();let active=true,expired=false;
  setPage(null);setError("");
  const timeout=window.setTimeout(()=>{expired=true;controller.abort();},8000);
  const query=new URLSearchParams({report:"additional",channel:account.channel,account:account.accountNumber,offset:String(offset)});
  void (async()=>{
   try{
    const res=await fetch("/api/atendimento/crm?"+query,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
    const data=await res.json();
    if(!res.ok)throw new Error(data.error||"Consulta indisponível.");
    if(data.companyId!==companyId||data.scope?.channel!==account.channel||data.scope?.accountNumber!==account.accountNumber||!Array.isArray(data.items)||!Number.isSafeInteger(data.nextOffset)||typeof data.hasMore!=="boolean"||!Number.isSafeInteger(data.reviewCount)||(data.hasMore&&data.nextOffset<=offset))throw new Error("Não foi possível confirmar a origem desta consulta.");
    if(active&&!controller.signal.aborted)setPage(data);
   }catch(e){if(active)setError(expired?"A consulta demorou. Tente novamente.":e instanceof Error?e.message:"Consulta indisponível.");}
   finally{window.clearTimeout(timeout);}
  })();
  return()=>{active=false;controller.abort();window.clearTimeout(timeout);};
 },[companyId,account.channel,account.accountNumber,offset,refresh]);
 const visible=(page?.items||[]).filter(i=>[i.customerName,i.phone,i.service,i.source,labels[i.stage]].some(x=>String(x||"").toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR"))));
 const stages=Object.keys(labels).filter(stage=>visible.some(i=>i.stage===stage));
 return <>
  <div className={styles.crmFilters}><label><span><Search size={15}/> Buscar nesta página</span><input aria-label="Buscar no CRM do número" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cliente, telefone ou serviço"/></label><div className={styles.crmCardActions}><button type="button" onClick={()=>setRefresh(v=>v+1)}><RefreshCw size={14}/> Atualizar número</button></div></div>
  {error?<div role="alert" className={styles.crmReadError}>{error} <button type="button" onClick={()=>setRefresh(v=>v+1)}>Tentar novamente</button></div>:!page?<p role="status">Consultando o funil deste número…</p>:<>
  <div className={styles.crmInsights} aria-label="Indicadores da página do número"><article><small>REGISTROS NESTA PÁGINA</small><strong>{visible.length}</strong></article><article><small>EM ANDAMENTO</small><strong>{visible.filter(i=>!["closed","completed","invoiced","paid"].includes(i.stage)).length}</strong></article><article><small>ORÇAMENTOS EM NEGOCIAÇÃO</small><strong>{visible.filter(i=>["sent","approved"].includes(i.stage)).length}</strong></article><article><small>ORIGEM A CONFERIR</small><strong>{page.reviewCount}</strong></article></div>
  <p role="status">Somente registros com origem comprovada neste WhatsApp. {page.hasMore||offset>0?"Consulta paginada; indicadores não representam toda a carteira. ":""}{page.reviewCount>0?"Conversas sem origem comprovada ficam para conferência na caixa de atendimento. ":""}Nenhuma ação altera orçamento ou OS nesta visão.</p>
  {!visible.length&&<p>Nenhum registro confirmado nesta página.</p>}
  <div className={`${styles.crmPipeline} ${compact.pipeline}`} data-pipeline-view="lista" aria-label="Oportunidades deste número">{stages.map(stage=><section key={stage} aria-label={labels[stage]} data-stage-tone={["completed","invoiced","paid","closed"].includes(stage)?"green":["draft","sent"].includes(stage)?"amber":["approved","converted","scheduled","executing"].includes(stage)?"purple":"cyan"}><h3>{labels[stage]} <small>{visible.filter(i=>i.stage===stage).length}</small></h3>{visible.filter(i=>i.stage===stage).map(item=><article key={item.key}><div className={compact.leadHead}><span className={compact.avatar} aria-hidden="true">{item.customerName.trim().slice(0,2).toUpperCase()}</span><div><strong>{item.customerName}</strong><small>{formatWhatsAppNumber(item.phone)} · {account.label||formatWhatsAppNumber(account.accountNumber)}</small></div>{typeof item.value==="number"&&<small className={compact.leadValue}>{money(item.value)}</small>}</div>{item.service&&<small>{item.service}</small>}{item.optOut&&<small>Contato bloqueado para mensagens</small>}{item.budgetId&&<small>Orçamento {item.budgetId}</small>}{item.orderId&&<small>OS {item.orderId}</small>}<div className={compact.leadActions}><button type="button" onClick={()=>onOpen({channel:account.channel,accountNumber:account.accountNumber,phone:item.phone})}><MessageSquare size={14}/> Abrir conversa</button></div></article>)}</section>)}</div>
  <nav className={styles.crmCardActions} aria-label="Páginas do CRM por número"><button type="button" disabled={offsets.length<2} onClick={()=>setOffsets(p=>p.slice(0,-1))}>Anterior</button><span>Página {offsets.length}</span><button type="button" disabled={!page.hasMore} onClick={()=>setOffsets(p=>[...p,page.nextOffset])}>Próxima</button></nav>
 </>}
 </>;
}
