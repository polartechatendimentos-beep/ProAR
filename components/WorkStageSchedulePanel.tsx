"use client";
import {useMemo,useState} from "react";
import {CalendarClock,Clock3,House,ArrowRight} from "lucide-react";
import {workStageQueue,simulateWorkStage,type WorkQueueEntry} from "@/lib/work-stage-schedule";
import {workPlanningBusinessDate} from "@/lib/work-material-estimate";
import "./work-stage-schedule.css";

const dateLabel=(value:string|null)=>value?value.split("-").reverse().join("/"):"—";
export function WorkStageSchedulePanel({entries,stages,completed,mapOnline,onOpenStage}:{entries:WorkQueueEntry[];stages:readonly string[];completed:string;mapOnline:boolean;onOpenStage:(stage:string)=>void}){
 const queue=useMemo(()=>workStageQueue(entries,stages,completed),[entries,stages,completed]);
 const [stage,setStage]=useState(()=>queue.rows.find(row=>row.units>0)?.stage??queue.rows[0]?.stage??"");
 const [rate,setRate]=useState(""),[start,setStart]=useState(()=>workPlanningBusinessDate()),[target,setTarget]=useState(""),[saturday,setSaturday]=useState(false);
 const selected=queue.rows.find(row=>row.stage===stage);
 const result=selected?simulateWorkStage(selected.units,Number(rate),start,target,saturday):null;
 return <section className="work-stage-schedule">
  <header><div><span><CalendarClock size={17}/> Cronograma consultivo</span><h3>Previsão de execução por etapa</h3></div><small>{mapOnline?"Mapa carregado":"Mapa local • confirme quando conectar"}</small></header>
  <p>Simule somente a fila atual de casas. Informe a capacidade total da equipe por dia. Não inclui outras etapas, áreas comuns, feriados, deslocamentos ou a disponibilidade real da agenda.</p>
  {(queue.unknown>0||queue.ambiguous>0)&&<p role="alert">A conferir: {queue.unknown} unidade(s) com etapa não identificada e {queue.ambiguous} registro(s) conflitante(s), excluídos da previsão.</p>}
  <div className="work-schedule-queue">{queue.rows.map(row=><button key={row.stage} type="button" className={stage===row.stage?"selected":""} onClick={()=>setStage(row.stage)}><span>{row.stage}</span><b><House size={14}/> {row.units}</b>{row.common>0&&<small>{row.common} área(s) comum(ns) separada(s)</small>}</button>)}</div>
  {selected&&<>
   <div className="work-schedule-fields">
    <label>Etapa selecionada<strong>{selected.stage} · {selected.units} casa(s)</strong></label>
    <label>Capacidade (casas/dia)<input type="number" min="0.01" max="1000" step="0.01" placeholder="Ex.: 3" value={rate} onChange={e=>setRate(e.target.value)}/></label>
    <label>Início planejado<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
    <label>Data-meta (opcional)<input type="date" value={target} onChange={e=>setTarget(e.target.value)}/></label>
   </div>
   <label className="work-schedule-saturday"><input type="checkbox" checked={saturday} onChange={e=>setSaturday(e.target.checked)}/> Incluir sábado como dia de trabalho</label>
   {result?.ok?selected.units>0?<div className="work-schedule-result" role="status">
    <article><small><Clock3 size={14}/> Dias de trabalho</small><strong>{result.workDays}</strong></article>
    <article><small>Início útil</small><strong>{dateLabel(result.effectiveStart)}</strong></article>
    <article><small>Conclusão simulada</small><strong>{dateLabel(result.finish)}</strong></article>
    {result.targetMet!==null&&<article data-tone={result.targetMet?"success":"warning"}><small>{result.targetMet?"Dentro da meta informada":"Fora da meta informada"}</small><strong>{result.requiredRate===null?"Sem dias úteis":result.requiredRate.toLocaleString("pt-BR",{maximumFractionDigits:2})+" casas/dia"}</strong><small>Capacidade mínima para a data-meta</small></article>}
   </div>:<p role="status">Nenhuma casa nesta etapa. Áreas comuns não entram neste cálculo.</p>:<p role="status">{result?.error??"Selecione uma etapa."}</p>}
   <footer><small>Simulação não salva nem altera a agenda ou os estados das casas.</small><button type="button" className="outline-btn" onClick={()=>onOpenStage(selected.stage)}>Ver unidades desta etapa <ArrowRight size={15}/></button></footer>
  </>}
 </section>;
}
