"use client";
import { useMemo, useState } from "react";
import { CalendarClock, ClipboardCheck, ChevronRight } from "lucide-react";
import { operationalOrderReview, type ReviewBucket, type ReviewEntry } from "@/lib/operational-review-queue";
import type { OperationalAction } from "@/lib/action-center";

const groups = ["Atrasadas", "Sem técnico", "Faturamento"] as const;
const formatDate = (date?: string) => date ? date.split("-").reverse().join("/") : "Data não informada";
export function OperationalReviewQueue({orders,modules,onOpen,canViewFiscal}: { orders:Record<string,unknown>[]; modules:Record<string,Record<string,unknown>[]>; onOpen:(action:OperationalAction)=>void; canViewFiscal:boolean }) {
  const [bucket,setBucket] = useState<ReviewBucket>("Atrasadas");
  const [page,setPage] = useState(0);
  const entries=useMemo(()=>operationalOrderReview(orders,modules).filter(entry=>canViewFiscal||entry.bucket!=="Faturamento"),[orders,modules,canViewFiscal]);
  const visible=entries.filter(entry=>entry.bucket===bucket);
  const change=(value:ReviewBucket)=>{setBucket(value);setPage(0);};
  const currentPage=Math.min(page,Math.max(0,Math.ceil(visible.length/10)-1));
  const open=(entry:ReviewEntry)=>onOpen({id:`review-${entry.bucket}-${entry.id}`,recordId:entry.id,title:`Revisar ${entry.id}`,detail:entry.guidance,module:"Ordens de serviço",category:"OS",priority:entry.bucket==="Faturamento"?2:1,tone:entry.bucket==="Faturamento"?"amber":"red",dueDate:entry.date});
  return <section className="panel" aria-labelledby="operational-review-heading"><div className="panel-head"><div><span className="section-kicker"><ClipboardCheck size={14}/> REVISÃO ASSISTIDA</span><h2 id="operational-review-heading">Ordens a revisar</h2><p>Confira cada registro. Nenhuma OS será concluída, faturada ou reagendada automaticamente.</p></div></div><div className="management-toolbar" aria-label="Grupos de revisão">{groups.filter(value=>canViewFiscal||value!=="Faturamento").map(value=><button type="button" key={value} className={`outline-btn compact ${bucket===value?"active":""}`} aria-pressed={bucket===value} onClick={()=>change(value)}>{value} · {entries.filter(entry=>entry.bucket===value).length}</button>)}</div><div className="workday-list">{visible.slice(currentPage*10,currentPage*10+10).map(entry=><button key={entry.bucket+entry.id} type="button" onClick={()=>open(entry)}><CalendarClock size={15}/><span><b>{entry.id} · {entry.client}</b><small>{formatDate(entry.date)} · {entry.guidance}</small></span><ChevronRight size={15}/></button>)}</div>{!visible.length&&<p className="agenda-hint">Nenhuma OS neste grupo de revisão.</p>}{visible.length>10&&<div className="management-toolbar"><button className="outline-btn compact" type="button" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Anterior</button><span>{currentPage*10+1}–{Math.min(currentPage*10+10,visible.length)} de {visible.length}</span><button className="outline-btn compact" type="button" disabled={(currentPage+1)*10>=visible.length} onClick={()=>setPage(currentPage+1)}>Próxima</button></div>}</section>;
}
