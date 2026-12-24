"use client";
import {useEffect,useRef,useState} from "react";
import {messageMatches} from "@/lib/chatdesk-text-search";
import {Search} from "lucide-react";
import type {ChatMessage} from "@/lib/chatdesk-local";
export function WhatsAppHistory({companyId,phone,channel}:{companyId:string;phone:string;channel:string}){
 const [items,setItems]=useState<ChatMessage[]>([]),[page,setPage]=useState(1),[more,setMore]=useState(false),[number,setNumber]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const active=useRef<AbortController|null>(null);
 const [search,setSearch]=useState(""),[media,setMedia]=useState("");
 const visible=items.filter(m=>(!media||m.mediaKind===media)&&(!search.trim()||[m.text,m.mediaFileName,m.mediaKind].some(value=>value&&messageMatches(value,search,1).length>0)));
 useEffect(()=>()=>active.current?.abort(),[]);
 async function load(next:number){
  const ctrl=new AbortController();active.current=ctrl;setBusy(true);setError("");
  try{
   const query=new URLSearchParams({phone,channel,page:String(next)}),res=await fetch("/api/whatsapp/history?"+query,{headers:{"x-proar-company-id":companyId},cache:"no-store",signal:ctrl.signal});
   const result=await res.json();if(!res.ok)throw new Error(result.error||"Histórico indisponível.");
   if(ctrl.signal.aborted)return;
   setItems(prev=>{const all=next===1?result.items:[...result.items,...prev];return [...new Map<string,ChatMessage>(all.map((m:ChatMessage)=>[m.direction+":"+m.id,m])).values()].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));});
   setPage(next);setMore(result.hasMore);setNumber(result.accountNumber);
  }catch(e){if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:"Histórico indisponível.");}finally{if(!ctrl.signal.aborted)setBusy(false);}
 }
 return <details style={{padding:8}}><summary>Histórico no WhatsApp</summary>
 <p>Consulte mensagens enviadas e recebidas que o provedor ainda mantém. Não altera a fila do ProAR nem confirma a origem de mensagens anteriores à vinculação do número.</p>
 <button type="button" disabled={busy} onClick={()=>void load(1)}>{busy?"Consultando…":"Consultar histórico"}</button>
 {number&&<small> Número conectado: +{number}</small>}
 {error&&<small role="alert">{error}</small>}
 {number&&!items.length&&!busy&&<p>Nenhuma mensagem localizada nesta consulta.</p>}
 {number&&<div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}}><label style={{display:"flex",gap:6,alignItems:"center",flex:1,minWidth:140}}><Search size={15}/><input aria-label="Buscar histórico e nome de arquivo" placeholder="Buscar texto ou nome do arquivo" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Tipo de mídia no histórico" value={media} onChange={e=>setMedia(e.target.value)}><option value="">Todos</option><option value="foto">Fotos</option><option value="áudio">Áudios</option><option value="vídeo">Vídeos</option><option value="documento">Documentos</option></select><small>{visible.length} de {items.length} mensagens carregadas{more?" · há páginas anteriores":""}. Não pesquisa o conteúdo dos anexos.</small></div>}
 {more&&<button type="button" disabled={busy} onClick={()=>void load(page+1)}>Carregar anteriores</button>}
 <div style={{maxHeight:340,overflowY:"auto",display:"grid",gap:5}}>{visible.map(m=><article key={m.direction+":"+m.id} style={{padding:8,borderRadius:8,borderLeft:"3px solid "+(m.direction==="out"?"#10b981":"#38bdf8")}}><small>{m.direction==="out"?"Enviada":"Recebida"} · {new Date(m.at).toLocaleString("pt-BR")}</small><p>{m.mediaFileName||m.mediaKind||""} {m.text}</p></article>)}</div></details>;
}
