"use client";

import {useEffect,useId,useRef,useState} from "react";
import {chatdeskJson,ChatdeskRequestTimeout} from "@/lib/chatdesk-request-deadline";
import {ArrowDown,ArrowUp,Clock3,Mail,MessageSquare,Plus,ShieldCheck,Workflow} from "lucide-react";
import {MAX_CADENCES,MAX_STEPS,parseCadenceCommand,type Cadence,type CadenceChannel,type CadenceStep} from "@/lib/chatdesk-prospect-cadence";
import styles from "./workspace.module.css";
import ui from "./ProspectCadences.module.css";

const endpoint="/api/atendimento/prospeccao/cadencias";
const channels={whatsapp:"WhatsApp",email:"E-mail",interno:"Tarefa interna"} as const;
const labels={rascunho:"Rascunho",revisao:"Em revisão",pausada:"Pausada"} as const;
type Snapshot={revision:number;cadences:Cadence[];mode:"planning-only"};
const newCadence=():Cadence=>({id:crypto.randomUUID(),name:"",status:"rascunho",steps:[],updatedAt:""});
const newStep=():CadenceStep=>({id:crypto.randomUUID(),channel:"email",delayDays:0,title:"",draft:""});
function parseSnapshot(value:unknown):Snapshot {
 if(!value||typeof value!=="object")throw Error("Não foi possível carregar as cadências.");
 const x=value as Snapshot;
 if(x.mode!=="planning-only"||!Number.isSafeInteger(x.revision)||!Array.isArray(x.cadences))throw Error("Não foi possível carregar as cadências.");
 return x;
}
export function ProspectCadences({companyId}:{companyId:string}){
 const [saved,setSaved]=useState<Snapshot|null>(null);
 const [draft,setDraft]=useState<Cadence|null>(null);
 const [pending,setPending]=useState(false);
 const [conflict,setConflict]=useState(false);
 const [message,setMessage]=useState("");
 const [editing,setEditing]=useState<CadenceStep|null>(null);
 const [reload,reloadFromServer]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null);
 const alive=useRef<AbortController|null>(null);
 const heading=useId();
 const modalHeading=useId();
 const lastStepAction=useRef<HTMLElement|null>(null);
 const dirty=draft!=null&&JSON.stringify(draft)!==JSON.stringify(saved?.cadences.find(c=>c.id===draft.id));
 useEffect(()=>{
  const controller=new AbortController();
  alive.current=controller;
  async function load(){
   setPending(true);
   try{
    const {response:res,data:json}=await chatdeskJson(endpoint,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal},15000);
    if(!res.ok)throw Error(json.error||"Cadências indisponíveis.");
    if(!controller.signal.aborted)setSaved(parseSnapshot(json));
   }catch(e){if(!controller.signal.aborted){setSaved(null);setMessage(e instanceof ChatdeskRequestTimeout?"Cadências sem resposta em 15 segundos. Atualize a lista para tentar novamente.":e instanceof Error?e.message:"Cadências indisponíveis.");}}
   finally{if(!controller.signal.aborted)setPending(false);}
  }
  void load();
  return ()=>controller.abort();
 },[companyId,reload]);
 useEffect(()=>{const modal=dialog.current;if(editing&&modal&&!modal.open)modal.showModal();},[editing]);
 async function save(status:Cadence["status"]){
  if(!saved||!draft||pending||conflict||!alive.current)return;
  const controller=alive.current;
  setMessage("");let dispatched=false;
  try{
   const request=parseCadenceCommand({revision:saved.revision,id:draft.id,name:draft.name,status,steps:draft.steps});
   setPending(true);
   dispatched=true;
   const {response:res,data:json}=await chatdeskJson(endpoint,{method:"POST",headers:{"Content-Type":"application/json","X-Proar-Company-ID":companyId},body:JSON.stringify(request),signal:controller.signal},20000);
   if(controller.signal.aborted)return;
   if(res.status===409){setSaved(null);setConflict(true);}
   if(!res.ok){if(res.status<500)dispatched=false;throw Error(json.error||"Não foi possível salvar.");}
   const next=parseSnapshot(json);
   if(next.revision!==saved.revision+1||!next.cadences.some(c=>c.id===draft.id&&c.status===status))throw Error("Gravação não confirmada.");
   dispatched=false;
   setSaved(next);
   setDraft(next.cadences.find(c=>c.id===draft.id)??null);
   setMessage(status==="revisao"?"Cadência em revisão. Nenhum disparo foi ativado.":status==="pausada"?"Cadência pausada.":"Rascunho salvo.");
  }catch(e){if(!controller.signal.aborted){if(dispatched){setSaved(null);setConflict(true);setMessage("Gravação não confirmada. O rascunho foi preservado; atualize a lista e confira a versão salva antes de repetir.");}else setMessage(e instanceof Error?e.message:"Não foi possível salvar.");}}
  finally{if(!controller.signal.aborted)setPending(false);}
 }
 function choose(item:Cadence){
  if(dirty&&!window.confirm("Descartar as alterações não salvas da cadência atual?"))return;
  setDraft(item);setMessage("");setConflict(false);
 }
 function openStep(step:CadenceStep,trigger:HTMLElement){
  lastStepAction.current=trigger;setEditing(step);
 }
 function updateStep(){
  if(!editing||!editing.title.trim()||!Number.isInteger(editing.delayDays)||editing.delayDays<0||editing.delayDays>90)return;
  setDraft(current=>current?{...current,steps:current.steps.some(s=>s.id===editing.id)?current.steps.map(s=>s.id===editing.id?editing:s):[...current.steps,editing]}:current);
  dialog.current?.close();
 }
 function shift(index:number,delta:number){
  setDraft(current=>{
   if(!current||index+delta<0||index+delta>=current.steps.length)return current;
   const steps=[...current.steps];
   [steps[index],steps[index+delta]]=[steps[index+delta],steps[index]];
   return {...current,steps};
  });
 }
 return <section className={styles.panel} aria-labelledby={heading}>
  <h2 id={heading}><Workflow size={20} aria-hidden="true"/> Cadências de prospecção</h2>
  <p>Planeje a sequência de abordagens. A revisão não autoriza envio e não altera os consentimentos do cliente.</p>
  <div className={ui.board}>
   <section className={ui.list} aria-label="Cadências cadastradas">
    <div className={ui.listHeading}><strong>Cadências</strong><button type="button" disabled={pending||!saved||saved.cadences.length>=MAX_CADENCES} onClick={()=>choose(newCadence())}><Plus size={16} aria-hidden="true"/> Nova</button></div>
    {pending&&!saved?<p>Carregando…</p>:!saved?<button type="button" onClick={()=>{setMessage("");reloadFromServer(n=>n+1);}}>Atualizar lista</button>:saved.cadences.length===0?<p>Nenhuma cadência cadastrada.</p>:saved.cadences.map(item=><button type="button" key={item.id} aria-pressed={draft?.id===item.id} disabled={pending} className={ui.cadenceCard} data-status-tone={item.status==="revisao"?"automation":"neutral"} onClick={()=>choose(item)}><strong>{item.name}</strong><small>{labels[item.status]} · {item.steps.length} passo(s)</small></button>)}
    <dl className={ui.metrics} aria-label="Métricas de campanha">
     <div><dt>Aberturas</dt><dd>Sem medição</dd></div>
     <div><dt>Respostas</dt><dd>Sem medição</dd></div>
    </dl>
    <small>As taxas dependem de eventos confirmados. Esta tela não estima resultados.</small>
   </section>
   {draft?<section className={ui.builder} aria-label="Construtor de cadência">
    <label>Nome da cadência<input maxLength={100} value={draft.name} disabled={pending} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
    <div className={ui.toolbar}><span data-status-tone={draft.status==="revisao"?"automation":"neutral"}>{labels[draft.status]}{dirty?" · alterações locais":""}</span>
     <button type="button" disabled={pending||conflict||!saved||!draft.name.trim()} onClick={()=>void save(draft.status)}>Salvar</button>
     {draft.status==="revisao"?<button type="button" disabled={pending||conflict||!saved||!draft.name.trim()} onClick={()=>void save("pausada")}>Pausar</button>:<button type="button" disabled={pending||conflict||!saved||!draft.name.trim()||!draft.steps.length} onClick={()=>void save("revisao")}>{draft.status==="pausada"?"Retomar revisão":"Ativar revisão"}</button>}
    </div>
    {conflict&&<p role="alert">Atualize e reabra a cadência antes de salvar. O rascunho atual permanece nesta tela até você trocar.</p>}
    <ol className={ui.flow}>
     {draft.steps.map((step,i)=>{
      const Icon=step.channel==="email"?Mail:step.channel==="whatsapp"?MessageSquare:Workflow;
      return <li key={step.id} className={ui.step} data-status-tone={step.channel==="whatsapp"?"success":step.channel==="email"?"info":"automation"}><span className={ui.dot} aria-hidden="true"><Icon size={16}/></span><div className={ui.stepText}><strong>{step.title}</strong><small>{channels[step.channel]} · {step.delayDays===0?"Sem espera":step.delayDays+" dia(s) após o "+(i===0?"início":"passo anterior")}</small></div><div className={ui.stepActions}>
       <button type="button" disabled={pending||i===0} aria-label={"Subir passo "+(i+1)} onClick={()=>shift(i,-1)}><ArrowUp size={15} aria-hidden="true"/></button>
       <button type="button" disabled={pending||i===draft.steps.length-1} aria-label={"Descer passo "+(i+1)} onClick={()=>shift(i,1)}><ArrowDown size={15} aria-hidden="true"/></button>
       <button type="button" disabled={pending} aria-label={"Editar passo "+(i+1)} onClick={e=>openStep(step,e.currentTarget)}>Editar</button>
      </div></li>;
     })}
    </ol>
    <button type="button" disabled={pending||draft.steps.length>=MAX_STEPS} className={ui.add} onClick={e=>openStep(newStep(),e.currentTarget)}><Plus size={16} aria-hidden="true"/> Adicionar passo</button>
   </section>:<p>Escolha uma cadência ou crie uma para desenhar o fluxo.</p>}
  </div>
  <p className={ui.notice}><ShieldCheck size={16} aria-hidden="true"/> O fluxo fica apenas no planejamento. Ativar a revisão não agenda, publica nem envia mensagens.</p>
  <p role="status" aria-live="polite">{message}</p>
  <dialog className={ui.dialog} ref={dialog} aria-labelledby={modalHeading} onClose={()=>{setEditing(null);lastStepAction.current?.focus();}}>
   {editing&&<form onSubmit={event=>{event.preventDefault();updateStep();}}>
    <h3 id={modalHeading}><Clock3 size={18} aria-hidden="true"/> {draft?.steps.some(s=>s.id===editing.id)?"Editar passo":"Adicionar passo"}</h3>
    <label>Título<input autoFocus required maxLength={80} value={editing.title} onChange={e=>setEditing({...editing,title:e.target.value})}/></label>
    <label>Canal<select value={editing.channel} onChange={e=>setEditing({...editing,channel:e.target.value as CadenceChannel})}>{Object.entries(channels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label>Dias de espera<input required type="number" min={0} max={90} step={1} value={Number.isNaN(editing.delayDays)?"":editing.delayDays} onChange={e=>setEditing({...editing,delayDays:e.target.valueAsNumber})}/></label>
    <label>Texto ou instrução (opcional)<textarea rows={4} maxLength={1500} value={editing.draft} onChange={e=>setEditing({...editing,draft:e.target.value})}/></label>
    <div className={ui.toolbar}>
     <button type="submit">Aplicar passo</button><button type="button" onClick={()=>dialog.current?.close()}>Cancelar</button>
     {draft?.steps.some(s=>s.id===editing.id)&&<button type="button" onClick={()=>{setDraft({...draft,steps:draft.steps.filter(s=>s.id!==editing.id),...(draft.steps.length===1&&draft.status==="revisao"?{status:"rascunho" as const}:{})});dialog.current?.close();}}>Remover passo</button>}
    </div>
   </form>}
  </dialog>
 </section>;
}
