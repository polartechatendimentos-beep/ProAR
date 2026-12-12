"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {ArrowLeft, Inbox, Mail, Paperclip, Plus, RefreshCw, Search, Sparkles} from "lucide-react";
import styles from "./webmail.module.css";
import {evaluateMailFlow,type MailFlowsConfig} from "@/lib/webmail-flows";
import {mailFlowConfig,WebmailFlowEditor} from "./WebmailFlows";
import type { MailInbox, MailPreview } from "@/lib/chatdesk-inbox";
import {webmailPalette,type MailPalette} from "@/lib/webmail-palette";
import { webmailResponseTemplates, type WebmailContext } from "@/lib/webmail-sales";

type Account={id:string;address:string};
type Entry={uid:number;subject:string;from:string;date?:string;unread:boolean};
type Letter={automatic?:boolean;recipient:string;subject:string;from:string;text:string;attachments:string[]};
export type MailSelection={accountId:string;validity:string;uid:number};
type SelectedLetter=Letter&MailSelection;
type List={connected:boolean;accountId?:string;accounts?:Account[];marker?:string;validity?:string;messages?:Entry[];more?:boolean};
type Watch={accounts:Account[];markers:{id:string;marker:string|null}[];inbox:MailInbox};
export type MailRequest={item:MailPreview;requestId:number};
const path="/api/atendimento/webmail";
const empty:List={connected:false};
const interval=55_000;

