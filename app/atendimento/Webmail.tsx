"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Inbox, Mail, Paperclip, RefreshCw, Search, Sparkles } from "lucide-react";
import styles from "./webmail.module.css";

type Entry = {uid:number; subject:string; from:string; date?:string; unread:boolean};
type Letter = {recipient:string; subject:string; from:string; text:string; attachments:string[]};
type List = {connected:boolean; account?:string; messages?:Entry[]; validity?:string; more?:boolean};
const path = "/api/atendimento/webmail";

export function Webmail({companyId, canWrite, embedded=false}:{companyId:string; canWrite:boolean; embedded?:boolean}) {
  const [list,setList] = useState<List>({connected:false});
  const [search,setSearch] = useState("");
  const [unread,setUnread] = useState(false);
  const [category,setCategory] = useState("");
  const [labels,setLabels] = useState<string[]>([]);
  const [letter,setLetter] = useState<Letter|null>(null);
  const [uid,setUid] = useState(0);
  const [draft,setDraft] = useState("");
  const [status,setStatus] = useState("");
  const [busy,setBusy] = useState(true);
  const [pages,setPages] = useState<number[]>([]);
  const lock = useRef(false);
  const readerTitle = useRef<HTMLHeadingElement>(null);
  const inboxTitle = useRef<HTMLHeadingElement>(null);
  const backToInbox = useRef(false);
  useEffect(()=>{
    if(letter)readerTitle.current?.focus();
    else if(backToInbox.current){backToInbox.current=false;inboxTitle.current?.focus();}
  },[letter]);
  const api = useCallback(async (suffix:string, data?:object) => {
    const response = await fetch(path+suffix,{method:data?"POST":"GET",cache:"no-store",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},...(data?{body:JSON.stringify(data)}:{})});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Falha na consulta.");
    return result;
  },[companyId]);
  async function run(action:()=>Promise<void>) {
    if (lock.current) return;
    lock.current=true; setBusy(true); setStatus("");
    try { await action(); } catch(e) {setStatus(e instanceof Error ? e.message : "Falha na operação.");}
    finally {lock.current=false;setBusy(false);}
  }
  useEffect(()=>{
    let alive=true;
    api("").then(data=>{if(alive)setList(data);}).catch(()=>{if(alive)setStatus("Não foi possível carregar a caixa.");}).finally(()=>{if(alive)setBusy(false);});
    return ()=>{alive=false;};
  },[api]);
  function clearLetter(){setLetter(null);setUid(0);setDraft("");}
  const mayDiscard = () => !draft.trim() || window.confirm("Descartar a resposta em edição?");
  async function refresh(trail:number[]=[]) {
    if (!mayDiscard()) return;
    const params=new URLSearchParams({q:search,unread:unread?"1":"0"});
    if(trail.length){params.set("before",String(trail[trail.length-1]));params.set("validity",list.validity || "");}
    const next:List=await api("?"+params);
    setList(next);setPages(trail);setCategory("");setLabels([]);clearLetter();
  }
  const rows=list.messages || [];
  const visibleCount=rows.filter((_,index)=>!category||labels[index]===category).length;
  return <section className={styles.panel} aria-label="Webmail Locaweb">
    {!embedded && <header><Mail size={19} aria-hidden="true"/><h2>Webmail</h2></header>}
    {!list.connected ? <form onSubmit={event=>{
      event.preventDefault();const form=event.currentTarget,data=new FormData(form);
      void run(async()=>{await api("",{action:"connect",user:data.get("user"),pass:data.get("pass")});form.reset();await refresh();});
    }}><h3>Entrar no webmail da hospedagem</h3><label>E-mail<input name="user" type="email" autoComplete="username" required/></label>
      <label>Senha do e-mail<input name="pass" type="password" autoComplete="current-password" required/></label>
      <button disabled={busy}>Conectar caixa de entrada</button></form> : <>
      <div className={styles.accountBar}><div className={styles.identity}><span className={styles.mailIcon}><Mail size={19} aria-hidden="true"/></span><div><strong>Conta conectada</strong><span>{list.account}</span></div></div><div className={styles.actions}><button disabled={busy} onClick={()=>void run(()=>refresh())}><RefreshCw size={15} aria-hidden="true"/> Atualizar</button>
        <button disabled={busy} onClick={()=>void run(async()=>{if (!mayDiscard()) return;await api("",{action:"disconnect"});setList({connected:false});clearLetter();setLabels([]);setSearch("");setCategory("");setUnread(false);})}>Desconectar conta</button></div></div>
      <form className={styles.filters} onSubmit={event=>{event.preventDefault();void run(()=>refresh());}}>
        <label>Remetente ou assunto<input value={search} onChange={e=>setSearch(e.target.value)} type="search"/></label>
        <label><input type="checkbox" checked={unread} onChange={e=>setUnread(e.target.checked)}/> Somente não lidos</label>
        <button disabled={busy}><Search size={15} aria-hidden="true"/> Filtrar caixa</button></form>
      <div className={styles.tools}><button disabled={busy||!rows.length} onClick={()=>void run(async()=>{
        const data=await api("/assistente",{mode:"classify",messages:rows.map(row=>({subject:row.subject,text:""}))});
        setLabels(data.categories);setCategory("");
      })} className={styles.ai}><Sparkles size={15} aria-hidden="true"/> Classificar assuntos com IA</button>
        {labels.length>0 && <label>Categoria<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todas</option>{[...new Set(labels)].map(value=><option key={value}>{value}</option>)}</select></label>}</div>
      <div className={styles.columns} data-reading={!!letter}><div className={styles.inbox}><h3 ref={inboxTitle} tabIndex={-1}><Inbox size={18} aria-hidden="true"/> Caixa de entrada <small aria-label={visibleCount+" nesta página"}>{visibleCount}</small></h3>
        {!visibleCount && <p>Nenhuma mensagem neste filtro.</p>}
        {rows.map((row,i)=>(!category||labels[i]===category)&&<button className={styles.row} key={row.uid} disabled={busy} aria-pressed={uid===row.uid} onClick={()=>void run(async()=>{
          if(uid===row.uid || !mayDiscard())return;
          const data=await api("?uid="+row.uid+"&validity="+list.validity);
          if(!data.connected) {setList({connected:false});clearLetter();return;}
          setLetter(data);setUid(row.uid);setDraft("");
        })} data-unread={row.unread}><strong>{row.subject}</strong><span>{row.from}</span><small>{row.unread && <b>Não lida</b>}{row.date && new Date(row.date).toLocaleDateString("pt-BR")}{labels[i] && <em>{labels[i]}</em>}</small></button>)}
        <div className={styles.tools}>{pages.length>0&&<button disabled={busy} onClick={()=>void run(()=>refresh(pages.slice(0,-1)))}>Anteriores</button>}
          {list.more&&<button disabled={busy} onClick={()=>void run(()=>refresh([...pages,rows[rows.length-1].uid]))}>Mais antigas</button>}</div></div>
        {letter ? <article className={styles.reader}><button className={styles.back} disabled={busy} onClick={()=>{if(mayDiscard()){backToInbox.current=true;clearLetter();}}}><ArrowLeft size={16} aria-hidden="true"/> Voltar à caixa de entrada</button><h3 ref={readerTitle} tabIndex={-1}>{letter.subject}</h3><p>{letter.from}</p><pre>{letter.text}</pre>
          {letter.attachments.length>0 && <p className={styles.attachments}><Paperclip size={16} aria-hidden="true"/> Anexos: {letter.attachments.join(", ")} · <a href="https://webmail-seguro.com.br/" target="_blank" rel="noreferrer">Abrir webmail da hospedagem</a></p>}
          {canWrite&&<><p>Responder para <strong>{letter.recipient}</strong></p><label>Resposta<textarea rows={6} maxLength={20000} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/></label>
          <div className={styles.tools}><button disabled={busy} onClick={()=>void run(async()=>{
            if (!mayDiscard()) return;
            const data=await api("/assistente",{mode:"draft",messages:[{subject:letter.subject,text:letter.text}]});setDraft(data.draft);
          })} className={styles.ai}><Sparkles size={15} aria-hidden="true"/> Sugerir resposta com IA</button><button disabled={busy||!draft.trim()} onClick={()=>void run(async()=>{
            await api("",{action:"reply",uid,validity:list.validity,text:draft});setDraft("");setStatus("Resposta aceita pela Locaweb.");
          })} className={styles.primary}>Enviar resposta</button></div></>}</article> : <div className={styles.readerEmpty}><Mail size={23} aria-hidden="true"/><strong>Nenhum e-mail selecionado</strong><span>Escolha uma mensagem na caixa de entrada para ler ou responder.</span></div>}</div></>}
    <p role="status">{busy?"Carregando…":status}</p>
  </section>;
}
