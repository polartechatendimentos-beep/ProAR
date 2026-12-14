"use client";
import {useState,useRef,useEffect} from "react";
import {WhatsAppAttachment,WhatsAppHistoryToolbar,useWhatsAppHistory} from "./WhatsAppHistory";
import {OperationBadge} from "./OperationBadge";
import {messageOperation} from "./operation-visual";
import ui from "./whatsapp-history.module.css";
type Group={id:string;name:string};
export function GroupInbox({companyId}:{companyId:string}) {
 const [groups,setGroups]=useState<Group[]>([]),[selected,select]=useState("");
 const [busy,setBusy]=useState(false),[status,setStatus]=useState("");
 const abort=useRef<AbortController|null>(null);
 useEffect(()=>()=>abort.current?.abort(),[]);
 const history=useWhatsAppHistory({companyId,id:selected,group:true});
 async function load() {
  if(abort.current)return;
  const controller=new AbortController();abort.current=controller;
  setBusy(true);setStatus("");
  try {
   const response=await fetch("/api/atendimento/grupos",{cache:"no-store",headers:{"X-Proar-Company-ID":companyId},signal:controller.signal});
   const data=await response.json();
   if(!response.ok||!Array.isArray(data.groups))throw Error(data.error||"Não foi possível consultar os grupos.");
   if(controller.signal.aborted)return;
   setGroups(data.groups);if(!data.groups.length)setStatus("Nenhum grupo disponível.");
   if(selected&&!data.groups.some((group:Group)=>group.id===selected))select("");
  }catch(e){if(!controller.signal.aborted)setStatus(e instanceof Error?e.message:"Não foi possível carregar os grupos.");}
  finally{if(!controller.signal.aborted)setBusy(false);if(abort.current===controller)abort.current=null;}
 }
 return <section><h2>Grupos de atendimento</h2><button type="button" disabled={busy} onClick={()=>void load()}>Consultar grupos</button>
   {!!groups.length&&<label>Grupo do WhatsApp<select disabled={busy} value={selected} onChange={e=>select(e.target.value)}><option value="">Selecione o grupo</option>{groups.map(g=><option value={g.id} key={g.id}>{g.name}</option>)}</select></label>}
   <p role="status">{busy?"Carregando grupos…":status}</p>
   {selected&&<><WhatsAppHistoryToolbar history={history}/><div className={ui.groups} aria-label="Histórico do grupo">{history.state.items.map(m=><article key={m.direction+":"+m.id} className={ui.groupMessage}><OperationBadge kind={messageOperation(m)}/> <strong>{m.actor||(m.direction==="out"?"Equipe":"Participante")}</strong> · <time dateTime={m.at}>{new Date(m.at).toLocaleString("pt-BR")}</time><p>{m.text}</p>
    {m.mediaKind&&<WhatsAppAttachment key={selected+":"+m.id} companyId={companyId} group id={selected} message={m}/>}
   </article>)}</div></>}
 </section>;
}
