"use client";
import {useEffect,useState} from "react";
import {ArrowLeft,ChevronRight,RefreshCw,Search,UsersRound} from "lucide-react";
import type {InboxWhatsAppChannel} from "@/lib/whatsapp-multi-inbox";
import styles from "./group-inbox.module.css";
type Group={id:string;name:string};
type Message={id:string;at:number;author:string;participant?:string;text:string};
type Preview={id:string;at:number;text:string;author:string};
function groupTime(at:number){const date=new Date(at*1000);return Number.isFinite(date.getTime())?date.toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}):"Data não informada";}
function initials(name:string){const tokens=name.trim().split(/\s+/);return (tokens.length>1?tokens.slice(0,2).map(t=>Array.from(t)[0]||"").join(""):Array.from(tokens[0]||"").slice(0,2).join("")).toLocaleUpperCase("pt-BR")||"G";}
function avatarTone(id:string){return Array.from(id).reduce((n,ch)=>(n+ch.charCodeAt(0))%5,0);}
function groupSearchText(text:string){return text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");}
type GroupInboxProps={companyId:string;channel?:InboxWhatsAppChannel;accountLabel:string};
// Keep the history/preview cache bound to the current tenant and physical number.
export function GroupInbox(props:GroupInboxProps){return <GroupMailbox key={JSON.stringify([props.companyId,props.channel||"principal"])} {...props}/>;}
function GroupMailbox({companyId,channel="principal",accountLabel}:GroupInboxProps) {
 const [groups,setGroups]=useState<Group[]>([]),[selected,select]=useState(""),[search,setSearch]=useState(""),[revision,refresh]=useState(0);
 const [messages,setMessages]=useState<Message[]>([]),[listState,setListState]=useState("loading"),[threadState,setThreadState]=useState("idle");
 const [previews,setPreviews]=useState<Record<string,Preview|null>>({});
 const endpoint="/api/atendimento/grupos?channel="+encodeURIComponent(channel);
 // Do not leave an offline or unresponsive integration displaying an endless spinner.
 useEffect(()=>{
  const controller=new AbortController();
  setListState("loading");setGroups([]);
  const timeout=window.setTimeout(()=>{controller.abort();setListState("timeout");},12000);
  fetch(endpoint,{cache:"no-store",signal:controller.signal,headers:{"X-Proar-Company-ID":companyId}})
   .then(async r=>{const d=await r.json();if(!r.ok||!Array.isArray(d.groups))throw Error();if(!controller.signal.aborted){setGroups(d.groups);setListState("ready");}})
   .catch(()=>{if(!controller.signal.aborted)setListState("error");})
   .finally(()=>window.clearTimeout(timeout));
  return()=>{window.clearTimeout(timeout);controller.abort();};
 },[endpoint,companyId,revision]);
 useEffect(()=>{
  if(!selected){setMessages([]);setThreadState("idle");return;}
  const controller=new AbortController();setMessages([]);setThreadState("loading");
  const timeout=window.setTimeout(()=>{controller.abort();setThreadState("timeout");},12000);
  fetch(endpoint+"&id="+encodeURIComponent(selected),{cache:"no-store",signal:controller.signal,headers:{"X-Proar-Company-ID":companyId}})
   .then(async r=>{const d=await r.json();if(!r.ok||!Array.isArray(d.messages))throw Error();if(!controller.signal.aborted){setMessages(d.messages);setThreadState("ready");const records=d.messages as Message[];const latest=records.reduce<Message|undefined>((max,row)=>!max||row.at>=max.at?row:max,undefined);setPreviews(previous=>({...previous,[selected]:latest?{id:latest.id,at:latest.at,text:latest.text,author:latest.author}:null}));}})
   .catch(()=>{if(!controller.signal.aborted)setThreadState("error");})
   .finally(()=>window.clearTimeout(timeout));
  return()=>{window.clearTimeout(timeout);controller.abort();};
 },[endpoint,companyId,selected,revision]);
 const group=groups.find(g=>g.id===selected);
 const visible=groups.filter(g=>groupSearchText(g.name).includes(groupSearchText(search.trim())));
 return <section className={styles.panel} data-selected={!!selected} aria-label="Grupos de WhatsApp">
   <aside className={styles.list} aria-label="Lista de grupos"><header><div><strong><UsersRound size={18}/> Grupos <span className={styles.count}>{listState==="ready"?visible.length:"—"}</span></strong><small className={styles.accountLabel}>{accountLabel}</small></div><button type="button" aria-label="Atualizar grupos" title="Atualizar grupos" onClick={()=>refresh(r=>r+1)}><RefreshCw size={16}/></button></header>
   <label className={styles.search}><Search size={16} aria-hidden="true"/><input type="search" aria-label="Buscar grupo" placeholder="Buscar grupo pelo nome" value={search} onChange={e=>setSearch(e.target.value)}/></label>
   <div className={styles.scroll}>{listState==="loading"?<p role="status">Carregando grupos…</p>:listState==="error"||listState==="timeout"?<div className={styles.retry}><p role="alert">{listState==="timeout"?"A consulta dos grupos demorou mais que o esperado.":"Não foi possível consultar os grupos. Confira a conexão."}</p><button type="button" onClick={()=>refresh(r=>r+1)}>Tentar novamente</button></div>:visible.length===0?<p>Nenhum grupo encontrado.</p>:visible.map(g=>{const preview=previews[g.id];return <button type="button" className={styles.group} key={g.id} aria-label={g.name} aria-pressed={selected===g.id} onClick={()=>{if(selected!==g.id){setMessages([]);setThreadState("loading");select(g.id);}}}><span className={styles.avatar} data-tone={avatarTone(g.id)} aria-hidden="true">{initials(g.name)}</span><span className={styles.groupInfo}><strong>{g.name}</strong><span className={styles.preview}>{preview?preview.author+": "+preview.text:preview===null?"Nenhuma mensagem disponível":"Abra para consultar o histórico"}</span></span><span className={styles.groupMeta}>{preview&&<time>{groupTime(preview.at)}</time>}<ChevronRight size={16} aria-hidden="true"/></span></button>;})}</div></aside>
   <div className={styles.thread} aria-label="Histórico do grupo">{selected?<><header><button type="button" className={styles.back} aria-label="Voltar aos grupos" onClick={()=>{select("");setMessages([]);}}><ArrowLeft size={18}/></button><div className={styles.threadTitle}><strong>{group?.name||"Grupo selecionado"}</strong><small className={styles.accountLabel}>{accountLabel}</small></div><small className={styles.readOnly}>Somente leitura</small></header><div className={styles.scroll} role="log">{threadState==="loading"?<p>Carregando mensagens…</p>:threadState==="error"||threadState==="timeout"?<div className={styles.retry}><p role="alert">{threadState==="timeout"?"A consulta das mensagens demorou mais que o esperado.":"Não foi possível consultar as mensagens deste grupo."}</p><button type="button" onClick={()=>refresh(r=>r+1)}>Tentar novamente</button></div>:messages.length===0?<p>Nenhuma mensagem disponível.</p>:messages.map(m=><article key={m.id}><strong>{m.author}{m.participant?" · +"+m.participant:""}</strong><p>{m.text}</p><time>{groupTime(m.at)}</time></article>)}</div></>:<div className={styles.empty}><UsersRound size={32}/><strong>Selecione um grupo</strong><p>O histórico fica separado das conversas individuais.</p></div>}</div>
 </section>;
}
