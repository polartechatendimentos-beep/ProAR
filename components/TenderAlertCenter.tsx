"use client";
import {useMemo,useState,useEffect} from "react";
import {buildTenderAlerts} from "@/lib/procurement/tender-alerts";
import type {PipelineRecord,PipelineTender} from "@/lib/tender-pipeline";
export function TenderAlertCenter({companyKey,tenders,records,onOpen}:{companyKey:string;tenders:PipelineTender[];records:PipelineRecord[];onOpen:(t:PipelineTender)=>void}){
 const [clock,setClock]=useState(()=>Date.now()),[read,setRead]=useState<string[]>([]),[showRead,setShowRead]=useState(false);
 const storageKey="proar:radar:alertas:v1:"+companyKey;
 useEffect(()=>{setRead([]);try{const saved=JSON.parse(localStorage.getItem(storageKey)||"[]");if(Array.isArray(saved))setRead(saved.filter(x=>typeof x==="string").slice(-500));}catch{}},[storageKey]);
 useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),60000);return()=>clearInterval(timer);},[]);
 const alerts=useMemo(()=>buildTenderAlerts(tenders,records,clock),[tenders,records,clock]);
 const seen=new Set(read),unread=alerts.filter(a=>!seen.has(a.key)),visible=showRead?alerts:unread;
 function mark(keys:string[]){const next=[...new Set([...read,...keys])].slice(-500);setRead(next);try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}}
 return <section className="panel" style={{padding:12,display:"grid",gap:10,minWidth:0}}>
 <h3>Central de alertas de licitações</h3><p><b>{unread.length} alerta(s) não lido(s)</b> • Certames favoritos ou em acompanhamento.</p>
 <small>Faixas de 72h, 48h, 24h e 1h; atualizadas a cada minuto com a tela aberta. Alertas são internos e dependem dos dados carregados. A leitura é salva neste navegador, por empresa.</small>
 <div style={{display:"flex",flexWrap:"wrap",gap:8}}><button type="button" className="outline-btn" onClick={()=>setShowRead(v=>!v)}>{showRead?"Ocultar lidos":"Mostrar lidos"}</button><button type="button" className="outline-btn" disabled={!unread.length} onClick={()=>mark(unread.map(a=>a.key))}>Marcar todos como lidos</button></div>
 {!visible.length&&<p>Nenhum alerta nesta visualização. Acompanhe ou favorite um certame no radar.</p>}
 {visible.map(a=><article key={a.key} style={{border:"1px solid var(--border,#405565)",borderRadius:10,padding:10,display:"grid",gap:6,overflowWrap:"anywhere"}}><b>{a.title}{seen.has(a.key)?" • Lido":""}</b><small>{a.tender.numeroControlePNCP||"Processo sem identificador PNCP"} • {new Date(a.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small><p>{a.tender.objetoCompra}</p><small>{a.detail}</small><div style={{display:"flex",flexWrap:"wrap",gap:8}}><button type="button" className="outline-btn" onClick={()=>onOpen(a.tender)}>Abrir certame</button><button type="button" className="outline-btn" disabled={seen.has(a.key)} onClick={()=>mark([a.key])}>Marcar como lido</button></div></article>)}
 </section>;
}
