"use client";
import {CheckCheck,Plus,Search} from "lucide-react";
import type {ComponentPropsWithoutRef,Ref} from "react";
import styles from "./channel-inbox-controls.module.css";

export type InboxFilterKey="all"|"mine"|"waiting"|"unread"|"pinned";
export type InboxFilter={key:InboxFilterKey;label:string;count:number;tone?:"all"|"waiting"|"unread"|"pinned";pressed:boolean};
export function InboxQueueTitle({count,scope,canOpen=true,open,openLabel,buttonText="Nova",onOpen,className=""}:{count:number;scope:string;canOpen?:boolean;open:boolean;openLabel:string;buttonText?:string;onOpen:()=>void;className?:string}){
 return <div className={styles.title+" "+className} data-channel-inbox-title=""><div><h2>Conversas <span>{count}</span></h2><small>{scope}</small></div>{canOpen&&<button type="button" aria-label={openLabel} title={openLabel} aria-expanded={open} onClick={onOpen}><Plus size={15} aria-hidden="true"/> {buttonText}</button>}</div>;
}
export function InboxQueueSearch({inputRef,className="",...props}:ComponentPropsWithoutRef<"input">&{inputRef?:Ref<HTMLInputElement>}){
 return <label className={styles.search+" "+className} data-channel-inbox-search=""><Search size={16} aria-hidden="true"/><input {...props} ref={inputRef}/></label>;
}
export function InboxQuickFilters({filters,onSelect,ariaLabel,className=""}:{filters:readonly InboxFilter[];onSelect:(mode:InboxFilterKey)=>void;ariaLabel:string;className?:string}){
 return <div className={styles.strip+" "+className} data-channel-inbox-filters="" role="group" aria-label={ariaLabel}>{filters.map(filter=><button key={filter.key} type="button" data-filter-tone={filter.tone||"all"} aria-pressed={filter.pressed} onClick={()=>onSelect(filter.key)}><span>{filter.label}</span><strong>{filter.count}</strong></button>)}</div>;
}

export function InboxAttendedFilter({count,active,onToggle}:{count:number;active:boolean;onToggle:()=>void}){
 return <button type="button" className={styles.attendedFilter} data-inbox-attended-filter aria-pressed={active} onClick={onToggle}><CheckCheck size={15} aria-hidden="true"/> Atendidos <strong>{count}</strong>{active&&<span> · Voltar à fila</span>}</button>;
}
