"use client";
import {useCallback,useEffect,useId,useMemo,useRef,useState} from "react";
import {CircleAlert, CircleCheck, Info, TriangleAlert, Archive, Ban, PenLine, Send, Settings2, ArrowLeft, Inbox, Link2, Mail, Paperclip, Plus, RefreshCw, Search, Sparkles, Eye, EyeOff, Ellipsis, SlidersHorizontal} from "lucide-react";
import styles from "./webmail.module.css";
import {evaluateMailFlow,type MailFlowsConfig} from "@/lib/webmail-flows";
import {mailFlowConfig,WebmailFlowEditor} from "./WebmailFlows";
import type { MailInbox, MailPreview } from "@/lib/chatdesk-inbox";
import {readWebmailPalette,webmailPalette,type MailPalette} from "@/lib/webmail-palette";
import { webmailResponseTemplates, type WebmailContext } from "@/lib/webmail-sales";
import { WebmailAttachments } from "./WebmailAttachments";
import type {MailAttachment} from "@/lib/webmail-attachments";

import {webmailFolders, type MailFolder} from "@/lib/webmail-folders";
import {mailReadingParts} from "@/lib/webmail-message-reading";
import {WebmailComposer,type ComposeValue} from "./WebmailComposer";

type Account={id:string;address:string;persistence?:"saved"|"session"};
type Entry={uid:number;subject:string;from:string;date?:string;unread:boolean};
type Letter={automatic?:boolean;recipient:string;subject:string;from:string;to?:string;cc?:string;bcc?:string;text:string;attachments:string[];attachmentList?:MailAttachment[]};
export type MailSelection={accountId:string;validity:string;uid:number};
type SelectedLetter=Letter&MailSelection&{folder:MailFolder};
type List={connected:boolean;folder?:MailFolder;accountId?:string;accounts?:Account[];marker?:string;validity?:string;messages?:Entry[];more?:boolean};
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
 const lastInbox=useRef<MailInbox>({items:[],connected:0,unavailable:0,state:"loading"});
 const [previewInbox,setPreviewInbox]=useState<MailInbox>({items:[],connected:0,unavailable:0,state:"loading"});
 const publishInbox=useCallback((snapshot:MailInbox)=>{lastInbox.current=snapshot;setPreviewInbox(snapshot);onInbox(snapshot);},[onInbox]);
 const [palette,setPalette]=useState<MailPalette>({});
 useEffect(()=>{
   const key="proar-mailbox-colors:"+JSON.stringify([companyId,operator]);
   let saved:MailPalette={};
   try{saved=readWebmailPalette(JSON.parse(localStorage.getItem(key)||"{}"));}catch{/* Storage is optional. */}
   const next=webmailPalette(accounts,saved);
   if(accounts.length){
     const combined={...next};
     for(const [id,tone] of Object.entries(saved)){
       if(tone&&!Object.hasOwn(combined,id)&&!Object.values(combined).includes(tone))combined[id]=tone;
     }
     try{localStorage.setItem(key,JSON.stringify(combined));}catch{/* Keep session colors even without storage. */}
   }
   setPalette(next);
 },[accounts,companyId,operator]);
 useEffect(()=>onPalette(palette),[onPalette,palette]);
 const [list,setList]=useState<List>(empty);
 const [active,setActive]=useState("");
 const [folder,setFolder]=useState<MailFolder>("inbox");
 const [folders,setFolders]=useState<MailFolder[]>(["inbox"]);
 const [folderError,setFolderError]=useState(false);
 const [folderRetry,setFolderRetry]=useState(0);
 const [signature,setSignature]=useState("");
 const [signatureReady,setSignatureReady]=useState(false);
 const [editSignature,setEditSignature]=useState(false);
 const [signatureDraft,setSignatureDraft]=useState("");
 const [useReplySignature,setUseReplySignature]=useState(true);
 const [replyUncertain,setReplyUncertain]=useState(false);
 const [compose,setCompose]=useState<"new"|"forward"|"resume"|null>(null);
 const [composeOrigin,setComposeOrigin]=useState<Account|null>(null);
 const [composeSendState,setComposeSendState]=useState<"idle"|"uncertain">("idle");
 const [outboxByAccount,setOutboxByAccount]=useState<Record<string,{subject:string;state:"sending"|"uncertain"|"failed"}>>({});
 const outbox=outboxByAccount[active];
 const setOutbox=(value:typeof outbox|null)=>setOutboxByAccount(current=>{
   const next={...current};if(value)next[active]=value;else delete next[active];return next;
 });
 const [search,setSearch]=useState("");
 const [unread,setUnread]=useState(false);
 const [category,setCategory]=useState("");
 const [labels,setLabels]=useState<Record<number,string>>({});
 const [letter,setLetter]=useState<SelectedLetter|null>(null);
 const [uid,setUid]=useState(0);
 const readerParts=useMemo(()=>mailReadingParts(letter?.text||""),[letter?.text]);
 const [draft,setDraft]=useState("");
 const [notice,setNotice]=useState<{text:string;tone:"success"|"info"|"warning"|"error"|"neutral"}>({text:"",tone:"neutral"});
 const setStatus=useCallback((text:string,tone:typeof notice.tone="warning")=>setNotice({text,tone}),[]);
 const NoticeIcon=notice.tone==="success"?CircleCheck:notice.tone==="error"?CircleAlert:notice.tone==="warning"?TriangleAlert:Info;
 const [sync,setSync]=useState("");
 const [newFor,setNewFor]=useState<string[]>([]);
 const [busy,setBusy]=useState(true);
 const [adding,setAdding]=useState(false);
 const [showPassword,setShowPassword]=useState(false);
 const [connectIssue,setConnectIssue]=useState<{text:string;field?:"user"|"pass"}|null>(null);
 const connectErrorId=useId();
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
 const followupKey=(account:string,validity:string,uid:number)=>folder==="inbox"?account+":"+validity+":"+uid:"";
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
   const result=await response.json().catch(()=>null);
   if(!response.ok||!result)throw Object.assign(new Error(result?.error || "Não foi possível obter uma resposta da Central. Tente novamente."),{field:result?.field,uncertain:result?.uncertain===true||response.status>=500||!result,responseStatus:response.status});
   return result;
 },[companyId]);
 useEffect(()=>{
   if(!active||!expanded)return;
   const controller=new AbortController();
   const query="?account="+encodeURIComponent(active);
   void api<{folders:MailFolder[]}>(query+"&folders=1",undefined,controller.signal).then(boxes=>{
     if(!controller.signal.aborted){setFolders(boxes.folders);setFolderError(false);}
   }).catch(()=>{if(!controller.signal.aborted)setFolderError(true);});
   void api<{signature:string}>(query+"&signature=1",undefined,controller.signal).then(sig=>{
     if(!controller.signal.aborted){setSignature(sig.signature);setSignatureReady(true);}
   }).catch(()=>{if(!controller.signal.aborted)setStatus("Não foi possível consultar a assinatura. Use Atualizar para tentar novamente.");});
   return ()=>controller.abort();
 },[active,api,expanded,folderRetry,setStatus]);
 const fetchBox=useCallback((id:string,trail:number[]=[],validity="",signal?:AbortSignal,box:MailFolder="inbox")=>{
   const params=new URLSearchParams({account:id,folder:box,q:filter.current.q,unread:filter.current.unread?"1":"0"});
   if(trail.length){params.set("before",String(trail.at(-1)));params.set("validity",validity);}
   return api<List>("?"+params,undefined,signal);
 },[api]);
 const clearLetter=()=>{setLetter(null);setUid(0);setDraft("");setCrmContext(null);setTemplate("");setReplyUncertain(false);setUseReplySignature(true);};
 const mayDiscard=()=>!draft.trim()||window.confirm("Descartar a resposta em edição?");
 const registerList=(next:List,id:string)=>{
   setList(next);
   if(!next.folder||next.folder==="inbox"){if(next.marker)markers.current[id]=next.marker;setNewFor(old=>old.filter(key=>key!==id));}
 };
 async function run(action:()=>Promise<void>){
   if(locked.current)return;
   locked.current=true;setBusy(true);setStatus("");
   try{await action();}catch(e){setStatus(e instanceof Error?e.message:"Não foi possível concluir.",e instanceof Error&&"responseStatus" in e&&typeof e.responseStatus==="number"&&e.responseStatus<500?"error":"warning");}
   finally{locked.current=false;setBusy(false);}
 }
 useEffect(()=>{
   const ctrl=new AbortController();
   api<{accounts:Account[]}>("?accounts=1",undefined,ctrl.signal).then(async snapshot=>{
     if(ctrl.signal.aborted)return;
     setAccounts(snapshot.accounts);
     if(!snapshot.accounts.length){publishInbox({items:[],connected:0,unavailable:0,state:"ready"});setSync("Nenhuma conta conectada neste usuário. Conecte uma conta para continuar.");return;}
     setActive(snapshot.accounts[0].id);
     const data=await api<List>("?account="+encodeURIComponent(snapshot.accounts[0].id),undefined,ctrl.signal);
     if(ctrl.signal.aborted)return;
     setAccounts(data.accounts||[]);setList(data);setActive(data.accountId||"");
     if(data.accountId&&data.marker)markers.current[data.accountId]=data.marker;
   }).catch(()=>{if(!ctrl.signal.aborted){publishInbox({...lastInbox.current,state:"unavailable"});setSync("Não foi possível carregar a caixa. Tentaremos novamente ou use Atualizar.");}})
     .finally(()=>{if(!ctrl.signal.aborted)setBusy(false);});
   return ()=>ctrl.abort();
 },[api,publishInbox,setStatus]);
 useEffect(()=>{
   onSelection(letter?{accountId:letter.accountId,validity:letter.validity,uid:letter.uid}:null);
   if(!expanded)return;
   if(letter)readerTitle.current?.focus();
   else if(backToInbox.current){backToInbox.current=false;inboxTitle.current?.focus();}
 },[expanded,letter,onSelection]);
 useEffect(()=>{
   if(busy)return;
   const ctrl=new AbortController();
   const poll=async()=>{
     if(locked.current||document.visibilityState==="hidden"||Date.now()-lastPoll.current<interval-1000)return;
     lastPoll.current=Date.now();
     try{
       const current=await api<Watch>("?watch=1",undefined,ctrl.signal);
       if(ctrl.signal.aborted||locked.current)return;
       publishInbox({...current.inbox,markers:current.markers,state:"ready"});
       const refreshAccounts=()=>{if(JSON.stringify(current.accounts)!==JSON.stringify(accounts))setAccounts(current.accounts);};
       if(!current.accounts.length&&!active){refreshAccounts();setSync("Nenhuma conta conectada neste usuário. Conecte uma conta para continuar.");return;}
       if(active&&!current.accounts.some(a=>a.id===active)){
         refreshAccounts();setSync("A sessão desta conta expirou. Reconecte para continuar.");
         if(!draft.trim()&&!compose){setList(empty);setLetter(null);setUid(0);setLabels({});setActive("");}
         return;
       }
       if(!active&&current.accounts.length&&!draft.trim()&&!compose){
         // Account discovery after initial failure must also restore the mailbox selection.
         const restored=current.accounts[0].id;
         try {
           const next=await fetchBox(restored,[],undefined,ctrl.signal,"inbox");
           if(ctrl.signal.aborted||locked.current)return;
           if(next.connected){setActive(restored);setFolder("inbox");setList(next);if(next.marker)markers.current[restored]=next.marker;}
         }catch{if(!ctrl.signal.aborted){refreshAccounts();setSync("Conta localizada, mas a caixa não carregou. Tentaremos novamente.");}return;}
       }
       refreshAccounts();
       for(const entry of current.markers){
         if(!entry.marker)continue;
         const prior=markers.current[entry.id];
         if((prior&&prior!==entry.marker)||(entry.id===active&&!list.connected)){
           setNewFor(old=>old.includes(entry.id)?old:[...old,entry.id]);
           if(entry.id===active&&folder==="inbox"&&!pages.length&&!filter.current.q&&!filter.current.unread){
             try{
               const next=await fetchBox(active,[],undefined,ctrl.signal);
               if(!ctrl.signal.aborted&&!locked.current&&next.connected)setList(next);
             }catch{ /* Keep the last successful inbox and the new-mail indicator. */ }
           }
         }
         if(!ctrl.signal.aborted&&!locked.current)markers.current[entry.id]=entry.marker;
       }
       if(!ctrl.signal.aborted&&!locked.current)setSync(current.markers.some(a=>!a.marker)?"Atualização indisponível em uma ou mais contas. Tentaremos novamente.":"Atualização automática ativa");
     }catch{if(!ctrl.signal.aborted){publishInbox({...lastInbox.current,state:"unavailable"});setSync("Consulta de e-mails indisponível no momento. Tentaremos novamente.");}}
   };
   void poll();
   const timer=window.setInterval(()=>void poll(),interval);
   window.addEventListener("focus",poll);
   return ()=>{ctrl.abort();window.clearInterval(timer);window.removeEventListener("focus",poll);};
  },[api,accounts,active,folder,pages.length,fetchBox,busy,draft,compose,publishInbox,list.connected]);

 async function openAccount(id:string){
   filter.current={q:"",unread:false};setSearch("");setUnread(false);
   const next=await fetchBox(id);
   setAccounts(next.accounts||[]);
   if(!next.connected){setActive("");setList(empty);clearLetter();setStatus("Reconecte a conta para continuar.");return false;}
   setActive(id);setFolder("inbox");setFolders(["inbox"]);setSignature("");setSignatureReady(false);setEditSignature(false);setPages([]);setCategory("");setLabels({});clearLetter();registerList(next,id);setSync("");return true;
 }
 async function refresh(trail:number[]=[]){
   if(!active){
     const data=await api<List>("");
     setAccounts(data.accounts||[]);setActive(data.accountId||"");registerList(data,data.accountId||"");return;
   }
   if(folder==="outbox"&&!folders.includes("outbox")){setFolderRetry(n=>n+1);return;}
   const next=await fetchBox(active,trail,list.validity,undefined,folder);
   setAccounts(next.accounts||[]);setPages(trail);registerList(next,active);
   if(!next.connected){setActive("");clearLetter();setStatus("Reconecte a conta para continuar.");}
 }
 useEffect(()=>{
   if(!request||busy||openedRequest.current===request.requestId||locked.current)return;
   if(compose)return;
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
     setAccounts(next.accounts||[]);if(active!==item.accountId){setFolders(["inbox"]);setSignature("");setSignatureReady(false);setEditSignature(false);}setActive(item.accountId);setFolder("inbox");setList(next);setUid(item.uid);
     setLetter({...data,accountId:item.accountId,validity:item.validity,uid:item.uid,folder:"inbox"});setReplyUncertain(false);setUseReplySignature(true);setDraft("");setCrmContext(null);setTemplate("");setStatus("");
   }).catch(e=>{if(!ctrl.signal.aborted)setStatus(e instanceof Error?e.message:"Não foi possível abrir este e-mail.");})
     .finally(()=>{if(!ctrl.signal.aborted)locked.current=false;});
   return ()=>{ctrl.abort();locked.current=false;};
 },[active,api,busy,compose,draft,request,setStatus]);
 const openLetter=(row:Entry)=>void run(async()=>{
   if(uid===row.uid&&letter?.accountId===active){onMailboxView(false);return;}
   if(!mayDiscard())return;
   const params=new URLSearchParams({account:active,folder,uid:String(row.uid),validity:list.validity||""});
   const data=await api<Letter&{connected:boolean}>("?"+params);
   if(!data.connected){setStatus("Reconecte a conta para ler esta mensagem.");return;}
   setLetter({...data,accountId:active,validity:list.validity||"",uid:row.uid,folder});setUid(row.uid);setReplyUncertain(false);setUseReplySignature(true);setDraft("");setCrmContext(null);setTemplate("");onMailboxView(false);
 });
 function changeFolder(next:MailFolder){
   if(next===folder||!active||compose||!mayDiscard())return;
   void run(async()=>{
     const present=folders.includes(next);
     if(!present&&next!=="outbox")return;
     filter.current={q:"",unread:false};
     const result=present?await fetchBox(active,[],undefined,undefined,next):{connected:true,accounts,folder:next,messages:[]};
     if(!result.connected){setStatus("Reconecte a conta para continuar.");return;}
     setSearch("");setUnread(false);setOnlyFollowup(false);setCategory("");setLabels({});clearLetter();setPages([]);setFolder(next);registerList(result,active);onMailboxView(true);
   });
 }
 const sendMessage=(payload:object,subject:string,success:()=>void,unknown?:()=>void)=>void run(async()=>{
   setOutbox({subject,state:"sending"});
   try{
     const result=await api<{sent:boolean;archived:boolean;rejected?:string[]}>("",payload);
     if(!result.sent)throw new Error("A hospedagem não confirmou o envio.");
     setOutbox(null);success();
     setStatus((result.rejected?.length?"A hospedagem aceitou parte dos destinatários. Não aceitos: "+result.rejected.join(", ")+".":"E-mail aceito pela hospedagem.")+(result.archived?" Cópia salva em Enviados.":" Não foi possível salvar a cópia em Enviados. Não reenvie só por isso."),result.archived&&!result.rejected?.length?"success":"warning");
   }catch(e){
     const uncertain=!(e instanceof Error&&"uncertain" in e)||e.uncertain===true;
     setOutbox({subject,state:uncertain?"uncertain":"failed"});
     if(uncertain)unknown?.();
     throw uncertain?new Error("O envio não foi confirmado. Confira Enviados antes de repetir."):e;
   }
 });
 const startCompose=(kind:"new"|"forward"|"resume")=>{if(!account||!mayDiscard())return;setComposeOrigin(account);setDraft("");setCompose(kind);setComposeSendState("idle");setStatus("");};
 const mailboxAction=(action:"read"|"move",extra:object)=>void run(async()=>{
   if(!letter)return;
   await api("",{action,...extra,account:letter.accountId,folder:letter.folder,uid:letter.uid,validity:letter.validity});
   if(action==="move"){clearLetter();onMailboxView(true);}
   await refresh();
   setStatus(action==="move"?"Mensagem movida.":"Marcação atualizada.","success");
 });
 const rows=list.messages||[];
 const highlighted=rows.filter(row=>(!category||labels[row.uid]===category)&&(!onlyFollowup||followups.includes(followupKey(active,list.validity||"",row.uid))));
 const account=accounts.find(a=>a.id===active);
 const showForm=!compose&&(adding||(!accounts.length&&!busy));
 const composingUnavailable=Boolean(compose&&(!account||composeOrigin?.id!==active||!list.connected));
 const flowSuggestion=letter?.folder==="inbox"&&config?evaluateMailFlow(config.rules,letter,companyName):null;

 return <section className={styles.livePanel} aria-label="Webmail Locaweb" data-mail-tone={expanded?palette[active]:undefined} data-expanded={expanded} data-connected={Boolean(list.connected&&account)} data-mail-view={compose?"compose":letter&&!fullMailbox?"reader":"list"}>
   <header className={styles.liveHeader}>
     <span className={styles.mailIcon}><Mail size={20} aria-hidden="true"/></span>
     <div><h2>{expanded&&accounts.length===0?"Contas da hospedagem":"E-mail"}</h2><p>{accounts.length?`${accounts.length} ${accounts.length===1?"conta conectada":"contas conectadas"}`:"Nenhuma conta vinculada"}</p></div>
     {expanded?(accounts.length>0&&<button type="button" className={styles.accountAdd} aria-label={adding?"Fechar cadastro":"Adicionar conta"} disabled={busy||!!compose||(!adding&&accounts.length>=4)} onClick={()=>{setConnectIssue(null);setShowPassword(false);setAdding(v=>!v);}}><Plus size={18} aria-hidden="true"/><span className={styles.compactLabel}>{adding?"Fechar cadastro":"Adicionar conta"}</span></button>)
       :<button type="button" onClick={onOpen}>Abrir caixa {newFor.length>0&&<span className={styles.newFlag}>Novos</span>}</button>}
   </header>
   {!expanded ? <div className={styles.dockStatus}><small>{busy?"Carregando…":sync||(accounts.length?"Atualiza com a Central aberta.":"Conecte sua caixa para ver e-mails na fila.")}</small></div>:<>
     {accounts.length>0&&<div className={styles.accountBar} aria-label="Contas de e-mail">
       {accounts.map(a=><button type="button" className={styles.account} key={a.id} data-mail-tone={palette[a.id]} title={a.address+(a.persistence==="saved"?" · conexão salva neste usuário":a.persistence==="session"?" · sessão de até 8 horas":"")} aria-label={a.address} aria-pressed={a.id===active} disabled={busy||!!compose} onClick={()=>{if((a.id!==active||!list.connected)&&mayDiscard())void run(async()=>{await openAccount(a.id);});}}><span className={styles.accountColorDot} aria-hidden="true"/><Inbox size={15} aria-hidden="true"/><span className={styles.accountAddress}>{a.address}</span>{a.persistence&&<small className={styles.accountPersistence}>{a.persistence==="saved"?"Salva":"Sessão"}</small>}{newFor.includes(a.id)&&<b className={styles.newFlag}>Novos</b>}{previewInbox.state==="ready"&&previewInbox.items.some(item=>item.accountId===a.id&&item.unread)&&<strong className={styles.newFlag} title="Não lidos nos e-mails recentes carregados">{previewInbox.items.filter(item=>item.accountId===a.id&&item.unread).length}</strong>}</button>)}
     </div>}
     <div className={styles.mailStatusBar} data-routine={!busy&&!notice.text&&Boolean(account)&&(!sync||sync==="Atualização automática ativa")}><button type="button" aria-label="Atualizar e-mails e contas" disabled={busy||!!compose} onClick={()=>{setFolderRetry(n=>n+1);void run(()=>refresh());}}><RefreshCw size={15} aria-hidden="true"/> <span className={styles.compactLabel}>{accounts.length?"Atualizar e-mails":"Consultar contas"}</span></button>
     <span role="status" className={!busy&&notice.text?styles.notice:undefined} data-status-tone={!busy&&notice.text?notice.tone:undefined}>{!busy&&notice.text&&<NoticeIcon size={15} aria-hidden="true"/>}{busy?"Carregando…":notice.text||sync||(accounts.length?"Atualiza com a Central aberta.":"")}</span>{!busy&&notice.text&&sync&&<small role="status" className={styles.syncNotice}>{sync}</small>}</div>
     {active&&<nav className={styles.mailFolders} aria-label="Pastas do e-mail">
       <div className={styles.folderActions}>
         {canWrite&&<button type="button" className={styles.primary} disabled={busy||!!compose||!signatureReady} onClick={()=>startCompose("new")}><PenLine size={16} aria-hidden="true"/> Novo e-mail</button>}
         <details className={styles.moreFolders}><summary aria-label="Mais pastas e opções de e-mail"><Ellipsis size={19} aria-hidden="true"/> <span>{["outbox","trash","archive"].includes(folder)?webmailFolders.find(([id])=>id===folder)?.[1]:"Mais opções"}</span></summary><div>
           {webmailFolders.filter(([id])=>["outbox","trash","archive"].includes(id)).map(([id,label])=>(id==="outbox"||folders.includes(id))&&<button type="button" key={id} disabled={busy||!!compose} aria-current={folder===id?"page":undefined} onClick={()=>changeFolder(id)}>{id==="archive"?<Archive size={14} aria-hidden="true"/>:null}{label}{id==="outbox"&&Boolean(outbox)?" (1)":""}</button>)}
           {canWrite&&<button type="button" disabled={busy||!!compose||!signatureReady} aria-expanded={editSignature} onClick={()=>{setSignatureDraft(signature);setEditSignature(!editSignature);}}><Settings2 size={14} aria-hidden="true"/> Assinatura</button>}
         </div></details>
       </div>
       <div className={styles.folderTabs}>
       {webmailFolders.filter(([id])=>["inbox","sent","drafts","junk"].includes(id)).map(([id,label])=>folders.includes(id)&&<button type="button" key={id} disabled={busy||!!compose} aria-current={folder===id?"page":undefined} onClick={()=>changeFolder(id)}>{id==="sent"?<Send size={14} aria-hidden="true"/>:id==="junk"?<Ban size={14} aria-hidden="true"/>:null}{label}</button>)}
       </div>
     </nav>}
     {folderError&&<p role="status">Não foi possível consultar as pastas da hospedagem. Use Atualizar para tentar novamente.</p>}
     {editSignature&&account&&!compose&&<form className={styles.compose} onSubmit={event=>{
       event.preventDefault();
       void run(async()=>{const result=await api<{signature:string}>("",{action:"signature",account:active,text:signatureDraft});setSignature(result.signature);setEditSignature(false);setStatus("Assinatura salva.","success");});
     }}><h3>Assinatura de {account.address}</h3><p>Inserida em novos e-mails, respostas e encaminhamentos. Salva neste navegador, por conta.</p><label>Assinatura fixa<textarea rows={4} maxLength={900} value={signatureDraft} onChange={e=>setSignatureDraft(e.target.value)}/></label><div className={styles.tools}><button type="submit" className={styles.primary} disabled={busy}>Salvar assinatura</button><button type="button" onClick={()=>setEditSignature(false)} disabled={busy}>Cancelar</button></div></form>}
     {compose&&composeOrigin&&<WebmailComposer key={composeOrigin.id+":"+compose} from={composeOrigin.address} unavailable={composingUnavailable} signature={signature} original={compose==="forward"&&letter?{subject:letter.subject,hasAttachments:letter.attachments.length>0}:undefined} preset={compose==="resume"&&letter?{to:letter.to||"",cc:letter.cc||"",bcc:letter.bcc||"",subject:letter.subject.slice(0,400),text:letter.text.slice(0,20000),hasAttachments:letter.attachments.length>0}:undefined} busy={busy} state={busy?"sending":composeSendState} onSaveDraft={compose==="new"&&folders.includes("drafts")?(value)=>void run(async()=>{
       if(composingUnavailable)return;
       const result=await api<{saved:boolean}>("",{action:"draft",account:active,...value});
       if(!result.saved)throw new Error("Não foi possível salvar o rascunho.");
       setCompose(null);setStatus("Rascunho salvo na hospedagem.","success");
     }):undefined} onClose={()=>setCompose(null)} onSend={(value:ComposeValue)=>{
       if(composingUnavailable||compose!=="new"&&!letter)return;
       sendMessage({action:compose==="new"?"compose":compose,account:active,...value,...(compose!=="new"&&letter?{uid:letter.uid,validity:letter.validity,folder:letter.folder}:{})},value.subject,()=>setCompose(null),()=>setComposeSendState("uncertain"));
     }}/>}
     {folder==="outbox"&&!compose&&<section className={styles.compose} aria-label="Status dos envios"><h3>Envios desta sessão</h3>
       {Boolean(outbox)?<><strong>{outbox.subject||"(Sem assunto)"}</strong><p>{outbox.state==="uncertain"?"Envio não confirmado. Confira Enviados antes de reenviar.":outbox.state==="failed"?"Não enviado. Não será reenviado automaticamente.":"Enviando…"}</p>{outbox.state!=="sending"&&<button type="button" onClick={()=>setOutbox(null)}>Dispensar aviso</button>}</>:<p>Nenhum envio pendente nesta sessão.</p>}
       {!folders.includes("outbox")&&<small>A hospedagem não disponibiliza uma pasta IMAP de saída. Envios aceitos aparecem em Enviados quando a cópia é salva.</small>}
     </section>}
     {admin&&config&&<WebmailFlowEditor config={config} companyId={companyId} companyName={companyName} onSave={setConfig}/>}
     {flowError&&<p className={styles.flowError} role="status">{flowError} <button type="button" onClick={()=>setFlowRetry(n=>n+1)}>Recarregar fluxos</button></p>}
     {showForm&&<form className={styles.connect} noValidate onSubmit={event=>{
       event.preventDefault();if(locked.current||!mayDiscard())return;
       const form=event.currentTarget,data=new FormData(form);
       const email=form.elements.namedItem("user") as HTMLInputElement;
       const pass=form.elements.namedItem("pass") as HTMLInputElement;
       const invalid=!email.validity.valid?{text:"Informe um endereço de e-mail válido, como nome@empresa.com.br.",field:"user" as const}:!pass.validity.valid?{text:"Informe a senha da conta de e-mail.",field:"pass" as const}:null;
       if(invalid){setConnectIssue(invalid);(invalid.field==="user"?email:pass).focus();return;}
       setConnectIssue(null);
       void run(async()=>{
         let result:{accountId:string;accounts:Account[];persistence?:"saved"|"session"};
         try{result=await api("",{action:"connect",user:data.get("user"),pass:data.get("pass"),remember:data.get("remember")==="on"});}
         catch(error){
           const field=error instanceof Error&&"field" in error&&(error.field==="user"||error.field==="pass")?error.field:undefined;
           const text=error instanceof TypeError?"Não foi possível conectar à Central. Confira sua internet e tente novamente.":error instanceof Error?error.message:"Não foi possível conectar a conta.";
           setConnectIssue({text,field});
           if(field)requestAnimationFrame(()=>(field==="user"?email:pass).focus());
           return;
         }
         form.reset();setShowPassword(false);setAdding(false);setAccounts(result.accounts);
         try{if(await openAccount(result.accountId))setStatus(result.persistence==="saved"?"Conta de e-mail conectada e salva com sucesso neste usuário.":"Conta de e-mail conectada com sucesso. Sessão temporária de até 8 horas.","success");}
         catch{setActive(result.accountId);setFolder("inbox");setList(empty);clearLetter();setStatus("Conta conectada, mas a caixa não carregou. Use Atualizar.","warning");}
       });
     }}><h3>Conectar conta da hospedagem</h3><small>Sem salvar, a sessão desta conta expira após 8 horas. Se optar por salvar, as credenciais ficam criptografadas no servidor, vinculadas ao seu usuário e empresa até desconectar.</small>
       <label>E-mail<input aria-label="E-mail" name="user" type="email" placeholder="nome@empresa.com.br" autoComplete="username" required maxLength={254} aria-invalid={connectIssue?.field==="user"||undefined} aria-describedby={connectIssue?.field==="user"?connectErrorId:undefined} onChange={()=>setConnectIssue(null)}/></label>
       <div className={styles.passwordField}><label>Senha do e-mail<input aria-label="Senha do e-mail" name="pass" type={showPassword?"text":"password"} placeholder="Digite a senha da conta" autoComplete="current-password" required maxLength={512} aria-invalid={connectIssue?.field==="pass"||undefined} aria-describedby={connectIssue?.field==="pass"?connectErrorId:undefined} onChange={()=>setConnectIssue(null)}/></label><button type="button" aria-label={showPassword?"Ocultar senha":"Mostrar senha"} aria-pressed={showPassword} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
       <label className={styles.rememberAccount}><input name="remember" type="checkbox"/> Manter conta conectada neste usuário (salvar com criptografia)</label>
       {connectIssue&&<p id={connectErrorId} className={styles.notice} data-status-tone="error" role="alert"><CircleAlert size={15} aria-hidden="true"/>{connectIssue.text}</p>}
       <button className={styles.primary} disabled={busy}>{busy?"Conectando…":"Conectar caixa de entrada"}</button>
     </form>}
     {(!account&&letter&&draft.trim())&&<div className={styles.connect}><p>Sessão expirada. Copie sua resposta antes de reconectar ou trocar de conta.</p><label>Rascunho<textarea readOnly value={draft}/></label></div>}
     {list.connected&&account&&<div className={styles.mailViewBar}><span><b>{account.address}</b><small>{fullMailbox?"Caixa completa":"Leitura"}</small></span><button type="button" aria-pressed={fullMailbox} onClick={()=>onMailboxView(!fullMailbox)}>{fullMailbox?"Voltar à leitura":"Caixa completa"}</button></div>}
     {list.connected&&account&&!compose&&(folder!=="outbox"||folders.includes("outbox"))&&<div className={styles.columns} data-reading={!!letter} data-full={fullMailbox}>
       <div className={styles.inbox}>
         <h3 ref={inboxTitle} tabIndex={-1}><Inbox size={18} aria-hidden="true"/> {webmailFolders.find(([id])=>id===folder)?.[1]} <small aria-label={highlighted.length+" nesta página"}>{highlighted.length}</small></h3>
         <form className={styles.filters} onSubmit={event=>{event.preventDefault();void run(async()=>{filter.current={q:search,unread};setCategory("");await refresh();});}}>
           <label className={styles.mailSearch}>Remetente ou assunto<span><Search size={15} aria-hidden="true"/><input aria-label="Remetente ou assunto" value={search} onChange={e=>setSearch(e.target.value)} type="search" placeholder="Buscar e-mails"/></span></label>
           <button className={styles.filterSubmit} aria-label="Filtrar" disabled={busy}><Search size={16} aria-hidden="true"/><span className={styles.compactLabel}>Filtrar</span></button>
           <details className={styles.advancedFilters}><summary aria-label="Filtros e IA"><SlidersHorizontal size={16} aria-hidden="true"/> <span>Filtros e IA</span></summary><div><label><input type="checkbox" checked={unread} onChange={e=>setUnread(e.target.checked)}/> Somente não lidos</label><button disabled={busy} type="submit">Aplicar filtros</button></div>
         <div className={styles.tools}><button type="button" aria-pressed={onlyFollowup} disabled={busy} onClick={()=>setOnlyFollowup(v=>!v)}>Precisa de retorno</button><button className={styles.ai} disabled={busy||!rows.length} type="button" onClick={()=>void run(async()=>{
           const data=await api<{categories:string[]}>("/assistente",{mode:"classify",messages:rows.map(row=>({subject:row.subject,text:""}))});
           setLabels(Object.fromEntries(rows.map((row,i)=>[row.uid,data.categories[i]])));setCategory("");
         })}><Sparkles size={15} aria-hidden="true"/> Classificar assuntos com IA</button>
         {Object.keys(labels).length>0&&<label>Categoria<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todas</option>{[...new Set(Object.values(labels))].map(value=><option key={value}>{value}</option>)}</select></label>}</div></details></form>
         {!highlighted.length&&<p>Nenhuma mensagem neste filtro.</p>}
         <div className={styles.rows}>{highlighted.map(row=><button className={styles.row} key={row.uid} disabled={busy} aria-pressed={uid===row.uid} onClick={()=>openLetter(row)} data-unread={row.unread} aria-label={[row.from,row.subject||"Sem assunto",row.unread?"Não lida":undefined,followups.includes(followupKey(active,list.validity||"",row.uid))?"Retorno":undefined].filter(Boolean).join(" ")}><span className={styles.mailRowAvatar} data-unread={row.unread} aria-hidden="true">{(row.from.trim().match(/[\p{L}\d]/u)||["?"])[0].toUpperCase()}</span><span className={styles.mailRowContent}><span className={styles.mailRowSender}>{row.from}</span><strong>{row.subject||"Sem assunto"}</strong><small>{row.unread&&<b className={styles.unreadLabel}>Não lida</b>}{followups.includes(followupKey(active,list.validity||"",row.uid))&&<em>Retorno</em>}{labels[row.uid]&&<em>{labels[row.uid]}</em>}</small></span>{row.date&&<time className={styles.mailRowDate} dateTime={row.date}>{new Date(row.date).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit"})}</time>}</button>)}</div>
         <div className={styles.tools}>{pages.length>0&&<button disabled={busy} onClick={()=>void run(()=>refresh(pages.slice(0,-1)))}>Anteriores</button>}{list.more&&rows.length>0&&<button disabled={busy} onClick={()=>void run(()=>refresh([...pages,rows.at(-1)!.uid]))}>Mais antigas</button>}</div>
       </div>
       {letter?<article className={styles.reader}><button className={styles.back} disabled={busy} onClick={()=>{if(mayDiscard()){backToInbox.current=true;clearLetter();onMailboxView(true);}}}><ArrowLeft size={16} aria-hidden="true"/> Voltar à pasta</button><header className={styles.readerHead}><h3 ref={readerTitle} tabIndex={-1}>{letter.subject}</h3><dl className={styles.readerPeople}><div><dt>De</dt><dd>{letter.from}</dd></div><div><dt>Para</dt><dd>{letter.to||account.address}</dd></div></dl></header>{canWrite&&<details className={styles.readerActions}><summary><Ellipsis size={18} aria-hidden="true"/> Ações do e-mail</summary><div className={styles.tools}>
         <button type="button" disabled={busy||!signatureReady} onClick={()=>startCompose(letter.folder==="drafts"?"resume":"forward")}>{letter.folder==="drafts"?"Continuar rascunho":"Encaminhar"}</button>
         {rows.find(row=>row.uid===letter.uid)&&<button type="button" disabled={busy} onClick={()=>mailboxAction("read",{read:rows.find(row=>row.uid===letter.uid)?.unread===true})}>{rows.find(row=>row.uid===letter.uid)?.unread?"Marcar como lida":"Marcar como não lida"}</button>}
         {folders.includes("junk")&&letter.folder==="inbox"&&<button type="button" disabled={busy} onClick={()=>{if(mayDiscard())mailboxAction("move",{target:"junk"});}}>Marcar spam</button>}
         {folders.includes("archive")&&letter.folder==="inbox"&&<button type="button" disabled={busy} onClick={()=>{if(mayDiscard())mailboxAction("move",{target:"archive"});}}>Arquivar</button>}
         {["junk","trash","archive"].includes(letter.folder)&&<button type="button" disabled={busy} onClick={()=>{if(mayDiscard())mailboxAction("move",{target:"inbox"});}}>Mover para Entrada</button>}
         {folders.includes("trash")&&letter.folder!=="trash"&&<button type="button" disabled={busy} onClick={()=>{if(mayDiscard()&&window.confirm("Mover este e-mail para a lixeira?"))mailboxAction("move",{target:"trash"});}} className={styles.destructive}>Mover para Lixeira</button>}
         </div></details>}<div className={styles.messageBody} key={`${letter.accountId}:${letter.validity}:${letter.uid}`}>{readerParts.map((part,index)=>part.kind==="text" ? <span className={styles.messageText} key={index}>{part.text}</span> : <details className={styles.mailReferences} key={index}><summary><Link2 size={16} aria-hidden="true"/> Referências de imagem e links <small>{part.count}</small></summary><span className={styles.messageText}>{part.text}</span></details>)}</div>
         {letter.attachmentList?.length?<WebmailAttachments key={JSON.stringify([letter.accountId,letter.validity,letter.uid])} attachments={letter.attachmentList} companyId={companyId} accountId={letter.accountId} validity={letter.validity} uid={letter.uid} folder={letter.folder}/>:letter.attachments.length>0&&<p className={styles.attachments}><Paperclip size={16} aria-hidden="true"/> Anexos: {letter.attachments.join(", ")} · <a href="https://webmail-seguro.com.br/" target="_blank" rel="noreferrer">Abrir webmail da hospedagem</a></p>}
         {letter.folder==="inbox"&&<details className={styles.salesContext}>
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
         </details>}
         {canWrite&&letter.folder!=="sent"&&letter.folder!=="drafts"&&letter.folder!=="outbox"&&letter.recipient&&<section className={styles.replyCard} aria-label="Responder e-mail"><h4>Responder e-mail</h4>
         {flowSuggestion&&<div className={styles.flowResult} data-kind={flowSuggestion.kind} aria-label="Sugestão do fluxo">
           <strong>{flowSuggestion.title}{flowSuggestion.team?" · "+flowSuggestion.team:""}</strong>
           <span>{flowSuggestion.kind==="draft"?"Foi encontrado um rascunho para revisar.":flowSuggestion.reason}</span>
           {flowSuggestion.kind==="draft"&&<button type="button" disabled={busy} onClick={()=>{if(mayDiscard())setDraft(flowSuggestion.text);}}>Usar rascunho do fluxo</button>}
         </div>}
         <p>De <strong>{account.address}</strong> para <strong>{letter.recipient}</strong></p><label>Resposta<textarea rows={6} maxLength={20000} value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)}/></label>
         {signature&&<><label><input type="checkbox" checked={useReplySignature} disabled={busy} onChange={e=>setUseReplySignature(e.target.checked)}/> Usar assinatura da conta</label>{useReplySignature&&<pre className={styles.signaturePreview}>{signature}</pre>}</>}
         {replyUncertain&&<p role="status" className={styles.notice} data-status-tone="warning">O envio não foi confirmado. Confira Enviados antes de repetir.</p>}
         <div className={styles.tools}>
         <details className={styles.replyTools}><summary><Sparkles size={16} aria-hidden="true"/> Modelos e IA</summary><div className={styles.tools}><label>Modelo de resposta<select value={template} onChange={event=>setTemplate(event.target.value)}><option value="">Escolha um modelo</option>{webmailResponseTemplates.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label><button disabled={busy||!template} onClick={()=>{const selected=webmailResponseTemplates.find(t=>t.id===template);if(selected&&mayDiscard())setDraft(selected.text);}}>Usar modelo</button>
         <button className={styles.ai} disabled={busy} onClick={()=>void run(async()=>{
           if(!mayDiscard())return;
           const data=await api<{draft:string}>("/assistente",{mode:"draft",messages:[{subject:letter.subject,text:letter.text}]});setDraft(data.draft);
         })}><Sparkles size={15} aria-hidden="true"/> Sugerir resposta com IA</button></div></details><button className={styles.primary} disabled={busy||!draft.trim()||!signatureReady||replyUncertain} onClick={()=>sendMessage({action:"reply",account:letter.accountId,folder:letter.folder,uid:letter.uid,validity:letter.validity,text:draft,useSignature:useReplySignature},letter.subject,()=>setDraft(""),()=>setReplyUncertain(true))}>Enviar resposta</button></div></section>}
       </article>:<div className={styles.readerEmpty}><Mail size={26} aria-hidden="true"/><strong>Selecione um e-mail da fila à esquerda</strong><small>Use Caixa completa para encontrar mensagens anteriores.</small></div>}
     </div>}
     {account&&<footer className={styles.liveFooter}>
       <button disabled={busy||!!compose} onClick={()=>{if(mayDiscard())void run(async()=>{
         const result=await api<{accounts:Account[]}>("",{action:"disconnect",account:active});
         setAccounts(result.accounts);setList(empty);clearLetter();setActive("");delete markers.current[active];
         if(result.accounts.length)await openAccount(result.accounts[0].id);
         setStatus("Conta de e-mail desconectada.","success");
       });}}>Desconectar esta conta</button>
     </footer>}
   </>}
 </section>;
}
