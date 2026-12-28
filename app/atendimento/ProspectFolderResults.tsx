"use client";
import {useEffect,useRef,useState} from "react";
import {RefreshCw,BarChart3} from "lucide-react";
import type {FolderOutcome,FolderDelivery,prospectFolderOutcomeCounts} from "@/lib/chatdesk-prospect-folder-outcomes";
import prospect from "./prospect.module.css";
const labels:Record<FolderDelivery,string>={sem_registro:"Sem folder vinculado",sem_canal:"Sem telefone válido",indisponivel:"Consulta indisponível",origem_conferir:"Origem a conferir",processando:"Em processamento",aceito:"Aceito pelo WhatsApp",entregue:"Entrega registrada",lido:"Leitura registrada",falha:"Falha registrada",bloqueado:"Bloqueado",incerto:"Envio sem confirmação"};
type View={rows:FolderOutcome[];counts:ReturnType<typeof prospectFolderOutcomeCounts>;total:number;offset:number;pageSize:number;hasMore:boolean;checkedAt:string;mode:"read-only"};
export function ProspectFolderResults({companyId,planId}:{companyId:string;planId:string}){
 const [view,setView]=useState<View|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[filter,setFilter]=useState("todos");
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function load(offset:number){
  if(busy)return;
  const controller=new AbortController();active.current?.abort();active.current=controller;setBusy(true);setNotice("");setView(null);
  try{
   const response=await fetch("/api/atendimento/prospeccao/campanhas/resultados?"+new URLSearchParams({id:planId,offset:String(offset)}),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
   const data=await response.json();if(!response.ok||data.mode!=="read-only")throw Error(data.error||"Histórico indisponível.");
   if(!controller.signal.aborted)setView(data);
  }catch(error){if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Não foi possível consultar.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const rows=(view?.rows||[]).filter(r=>filter==="todos"||filter==="respostas"&&r.response!=="sem_vinculo"||filter==="interesse"&&r.response==="interesse"||filter==="pendentes"&&["aceito","entregue","lido"].includes(r.delivery)&&r.response==="sem_vinculo"&&!r.optOut||filter==="atencao"&&["falha","bloqueado","incerto","indisponivel","origem_conferir","processando"].includes(r.delivery)||filter===r.delivery);
 const stamp=(at:string)=>Number.isFinite(Date.parse(at))?new Date(at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"Horário a conferir";
 return <section className={prospect.followupAgenda} aria-label="Resultados dos folders">
  <h3><BarChart3 size={16}/> Resultados do folder</h3><p>Consulta da última arte vinculada a cada empresa desta pesquisa. Uma resposta só é atribuída se citar diretamente o folder na mesma conta. Mensagens antigas sem vínculo não são contabilizadas; ausência de resposta vinculada não significa que o cliente não respondeu.</p>
  <button type="button" disabled={busy} onClick={()=>void load(view?.offset||0)}><RefreshCw size={15}/> {busy?"Consultando…":"Consultar resultados"}</button>
  {notice&&<p role="status">{notice}</p>}
  {view&&<>
   <div className={prospect.indicatorGrid}>{([["Registros nesta página",view.counts.records,"blue"],["Aceitos",view.counts.accepted,"green"],["Entregues / lidos",view.counts.delivered,"green"],["Respostas citadas",view.counts.responses,"purple"],["Interesse explícito",view.counts.interest,"green"],["Sem resposta vinculada",view.counts.pending,"amber"],["A conferir",view.counts.attention,"red"]] as const).map(([label,value,tone])=><div key={label} data-tone={tone}><strong>{value}</strong><small>{label}</small></div>)}</div>
   <p>Registros {view.rows.length?view.offset+1:0}–{view.offset+view.rows.length} de {view.total}. Totais somente da página. Atualizado: {stamp(view.checkedAt)}.</p>
   <label>Filtrar nesta página<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="todos">Todos</option><option value="respostas">Respostas citadas</option><option value="interesse">Interesse explícito</option><option value="pendentes">Sem resposta vinculada</option><option value="atencao">Envios a conferir</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <div className={prospect.portfolioRows}>{rows.map(row=><article key={row.leadId} className={prospect.portfolioRow}>
    <div><strong>{row.name}</strong><small>{row.city}</small>{row.folderAt&&<small>Folder: {stamp(row.folderAt)}</small>}{row.replyAt&&<small>Resposta: {stamp(row.replyAt)}</small>}</div>
    <div className={prospect.portfolioBadges}><span data-tone={["entregue","lido"].includes(row.delivery)?"green":row.delivery==="aceito"?"blue":["bloqueado","falha","incerto"].includes(row.delivery)?"red":"neutral"}>{labels[row.delivery]}</span><span data-tone={row.response==="interesse"?"green":row.response==="citada"?"purple":"neutral"}>{row.response==="interesse"?"Interesse explícito":row.response==="citada"?"Resposta citada":"Sem resposta vinculada"}</span>{row.optOut&&<span data-tone="red">Não contatar</span>}</div>
   </article>)}</div>
   {!rows.length&&<p>Nenhum resultado neste filtro.</p>}
   <div className={prospect.actions}><button disabled={busy||view.offset===0} onClick={()=>void load(Math.max(0,view.offset-view.pageSize))}>Anterior</button><button disabled={busy||!view.hasMore} onClick={()=>void load(view.offset+view.pageSize)}>Próxima página</button></div>
  </>}
  <small>Relatório consultivo. Não gera follow-up nem retransmite folder.</small>
 </section>;
}
