"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {ArrowLeft, Inbox, Mail, Paperclip, Plus, RefreshCw, Search, Sparkles} from "lucide-react";
import styles from "./webmail.module.css";

type Account={id:string;address:string};
type Entry={uid:number;subject:string;from:string;date?:string;unread:boolean};
type Letter={recipient:string;subject:string;from:string;text:string;attachments:string[]};
type SelectedLetter=Letter&{accountId:string;validity:string;uid:number};
type List={connected:boolean;accountId?:string;accounts?:Account[];marker?:string;validity?:string;messages?:Entry[];more?:boolean};
type Watch={accounts:Account[];markers:{id:string;marker:string|null}[]};
const path="/api/atendimento/webmail";
const empty:List={connected:false};
const interval=55_000;

export function Webmail({companyId,canWrite,expanded,onOpen}:{companyId:string;canWrite:boolean;expanded:boolean;onOpen:()=>void}){
 const [accounts,setAccounts]=useState<Account[]>([]);
 const [list,setList]=useState<List>(empty);
 const [active,setActive]=useState("");
 const [search,setSearch]=useState("");
 const [unread,setUnread]=useState(false);
 const [category,setCategory]=useState("");
 const [labels,setLabels]=useState<Record<number,string>>({});
 const [letter,setLetter]=useState<SelectedLetter|null>(null);
 const [uid,setUid]=useState(0);
 const [draft,setDraft]=useState("");
 const [status,setStatus]=useState("");
 const [sync,setSync]=useState("");
 const [newFor,setNewFor]=useState<string[]>([]);
 const [busy,setBusy]=useState(true);
 const [adding,setAdding]=useState(false);
 const [pages,setPages]=useState<number[]>([]);
 const locked=useRef(false);
 const markers=useRef<Record<string,string>>({});
 const lastPoll=useRef(0);
 const readerTitle=useRef<HTMLHeadingElement>(null);
 const inboxTitle=useRef<HTMLHeadingElement>(null);
 const backToInbox=useRef(false);
 const filter=useRef({q:"",unread:false});
 const api=useCallback(async <T,>(suffix:string,data?:object,signal?:AbortSignal):Promise<T>=>{
   const response=await fetch(path+suffix,{method:data?"POST":"GET",cache:"no-store",signal,headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},...(data?{body:JSON.stringify(data)}:{})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error || "Falha na consulta.");
   return result;
 },[companyId]);
 const fetchBox=useCallback((id:string,trail:number[]=[],validity="",signal?:AbortSignal)=>{
   const params=new URLSearchParams({account:id,q:filter.current.q,unread:filter.current.unread?"1":"0"});
   if(trail.length){params.set("before",String(trail.at(-1)));params.set("validity",validity);}
   return api<List>("?"+params,undefined,signal);
 },[api]);
 const clearLetter=()=>{setLetter(null);setUid(0);setDraft("");};
 const mayDiscard=()=>!draft.trim()||window.confirm("Descartar a resposta em edição?");
 const registerList=(next:List,id:string)=>{
   setList(next);
   if(next.marker)markers.current[id]=next.marker;
   setNewFor(old=>old.filter(key=>key!==id));
 };
 async function run(action:()=>Promise<void>){
   if(locked.current)return;
   locked.current=true;setBusy(true);setStatus("");
   try{await action();}catch(e){setStatus(e instanceof Error?e.message:"Não foi possível concluir.");}
   finally{locked.current=false;setBusy(false);}
 }
 useEffect(()=>{
   const ctrl=new AbortController();
   api<List>("",undefined,ctrl.signal).then(data=>{
     if(ctrl.signal.aborted)return;
     setAccounts(data.accounts||[]);setList(data);setActive(data.accountId||"");
     if(data.accountId&&data.marker)markers.current[data.accountId]=data.marker;
   }).catch(()=>{if(!ctrl.signal.aborted)setStatus("Não foi possível carregar a caixa. Use Atualizar para tentar novamente.");})
     .finally(()=>{if(!ctrl.signal.aborted)setBusy(false);});
   return ()=>ctrl.abort();
 },[api]);
 useEffect(()=>{
   if(!expanded)return;
   if(letter)readerTitle.current?.focus();
   else if(backToInbox.current){backToInbox.current=false;inboxTitle.current?.focus();}
 },[expanded,letter]);
 useEffect(()=>{
   if(!accounts.length||busy)return;
   const ctrl=new AbortController();
   const poll=async()=>{
     if(locked.current||document.visibilityState==="hidden"||Date.now()-lastPoll.current<interval-1000)return;
     lastPoll.current=Date.now();
     try{
       const current=await api<Watch>("?watch=1",undefined,ctrl.signal);
       if(ctrl.signal.aborted||locked.current)return;
       if(current.accounts.map(a=>a.id).join()!==accounts.map(a=>a.id).join())setAccounts(current.accounts);
       if(active&&!current.accounts.some(a=>a.id===active)){
         setSync("A sessão desta conta expirou. Reconecte para continuar.");
         if(!draft.trim()){setList(empty);setLetter(null);setUid(0);setLabels({});setActive("");}
         return;
       }
       for(const entry of current.markers){
         if(!entry.marker)continue;
         const prior=markers.current[entry.id];
         if(prior&&prior!==entry.marker){
           setNewFor(old=>old.includes(entry.id)?old:[...old,entry.id]);
           if(entry.id===active&&!pages.length&&!filter.current.q&&!filter.current.unread){
             try{
               const next=await fetchBox(active,[],undefined,ctrl.signal);
               if(!ctrl.signal.aborted&&!locked.current&&next.connected)setList(next);
             }catch{ /* Keep the last successful inbox and the new-mail indicator. */ }
           }
         }
         if(!ctrl.signal.aborted&&!locked.current)markers.current[entry.id]=entry.marker;
       }
       if(!ctrl.signal.aborted&&!locked.current)setSync(current.markers.some(a=>!a.marker)?"Atualização indisponível em uma ou mais contas. Tentaremos novamente.":"Atualização automática ativa");
     }catch{if(!ctrl.signal.aborted)setSync("Sem atualização no momento. Tentaremos novamente.");}
   };
   const timer=window.setInterval(()=>void poll(),interval);
   window.addEventListener("focus",poll);
   return ()=>{ctrl.abort();window.clearInterval(timer);window.removeEventListener("focus",poll);};
 },[api,accounts,active,pages.length,fetchBox,busy,draft]);

 async function openAccount(id:string){
   filter.current={q:"",unread:false};setSearch("");setUnread(false);
   const next=await fetchBox(id);
   setAccounts(next.accounts||[]);
   if(!next.connected){setActive("");setList(empty);clearLetter();setStatus("Reconecte a conta para continuar.");return;}
   setActive(id);setPages([]);setCategory("");setLabels({});clearLetter();registerList(next,id);setSync("");
 }
 async function refresh(trail:number[]=[]){
   if(!active){
     const data=await api<List>("");
     setAccounts(data.accounts||[]);setActive(data.accountId||"");registerList(data,data.accountId||"");return;
   }
   const next=await fetchBox(active,trail,list.validity);
   setAccounts(next.accounts||[]);setPages(trail);registerList(next,active);
   if(!next.connected){setActive("");clearLetter();setStatus("Reconecte a conta para continuar.");}
 }
 const openLetter=(row:Entry)=>void run(async()=>{
   if(uid===row.uid||!mayDiscard())return;
   const params=new URLSearchParams({account:active,uid:String(row.uid),validity:list.validity||""});
   const data=await api<Letter&{connected:boolean}>("?"+params);
   if(!data.connected){setStatus("Reconecte a conta para ler esta mensagem.");return;}
   setLetter({...data,accountId:active,validity:list.validity||"",uid:row.uid});setUid(row.uid);setDraft("");
 });
 const rows=list.messages||[];
 const highlighted=rows.filter(row=>!category||labels[row.uid]===category);
 const account=accounts.find(a=>a.id===active);
 const showForm=adding||(!accounts.length&&!busy);
 return <section className={styles.livePanel} aria-label="Webmail Locaweb" data-expanded={expanded}>
   <header className={styles.liveHeader}>
     <span className={styles.mailIcon}><Mail size={20} aria-hidden="true"/></span>
     <div><h2>E-mail</h2><p>{accounts.length?`${accounts.length} ${accounts.length===1?"conta conectada":"contas conectadas"}`:"Webmail da hospedagem"}</p></div>
     {expanded?<button type="button" className={styles.primary} disabled={busy||accounts.length>=4} onClick={()=>setAdding(v=>!v)}><Plus size={15} aria-hidden="true"/>{adding?"Fechar cadastro":"Adicionar conta"}</button>
       :<button type="button" onClick={onOpen}>Abrir caixa {newFor.length>0&&<span className={styles.newFlag}>Novos</span>}</button>}
   </header>
   {!expanded ? <div className={styles.dock}>
     {account&&<b className={styles.address}>{account.address}</b>}
     {rows.slice(0,3).map(row=><button key={row.uid} type="button" className={styles.dockRow} onClick={()=>{onOpen();openLetter(row);}}><span>{row.subject}</span>{row.unread&&<b>Não lida</b>}</button>)}
     {!rows.length&&<small>{busy?"Carregando…":account?"Nenhuma mensagem nesta caixa.":"Abra a caixa para conectar sua conta."}</small>}
     <small>{sync||(accounts.length?"Atualiza com a Central aberta.":"")}</small>
   </div>:<>
     <div className={styles.accountBar}>
       {accounts.map(a=><button type="button" className={styles.account} key={a.id} aria-pressed={a.id===active} disabled={busy} onClick={()=>{if(a.id!==active&&mayDiscard())void run(()=>openAccount(a.id));}}><Inbox size={15} aria-hidden="true"/><span>{a.address}</span>{newFor.includes(a.id)&&<b className={styles.newFlag}>Novos</b>}</button>)}
       <button disabled={busy} onClick={()=>void run(()=>refresh())}><RefreshCw size={15} aria-hidden="true"/> Atualizar</button>
     </div>
     {showForm&&<form className={styles.connect} onSubmit={event=>{
       event.preventDefault();if(!mayDiscard())return;
       const form=event.currentTarget,data=new FormData(form);
       void run(async()=>{const result=await api<{accountId:string}>("",{action:"connect",user:data.get("user"),pass:data.get("pass")});form.reset();setAdding(false);await openAccount(result.accountId);});
     }}><h3>Conectar conta da hospedagem</h3><label>E-mail<input name="user" type="email" autoComplete="username" required maxLength={254}/></label><label>Senha do e-mail<input name="pass" type="password" autoComplete="current-password" required maxLength={512}/></label><button className={styles.primary} disabled={busy}>Conectar caixa de entrada</button></form>}
     {(!account&&letter&&draft.trim())&&<div className={styles.connect}><p>Sessão expirada. Copie sua resposta antes de reconectar ou trocar de conta.</p><label>Rascunho<textarea readOnly value={draft}/></label></div>}
     {list.connected&&account&&<div className={styles.columns} data-reading={!!letter}>
       <div className={styles.inbox}>
         <h3 ref={inboxTitle} tabIndex={-1}><Inbox size={18} aria-hidden="true"/> Caixa de entrada <small aria-label={highlighted.length+" nesta página"}>{highlighted.length}</small></h3>
         <form className={styles.filters} onSubmit={event=>{event.preventDefault();void run(async()=>{filter.current={q:search,unread};setCategory("");await refresh();});}}>
           <label>Remetente ou assunto<input value={search} onChange={e=>setSearch(e.target.value)} type="search"/></label>
           <label><input type="checkbox" checked={unread} onChange={e=>setUnread(e.target.checked)}/> Somente não lidos</label>
           <button disabled={busy}><Search size={15} aria-hidden="true"/> Filtrar</button>
         </form>
         <div className={styles.tools}><button className={styles.ai} disabled={busy||!rows.length} onClick={()=>void run(async()=>{
           const data=await api<{categories:string[]}>("/assistente",{mode:"classify",messages:rows.map(row=>({subject:row.subject,text:""}))});
           setLabels(Object.fromEntries(rows.map((row,i)=>[row.uid,data.categories[i]])));setCategory("");
         })}><Sparkles size={15} aria-hidden="true"/> Classificar assuntos com IA</button>
         {Object.keys(labels).length>0&&<label>Categoria<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todas</option>{[...new Set(Object.values(labels))].map(value=><option key={value}>{value}</option>)}</select></label>}</div>
         {!highlighted.length&&<p>Nenhuma mensagem neste filtro.</p>}
         <div className={styles.rows}>{highlighted.map(row=><button className={styles.row} key={row.uid} disabled={busy} aria-pressed={uid===row.uid} onClick={()=>openLetter(row)} data-unread={row.unread}><strong>{row.subject}</strong><span>{row.from}</span><small>{row.unread&&<b>Não lida</b>}{row.date&&new Date(row.date).toLocaleDateString("pt-BR")}{labels[row.uid]&&<em>{labels[row.uid]}</em>}</small></button>)}</div>
         <div className={styles.tools}>{pages.length>0&&<button disabled={busy} onClick={()=>void run(()=>refresh(pages.slice(0,-1)))}>Anteriores</button>}{list.more&&rows.length>0&&<button disabled={busy} onClick={()=>void run(()=>refresh([...pages,rows.at(-1)!.uid]))}>Mais antigas</button>}</div>
       </div>
       {letter?<article className={styles.reader}><button className={styles.back} disabled={busy} onClick={()=>{if(mayDiscard()){backToInbox.current=true;clearLetter();}}}><ArrowLeft size={16} aria-hidden="true"/> Voltar à caixa de entrada</button><h3 ref={readerTitle} tabIndex={-1}>{letter.subject}</h3><p>{letter.from}</p><pre>{letter.text}</pre>
         {letter.attachments.length>0&&<p className={styles.attachments}><Paperclip size={16} aria-hidden="true"/> Anexos: {letter.attachments.join(", ")} · <a href="https://webmail-seguro.com.br/" target="_blank" rel="noreferrer">Abrir webmail da hospedagem</a></p>}
         {canWrite&&<><p>De <strong>{account.address}</strong> para <strong>{letter.recipient}</strong></p><label>Resposta<textarea rows={6} maxLength={20000} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/></label>
         <div className={styles.tools}><button className={styles.ai} disabled={busy} onClick={()=>void run(async()=>{
           if(!mayDiscard())return;
           const data=await api<{draft:string}>("/assistente",{mode:"draft",messages:[{subject:letter.subject,text:letter.text}]});setDraft(data.draft);
         })}><Sparkles size={15} aria-hidden="true"/> Sugerir resposta com IA</button><button className={styles.primary} disabled={busy||!draft.trim()} onClick={()=>void run(async()=>{
           await api("",{action:"reply",account:letter.accountId,uid:letter.uid,validity:letter.validity,text:draft});setDraft("");setStatus("Resposta aceita pela Locaweb.");
         })}>Enviar resposta</button></div></>}
       </article>:<div className={styles.readerEmpty}><Mail size={26} aria-hidden="true"/><strong>Selecione um e-mail para ler ou responder</strong></div>}
     </div>}
     <footer className={styles.liveFooter}>
       <span role="status">{busy?"Carregando…":status||sync||(accounts.length?"Atualiza com a Central aberta.":"")}</span>
       {account&&<button disabled={busy} onClick={()=>{if(mayDiscard())void run(async()=>{
         const result=await api<{accounts:Account[]}>("",{action:"disconnect",account:active});
         setAccounts(result.accounts);setList(empty);clearLetter();setActive("");delete markers.current[active];
         if(result.accounts.length)await openAccount(result.accounts[0].id);
       });}}>Desconectar esta conta</button>}
     </footer>
   </>}
 </section>;
}
