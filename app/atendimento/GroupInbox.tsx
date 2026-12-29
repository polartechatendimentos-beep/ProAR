"use client";
import {useEffect,useState} from "react";
import {ArrowLeft,RefreshCw,Search,UsersRound} from "lucide-react";
import type {InboxWhatsAppChannel} from "@/lib/whatsapp-multi-inbox";
import styles from "./group-inbox.module.css";
type Group={id:string;name:string};
type Message={id:string;at:number;author:string;participant?:string;text:string};
export function GroupInbox({companyId,channel="principal"}:{companyId:string;channel?:InboxWhatsAppChannel}) {
 const [groups,setGroups]=useState<Group[]>([]),[selected,select]=useState(""),[search,setSearch]=useState(""),[revision,refresh]=useState(0);
 const [messages,setMessages]=useState<Message[]>([]),[listState,setListState]=useState("loading"),[threadState,setThreadState]=useState("idle");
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
   .then(async r=>{const d=await r.json();if(!r.ok||!Array.isArray(d.messages))throw Error();if(!controller.signal.aborted){setMessages(d.messages);setThreadState("ready");}})
   .catch(()=>{if(!controller.signal.aborted)setThreadState("error");})
   .finally(()=>window.clearTimeout(timeout));
  return()=>{window.clearTimeout(timeout);controller.abort();};
 },[endpoint,companyId,selected,revision]);
 const group=groups.find(g=>g.id===selected);
 const visible=groups.filter(g=>g.name.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
 return <section className={styles.panel} data-selected={!!selected} aria-label="Grupos de WhatsApp">
   <aside className={styles.list}><header><strong><UsersRound size={18}/> Grupos</strong><button type="button" aria-label="Atualizar grupos" onClick={()=>refresh(r=>r+1)}><RefreshCw size={16}/></button></header>
   <label className={styles.search}><Search size={16}/><input aria-label="Buscar grupo" placeholder="Buscar grupo" value={search} onChange={e=>setSearch(e.target.value)}/></label>
   <div className={styles.scroll}>{listState==="loading"?<p role="status">Carregando grupos…</p>:listState==="error"||listState==="timeout"?<div className={styles.retry}><p role="alert">{listState==="timeout"?"A consulta dos grupos demorou mais que o esperado.":"Não foi possível consultar os grupos. Confira a conexão."}</p><button type="button" onClick={()=>refresh(r=>r+1)}>Tentar novamente</button></div>:visible.length===0?<p>Nenhum grupo encontrado.</p>:visible.map(g=><button type="button" className={styles.group} key={g.id} aria-pressed={selected===g.id} onClick={()=>{if(selected!==g.id){setMessages([]);setThreadState("loading");select(g.id);}}}><span className={styles.avatar}><UsersRound size={18}/></span><strong>{g.name}</strong></button>)}</div></aside>
   <div className={styles.thread}>{selected?<><header><button type="button" className={styles.back} aria-label="Voltar aos grupos" onClick={()=>{select("");setMessages([]);}}><ArrowLeft size={18}/></button><strong>{group?.name||"Grupo selecionado"}</strong><small>Somente leitura</small></header><div className={styles.scroll} role="log">{threadState==="loading"?<p>Carregando mensagens…</p>:threadState==="error"||threadState==="timeout"?<div className={styles.retry}><p role="alert">{threadState==="timeout"?"A consulta das mensagens demorou mais que o esperado.":"Não foi possível consultar as mensagens deste grupo."}</p><button type="button" onClick={()=>refresh(r=>r+1)}>Tentar novamente</button></div>:messages.length===0?<p>Nenhuma mensagem disponível.</p>:messages.map(m=><article key={m.id}><strong>{m.author}{m.participant?" · +"+m.participant:""}</strong><p>{m.text}</p><time>{new Date(m.at*1000).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</time></article>)}</div></>:<div className={styles.empty}><UsersRound size={32}/><strong>Selecione um grupo</strong><p>O histórico fica separado das conversas individuais.</p></div>}</div>
 </section>;
}