export function Webmail({companyId,companyName,operator,canWrite,admin,expanded,fullMailbox,onMailboxView,onOpen,onInbox,request,onSelection,onPalette}:{companyId:string;companyName:string;operator:string;canWrite:boolean;admin:boolean;expanded:boolean;fullMailbox:boolean;onMailboxView:(full:boolean)=>void;onOpen:()=>void;onInbox:(snapshot:MailInbox)=>void;request:MailRequest|null;onSelection:(selection:MailSelection|null)=>void;onPalette:(palette:MailPalette)=>void}){
 const [config,setConfig]=useState<MailFlowsConfig|null>(null);
 const [flowError,setFlowError]=useState("");
 const [flowRetry,setFlowRetry]=useState(0);
 useEffect(()=>{
   if(!expanded)return;
   const controller=new AbortController();
   mailFlowConfig(companyId,controller.signal).then(data=>{
     if(!controller.signal.aborted){setConfig(data);setFlowError("");}
   }).catch(()=>{
     if(!controller.signal.aborted){setConfig(null);setFlowError("Os fluxos estão indisponíveis. Você ainda pode responder normalmente.");}
   });
   return ()=>controller.abort();
 },[companyId,expanded,flowRetry]);
 const [accounts,setAccounts]=useState<Account[]>([]);
 const [accountsLoaded,setAccountsLoaded]=useState(false);
 const palette=useMemo(()=>webmailPalette(accounts),[accounts]);
 useEffect(()=>onPalette(palette),[onPalette,palette]);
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
 const [crmContext,setCrmContext]=useState<WebmailContext|null>(null);
 const [followups,setFollowups]=useState<string[]>([]);
 const [onlyFollowup,setOnlyFollowup]=useState(false);
 const [template,setTemplate]=useState("");
 const storageKey="proar-mail-followups:"+JSON.stringify([companyId,operator]);
 useEffect(()=>{
   try{const values:unknown=JSON.parse(localStorage.getItem(storageKey)||"[]");
     if(Array.isArray(values))setFollowups(values.filter(v=>typeof v==="string"&&/^[a-f0-9]{24}:\d+:\d+$/.test(v)).slice(0,300));
   }catch{/* Storage may be unavailable. */}
 },[storageKey]);
 const followupKey=(account:string,validity:string,uid:number)=>account+":"+validity+":"+uid;
 const saveFollowup=(key:string)=>{
   const next=followups.includes(key)?followups.filter(item=>item!==key):[key,...followups].slice(0,300);
   try{localStorage.setItem(storageKey,JSON.stringify(next));setFollowups(next);}
   catch{setStatus("Não foi possível salvar o retorno neste navegador.");}
 };

 const locked=useRef(false);
 const markers=useRef<Record<string,string>>({});
 const lastPoll=useRef(0);
 const openedRequest=useRef(0);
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
 const clearLetter=()=>{setLetter(null);setUid(0);setDraft("");setCrmContext(null);setTemplate("");};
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
   api<{accounts:Account[]}>("?accounts=1",undefined,ctrl.signal).then(async snapshot=>{
     if(ctrl.signal.aborted)return;
     if(!Array.isArray(snapshot.accounts))throw new Error("Lista de contas inválida.");
     setAccounts(snapshot.accounts);setAccountsLoaded(true);
     if(!snapshot.accounts.length){onInbox({items:[],connected:0,unavailable:0});return;}
     setActive(snapshot.accounts[0].id);
     const data=await api<List>("?account="+encodeURIComponent(snapshot.accounts[0].id),undefined,ctrl.signal);
     if(ctrl.signal.aborted)return;
     setAccounts(data.accounts||[]);setList(data);setActive(data.accountId||"");
     if(data.accountId&&data.marker)markers.current[data.accountId]=data.marker;
   }).catch(e=>{if(!ctrl.signal.aborted)setStatus(e instanceof Error?e.message:"Não foi possível carregar a caixa. Use Atualizar para tentar novamente.");})
     .finally(()=>{if(!ctrl.signal.aborted)setBusy(false);});
   return ()=>ctrl.abort();
 },[api,onInbox]);
 useEffect(()=>{
   onSelection(letter?{accountId:letter.accountId,validity:letter.validity,uid:letter.uid}:null);
   if(!expanded)return;
   if(letter)readerTitle.current?.focus();
   else if(backToInbox.current){backToInbox.current=false;inboxTitle.current?.focus();}
 },[expanded,letter,onSelection]);
 useEffect(()=>{
   if(!accounts.length||busy)return;
   const ctrl=new AbortController();
   const poll=async()=>{
     if(locked.current||document.visibilityState==="hidden"||Date.now()-lastPoll.current<interval-1000)return;
     lastPoll.current=Date.now();
     try{
       const current=await api<Watch>("?watch=1",undefined,ctrl.signal);
       if(ctrl.signal.aborted||locked.current)return;
       onInbox({...current.inbox,markers:current.markers});
       if(current.accounts.map(a=>a.id).join()!==accounts.map(a=>a.id).join())setAccounts(current.accounts);
       if(active&&!current.accounts.some(a=>a.id===active)){
         setSync("Esta conta não está mais na lista salva. Atualize para conferir.");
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
   void poll();
   const timer=window.setInterval(()=>void poll(),interval);
   window.addEventListener("focus",poll);
   return ()=>{ctrl.abort();window.clearInterval(timer);window.removeEventListener("focus",poll);};
 },[api,accounts,active,pages.length,fetchBox,busy,draft,onInbox]);

 async function openAccount(id:string){
   filter.current={q:"",unread:false};setSearch("");setUnread(false);
   const next=await fetchBox(id);
   setAccounts(next.accounts||[]);
   if(!next.connected){setActive("");setList(empty);clearLetter();setStatus("Reconecte a conta para continuar.");return;}
   setActive(id);setPages([]);setCategory("");setLabels({});clearLetter();registerList(next,id);setSync("");
 }
 async function refresh(trail:number[]=[]){
   if(!active){
     const snapshot=await api<{accounts:Account[]}>("?accounts=1");
     if(!Array.isArray(snapshot.accounts))throw new Error("Lista de contas inválida.");
     setAccounts(snapshot.accounts);setAccountsLoaded(true);
     if(snapshot.accounts.length)await openAccount(snapshot.accounts[0].id);
     else{setList(empty);setActive("");}
     return;
   }
   const next=await fetchBox(active,trail,list.validity);
   setAccounts(next.accounts||[]);setPages(trail);registerList(next,active);
   if(!next.connected){setActive("");clearLetter();setStatus("Reconecte a conta para continuar.");}
 }
 useEffect(()=>{
   if(!request||busy||openedRequest.current===request.requestId||locked.current)return;
   openedRequest.current=request.requestId;
   if(draft.trim()&&!window.confirm("Descartar a resposta em edição para abrir outro e-mail?"))return;
   const {item}=request;
   const ctrl=new AbortController();
   locked.current=true;
   const query=new URLSearchParams({account:item.accountId,uid:String(item.uid),validity:item.validity});
   Promise.all([api<List>("?account="+encodeURIComponent(item.accountId),undefined,ctrl.signal),api<Letter&{connected:boolean}>("?"+query,undefined,ctrl.signal)]).then(([next,data])=>{
     if(ctrl.signal.aborted)return;
     if(!next.connected||!data.connected||next.validity!==item.validity){setStatus("A caixa mudou ou a sessão expirou. Atualize e tente novamente.");return;}
     filter.current={q:"",unread:false};setSearch("");setUnread(false);setCategory("");setLabels({});setPages([]);
     setAccounts(next.accounts||[]);setActive(item.accountId);setList(next);setUid(item.uid);
     setLetter({...data,accountId:item.accountId,validity:item.validity,uid:item.uid});setDraft("");setCrmContext(null);setTemplate("");setStatus("");
   }).catch(e=>{if(!ctrl.signal.aborted)setStatus(e instanceof Error?e.message:"Não foi possível abrir este e-mail.");})
     .finally(()=>{if(!ctrl.signal.aborted)locked.current=false;});
   return ()=>{ctrl.abort();locked.current=false;};
 },[api,busy,draft,request]);
 const openLetter=(row:Entry)=>void run(async()=>{
   if(uid===row.uid&&letter?.accountId===active){onMailboxView(false);return;}
   if(!mayDiscard())return;
   const params=new URLSearchParams({account:active,uid:String(row.uid),validity:list.validity||""});
   const data=await api<Letter&{connected:boolean}>("?"+params);
   if(!data.connected){setStatus("Reconecte a conta para ler esta mensagem.");return;}
   setLetter({...data,accountId:active,validity:list.validity||"",uid:row.uid});setUid(row.uid);setDraft("");setCrmContext(null);setTemplate("");onMailboxView(false);
 });
 const rows=list.messages||[];
 const highlighted=rows.filter(row=>(!category||labels[row.uid]===category)&&(!onlyFollowup||followups.includes(followupKey(active,list.validity||"",row.uid))));
 const account=accounts.find(a=>a.id===active);
 const showForm=accountsLoaded&&(adding||(!accounts.length&&!busy));
 const flowSuggestion=letter&&config?evaluateMailFlow(config.rules,letter,companyName):null;

 return <section className={styles.livePanel} aria-label="Webmail Locaweb" data-mail-tone={expanded?palette[active]:undefined} data-expanded={expanded}>
   <header className={styles.liveHeader}>
     <span className={styles.mailIcon}><Mail size={20} aria-hidden="true"/></span>
     <div><h2>E-mail</h2><p>{accounts.length?`${accounts.length} ${accounts.length===1?"conta conectada":"contas conectadas"}`:accountsLoaded?"Nenhuma conta cadastrada":"Consultando contas salvas"}</p></div>
     {expanded?<button type="button" className={styles.primary} disabled={busy||!accountsLoaded||accounts.length>=4} onClick={()=>setAdding(v=>!v)}><Plus size={15} aria-hidden="true"/>{adding?"Fechar cadastro":"Adicionar conta"}</button>
       :<button type="button" onClick={onOpen}>Abrir caixa {newFor.length>0&&<span className={styles.newFlag}>Novos</span>}</button>}
   </header>
   {!expanded ? <div className={styles.dockStatus}><small>{busy?"Carregando…":sync||(accounts.length?"Atualiza com a Central aberta.":"Conecte sua caixa para ver e-mails na fila.")}</small></div>:<>
     <div className={styles.accountBar}>
       {accounts.map(a=><button type="button" className={styles.account} key={a.id} data-mail-tone={palette[a.id]} title={a.address} aria-label={a.address} aria-pressed={a.id===active} disabled={busy} onClick={()=>{if((a.id!==active||!list.connected)&&mayDiscard())void run(()=>openAccount(a.id));}}><Inbox size={15} aria-hidden="true"/><span>{a.address.split("@")[0]}</span>{newFor.includes(a.id)&&<b className={styles.newFlag}>Novos</b>}</button>)}
       <button disabled={busy} onClick={()=>void run(()=>refresh())}><RefreshCw size={15} aria-hidden="true"/> Atualizar</button>
     </div>
     {status&&<p className={styles.flowError} role="status">{status}</p>}
     {!accountsLoaded&&!busy&&<p role="status">Não foi possível confirmar as contas salvas. Use Atualizar; não é necessário recadastrar antes da conferência.</p>}
     {admin&&config&&<WebmailFlowEditor config={config} companyId={companyId} companyName={companyName} onSave={setConfig}/>}
     {flowError&&<p className={styles.flowError} role="status">{flowError} <button type="button" onClick={()=>setFlowRetry(n=>n+1)}>Recarregar fluxos</button></p>}
     {showForm&&<form className={styles.connect} onSubmit={event=>{
       event.preventDefault();if(!mayDiscard())return;
       const form=event.currentTarget,data=new FormData(form);
       void run(async()=>{const result=await api<{accountId:string;accounts:Account[]}>("",{action:"connect",user:data.get("user"),pass:data.get("pass")});setAccounts(result.accounts);setAccountsLoaded(true);form.reset();setAdding(false);setActive(result.accountId);setList(empty);await openAccount(result.accountId);});
     }}><h3>Conectar conta da hospedagem</h3><small>As credenciais são guardadas criptografadas no servidor, vinculadas à sua empresa e usuário do ProAR.</small><label>E-mail<input name="user" type="email" autoComplete="username" required maxLength={254}/></label><label>Senha do e-mail<input name="pass" type="password" autoComplete="current-password" required maxLength={512}/></label><button className={styles.primary} disabled={busy}>Conectar caixa de entrada</button></form>}
     {(!account&&letter&&draft.trim())&&<div className={styles.connect}><p>Sessão expirada. Copie sua resposta antes de reconectar ou trocar de conta.</p><label>Rascunho<textarea readOnly value={draft}/></label></div>}
     {list.connected&&account&&<div className={styles.mailViewBar}><span><b>{account.address}</b><small>{fullMailbox?"Caixa completa":"Leitura"}</small></span><button type="button" aria-pressed={fullMailbox} onClick={()=>onMailboxView(!fullMailbox)}>{fullMailbox?"Voltar à leitura":"Caixa completa"}</button></div>}
     {list.connected&&account&&<div className={styles.columns} data-reading={!!letter} data-full={fullMailbox}>
       <div className={styles.inbox}>
         <h3 ref={inboxTitle} tabIndex={-1}><Inbox size={18} aria-hidden="true"/> Caixa de entrada <small aria-label={highlighted.length+" nesta página"}>{highlighted.length}</small></h3>
         <form className={styles.filters} onSubmit={event=>{event.preventDefault();void run(async()=>{filter.current={q:search,unread};setCategory("");await refresh();});}}>
           <label>Remetente ou assunto<input value={search} onChange={e=>setSearch(e.target.value)} type="search"/></label>
           <label><input type="checkbox" checked={unread} onChange={e=>setUnread(e.target.checked)}/> Somente não lidos</label>
           <button disabled={busy}><Search size={15} aria-hidden="true"/> Filtrar</button>
         </form>
         <div className={styles.tools}><button type="button" aria-pressed={onlyFollowup} disabled={busy} onClick={()=>setOnlyFollowup(v=>!v)}>Precisa de retorno</button><button className={styles.ai} disabled={busy||!rows.length} onClick={()=>void run(async()=>{
           const data=await api<{categories:string[]}>("/assistente",{mode:"classify",messages:rows.map(row=>({subject:row.subject,text:""}))});
           setLabels(Object.fromEntries(rows.map((row,i)=>[row.uid,data.categories[i]])));setCategory("");
         })}><Sparkles size={15} aria-hidden="true"/> Classificar assuntos com IA</button>
         {Object.keys(labels).length>0&&<label>Categoria<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todas</option>{[...new Set(Object.values(labels))].map(value=><option key={value}>{value}</option>)}</select></label>}</div>
         {!highlighted.length&&<p>Nenhuma mensagem neste filtro.</p>}
         <div className={styles.rows}>{highlighted.map(row=><button className={styles.row} key={row.uid} disabled={busy} aria-pressed={uid===row.uid} onClick={()=>openLetter(row)} data-unread={row.unread}><strong>{row.subject}</strong><span>{row.from}</span><small>{row.unread&&<b>Não lida</b>}{followups.includes(followupKey(active,list.validity||"",row.uid))&&<em>Retorno</em>}{row.date&&<time dateTime={row.date}>{new Date(row.date).toLocaleDateString("pt-BR")}</time>}{labels[row.uid]&&<em>{labels[row.uid]}</em>}</small></button>)}</div>
         <div className={styles.tools}>{pages.length>0&&<button disabled={busy} onClick={()=>void run(()=>refresh(pages.slice(0,-1)))}>Anteriores</button>}{list.more&&rows.length>0&&<button disabled={busy} onClick={()=>void run(()=>refresh([...pages,rows.at(-1)!.uid]))}>Mais antigas</button>}</div>
       </div>
       {letter?<article className={styles.reader}><button className={styles.back} disabled={busy} onClick={()=>{if(mayDiscard()){backToInbox.current=true;clearLetter();onMailboxView(true);}}}><ArrowLeft size={16} aria-hidden="true"/> Voltar à caixa de entrada</button><header className={styles.readerHead}><h3 ref={readerTitle} tabIndex={-1}>{letter.subject}</h3><dl className={styles.readerPeople}><div><dt>De</dt><dd>{letter.from}</dd></div><div><dt>Caixa</dt><dd>{account.address}</dd></div></dl></header><pre className={styles.messageBody}>{letter.text}</pre>
         {letter.attachments.length>0&&<p className={styles.attachments}><Paperclip size={16} aria-hidden="true"/> Anexos: {letter.attachments.join(", ")} · <a href="https://webmail-seguro.com.br/" target="_blank" rel="noreferrer">Abrir webmail da hospedagem</a></p>}
         <details className={styles.salesContext}>
           <summary>Acompanhamento comercial</summary>
           <div className={styles.tools}>
             <button aria-pressed={followups.includes(followupKey(letter.accountId,letter.validity,letter.uid))} onClick={()=>saveFollowup(followupKey(letter.accountId,letter.validity,letter.uid))}>{followups.includes(followupKey(letter.accountId,letter.validity,letter.uid))?"Concluir retorno":"Marcar para retorno"}</button>
             <button disabled={busy} onClick={()=>void run(async()=>{
               const q=new URLSearchParams({account:letter.accountId,validity:letter.validity,uid:String(letter.uid),context:"1"});
               setCrmContext(await api<WebmailContext>("?"+q));
             })}>Localizar cliente no ProAR</button>
           </div>
           <small>Marcações ficam neste navegador. Nenhum e-mail é enviado automaticamente.</small>
           {crmContext?.kind==="matched"&&<div className={styles.contextResult}><strong>{crmContext.customer.name}</strong><small>Cadastro {crmContext.customer.id}</small>
             {crmContext.orders.length>0&&<ul>{crmContext.orders.map(o=><li key={o.id}>OS {o.id} · {o.status}</li>)}</ul>}</div>}
           {crmContext?.kind==="none"&&<p>Nenhum cliente encontrado com o e-mail do remetente.</p>}
           {crmContext?.kind==="ambiguous"&&<p>Mais de um cadastro tem esse e-mail. Confira o cliente no ProAR antes de associar.</p>}
         </details>
         {canWrite&&<section className={styles.replyCard} aria-label="Responder e-mail"><h4>Responder e-mail</h4>
         {flowSuggestion&&<div className={styles.flowResult} data-kind={flowSuggestion.kind} aria-label="Sugestão do fluxo">
           <strong>{flowSuggestion.title}{flowSuggestion.team?" · "+flowSuggestion.team:""}</strong>
           <span>{flowSuggestion.kind==="draft"?"Foi encontrado um rascunho para revisar.":flowSuggestion.reason}</span>
           {flowSuggestion.kind==="draft"&&<button type="button" disabled={busy} onClick={()=>{if(mayDiscard())setDraft(flowSuggestion.text);}}>Usar rascunho do fluxo</button>}
         </div>}
         <p>De <strong>{account.address}</strong> para <strong>{letter.recipient}</strong></p><label>Resposta<textarea rows={6} maxLength={20000} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/></label>
         <div className={styles.tools}>
         <label>Modelo de resposta<select value={template} onChange={event=>setTemplate(event.target.value)}><option value="">Escolha um modelo</option>{webmailResponseTemplates.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label><button disabled={busy||!template} onClick={()=>{const selected=webmailResponseTemplates.find(t=>t.id===template);if(selected&&mayDiscard())setDraft(selected.text);}}>Usar modelo</button>
         <button className={styles.ai} disabled={busy} onClick={()=>void run(async()=>{
           if(!mayDiscard())return;
           const data=await api<{draft:string}>("/assistente",{mode:"draft",messages:[{subject:letter.subject,text:letter.text}]});setDraft(data.draft);
         })}><Sparkles size={15} aria-hidden="true"/> Sugerir resposta com IA</button><button className={styles.primary} disabled={busy||!draft.trim()} onClick={()=>void run(async()=>{
           await api("",{action:"reply",account:letter.accountId,uid:letter.uid,validity:letter.validity,text:draft});setDraft("");setStatus("Resposta aceita pela Locaweb.");
         })}>Enviar resposta</button></div></section>}
       </article>:<div className={styles.readerEmpty}><Mail size={26} aria-hidden="true"/><strong>Selecione um e-mail da fila à esquerda</strong><small>Use Caixa completa para encontrar mensagens anteriores.</small></div>}
     </div>}
     <footer className={styles.liveFooter}>
       <span role="status">{busy?"Carregando…":status||sync||(accounts.length?"Atualiza com a Central aberta.":"")}</span>
       {account&&<button disabled={busy} onClick={()=>{if(mayDiscard()&&window.confirm("Remover esta conta do cofre do ProAR? Será necessário informar a senha novamente para reconectar."))void run(async()=>{
         const result=await api<{accounts:Account[]}>("",{action:"disconnect",account:active});
         setAccounts(result.accounts);setList(empty);clearLetter();setActive("");delete markers.current[active];
         if(result.accounts.length)await openAccount(result.accounts[0].id);
       });}}>Desconectar esta conta</button>}
     </footer>
   </>}
 </section>;
}
