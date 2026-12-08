
"use client";

import {useCallback,useEffect,useState} from "react";
import {Workflow} from "lucide-react";
import {triggers,type Automation360,type Field,type Rule,type Run,type Trigger} from "@/lib/automation-360";
import styles from "./Automation360Panel.module.css";

type View=Pick<Automation360,"revision"|"rules"|"runs">&{queue:Pick<Automation360["queue"][number],"id"|"trigger"|"source"|"at">[]};
const conditionFields:Record<Field,string>={status:"Status",cidade:"Cidade",uf:"UF",risco:"Risco",tipo:"Tipo / categoria"};
const statusNames:Record<Run["status"],string>={simulated:"Simulado",ignored:"Condições não atendidas",pending:"Tarefa aberta",review:"Aguardando aprovação",completed:"Concluída",rejected:"Rejeitada"};
const presets:Array<{trigger:Trigger;title:string;action:Rule["action"]}>=[
 {trigger:"obra.criada",title:"Conferir os dados da nova obra",action:"task"},
 {trigger:"licitacao.criada",title:"Revisar prazos e exigências do edital",action:"approval"},
 {trigger:"documento.cadastrado",title:"Conferir o documento recebido",action:"task"},
 {trigger:"checklist.criado",title:"Conferir a evidência da nova exigência",action:"task"},
 {trigger:"orcamento.aprovado",title:"Revisar conversão do orçamento",action:"task"},
 {trigger:"os.concluida",title:"Conferir conclusão antes de faturar",action:"approval"},
 {trigger:"compra.recebida",title:"Conferir entrada física no estoque",action:"task"},
 {trigger:"pmoc.criado",title:"Revisar cronograma de manutenção",action:"task"},
];
function draft(trigger:Trigger="manual",title="",action:Rule["action"]="task"):Rule{
 return {id:crypto.randomUUID(),name:title,title,trigger,action,enabled:false,match:"all",conditions:[],detail:""};
}
const blankFacts=()=>({status:"",cidade:"",uf:"",risco:"",tipo:""});
const date=(iso:string)=>new Date(iso).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"});

