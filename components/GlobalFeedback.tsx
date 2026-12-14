"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, RefreshCw, X, XCircle } from "lucide-react";
import { feedbackEventName, fieldValidationNotice, notifyFeedback, type FeedbackAction, type FeedbackMessage, type FeedbackTone } from "@/lib/ui-feedback";

type Toast = Required<Pick<FeedbackMessage,"id"|"message"|"title"|"tone"|"duration">> & { detail?: string; actions?: FeedbackAction[] };

const iconFor = (tone: FeedbackTone) => tone === "success" ? CheckCircle2 : tone === "change" ? RefreshCw : tone === "error" ? XCircle : tone === "warning" ? AlertTriangle : Info;

export function GlobalFeedback() {
  const [items,setItems]=useState<Toast[]>([]);
  const timers=useRef(new Map<string,number>());
  const recent=useRef(new Map<string,number>());

  const remove=(id:string)=>{
    const timer=timers.current.get(id);
    if(timer) window.clearTimeout(timer);
    timers.current.delete(id);
    setItems(current=>current.filter(item=>item.id!==id));
  };

  useEffect(()=>{
    const handler=(event:Event)=>{
      const input=(event as CustomEvent<FeedbackMessage>).detail;
      if(!input?.message) return;
      const normalized=input.message.toLocaleLowerCase("pt-BR").replace(/[^a-z0-9á-ú]+/gi," ").trim();
      const semantic=/sistema bloqueado/.test(normalized)?"system-blocked":/obras|banco online|lista de obras/.test(normalized)&&/indisponível|offline|não foi enviada/.test(normalized)?"works-online-unavailable":`${input.tone??"info"}:${normalized}`;
      const now=Date.now();
      const last=recent.current.get(semantic)??0;
      if(now-last<(semantic==="system-blocked"||semantic==="works-online-unavailable"?5000:500)) return;
      recent.current.set(semantic,now);
      for(const [key,time] of recent.current) if(now-time>30000) recent.current.delete(key);
      const toast:Toast={
        id:input.id ?? `feedback-${Date.now()}`,
        message:input.message,
        title:input.title ?? "Informação",
        tone:input.tone ?? "info",
        duration:input.duration ?? 3600,
        detail:input.detail,
        actions:input.actions,
      };
      setItems(current=>[...current.filter(item=>item.id!==toast.id),toast].slice(-4));
      const existing=timers.current.get(toast.id);
      if(existing) window.clearTimeout(existing);
      if(toast.duration>0) timers.current.set(toast.id,window.setTimeout(()=>remove(toast.id),toast.duration));
    };
    const invalid=(event:Event)=>{
      const field=event.target;
      if(!(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement))return;
      if(!field.form||field.form.noValidate||field.form.querySelector("input:invalid, select:invalid, textarea:invalid")!==field)return;
      notifyFeedback({message:fieldValidationNotice(field.type,field.validity),title:"Revise os dados",tone:"error"});
    };
    window.addEventListener(feedbackEventName,handler);
    document.addEventListener("invalid",invalid,true);
    return()=>{
      window.removeEventListener(feedbackEventName,handler);
      document.removeEventListener("invalid",invalid,true);
      timers.current.forEach(timer=>window.clearTimeout(timer));
      timers.current.clear();
    };
  },[]);

  if(!items.length) return null;
  return <aside className="global-feedback-stack" aria-live="polite" aria-relevant="additions">
    {items.map(item=>{
      const Icon=iconFor(item.tone);
      return <article key={item.id} className={`global-feedback-toast ${item.tone}`} role={item.tone==="error"?"alert":"status"}>
        <span className="global-feedback-icon"><Icon size={19}/></span>
        <div className="global-feedback-copy">
          <strong>{item.title}</strong>
          <p>{item.message}</p>
          {item.detail&&<small>{item.detail}</small>}
          {item.actions?.length ? <div className="global-feedback-actions">{item.actions.map((action,index)=><button type="button" key={`${item.id}-action-${index}`} onClick={()=>{try{action.onClick();}finally{remove(item.id);}}}>{action.label}<span aria-hidden="true">→</span></button>)}</div> : null}
        </div>
        <button type="button" aria-label="Fechar notificação" onClick={()=>remove(item.id)}><X size={15}/></button>
        <i className="global-feedback-progress" style={{animationDuration:`${item.duration}ms`}}/>
      </article>;
    })}
  </aside>;
}
