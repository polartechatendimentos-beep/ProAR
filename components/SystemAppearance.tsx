"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {clearOfflineLease} from "@/lib/mobile-day-policy";
import {PanelLeftClose,PanelLeftOpen} from "lucide-react";
import {usePathname} from "next/navigation";
import {normalizeMobileTheme,resolveMobileTheme,type MobileTheme} from "@/lib/mobile-experience";

type TableDensity="comfortable"|"compact";

const appearanceSlotEvent="proar:appearance-slot";
const sidebarSlotEvent="proar:sidebar-slot";
export function SystemSidebarSlot(){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{window.dispatchEvent(new CustomEvent(sidebarSlotEvent,{detail:ref.current}));return()=>{window.dispatchEvent(new CustomEvent(sidebarSlotEvent,{detail:null}));};},[]);
 return <div id="proar-sidebar-compact-slot" className="proar-sidebar-compact-slot" ref={ref}/>;
}
export function SystemAppearanceSlot(){
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    window.dispatchEvent(new CustomEvent(appearanceSlotEvent,{detail:ref.current}));
    return()=>{window.dispatchEvent(new CustomEvent(appearanceSlotEvent,{detail:null}));};
  },[]);
  return <div id="proar-appearance-slot" className="proar-appearance-slot" ref={ref}/>;
}

export function SystemAppearance(){
  const path=usePathname(),enabled=path==="/"||path==="/login";
  useEffect(()=>{if(!path.startsWith("/mobile")&&!window.location.hostname.startsWith("mobile.")){try{clearOfflineLease(sessionStorage);}catch{}}},[path]);
  const [theme,setTheme]=useState<MobileTheme>("dark"),[systemDark,setSystemDark]=useState(true),[compact,setCompact]=useState(false);
  const [highContrast,setHighContrast]=useState(false),[density,setDensity]=useState<TableDensity>("comfortable"),[toolbarOpen,setToolbarOpen]=useState(false);
  useEffect(()=>{
    if(!enabled)return;
    try{
      const stored=localStorage.getItem("proar-system-theme");
      if(stored)setTheme(normalizeMobileTheme(stored));
      setCompact(localStorage.getItem("proar-sidebar-compact")==="true");
      setHighContrast(localStorage.getItem("proar-high-contrast")==="true");
      setDensity(localStorage.getItem("proar-table-density")==="compact"?"compact":"comfortable");
    }catch{}
    const media=matchMedia("(prefers-color-scheme: dark)"),update=()=>setSystemDark(media.matches);
    update();media.addEventListener("change",update);return()=>media.removeEventListener("change",update);
  },[enabled]);
  useEffect(()=>{
    if(!enabled)return;
    const root=document.documentElement;
    root.dataset.proarSystemTheme=resolveMobileTheme(theme,systemDark);
    root.dataset.proarSidebarCompact=String(compact);
    root.dataset.proarHighContrast=String(highContrast);
    root.dataset.proarDensity=density;
    return()=>{
      delete root.dataset.proarSystemTheme;
      delete root.dataset.proarSidebarCompact;
      delete root.dataset.proarHighContrast;
      delete root.dataset.proarDensity;
    };
  },[theme,systemDark,compact,highContrast,density,enabled]);
  const [slot,setSlot]=useState<HTMLElement|null>(null);
  const [sidebarSlot,setSidebarSlot]=useState<HTMLElement|null>(null);
  useEffect(()=>{if(path!=="/")return;const update=(event:Event)=>setSidebarSlot((event as CustomEvent<HTMLElement|null>).detail);setSidebarSlot(document.getElementById("proar-sidebar-compact-slot"));window.addEventListener(sidebarSlotEvent,update);return()=>window.removeEventListener(sidebarSlotEvent,update);},[path]);
  useEffect(()=>{
    if(path!=="/")return;
    const onSlot=(event:Event)=>setSlot((event as CustomEvent<HTMLElement|null>).detail);
    setSlot(document.getElementById("proar-appearance-slot"));
    window.addEventListener(appearanceSlotEvent,onSlot);
    return()=>window.removeEventListener(appearanceSlotEvent,onSlot);
  },[path]);
  useEffect(()=>{
    if(!toolbarOpen)return;
    const close=(event:KeyboardEvent)=>{
      if(event.key!=="Escape")return;
      const trigger=document.querySelector<HTMLButtonElement>(".appearance-toolbar-trigger");
      if(document.activeElement?.closest(".proar-appearance-toolbar"))trigger?.focus();
      setToolbarOpen(false);
    };
    window.addEventListener("keydown",close);
    return()=>window.removeEventListener("keydown",close);
  },[toolbarOpen]);
  if(!enabled)return null;
  const embedded=path==="/"&&Boolean(slot);
  const saveHighContrast=(value:boolean)=>{setHighContrast(value);try{localStorage.setItem("proar-high-contrast",String(value));}catch{}};
  const toggleCompact=()=>{const next=!compact;setCompact(next);try{localStorage.setItem("proar-sidebar-compact",String(next));}catch{}};
  const saveDensity=(value:TableDensity)=>{setDensity(value);try{localStorage.setItem("proar-table-density",value);}catch{}};
  const controls=<aside className="proar-appearance-toolbar" data-embedded={embedded?"true":undefined} data-open={toolbarOpen ? "true" : "false"} aria-label="Aparência do sistema completo">
    <button className="appearance-toolbar-trigger" type="button" aria-expanded={toolbarOpen} aria-controls="proar-appearance-controls" onClick={()=>setToolbarOpen(value=>!value)}>{toolbarOpen ? "Fechar ajustes" : "Aparência"}</button>
    {toolbarOpen && <div id="proar-appearance-controls" className="appearance-toolbar-controls">
      <button type="button" onClick={toggleCompact} aria-pressed={compact} title="Recolher ou expandir o menu lateral">{compact ? "Expandir menu" : "Recolher menu"}</button>
      <label>Tema<select aria-label="Tema do sistema" value={theme} onChange={e=>{const next=normalizeMobileTheme(e.target.value);setTheme(next);try{localStorage.setItem("proar-system-theme",next);}catch{}}}><option value="dark">Escuro</option><option value="light">Claro</option><option value="auto">Automático</option></select></label>
      <details className="proar-appearance-advanced">
        <summary>Acessibilidade e densidade</summary>
        <div className="proar-appearance-advanced__body">
          <label><input type="checkbox" checked={highContrast} onChange={e=>saveHighContrast(e.target.checked)}/> Alto contraste para campo</label>
          <label>Densidade das tabelas<select aria-label="Densidade das tabelas" value={density} onChange={e=>saveDensity(e.target.value==="compact"?"compact":"comfortable")}><option value="comfortable">Confortável</option><option value="compact">Compacta</option></select></label>
        </div>
      </details>
    </div>}
  </aside>;
  return <>{embedded&&slot?createPortal(controls,slot):controls}{path==="/"&&sidebarSlot&&createPortal(<button type="button" className="proar-sidebar-compact-toggle" aria-label={compact?"Expandir menu lateral":"Recolher menu lateral"} title={compact?"Expandir menu lateral":"Recolher menu lateral"} aria-pressed={compact} onClick={toggleCompact}>{compact?<PanelLeftOpen size={17}/>:<PanelLeftClose size={17}/>}<span>{compact?"Expandir menu":"Recolher menu"}</span></button>,sidebarSlot)}</>;
}
