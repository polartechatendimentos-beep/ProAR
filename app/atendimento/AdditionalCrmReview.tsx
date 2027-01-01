"use client";
import {useEffect,useState,useRef} from "react";
import {crmAcquisitionSources,acquisitionSource} from "@/lib/crm-acquisition-source";
import {Search,RefreshCw,MessageSquare} from "lucide-react";
import type {AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
import type {additionalCrmReview} from "@/lib/chatdesk-crm-channel-review";
import {formatWhatsAppNumber} from "./useWhatsAppAccounts";
import styles from "./workspace.module.css";
import compact from "./CommercialCompact.module.css";

type Account={channel:string;accountNumber?:string;label?:string;conflict?:boolean};
type NumberAccount={channel:AdditionalWhatsAppChannel;accountNumber:string;label?:string};
export type CrmChannelTarget=Pick<NumberAccount,"channel"|"accountNumber">&{phone:string};
type Page=ReturnType<typeof additionalCrmReview>&{hasMore:boolean;nextOffset:number;stateRevision?:number};
type Item=Page["items"][number];
type Review={item:Item;action:"draft"|"convert"|"source";stateRevision:number;newSource?:string};
const labels:Record<string,string>={contact:"Novo contato",qualified:"Qualificação",draft:"Orçamento em rascunho",sent:"Orçamento enviado",approved:"Orçamento aprovado",converted:"OS aberta",scheduled:"OS agendada",executing:"OS em execução",completed:"OS concluída",invoiced:"OS faturada",paid:"OS paga",closed:"Encerrado"};
const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v);
export function AdditionalCrmReview({companyId,accounts,onOpen}:{companyId:string;accounts:Account[];onOpen:(target:CrmChannelTarget)=>void}){
 const available=accounts.filter((a):a is NumberAccount=>Boolean(["2","3","4"].includes(a.channel)&&a.accountNumber&&!a.conflict));
 const [selected,setSelected]=useState("");
 const [writing,setWriting]=useState(false);
 const account=available.find(a=>a.channel+":"+a.accountNumber===selected);
 return <section aria-label="CRM por número de WhatsApp">
  <div className={styles.crmFilters}><label>Número de atendimento<select aria-label="Número do CRM" disabled={writing} value={account?selected:""} onChange={event=>setSelected(event.target.value)}><option value="">Selecione o WhatsApp</option>{available.map(a=><option key={a.channel+":"+a.accountNumber} value={a.channel+":"+a.accountNumber}>{a.label||"WhatsApp"} · {formatWhatsAppNumber(a.accountNumber)}</option>)}</select></label><small>Consulta por número confirmado. Os orçamentos e as OS não são somados entre caixas.</small></div>
  {!available.length?<p role="status">Nenhum número adicional confirmado. Confira as conexões de WhatsApp.</p>:!account?<p>Escolha um número para consultar seu funil.</p>:<ChannelPage key={companyId+":"+selected} companyId={companyId} account={account} onOpen={onOpen} onWriting={setWriting}/>}
 </section>;
}
function ChannelPage({companyId,account,onOpen,onWriting}:{companyId:string;account:NumberAccount;onOpen:(target:CrmChannelTarget)=>void;onWriting:(value:boolean)=>void}){
 const [page,setPage]=useState<Page|null>(null),[offsets,setOffsets]=useState([0]),[refresh,setRefresh]=useState(0),[error,setError]=useState(""),[search,setSearch]=useState("");
 const [review,setReview]=useState<Review|null>(null),[writing,setWriting]=useState(false),[operationError,setOperationError]=useState(""),[status,setStatus]=useState("");
 const locked=useRef(false),activeWrite=useRef<AbortController|null>(null),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;activeWrite.current?.abort();onWriting(false);};},[onWriting]);
 const offset=offsets.at(-1)||0;
 const openReview=(item:Item,action:Review["action"],newSource?:string)=>{
  if(writing||!page||!Number.isSafeInteger(page.stateRevision)||!Number.isSafeInteger(item.chatRevision)||!item.actionKey||(action==="draft"?!item.canDraft:action==="convert"?!item.canConvert||!item.budgetId:!item.canSource||!crmAcquisitionSources.some(source=>source===newSource)||newSource===item.source))return;
  setOperationError("");setStatus("");setReview({item,action,stateRevision:page.stateRevision!,newSource});
 };
 async function save(){
  if(!review||locked.current||!review.item.actionKey)return;
  const {item,action,stateRevision}=review,controller=new AbortController();activeWrite.current=controller;
  locked.current=true;setWriting(true);onWriting(true);setOperationError("");setStatus("");
  const timeout=window.setTimeout(()=>controller.abort(),20000);
  try{
   const res=await fetch("/api/atendimento/crm/numero",{method:"POST",headers:{"X-Proar-Company-ID":companyId,"Content-Type":"application/json"},signal:controller.signal,body:JSON.stringify({action,channel:account.channel,account:account.accountNumber,phone:item.phone,key:item.actionKey,chatRevision:item.chatRevision,stateRevision,...(action==="convert"?{budgetId:item.budgetId}:action==="source"?{source:review.newSource}:{})})});
   const data=await res.json();
   if(!res.ok||data.saved!==true||data.companyId!==companyId||data.scope?.channel!==account.channel||data.scope?.accountNumber!==account.accountNumber||(action==="source"?(data.phone!==item.phone||data.source!==review.newSource):typeof data.budgetId!=="string"||(action==="convert"&&typeof data.orderId!=="string")))throw new Error(data.error||"O vínculo não foi confirmado.");
   if(mounted.current)setStatus((typeof data.message==="string"?data.message:"Registro confirmado no ProAR.")+(action==="source"?"":data.orderId?" · "+data.orderId:" · "+data.budgetId));
  }catch(e){if(mounted.current)setOperationError(controller.signal.aborted?"A gravação não foi confirmada. Confira a lista antes de repetir.":e instanceof Error?e.message:"Gravação não confirmada.");}
  finally{window.clearTimeout(timeout);locked.current=false;activeWrite.current=null;if(mounted.current){setReview(null);setWriting(false);onWriting(false);setRefresh(v=>v+1);}}
 }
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
  <div className={styles.crmFilters}><label><span><Search size={15}/> Buscar nesta página</span><input aria-label="Buscar no CRM do número" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cliente, telefone ou serviço"/></label><div className={styles.crmCardActions}><button type="button" disabled={writing||Boolean(review)} onClick={()=>setRefresh(v=>v+1)}><RefreshCw size={14}/> Atualizar número</button></div></div>
  {status&&<p role="status">{status}</p>}{operationError&&<div role="alert" className={styles.crmReadError}>{operationError}</div>}
  {error?<div role="alert" className={styles.crmReadError}>{error} <button type="button" onClick={()=>setRefresh(v=>v+1)}>Tentar novamente</button></div>:!page?<p role="status">Consultando o funil deste número…</p>:<>
  <div className={styles.crmInsights} aria-label="Indicadores da página do número"><article><small>REGISTROS NESTA PÁGINA</small><strong>{visible.length}</strong></article><article><small>EM ANDAMENTO</small><strong>{visible.filter(i=>!["closed","completed","invoiced","paid"].includes(i.stage)).length}</strong></article><article><small>ORÇAMENTOS EM NEGOCIAÇÃO</small><strong>{visible.filter(i=>["sent","approved"].includes(i.stage)).length}</strong></article><article><small>ORIGEM A CONFERIR</small><strong>{page.reviewCount}</strong></article></div>
  <p role="status">Somente registros com origem comprovada neste WhatsApp. {page.hasMore||offset>0?"Consulta paginada; indicadores não representam toda a carteira. ":""}{page.reviewCount>0?"Conversas sem origem comprovada ficam para conferência na caixa de atendimento. ":""}Orçamentos e OS só são gravados após sua confirmação, sem envio ou reserva de horário.</p>
  {!visible.length&&<p>Nenhum registro confirmado nesta página.</p>}
  <div className={`${styles.crmPipeline} ${compact.pipeline}`} data-pipeline-view="lista" aria-label="Oportunidades deste número">{stages.map(stage=><section key={stage} aria-label={labels[stage]} data-stage-tone={["completed","invoiced","paid","closed"].includes(stage)?"green":["draft","sent"].includes(stage)?"amber":["approved","converted","scheduled","executing"].includes(stage)?"purple":"cyan"}><h3>{labels[stage]} <small>{visible.filter(i=>i.stage===stage).length}</small></h3>{visible.filter(i=>i.stage===stage).map(item=><article key={item.key}><div className={compact.leadHead}><span className={compact.avatar} aria-hidden="true">{item.customerName.trim().slice(0,2).toUpperCase()}</span><div><strong>{item.customerName}</strong><small>{formatWhatsAppNumber(item.phone)} · {account.label||formatWhatsAppNumber(account.accountNumber)}</small></div>{typeof item.value==="number"&&<small className={compact.leadValue}>{money(item.value)}</small>}</div>{item.service&&<small>{item.service}</small>}{item.optOut&&<small>Contato bloqueado para mensagens</small>}{item.canSource?<label className={styles.crmSource}>Origem do contato<select aria-label="Origem do contato" disabled={writing||Boolean(review)} value={acquisitionSource(item.source)} onChange={e=>openReview(item,"source",e.target.value)}><option disabled>Não informada</option>{crmAcquisitionSources.map(source=><option key={source}>{source}</option>)}</select></label>:<small>Origem do contato: {acquisitionSource(item.source)}</small>}{item.budgetId&&<small>Orçamento {item.budgetId} · Origem registrada: {acquisitionSource(item.acquisitionSource)}</small>}{item.orderId&&<small>OS {item.orderId}</small>}<div className={compact.leadActions}><button type="button" disabled={writing||Boolean(review)} onClick={()=>onOpen({channel:account.channel,accountNumber:account.accountNumber,phone:item.phone})}><MessageSquare size={14}/> Abrir conversa</button>{item.canDraft&&item.actionKey&&Number.isSafeInteger(page.stateRevision)&&<button type="button" disabled={writing||Boolean(review)} onClick={()=>openReview(item,"draft")}>Criar rascunho</button>}{item.canConvert&&item.actionKey&&Number.isSafeInteger(page.stateRevision)&&<button type="button" disabled={writing||Boolean(review)} onClick={()=>openReview(item,"convert")}>Gerar OS aberta</button>}</div>{item.staffQuoteReview&&<small className={styles.crmFollowUpAlert}>Revisar após 48h · conferir aceite pelo link</small>}{item.nextAction&&!item.canDraft&&!item.canConvert&&<small>{item.nextAction}</small>}</article>)}</section>)}</div>
  <nav className={styles.crmCardActions} aria-label="Páginas do CRM por número"><button type="button" disabled={writing||Boolean(review)||offsets.length<2} onClick={()=>setOffsets(p=>p.slice(0,-1))}>Anterior</button><span>Página {offsets.length}</span><button type="button" disabled={writing||Boolean(review)||!page.hasMore} onClick={()=>setOffsets(p=>[...p,page.nextOffset])}>Próxima</button></nav>
 </>}
 {review&&<section className={styles.crmPipelineReview} aria-label="Conferir ação do CRM por número">
  <h3>{review.action==="source"?"Confirmar origem comercial":review.action==="draft"?"Criar rascunho interno":"Abrir OS do orçamento aprovado"}</h3>
  <p><strong>{review.item.customerName}</strong> · {formatWhatsAppNumber(review.item.phone)} · {review.item.service} · {account.label||"WhatsApp"} {formatWhatsAppNumber(account.accountNumber)}</p>
  {review.action==="convert"&&<p>Orçamento {review.item.budgetId}{typeof review.item.value==="number"?" · "+money(review.item.value):""}</p>}
  {review.action==="source"?<p>Origem atual: {acquisitionSource(review.item.source)} · Nova origem: <strong>{review.newSource}</strong>. Vale para próximos orçamentos deste contato neste número. Nenhum orçamento anterior ou mensagem será alterado.</p>:<p>{review.action==="draft"?"O rascunho será salvo sem preço nem envio ao cliente. Complete os itens e valores no ERP.":"A OS será aberta sem data, horário, técnico ou cobrança. Nenhuma mensagem será enviada."}</p>}
  <button type="button" disabled={writing} onClick={()=>void save()}>{writing?"Confirmando no ProAR…":"Confirmar no ProAR"}</button>
  <button type="button" disabled={writing} onClick={()=>setReview(null)}>Cancelar</button>
 </section>}
 </>;
}
