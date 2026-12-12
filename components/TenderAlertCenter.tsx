"use client";
import {useMemo,useState,useEffect} from "react";
import {buildTenderAlerts} from "@/lib/procurement/tender-alerts";
import {tenderIdentity,type PipelineRecord,type PipelineTender} from "@/lib/tender-pipeline";
export function TenderAlertCenter({companyKey,tenders,records,onOpen}:{companyKey:string;tenders:PipelineTender[];records:PipelineRecord[];onOpen:(t:PipelineTender)=>void}){
 const [clock,setClock]=useState(()=>Date.now()),[read,setRead]=useState<string[]>([]),[showRead,setShowRead]=useState(false);
 const [monitor,setMonitor]=useState<PipelineTender[]>([]),[monitorWarning,setMonitorWarning]=useState("");
 useEffect(()=>{
  let active=true;let controller:AbortController|undefined;
  const refresh=async()=>{controller?.abort();controller=new AbortController();try{
   const response=await fetch("/api/licitacoes?monitor=1&raio_km=200&apenasAbertas=false",{cache:"no-store",signal:controller.signal});
   const payload=await response.json();if(!response.ok||!Array.isArray(payload.data))throw new Error("Monitor indisponível.");
   if(active){setMonitor(payload.data);setMonitorWarning("");}
  }catch(error){if(active&&!(error instanceof DOMException&&error.name==="AbortError"))setMonitorWarning("Não foi possível atualizar a base do monitor. Confira os prazos no portal.");}};
  void refresh();const timer=setInterval(()=>void refresh(),300000);
  return()=>{active=false;controller?.abort();clearInterval(timer);};
 },[companyKey]);
 const storageKey="proar:radar:alertas:v1:"+companyKey;
 useEffect(()=>{setRead([]);try{const saved=JSON.parse(localStorage.getItem(storageKey)||"[]");if(Array.isArray(saved))setRead(saved.filter(x=>typeof x==="string").slice(-500));}catch{}},[storageKey]);
 useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),60000);return()=>clearInterval(timer);},[]);
 const alerts=useMemo(()=>buildTenderAlerts([...new Map([...tenders,...monitor].map(t=>[tenderIdentity(t),t])).values()],records,clock),[tenders,monitor,records,clock]);
 const seen=new Set(read),unread=alerts.filter(a=>!seen.has(a.key)),visible=showRead?alerts:unread;
 function mark(keys:string[]){const next=[...new Set([...read,...keys])].slice(-500);setRead(next);try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}}
 return <section className="panel" style={{padding:12,display:"grid",gap:10,minWidth:0}}>
 <h3>Central de alertas de licitações</h3><p><b>{unread.length} alerta(s) não lido(s)</b> • Certames favoritos ou em acompanhamento.</p>
 <small>Faixas de 72h, 48h, 24h e 1h; atualizadas a cada minuto com a tela aberta. A base regional salva é consultada a cada cinco minutos, incluindo certames suspensos e encerrados. Alertas internos dependem da cobertura do monitor e dos acompanhamentos exibidos. A leitura é salva neste navegador, por empresa.</small>
 {monitorWarning&&<p role="status">{monitorWarning}</p>}
 <div style={{display:"flex",flexWrap:"wrap",gap:8}}><button type="button" className="outline-btn" onClick={()=>setShowRead(v=>!v)}>{showRead?"Ocultar lidos":"Mostrar lidos"}</button><button type="button" className="outline-btn" disabled={!unread.length} onClick={()=>mark(unread.map(a=>a.key))}>Marcar todos como lidos</button></div>
 {!visible.length&&<p>Nenhum alerta nesta visualização. Acompanhe ou favorite um certame no radar.</p>}
 {visible.map(a=><article key={a.key} style={{border:"1px solid var(--border,#405565)",borderRadius:10,padding:10,display:"grid",gap:6,overflowWrap:"anywhere"}}><b>{a.title}{seen.has(a.key)?" • Lido":""}</b><small>{a.tender.numeroControlePNCP||"Processo sem identificador PNCP"} • {new Date(a.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small><p>{a.tender.objetoCompra}</p><small>{a.detail}</small><div style={{display:"flex",flexWrap:"wrap",gap:8}}><button type="button" className="outline-btn" onClick={()=>onOpen(a.tender)}>Abrir certame</button><button type="button" className="outline-btn" disabled={seen.has(a.key)} onClick={()=>mark([a.key])}>Marcar como lido</button></div></article>)}
 </section>;
}
