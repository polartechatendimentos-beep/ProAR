"use client";
import { pmocOnTimeRate } from "@/lib/demand-trends";
import { useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2 } from "lucide-react";
import { pmocVisitOrderSeed, pmocVisitQueue, type PmocVisitOrder, type PmocVisitPlan, type PmocVisitStatus } from "@/lib/pmoc-visit-monitor";
import { agendaToday } from "@/lib/agenda-calendar";

const filters=["Vencida","Remarcada","Sem histórico confirmável","Em dia"] as const;
const dateLabel=(value:string)=>value.split("-").reverse().join("/");

export function PmocVisitMonitor({plans,orders,onEdit,onOpenOrder,onScheduleVisit}:{plans:PmocVisitPlan[];orders:PmocVisitOrder[];onEdit:(plan:PmocVisitPlan)=>void;onOpenOrder:(orderId:string)=>void;onScheduleVisit?:(seed:NonNullable<ReturnType<typeof pmocVisitOrderSeed>>)=>void}){
  const [filter,setFilter]=useState<PmocVisitStatus|"Todas">("Todas");
  const today=agendaToday();
  const visits=pmocVisitQueue(plans,orders,today);
  const rows=visits.filter(item=>filter==="Todas"||item.status===filter);
  return <section className="pmoc-table-card" aria-labelledby="pmoc-visit-monitor-title">
    <header className="pmoc-table-head"><div><h3 id="pmoc-visit-monitor-title">Visitas preventivas {visits.length>0&&<span className={`pmoc-ontime-rate ${(pmocOnTimeRate(visits.map(item=>item.status))??0)>=80?"ok":"pending"}`} title="Planos com a visita em dia">{pmocOnTimeRate(visits.map(item=>item.status))}% em dia</span>}</h3><p>Compare a data prevista, a OS vinculada e o último registro de execução. Remarcada indica uma OS futura após a data prevista, sem execução confirmada.</p></div></header>
    <div className="tabs pmoc-tabs" aria-label="Filtrar situação das visitas">
      {(["Todas",...filters] as const).map(label=><button key={label} type="button" className={filter===label?"active":""} aria-pressed={filter===label} onClick={()=>setFilter(label)}>{label} ({label==="Todas"?visits.length:visits.filter(item=>item.status===label).length})</button>)}
    </div>
    {rows.length?<div className="table-wrap"><table className="pmoc-table">
      <thead><tr><th>CLIENTE / LOCAL</th><th>PREVISTA</th><th>VISITA VINCULADA</th><th>ÚLTIMA EXECUÇÃO</th><th>SITUAÇÃO</th><th>AÇÃO</th></tr></thead>
      <tbody>{rows.map(({plan,due,linked,plannedOn,lastConfirmed,evidence,status})=><tr key={plan.id}>
        <td><strong>{plan.client||plan.name||"Plano sem cliente"}</strong>{[plan.unit,plan.sector,plan.room].filter(Boolean).length>0&&<><br/>{[plan.unit,plan.sector,plan.room].filter(Boolean).join(" • ")}</>}</td>
        <td>{due?dateLabel(due):"Sem data prevista"}</td>
        <td>{linked?<button type="button" className="outline-btn compact" onClick={()=>onOpenOrder(linked.id)} aria-label={`Abrir OS ${linked.id}`}>{linked.id}{plannedOn&&` · ${dateLabel(plannedOn)}`}</button>:plan.plannedVisitOrderId?"Vínculo indisponível":"Nenhuma OS vinculada"}</td>
        <td>{lastConfirmed&&<>{dateLabel(lastConfirmed)}<br/></>}{evidence}</td>
        <td><span className={status==="Em dia"?"pmoc-pill ok":"pmoc-pill pending"}>{status==="Em dia"?<CheckCircle2 size={12} aria-hidden="true"/>:status==="Remarcada"?<CalendarClock size={12} aria-hidden="true"/>:<AlertTriangle size={12} aria-hidden="true"/>}{status}</span></td>
        <td><button type="button" className="outline-btn compact" onClick={()=>onEdit(plan)} aria-label={`Revisar plano de ${plan.client||plan.name||plan.id}`}>Revisar plano</button>{onScheduleVisit&&!linked&&status!=="Em dia"&&(()=>{const seed=pmocVisitOrderSeed(plan,due,today);return seed?<> <button type="button" className="outline-btn compact" onClick={()=>onScheduleVisit(seed)} aria-label={`Abrir OS da visita de ${plan.client||plan.name||plan.id}`}>Abrir OS da visita</button></>:null;})()}</td>
      </tr>)}</tbody>
    </table></div>:<div className="pmoc-empty"><p>Nenhuma visita nesta seleção.</p></div>}
  </section>;
}