export function Automation360Panel({companyId,darkMode}:{companyId:string;darkMode:boolean}){
 const [view,setView]=useState<View|null>(null);
 const [editing,setEditing]=useState<Rule|null>(null);
 const [facts,setFacts]=useState(blankFacts);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [problem,setProblem]=useState("");
 const [history,setHistory]=useState<"active"|"all">("active");
 const load=useCallback(async(signal?:AbortSignal)=>{
  try{
   const r=await fetch("/api/automation-360",{cache:"no-store",signal,headers:{"x-proar-company-id":companyId}});
   const body=await r.json();
   if(!r.ok)throw new Error(body.error);
   setView(body);setProblem("");
  }catch(error){if(!signal?.aborted)setProblem(error instanceof Error?error.message:"Não foi possível atualizar o painel.");}
 },[companyId]);
 useEffect(()=>{const ac=new AbortController();void load(ac.signal);return()=>ac.abort();},[load]);
 async function mutate(op:Record<string,unknown>,success:string){
  if(!view||busy)return false;
  setBusy(true);setProblem("");setMessage("");
  try{
   const r=await fetch("/api/automation-360",{method:"POST",headers:{"Content-Type":"application/json","x-proar-company-id":companyId},body:JSON.stringify({...op,revision:view.revision})});
   const data=await r.json();
   if(!r.ok){setProblem(data.error||"Não foi possível confirmar.");return false;}
   setView(data);setMessage(success);return true;
  }catch{setProblem("Não foi possível confirmar. Atualize o painel antes de repetir.");return false;}
  finally{setBusy(false);}
 }
 const setRule=(values:Partial<Rule>)=>setEditing(previous=>previous?{...previous,...values}:previous);
 const selected=editing&&view?.rules.find(r=>r.id===editing.id);
 const displayed=view?.runs.filter(r=>history==="all"||r.status==="pending"||r.status==="review")??[];
 return <section data-automation-theme={darkMode?"dark":"light"} className={styles.workspace} aria-label="Central ProAR Automação 360">
  <header className={styles.top}><div><p className={styles.kicker}>PROAR AUTOMAÇÃO 360°</p><h2><Workflow size={20} aria-hidden="true"/> Rotinas internas e monitoramento</h2>
   <p>Configure eventos do ProAR para criar tarefas ou pedir aprovação. Não envia mensagens, não fatura e não altera o registro de origem.</p></div>
   <button type="button" disabled={busy} onClick={()=>{setEditing(null);void load();}}>Atualizar</button>
  </header>
  <p role="status" className={styles.feedback}>{message}</p>
  {problem&&<p role="alert" className={styles.problem}>{problem}</p>}
  {!view && !problem && <p>Carregando rotinas internas…</p>}
  {view&&<>
   <div className={styles.metrics}>
    <div><b>{view.rules.filter(r=>r.enabled).length}</b><span>Fluxos ativos</span></div>
    <div><b>{view.queue.length}</b><span>Na fila</span></div>
    <div><b>{view.runs.filter(r=>r.status==="pending").length}</b><span>Tarefas abertas</span></div>
    <div><b>{view.runs.filter(r=>r.status==="review").length}</b><span>Em aprovação</span></div>
   </div>
   <details className={styles.card}><summary>Biblioteca de modelos internos</summary>
    <p>Use um modelo e salve como pausado. A ativação é feita depois do teste.</p>
    <div className={styles.actions}>{presets.map(p=><button type="button" disabled={busy} key={p.trigger} onClick={()=>{setEditing(draft(p.trigger,p.title,p.action));setFacts(blankFacts());}}>{triggers[p.trigger]}</button>)}</div>
   </details>
   <div className={styles.card}><div className={styles.row}><h3>Fluxos configurados</h3><button type="button" disabled={busy} onClick={()=>{setEditing(draft());setFacts(blankFacts());}}>Novo fluxo</button></div>
    {!view.rules.length&&<p>Nenhum fluxo interno cadastrado.</p>}
    {view.rules.map(r=><div className={styles.row} key={r.id}><span><b>{r.name}</b><small>{triggers[r.trigger]} · {r.enabled?"Ativo":"Pausado"}</small></span><button type="button" disabled={busy} onClick={()=>{setEditing(r);setFacts(blankFacts());}}>Editar</button></div>)}
   </div>
   {editing&&<form className={styles.card} onSubmit={async event=>{event.preventDefault();if(await mutate({operation:"save",rule:editing},"Salvo com sucesso."))setEditing(null);}}>
    <h3>{selected?"Editar fluxo interno":"Novo fluxo interno"}</h3>
    <div className={styles.formGrid}>
     <label>Nome do fluxo<input value={editing.name} maxLength={100} required onChange={e=>setRule({name:e.target.value})}/></label>
     <label>Gatilho<select value={editing.trigger} onChange={e=>setRule({trigger:e.target.value as Trigger})}>{Object.entries(triggers).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
     <label>Ação<select value={editing.action} onChange={e=>setRule({action:e.target.value as Rule["action"]})}><option value="task">Criar tarefa interna</option><option value="approval">Solicitar aprovação interna</option></select></label>
     <label>Título da tarefa<input value={editing.title} maxLength={140} required onChange={e=>setRule({title:e.target.value})}/></label>
    </div>
    <label>Orientação para a equipe<textarea value={editing.detail} maxLength={800} onChange={e=>setRule({detail:e.target.value})}/></label>
    <div className={styles.row}><label>Condições<select value={editing.match} onChange={e=>setRule({match:e.target.value as Rule["match"]})}><option value="all">Todas devem corresponder</option><option value="any">Ao menos uma deve corresponder</option></select></label><button type="button" disabled={editing.conditions.length>=5} onClick={()=>setRule({conditions:[...editing.conditions,{field:"status",equals:""}]})}>Adicionar condição</button></div>
    {!editing.conditions.length&&<p>Sem filtros: vale para todo evento do gatilho selecionado.</p>}
    {editing.conditions.map((condition,index)=><div className={styles.condition} key={index}>
     <label>Campo<select value={condition.field} onChange={e=>setRule({conditions:editing.conditions.map((c,i)=>i===index?{...c,field:e.target.value as Field}:c)})}>{Object.entries(conditionFields).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
     <label>Igual a<input value={condition.equals} maxLength={100} required onChange={e=>setRule({conditions:editing.conditions.map((c,i)=>i===index?{...c,equals:e.target.value}:c)})}/></label>
     <button type="button" onClick={()=>setRule({conditions:editing.conditions.filter((_,i)=>i!==index)})}>Remover</button>
    </div>)}
    {selected&&<label className={styles.check}><input type="checkbox" checked={editing.enabled} onChange={e=>setRule({enabled:e.target.checked})}/> Ativar para novos eventos</label>}
    <div className={styles.actions}><button type="submit" disabled={busy}>Salvar fluxo</button><button type="button" disabled={busy} onClick={()=>setEditing(null)}>Fechar editor</button></div>
    {selected&&<details className={styles.card}><summary>Testar versão salva</summary>
     <p>A simulação só cria um registro de teste, sem tarefas nem aprovações.</p>
     <div className={styles.formGrid}>{(Object.keys(conditionFields) as Field[]).map(f=><label key={f}>{conditionFields[f]}<input maxLength={100} value={facts[f]} onChange={e=>setFacts({...facts,[f]:e.target.value})}/></label>)}</div>
     <div className={styles.actions}><button type="button" disabled={busy} onClick={async()=>{if(await mutate({operation:"test",id:selected.id,facts,token:crypto.randomUUID()},"Simulação registrada no histórico."))setHistory("all");}}>Simular fluxo</button>
      {selected.enabled&&selected.trigger==="manual"&&<button type="button" disabled={busy} onClick={()=>void mutate({operation:"run",id:selected.id,facts,token:crypto.randomUUID()},"Execução manual registrada.")}>Executar fluxo salvo</button>}</div>
    </details>}
   </form>}
   <details className={styles.card}><summary>Fila de eventos ({view.queue.length})</summary>
    <p>Eventos pendentes não são descartados se houver erro de gravação. Processe um lote manualmente se precisar.</p>
    {view.queue.slice(0,20).map(e=><p key={e.id}>{triggers[e.trigger]} · {e.source} · {date(e.at)}</p>)}
    <button type="button" disabled={busy||!view.queue.length} onClick={()=>void mutate({operation:"process"},"Fila atualizada.")}>Processar próximo lote</button>
   </details>
   <div className={styles.card}><div className={styles.row}><h3>Pendências e histórico</h3><label>Mostrar<select value={history} onChange={e=>setHistory(e.target.value as typeof history)}><option value="active">Pendências abertas</option><option value="all">Incluindo simulações e concluídas</option></select></label></div>
    {!displayed.length&&<p>Nenhum registro nesta visão.</p>}
    {displayed.slice(0,100).map(run=><article key={run.id} className={styles.run} data-status={run.status}><div className={styles.row}><b>{run.title}</b><span>{statusNames[run.status]}</span></div><small>{run.ruleName} · {triggers[run.trigger]} · {run.source} · {date(run.at)}</small>
     {run.detail&&<p>{run.detail}</p>}
     <details><summary>Histórico da execução</summary>{run.audit.map((a,i)=><p key={i}>{date(a.at)} · {a.actor} · {statusNames[a.status]}</p>)}</details>
     <div className={styles.actions}>
      {run.status==="review"&&<><button disabled={busy} type="button" onClick={()=>void mutate({operation:"decide",id:run.id,decision:"approve"},"Aprovação registrada. Tarefa aberta.")}>Aprovar tarefa</button><button disabled={busy} type="button" onClick={()=>void mutate({operation:"decide",id:run.id,decision:"reject"},"Rejeição registrada.")}>Rejeitar</button></>}
      {run.status==="pending"&&<button disabled={busy} type="button" onClick={()=>void mutate({operation:"decide",id:run.id,decision:"complete"},"Tarefa concluída.")}>Concluir tarefa</button>}
     </div></article>)}
     {displayed.length>100&&<p>Exibindo os 100 registros mais recentes desta visão.</p>}
   </div>
  </>}
 </section>;
}
