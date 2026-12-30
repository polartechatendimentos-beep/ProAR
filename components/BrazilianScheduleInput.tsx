"use client";
import {useEffect,useRef,useState,type InputHTMLAttributes} from "react";
import {displayScheduleValue,maskScheduleValue,parseScheduleValue,type ScheduleFieldKind} from "@/lib/schedule-field-format";
type Props=Omit<InputHTMLAttributes<HTMLInputElement>,"type"|"value"|"onChange"|"onInput"|"onBlur"|"pattern"|"maxLength"> & {kind:ScheduleFieldKind;value:string;onValueChange:(value:string)=>void;keepLastValid?:boolean;onInvalidChange?:(invalid:boolean)=>void};
/** Display Brazilian date / 24h clock independently of browser locale; emit only canonical ISO values.
 * An invalid edit clears the form's canonical value, so a stale date cannot be saved.
 * A read-only reference filter can retain the last valid date until entry finishes. */
export function BrazilianScheduleInput({kind,value,onValueChange,keepLastValid=false,onInvalidChange,...rest}:Props){
 const [draft,setDraft]=useState(()=>displayScheduleValue(value,kind));
 const emitted=useRef(value),input=useRef<HTMLInputElement>(null);
 const format=kind==="date"?"DD/MM/AAAA":"HH:MM (24h)";
 const parsed=parseScheduleValue(draft,kind),invalid=Boolean(draft)&&!parsed;
 const message=kind==="date"?"Informe uma data válida (DD/MM/AAAA).":"Informe um horário de 00:00 a 23:59.";
 useEffect(()=>{if(value!==emitted.current){emitted.current=value;setDraft(displayScheduleValue(value,kind));}},[value,kind]);
 useEffect(()=>{input.current?.setCustomValidity(invalid?message:"");},[invalid,message]);
 return <input {...rest} ref={input} type="text" lang="pt-BR" inputMode="numeric" autoComplete="off" placeholder={kind==="date"?"DD/MM/AAAA":"HH:MM"} title={format} maxLength={kind==="date"?10:5} value={draft} aria-invalid={Boolean(rest["aria-invalid"])||invalid||undefined}
  onChange={event=>{const next=maskScheduleValue(event.target.value,kind),canonical=parseScheduleValue(next,kind);setDraft(next);onInvalidChange?.(Boolean(next&&!canonical));event.currentTarget.setCustomValidity(next&&!canonical?message:"");if(canonical||!keepLastValid){emitted.current=canonical;onValueChange(canonical);}}}
  onBlur={()=>{if(keepLastValid&&!parsed){setDraft(displayScheduleValue(value,kind));onInvalidChange?.(false);input.current?.setCustomValidity("");}}}/>;
}
