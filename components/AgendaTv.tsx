"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {CalendarDays,ChevronLeft,ChevronRight,Maximize2,X} from "lucide-react";
import {agendaToday,navigateAgenda,type AgendaOrder} from "../lib/agenda-calendar";
import {agendaTvDays,agendaTvMode,agendaTvStatus,agendaTvTime,agendaTvWeekLabel,type AgendaTvMode} from "../lib/agenda-tv";
import styles from "./AgendaTv.module.css";

type Display = {companyName:string;confirmed:boolean;live:boolean};
const clock = new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"});
const dateLabel = new Intl.DateTimeFormat("pt-BR",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long"});
const weekdays = ["SEG","TER","QUA","QUI","SEX","SÁB","DOM"];
const techLabel = (value?:string)=>!value?.trim()||/^(a definir|n[aã]o definid[oa]|sem técnico|-)$/i.test(value.trim())?"Técnico a definir":value.trim();
const initials = (value?:string)=>techLabel(value)==="Técnico a definir"?"?":techLabel(value).split(/\s+/).slice(0,2).map(part=>part[0]).join("").toLocaleUpperCase("pt-BR");

export function AgendaTv<T extends AgendaOrder>({orders,companyId,display,clientName}:{orders:T[];companyId:string;display:Display;clientName:(order:T)=>string}){
 const dialog=useRef<HTMLDialogElement>(null),view=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false),[mode,setMode]=useState<AgendaTvMode>("Dia");
 const [anchor,setAnchor]=useState<string|null>(null),[now,setNow]=useState<Date|null>(null),[notice,setNotice]=useState("");
 const today=now?agendaToday(now):"";
 const period=anchor||today;
 function syncUrl(next:AgendaTvMode|null){
  const url=new URL(window.location.href);
  if(next)url.searchParams.set("tv",next==="Dia"?"dia":"semana");else url.searchParams.delete("tv");
  window.history.replaceState(window.history.state,"",url);
 }
 function show(next:AgendaTvMode){
  setMode(next);setAnchor(null);setNow(new Date());setNotice("");setOpen(true);syncUrl(next);
 }
 useEffect(()=>{
  const next=agendaTvMode(new URLSearchParams(window.location.search).get("tv"));
  if(!next)return;
  const frame=window.requestAnimationFrame(()=>{setMode(next);setNow(new Date());setOpen(true);});
  return()=>window.cancelAnimationFrame(frame);
 },[]);
 useEffect(()=>{
  const node=dialog.current;
  if(!open||!node)return;
  if(!node.open){if(typeof node.showModal==="function")node.showModal();else node.setAttribute("open","");}
  const timer=window.setInterval(()=>setNow(new Date()),15000);
  return()=>window.clearInterval(timer);
 },[open]);
 function change(next:AgendaTvMode){setMode(next);syncUrl(next);dialog.current?.scrollTo?.(0,0);}
 function close(){
  if(document.fullscreenElement===view.current)void document.exitFullscreen().catch(()=>{});
  if(dialog.current?.open&&typeof dialog.current.close==="function")dialog.current.close();
  setOpen(false);syncUrl(null);trigger.current?.focus({preventScroll:true});
 }
 async function fullscreen(){
  try{
   if(document.fullscreenElement===view.current)await document.exitFullscreen();
   else if(view.current?.requestFullscreen)await view.current.requestFullscreen();
   else{setNotice("O navegador não oferece tela cheia. O painel pode ser usado nesta janela.");return;}
   setNotice("");
  }catch{setNotice("O navegador não permitiu tela cheia. O painel continua disponível nesta janela.");}
 }
 const days=open?agendaTvDays(display.confirmed?orders:[],period,mode,companyId):[];
 const dayRows=days[0]?.orders||[];
 const person=(order:T)=><span className={styles.person}><b aria-hidden="true">{initials(order.tech)}</b><strong>{techLabel(order.tech)}</strong></span>;
 const title=mode==="Dia"?"Agenda do dia":"Agenda da semana";
 return <>
  <button ref={trigger} type="button" className={styles.trigger} onClick={()=>show("Dia")}><Maximize2 size={16} aria-hidden="true"/> Modo TV</button>
  {open&&createPortal(<dialog ref={dialog} className={styles.dialog} aria-labelledby="proar-agenda-tv-title" aria-modal="true" onCancel={e=>{e.preventDefault();close();}}>
   <div ref={view} className={styles.screen}>
    <header className={styles.header}>
     <div className={styles.heading}><small>PROAR • {display.companyName}</small><div><CalendarDays aria-hidden="true"/><div><h1 id="proar-agenda-tv-title">{title}</h1><p>{mode==="Semana"?agendaTvWeekLabel(days.map(item=>item.date)):period?dateLabel.format(new Date(period+"T12:00:00Z")):""}</p></div></div></div>
     <div className={styles.switch} role="group" aria-label="Período da TV">{(["Dia","Semana"] as const).map(item=><button type="button" key={item} aria-pressed={item===mode} onClick={()=>change(item)}>{item}</button>)}</div>
     <div className={styles.clock}><time dateTime={now?clock.format(now):undefined}>{now?clock.format(now):"--:--"}</time><div role="group" aria-label="Controles do painel"><button type="button" onClick={()=>setAnchor(navigateAgenda(period,mode,-1))} aria-label="Período anterior"><ChevronLeft size={16}/></button><button type="button" onClick={()=>setAnchor(null)}>Hoje</button><button type="button" onClick={()=>setAnchor(navigateAgenda(period,mode,1))} aria-label="Próximo período"><ChevronRight size={16}/></button><button type="button" onClick={()=>void fullscreen()} aria-label="Alternar tela cheia"><Maximize2 size={16}/></button><button type="button" onClick={close} aria-label="Fechar modo TV"><X size={17}/></button></div></div>
    </header>
    {notice&&<p role="status" className={styles.notice}>{notice}</p>}
    {!display.live&&<p role="status" className={styles.notice}>{display.confirmed?"Sem atualização no momento. Exibindo a última agenda recebida.":"Agenda indisponível. Aguarde a conexão com o ProAR."}</p>}
    {!display.confirmed?(display.live&&<p className={styles.empty} role="status">Carregando a agenda do ProAR…</p>):mode==="Dia"?<section className={styles.daily} aria-label="Atendimentos do dia">
     <div className={styles.columns} aria-hidden="true"><span>Horário</span><span>Cliente e serviço</span><span>Técnico</span><span>Status</span></div>
     {dayRows.map(order=>{const status=agendaTvStatus(order);return <article key={order.id} className={styles.row} data-tone={status.tone}>
      {status.tone==="active"&&<span className={styles.ribbon}>Em andamento</span>}
      <strong className={styles.slot}>{agendaTvTime(order)}</strong><div className={styles.customer}><strong>{clientName(order)}</strong><span>{order.service||"Serviço a definir"}</span></div>{person(order)}<span className={styles.status} data-tone={status.tone}>{status.label}</span>
     </article>;})}
     {!dayRows.length&&<p className={styles.empty}>Sem agendamentos para este dia.</p>}
    </section>:<section className={styles.week} aria-label="Agenda semanal">{days.map((item,index)=><section className={styles.day} key={item.date} data-today={item.date===today}>
     <header><h2>{weekdays[index]} {item.date.slice(-2)}</h2>{item.date===today&&<span>Hoje</span>}</header>
     {item.orders.length?<><div className={styles.weekEvent}><strong className={styles.weekTime}>{agendaTvTime(item.orders[0])}</strong><strong className={styles.weekCustomer}>{clientName(item.orders[0])}</strong>{person(item.orders[0])}</div>{item.orders.length>1&&<button className={styles.more} type="button" onClick={()=>{setAnchor(item.date);change("Dia");}}>+ {item.orders.length-1} {item.orders.length===2?"atendimento":"atendimentos"}</button>}</>:<p className={styles.free}>Sem agendamentos</p>}
    </section>)}</section>}
   </div>
  </dialog>,document.body)}
 </>;
}
