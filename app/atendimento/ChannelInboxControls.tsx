"use client";
import {CheckCheck,Plus,Search,Clock3,UsersRound,CalendarDays,Bell,Check,RotateCcw,SlidersHorizontal,EllipsisVertical} from "lucide-react";
import {useState,useRef,useEffect,type ComponentPropsWithoutRef,type Ref} from "react";
import styles from "./channel-inbox-controls.module.css";
import {operationalSteps,type OperationalStep,type OperationalStepFilter} from "../../lib/chatdesk-operational-next-step";

export type InboxFilterKey="all"|"mine"|"waiting"|"unread"|"pinned";
export type InboxFilter={key:InboxFilterKey;label:string;count:number;tone?:"all"|"waiting"|"unread"|"pinned";pressed:boolean};
export function InboxQueueTitle({count,scope,canOpen=true,open,openLabel,buttonText="Nova",onOpen,className=""}:{count:number;scope:string;canOpen?:boolean;open:boolean;openLabel:string;buttonText?:string;onOpen:()=>void;className?:string}){
 return <div className={styles.title+" "+className} data-channel-inbox-title=""><div><h2>Conversas <span>{count}</span></h2><small>{scope}</small></div>{canOpen&&<button type="button" aria-label={openLabel} title={openLabel} aria-expanded={open} onClick={onOpen}><Plus size={15} aria-hidden="true"/> {buttonText}</button>}</div>;
}
export function InboxQueueSearch({inputRef,className="",...props}:ComponentPropsWithoutRef<"input">&{inputRef?:Ref<HTMLInputElement>}){
 return <label className={styles.search+" "+className} data-channel-inbox-search=""><Search size={16} aria-hidden="true"/><input {...props} ref={inputRef}/></label>;
}
export function InboxQuickFilters({filters,onSelect,ariaLabel,className=""}:{filters:readonly InboxFilter[];onSelect:(mode:InboxFilterKey)=>void;ariaLabel:string;className?:string}){
 return <div className={styles.strip+" "+className} data-channel-inbox-filters="" role="group" aria-label={ariaLabel}>{filters.map(filter=><button key={filter.key} type="button" data-filter-key={filter.key} data-filter-tone={filter.tone||"all"} aria-label={filter.label+" "+filter.count} title={filter.label} aria-pressed={filter.pressed} onClick={()=>onSelect(filter.key)}><span>{filter.key==="waiting"?"Espera":filter.label}</span><strong>{filter.count}</strong></button>)}</div>;
}

export function InboxAttendedFilter({count,active,onToggle}:{count:number;active:boolean;onToggle:()=>void}){
 return <button type="button" className={styles.attendedFilter} data-inbox-attended-filter aria-pressed={active} onClick={onToggle}><CheckCheck size={15} aria-hidden="true"/> Atendidos <strong>{count}</strong>{active&&<span> · Voltar à fila</span>}</button>;
}


export function InboxQueueSettings({sector,sectors,onSector,order,onOrder,sectorLabel,orderLabel,step,stepCounts,onStep}:{sector:string;sectors:readonly string[];onSector:(value:string)=>void;order:"priority"|"recent";onOrder:(value:"priority"|"recent")=>void;sectorLabel:string;orderLabel:string;step?:OperationalStepFilter;stepCounts?:Record<OperationalStep,number>;onStep?:(value:OperationalStepFilter)=>void}){
 const [expanded,setExpanded]=useState(false);
 return <div className={styles.settingsWrap} data-inbox-settings-expanded={expanded}><button type="button" className={styles.mobileFilterToggle} aria-label="Filtros avançados" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}><SlidersHorizontal size={18} aria-hidden="true"/></button><div className={styles.settings} data-channel-inbox-settings="true"><label>Setor<select aria-label={sectorLabel} value={sector} onChange={event=>onSector(event.target.value)}><option>Todos</option>{sectors.map(item=><option key={item}>{item}</option>)}</select></label><label>Ordenar<select aria-label={orderLabel} value={order} onChange={event=>onOrder(event.target.value==="recent"?"recent":"priority")}><option value="priority">Por prioridade</option><option value="recent">Mais recentes</option></select></label>{onStep&&stepCounts&&<label className={styles.operationalFilter}>Próxima ação<select aria-label="Filtrar próxima ação" value={step||"all"} onChange={event=>onStep(event.target.value as OperationalStepFilter)}><option value="all">Todas as próximas ações</option>{(Object.keys(operationalSteps) as OperationalStep[]).map(key=><option key={key} value={key}>{operationalSteps[key]} ({stepCounts[key]})</option>)}</select></label>}</div></div>;
}
export function InboxOperationalBadge({step}:{step:OperationalStep}){
  if(step==="reply"||step==="review"||step==="closed")return null;
  return <small className={styles.operationalBadge} data-operational-step={step} title="Próxima ação sugerida; não altera o atendimento">{operationalSteps[step]}</small>;
}
export function InboxRowComplete({name,attended,busy,disabled,onClick}:{name:string;attended:boolean;busy:boolean;disabled:boolean;onClick:()=>void}){
 const [open,setOpen]=useState(false),[pending,setPending]=useState(false);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 const cancel=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;setPending(false);setOpen(false);};
 const label=attended?"Reabrir atendimento":"Marcar como atendido";
 function confirm(){
  if(busy||disabled||timer.current)return;
  setOpen(false);
  if(attended){onClick();return;}
  // A five-second cancellation window is deliberately before the write.
  // On navigation or a new inbound the existing server guards still apply.
  setPending(true);
  timer.current=setTimeout(()=>{timer.current=null;setPending(false);onClick();},5000);
 }
 return <div className={styles.rowAction} data-inbox-row-attended-action data-completed={attended} onKeyDown={event=>{if(event.key==="Escape")cancel();}}>
  <button type="button" className={styles.rowComplete} aria-label={"Ações de atendimento: "+name} title="Mais ações" disabled={disabled||busy||pending} aria-expanded={open} onClick={event=>{event.stopPropagation();setOpen(value=>!value);}}><EllipsisVertical size={19} aria-hidden="true"/></button>
  {open&&<div className={styles.rowMenu}><button type="button" aria-label={label+": "+name} disabled={disabled||busy} onClick={confirm}>{attended?<RotateCcw size={15}/>:<Check size={15}/>} {label}</button><button type="button" onClick={cancel}>Cancelar</button></div>}
  {pending&&<div className={styles.rowMenu} role="status"><small>Conclusão em 5 segundos · {name}</small><button type="button" onClick={cancel}>Desfazer</button></div>}
 </div>;
}
export function InboxLoadedSummary({waiting,unassigned,unassignedWaiting,today,unread,partial=false,className=""}:{waiting:number;unassigned:number;unassignedWaiting:number;today:number;unread:number;partial?:boolean;className?:string}){
 return <div className={styles.summaryFrame}><div className={styles.summary+" "+className} data-channel-inbox-summary="true" aria-label="Resumo dos atendimentos carregados">{([[Clock3,waiting,"Aguardando resposta humana","amber"],[UsersRound,unassigned,"Sem responsável · "+unassignedWaiting+" aguardando","violet"],[CalendarDays,today,"Atualizados hoje","emerald"],[Bell,unread,"Não lidas no ProAR","rose"]] as const).map(([Icon,value,label,tone])=><article key={tone} data-summary-tone={tone}><Icon size={23} aria-hidden="true"/><strong>{value}</strong><span>{label}</span></article>)}</div><small>Indicadores das conversas carregadas neste número{partial?" • há mais atendimentos para carregar":""}.</small></div>;
}
