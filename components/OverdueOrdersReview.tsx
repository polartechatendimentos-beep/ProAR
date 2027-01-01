"use client";
import { useMemo, useState } from "react";
import { CalendarClock, Hourglass, ClipboardCheck } from "lucide-react";
import {overdueReviewEvidence,overdueReviewSnapshot,type OverdueReviewOrder,type OverdueWaitRequest,type ReviewCategory} from "@/lib/overdue-order-review";

const categories:ReviewCategory[]=["Conferir execução","Dados incompletos","Conferir agendamento"];
export function OverdueOrdersReview<T extends OverdueReviewOrder>({orders,canEdit,onApply,onOpen}:{orders:T[];canEdit:boolean;onApply:(request:OverdueWaitRequest)=>Promise<boolean>;onOpen:(order:T)=>void}){
 const [selected,setSelected]=useState<Map<string,string>>(new Map());
 const [query,setQuery]=useState("");
 const [category,setCategory]=useState<ReviewCategory|"Todos">("Todos");
 const [reason,setReason]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const sorted=useMemo(()=>[...orders].sort((a,b)=>String(a.date||"").localeCompare(String(b.date||""))||a.id.localeCompare(b.id)).map(order=>({order,...overdueReviewEvidence(order),snapshot:overdueReviewSnapshot(order)})),[orders]);
 const visible=sorted.filter(row=>(category==="Todos"||row.category===category)&&[row.order.id,row.order.client,row.order.service,row.order.tech].join(" ").toLocaleLowerCase("pt-BR").includes(query.trim().toLocaleLowerCase("pt-BR")));
 const matching=sorted.filter(row=>selected.has(row.order.id));
 const stale=matching.some(row=>selected.get(row.order.id)!==row.snapshot||!row.canWait)||matching.length!==selected.size;
 function toggle(id:string,snapshot:string){setConfirmed(false);setNotice("");setSelected(old=>{const next=new Map(old);if(next.has(id))next.delete(id);else next.set(id,snapshot);return next;});}
 function clear(){setSelected(new Map());setConfirmed(false);setNotice("");}
 async function apply(){
  if(!canEdit||busy||stale||!confirmed||!selected.size||reason.trim().length<10)return;
  const request={rows:[...selected].map(([id,snapshot])=>({id,snapshot})),reason:reason.trim(),confirmed};
  setBusy(true);setNotice("");
  try{const ok=await onApply(request);if(ok){clear();setReason("");setNotice(`${request.rows.length} OS atualizada(s) para aguardando retorno.`);}else{setConfirmed(false);setNotice("Não foi possível confirmar o salvamento. Atualize e confira as OS antes de tentar novamente.");}}catch{setConfirmed(false);setNotice("Falha no salvamento. Nenhuma confirmação de atualização foi recebida.");}finally{setBusy(false);}
 }
 if(!sorted.length)return null;
 return <details className="overdue-review" open>
  <summary><b><ClipboardCheck size={16}/> Revisar OS atrasadas</b><small>{sorted.length} OS em aberto com data passada</small></summary>
  <p>Confirme o que realmente ocorreu. Fotos, assinaturas e check-in são indícios para conferência, não confirmação de execução. Abra a OS para concluir, cancelar ou reagendar com data, horário e técnico disponíveis.</p>
  <div className="overdue-review-actions" role="group" aria-label="Filtrar revisão de atrasadas">
   {(["Todos",...categories] as const).map(item=><button key={item} type="button" aria-pressed={category===item} className={`outline-btn compact ${category===item?"active":""}`} onClick={()=>setCategory(item)}>{item} · {item==="Todos"?sorted.length:sorted.filter(row=>row.category===item).length}</button>)}
   <label>Buscar OS<input aria-label="Buscar na revisão de atrasadas" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Cliente, número, técnico ou serviço"/></label>
  </div>
  <div className="overdue-review-actions"><button type="button" className="outline-btn compact" disabled={!selected.size||busy} onClick={clear}>Limpar seleção ({selected.size})</button><small>O lote só registra espera de retorno quando cada caso estiver confirmado. As demais ações são individuais.</small></div>
  <ul className="overdue-review-list">{visible.map(row=><li key={row.order.id} className="overdue-review-row"><label><input type="checkbox" aria-label={"Selecionar "+row.order.id} checked={selected.has(row.order.id)} disabled={!canEdit||busy||!row.canWait} onChange={()=>toggle(row.order.id,row.snapshot)}/><b>{row.order.id}</b><span data-proar-client-name="">{row.order.client||"CLIENTE NÃO INFORMADO"}</span><small>{row.order.service||"Sem serviço"} · {String(row.order.date||"").split("-").reverse().join("/")} {row.order.time||""} · {row.order.tech||"Sem técnico"} · {row.order.status}</small><small data-review-category={row.category}>{row.category}{row.evidence.length?" · "+row.evidence.join(", "):""}{row.missing.length?" · Falta: "+row.missing.join(", "):""}</small></label><button type="button" className="outline-btn compact" aria-label={"Abrir OS "+row.order.id} onClick={()=>onOpen(row.order)} disabled={busy}><CalendarClock size={15}/> Abrir OS</button></li>)}</ul>
  {!visible.length&&<p className="agenda-hint">Nenhuma OS corresponde aos filtros.</p>}
  {selected.size>0&&<div className="overdue-review-actions" role="group" aria-label="Confirmar espera em lote"><strong>{selected.size} selecionada(s), inclusive fora do filtro atual.</strong>{stale&&<p role="alert">Uma seleção mudou. Limpe e confira novamente.</p>}<label>Motivo real da espera<input value={reason} maxLength={200} onChange={event=>{setReason(event.target.value);setConfirmed(false);}} placeholder="Ex.: cliente solicitou retorno"/></label><label><input type="checkbox" checked={confirmed} disabled={busy||stale} onChange={event=>setConfirmed(event.target.checked)}/> Conferi cada OS selecionada e a equipe realmente aguarda resposta do cliente.</label><button type="button" className="outline-btn" disabled={!canEdit||busy||stale||!confirmed||reason.trim().length<10} onClick={()=>void apply()}><Hourglass size={15}/>{busy?"Salvando…":"Confirmar aguardando retorno"}</button></div>}
  {notice&&<p className="sync-note" role="status">{notice}</p>}
 </details>;
}
