"use client";
import {useEffect,useState} from "react";
import type {AutonomousConfig} from "@/lib/proar-autonomous-config";
import type {autonomousServiceOption,simulateAutonomousService,SimulationScenario} from "@/lib/proar-autonomous-simulation";
import styles from "./workspace.module.css";
type Option=ReturnType<typeof autonomousServiceOption>;
type Result=ReturnType<typeof simulateAutonomousService>;
const scenarios:Record<SimulationScenario,string>={preco:"Consulta de preço",agendamento:"Oferta de horário",confirmacao:"Confirmação da OS",ocupado:"Agenda ocupada",horario_alterado:"Horário ocupado após a oferta",confirmacao_repetida:"Confirmação repetida",os_cancelada:"OS cancelada antes da repetição",humano:"Atendente humano assumiu",optout:"Cliente pediu para não receber"};
const resultLabels:Record<string,string>={"proar-ia:price":"Preço consultado","proar-ia:offer":"Horário oferecido","proar-ia:no-slot":"Sem horário disponível","proar-ia:booking-review":"Confirmação bloqueada","simulacao:sem-duplicidade":"Sem duplicidade","simulacao:revisar":"Revisão necessária",bloqueado:"Resposta bloqueada","proar-ia:schedule-info":"Dados pendentes","proar-ia:review":"Serviço a conferir","proar-ia:agenda-date":"Data pendente","proar-ia:existing":"OS existente"};
const money=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const fold=(v:string)=>v.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
export function AutonomousServicePicker({companyId,config,onChange}:{companyId:string;config:AutonomousConfig;onChange:(ids:string[])=>void}){
 const [catalog,setCatalog]=useState<{companyId:string;table:string;rows:Option[]}|null>(null),[error,setError]=useState(""),[search,setSearch]=useState(""),[run,setRun]=useState(0);
 const [scenario,setScenario]=useState<SimulationScenario>("preco"),[serviceId,setServiceId]=useState(""),[result,setResult]=useState<Result|null>(null),[simulationError,setSimulationError]=useState(""),[busy,setBusy]=useState(false);
 const key=companyId+":"+config.table+":"+config.serviceIds.join("|"),[resultKey,setResultKey]=useState("");
 useEffect(()=>{const c=new AbortController();setCatalog(null);setError("");
 void fetch("/api/atendimento/ia-homologacao?table="+encodeURIComponent(config.table),{headers:{"X-Proar-Company-ID":companyId},signal:c.signal,cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||"Catálogo indisponível.");if(!c.signal.aborted)setCatalog({companyId,table:config.table,rows:d.rows});}).catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:"Catálogo indisponível.");});return()=>c.abort();},[companyId,config.table,run]);
 const rows=catalog?.companyId===companyId&&catalog.table===config.table?catalog.rows:[],selected=config.serviceIds;
 const chosen=rows.filter(r=>selected.includes(r.id)&&r.selectable);
 const filtered=rows.filter(r=>!search.trim()||fold(r.name+" "+r.id).includes(fold(search.trim())));
 const toggle=(r:Option)=>{if(selected.includes(r.id))onChange(selected.filter(id=>id!==r.id));else if(r.selectable&&selected.length<100)onChange([...selected,r.id]);};
 async function simulate(){if(busy||!chosen.some(r=>r.id===serviceId))return;
 setBusy(true);setResult(null);setSimulationError("");const signature=key+":"+serviceId+":"+scenario;setResultKey(signature);
 try{const r=await fetch("/api/atendimento/ia-homologacao",{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify({config,serviceId,scenario})}),d=await r.json();if(!r.ok)throw Error(d.error||"Simulação indisponível.");setResult(d);}catch(e){setSimulationError(e instanceof Error?e.message:"Simulação indisponível.");}finally{setBusy(false);}
 }
 return <section aria-label="Serviços permitidos à IA">
 <h3>Serviços autorizados <span className={styles.badge}>{selected.length}/100</span></h3>
 <p>Selecione os serviços pelo nome e confira o preço da tabela. Alterações só valem após salvar a configuração.</p>
 <div className={styles.actions}><label>Buscar serviço<input placeholder="Nome ou código do serviço" value={search} onChange={e=>setSearch(e.target.value)}/></label><button type="button" onClick={()=>setRun(n=>n+1)}>Atualizar catálogo</button></div>
 {error?<p role="alert">{error}</p>:!catalog?<p role="status">Carregando serviços...</p>:<><div style={{maxHeight:300,overflow:"auto",display:"grid",gap:6}}>{filtered.length?filtered.map((r,i)=><label key={r.id+"-"+i} style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" checked={selected.includes(r.id)} disabled={!selected.includes(r.id)&&(!r.selectable||selected.length>=100)} onChange={()=>toggle(r)}/><span><b>{r.name}</b><br/><small>{r.id} • {r.price!==null?money(r.price):"Preço não cadastrado na tabela"} • <span style={{color:r.bookingReady?"#10b981":"#f59e0b"}}>{r.bookingReady?r.duration+" min":r.selectable?"Duração não confirmada":"Não autorizado para seleção"}</span></small></span></label>):<p>Nenhum serviço encontrado.</p>}</div>
 <p>{chosen.length} serviço(s) com preço elegível. {chosen.filter(r=>r.bookingReady).length} com duração válida.</p></>}
 <details><summary>Revisar serviços selecionados ({selected.length})</summary>{selected.map(id=>{const r=rows.find(o=>o.id===id);return <div key={id} className={styles.actions}><span>{r?.name||id}{r&&!r.selectable?" • Revisar cadastro":!r?" • Não confirmado":""}</span><button type="button" onClick={()=>onChange(selected.filter(v=>v!==id))}>Remover</button></div>;})}</details>
 <h3>Simulador de homologação</h3><p>Testa o motor com o preço cadastrado e uma agenda fictícia. Não envia WhatsApp, não salva configurações e não cria OS reais.</p>
 <div className={styles.actions}><label>Serviço<select value={chosen.some(r=>r.id===serviceId)?serviceId:""} onChange={e=>setServiceId(e.target.value)}><option value="">Selecione um serviço</option>{chosen.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><label>Cenário<select value={scenario} onChange={e=>setScenario(e.target.value as SimulationScenario)}>{Object.entries(scenarios).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label><button type="button" disabled={busy||!chosen.some(r=>r.id===serviceId)} onClick={()=>void simulate()}>{busy?"Simulando...":"Simular"}</button></div>
 {resultKey===key+":"+serviceId+":"+scenario&&(simulationError?<p role="alert">{simulationError}</p>:result?<div className={styles.panel} aria-live="polite"><span className={styles.badge}>SIMULAÇÃO • {resultLabels[result.result]??"Resultado para conferência"}</span><p><b>Mensagem fictícia:</b> {result.message}</p><p><b>Resposta prevista:</b> {result.reply??"Nenhuma resposta automática neste cenário."}</p>{result.confirmationRequest&&<p><b>Cliente simulado:</b> {result.confirmationRequest}</p>}{result.confirmation&&<p style={{borderLeft:"3px solid "+(result.handoff?"#f59e0b":"#10b981"),paddingLeft:8}}>{result.confirmation}</p>}{result.simulatedOrders!==null&&<small>OS fictícias no cenário: {result.simulatedOrders}.</small>}{result.handoff&&<p>A equipe deve assumir.</p>}<small>{result.notice}</small></div>:null)}
 </section>;
}
