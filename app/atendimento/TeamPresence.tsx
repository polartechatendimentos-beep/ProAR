"use client";
import {useEffect,useState} from "react";
import {UsersRound} from "lucide-react";
import type {Availability} from "@/lib/chatdesk-team-presence";
import styles from "./team-presence.module.css";
type Agent={operatorKey:string;displayName:string;status:Availability|"unknown"};
const labels:Record<Agent["status"],string>={online:"Na Central",available:"Disponível",busy:"Ocupado",away:"Ausente",unknown:"Sem sinal recente"};
export function TeamPresence({companyId}:{companyId:string}){
 const [availability,setAvailability]=useState<Availability>("online"),[team,setTeam]=useState<Agent[]>([]),[self,setSelf]=useState(""),[status,setStatus]=useState<"loading"|"ready"|"error">("loading");
 useEffect(()=>{
  const ctrl=new AbortController();let pending=false;
  const refresh=async()=>{
    if(pending||document.visibilityState==="hidden")return;pending=true;
    try{
      const res=await fetch("/api/atendimento/presenca",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({status:availability}),cache:"no-store",signal:ctrl.signal});
      const data=await res.json();
      if(!res.ok||!Array.isArray(data.team))throw Error();
      if(!ctrl.signal.aborted){setTeam(data.team);setSelf(data.self);setStatus("ready");}
    }catch{if(!ctrl.signal.aborted){setTeam([]);setStatus("error");}}
    finally{pending=false;}
  };
  const update=()=>void refresh();update();const timer=window.setInterval(update,60000);
  document.addEventListener("visibilitychange",update);
  return()=>{ctrl.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",update);};
 },[companyId,availability]);
 return <details className={styles.team}><summary><UsersRound size={15}/> Equipe {status==="ready"&&<b>{team.filter(a=>a.status!=="unknown").length}</b>}</summary><div className={styles.panel}><strong>Presença na Central</strong><label>Meu estado<select value={availability} onChange={e=>setAvailability(e.target.value as Availability)}>{(["online","available","busy","away"] as const).map(value=><option key={value} value={value}>{labels[value]}</option>)}</select></label><small>Presença indica atividade recente nesta tela. Não confirma disponibilidade fora da Central.</small>{status==="error"?<p role="status">Não foi possível consultar a equipe.</p>:status==="loading"?<p>Consultando…</p>:!team.length?<p>Sem registros recentes.</p>:team.map(agent=><div className={styles.agent} key={agent.operatorKey}><span>{agent.displayName}{agent.operatorKey===self?" (você)":""}</span><small data-state={agent.status}>{labels[agent.status]}</small></div>)}</div></details>;
}
